'use strict';

let currentView = 'carousel';
let currentDayKey = null;
let rotation = 0;
let channel = null;

// ─── Init ─────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  bindGlobalEvents();
  setupHashRouting();
  channel = Storage.listen(msg => {
    if (['SESSION_ADDED','SESSION_DELETED','SESSIONS_CLEARED'].includes(msg.type)) {
      if (currentView === 'carousel') renderCarousel();
      else if (currentView === 'day') renderDay(currentDayKey);
    }
    if (msg.type === 'WIDGET_ONLINE') setWidgetStatus(true);
    if (msg.type === 'WIDGET_OFFLINE') setWidgetStatus(false);
  });
});

// ─── Routing ──────────────────────────────────
function setupHashRouting() {
  window.addEventListener('hashchange', updateView);
  updateView();
}

function updateView() {
  const m = location.hash.match(/^#day=(.+)$/);
  if (m) {
    currentView = 'day';
    currentDayKey = decodeURIComponent(m[1]);
    document.body.classList.add('day-mode');
    renderDay(currentDayKey);
    window.scrollTo(0, 0);
  } else {
    currentView = 'carousel';
    currentDayKey = null;
    document.body.classList.remove('day-mode');
    renderCarousel();
  }
}

function navigateToDay(key) {
  location.hash = `#day=${encodeURIComponent(key)}`;
}

// ─── Global events ────────────────────────────
function bindGlobalEvents() {
  document.getElementById('widgetBtn').addEventListener('click', openWidget);
  document.getElementById('sampleBtn').addEventListener('click', loadSampleData);
  document.getElementById('backBtn').addEventListener('click', () => { location.hash = ''; });

  // Wheel rotates ring
  const stage = document.getElementById('stage');
  stage.addEventListener('wheel', e => {
    if (currentView !== 'carousel') return;
    e.preventDefault();
    const days = getDayBuckets();
    if (!days.length) return;
    const step = 360 / Math.max(days.length, 8);
    rotation -= Math.sign(e.deltaY) * step;
    document.getElementById('ring').style.setProperty('--rot', rotation + 'deg');
  }, { passive: false });

  // ESC closes modal
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });
}

function setWidgetStatus(online) {
  const dot = document.querySelector('.status-dot');
  const txt = document.querySelector('.status-text');
  if (!dot || !txt) return;
  dot.classList.toggle('online', online);
  txt.textContent = online ? 'Widget online' : 'Widget offline';
}

// ─── Day buckets ──────────────────────────────
function getDayBuckets() {
  const sessions = Storage.getSessions();
  const buckets = {};
  sessions.forEach(s => {
    const d = new Date(s.startTime);
    const key = dayKey(d);
    if (!buckets[key]) buckets[key] = { date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), sessions: [] };
    buckets[key].sessions.push(s);
  });
  return Object.entries(buckets)
    .map(([k, v]) => {
      const sorted = v.sessions.slice().sort((a, b) => a.startTime - b.startTime);
      const workSessions = sorted.filter(s => s.type === 'work');
      const convSessions = sorted.filter(s => s.type === 'conversation');
      const totalMs = sorted.reduce((a, s) => a + s.duration, 0);
      const labelGroups = {};
      sorted.forEach(s => {
        if (s.label) labelGroups[s.label] = (labelGroups[s.label] || 0) + s.duration;
      });
      const top = Object.entries(labelGroups).sort((a,b) => b[1]-a[1])[0] || null;
      return {
        key: k,
        date: v.date,
        sessions: sorted,
        workSessions, convSessions,
        workMs: workSessions.reduce((a,s)=>a+s.duration,0),
        convMs: convSessions.reduce((a,s)=>a+s.duration,0),
        totalMs,
        topTask: top,
      };
    })
    .sort((a, b) => b.date - a.date);
}

function dayKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ════════════════════════════════════════════
//  CAROUSEL VIEW
// ════════════════════════════════════════════
function renderCarousel() {
  const ring = document.getElementById('ring');
  const empty = document.getElementById('emptyOverlay');
  const dayCount = document.getElementById('dayCount');
  const days = getDayBuckets();

  ring.innerHTML = '';
  document.getElementById('hoverCard').classList.remove('visible');

  if (!days.length) {
    empty.style.display = 'flex';
    dayCount.textContent = '0 days';
    return;
  }
  empty.style.display = 'none';
  dayCount.textContent = days.length === 1 ? '1 day' : `${days.length} days`;

  // Place cards on the ring. Use min slot count of 8 to keep spacing nice when few days.
  const n = Math.max(days.length, 8);
  const step = 360 / n;

  days.forEach((day, i) => {
    const card = createDayCard(day, i * step);
    ring.appendChild(card);
  });

  // Reset rotation so the most recent day faces the camera
  rotation = 0;
  ring.style.setProperty('--rot', '0deg');
}

function createDayCard(day, angle) {
  const card = document.createElement('div');
  card.className = 'day-card';
  card.style.setProperty('--angle', angle + 'deg');
  card.dataset.key = day.key;

  const grad = generateDayGradient(day);
  const dateLabel = formatCardDate(day.date);
  const stat = `${day.sessions.length} · ${formatHM(day.totalMs)}`;

  card.innerHTML = `
    <div class="day-thumb" style="background: ${grad}">
      <div class="day-thumb-date">${dateLabel}</div>
      <div class="day-thumb-stat">${stat}</div>
    </div>
  `;

  card.addEventListener('mouseenter', () => {
    const hover = document.getElementById('hoverCard');
    document.getElementById('hoverThumb').style.background = grad;
    document.getElementById('hoverLabel').textContent = formatLongDate(day.date);
    hover.classList.add('visible');
  });
  card.addEventListener('mouseleave', () => {
    document.getElementById('hoverCard').classList.remove('visible');
  });
  card.addEventListener('click', () => navigateToDay(day.key));

  return card;
}

function generateDayGradient(day) {
  // Hash key for stable hue
  let h = 0;
  for (let i = 0; i < day.key.length; i++) h = (h * 31 + day.key.charCodeAt(i)) >>> 0;

  const totalMin = day.sessions.length;
  const convRatio = day.convMs / Math.max(1, day.totalMs);

  const hue1 = h % 360;
  const hue2 = (hue1 + 35 + Math.floor(convRatio * 60)) % 360;

  // More sessions = more saturated
  const sat = 45 + Math.min(totalMin * 4, 25);
  const light1 = 58;
  const light2 = 42;

  return `linear-gradient(135deg, hsl(${hue1}, ${sat}%, ${light1}%) 0%, hsl(${hue2}, ${sat}%, ${light2}%) 100%)`;
}

function formatCardDate(d) {
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function formatLongDate(d) {
  return d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
}

// ════════════════════════════════════════════
//  DAY DETAIL VIEW
// ════════════════════════════════════════════
function renderDay(key) {
  const day = getDayBuckets().find(d => d.key === key);

  if (!day) {
    document.getElementById('dayTitle').textContent = 'No data for this day';
    document.getElementById('daySub').textContent = '';
    document.getElementById('kpiTotal').textContent = '0h 00m';
    document.getElementById('kpiWork').textContent = '0';
    document.getElementById('kpiConv').textContent = '0';
    document.getElementById('kpiTop').textContent = '—';
    document.getElementById('timelineStage').innerHTML = '<div class="tl-empty">No sessions on this day.</div>';
    document.getElementById('tlAxis').innerHTML = '';
    return;
  }

  document.getElementById('dayTitle').textContent = formatLongDate(day.date);
  document.getElementById('daySub').textContent =
    `${day.sessions.length} session${day.sessions.length !== 1 ? 's' : ''} logged`;

  document.getElementById('kpiTotal').textContent = formatHM(day.totalMs);
  document.getElementById('kpiTotalSub').textContent = day.sessions.length
    ? `from ${shortTime(day.sessions[0].startTime)} to ${shortTime(day.sessions[day.sessions.length-1].endTime)}`
    : '—';

  document.getElementById('kpiWork').textContent = day.workSessions.length;
  document.getElementById('kpiWorkSub').textContent = day.workMs
    ? formatDuration(day.workMs) + ' total'
    : 'None today';

  document.getElementById('kpiConv').textContent = day.convSessions.length;
  document.getElementById('kpiConvSub').textContent = day.convMs
    ? formatDuration(day.convMs) + ' total'
    : 'None today';

  if (day.topTask) {
    document.getElementById('kpiTop').textContent = day.topTask[0];
    document.getElementById('kpiTopSub').textContent = formatDuration(day.topTask[1]);
  } else {
    document.getElementById('kpiTop').textContent = '—';
    document.getElementById('kpiTopSub').textContent = 'No labelled tasks';
  }

  renderTimeline(day);
}

function renderTimeline(day) {
  // Determine hour range from the day's sessions, padded
  let minH = 24, maxH = 0;
  day.sessions.forEach(s => {
    const sh = new Date(s.startTime).getHours() + new Date(s.startTime).getMinutes()/60;
    const eh = new Date(s.endTime).getHours() + new Date(s.endTime).getMinutes()/60;
    minH = Math.min(minH, sh);
    maxH = Math.max(maxH, eh);
  });
  if (day.sessions.length === 0) { minH = 9; maxH = 18; }
  // Snap to round hours, ensure a sensible window
  const startHour = Math.max(0, Math.floor(Math.min(minH, 9)) - 1);
  const endHour = Math.min(24, Math.ceil(Math.max(maxH, 18)) + 1);
  const range = endHour - startHour;

  // Rebuild stage skeleton (preserve grid container)
  document.getElementById('timelineStage').innerHTML = `
    <div class="tl-grid" id="tlGrid"></div>
    <div class="tl-row" data-type="conversation">
      <div class="tl-row-label">conversation</div>
      <div class="tl-row-track" id="convTrack"></div>
    </div>
    <div class="tl-row" data-type="work">
      <div class="tl-row-label">work</div>
      <div class="tl-row-track" id="workTrack"></div>
    </div>
  `;

  // Grid lines (positioned over the row tracks via the absolute layer)
  const grid = document.getElementById('tlGrid');
  grid.style.left = '92px';
  grid.style.right = '0';
  for (let h = startHour; h <= endHour; h++) {
    const x = ((h - startHour) / range) * 100;
    const line = document.createElement('div');
    line.className = 'tl-grid-line';
    line.style.left = x + '%';
    grid.appendChild(line);
  }

  // X-axis labels
  const axis = document.getElementById('tlAxis');
  axis.innerHTML = '';
  const tickStep = range > 12 ? 3 : 2;
  for (let h = startHour; h <= endHour; h += tickStep) {
    const x = ((h - startHour) / range) * 100;
    const tick = document.createElement('div');
    tick.className = 'tl-axis-tick';
    tick.style.left = `calc(${x}% )`;
    tick.textContent = String(h).padStart(2, '0');
    axis.appendChild(tick);
  }

  // Place items
  const convTrack = document.getElementById('convTrack');
  const workTrack = document.getElementById('workTrack');
  placeItems(day.convSessions, convTrack, startHour, range, 'conversation');
  placeItems(day.workSessions, workTrack, startHour, range, 'work');

  if (!day.sessions.length) {
    document.getElementById('timelineStage').innerHTML = '<div class="tl-empty">No sessions on this day.</div>';
  }
}

function placeItems(sessions, track, startHour, range, type) {
  const ITEM_W = 44;
  const ROW_H = 52;
  const placed = []; // { xPct, y }

  sessions.forEach(s => {
    const start = new Date(s.startTime);
    const hour = start.getHours() + start.getMinutes() / 60;
    const xPct = Math.max(0, Math.min(100, ((hour - startHour) / range) * 100));

    // Approximate collision in % space: assume track ~ 800px, ITEM_W = 44 → 5.5% width
    const widthPct = 6;
    let row = 0;
    while (placed.some(p => p.row === row && Math.abs(p.xPct - xPct) < widthPct)) row++;
    placed.push({ xPct, row });

    const el = document.createElement('div');
    el.className = `tl-item tl-item--${type}`;
    el.style.left = xPct + '%';
    el.style.top = (row * ROW_H) + 'px';

    const initial = (s.label || '').replace(/\s+/g, '').slice(0, 1).toUpperCase();
    const display = initial || (type === 'conversation' ? '·' : '·');

    el.innerHTML = `
      <div class="tl-item-bg"></div>
      <span class="tl-item-text">${display}</span>
    `;
    el.title = `${s.label || (type === 'conversation' ? 'Conversation' : 'Work')} · ${shortTime(s.startTime)} · ${formatDuration(s.duration)}`;
    el.addEventListener('click', () => openSession(s.id));
    track.appendChild(el);
  });

  // Adjust track height if items stacked beyond default
  const maxRow = placed.reduce((a, p) => Math.max(a, p.row), 0);
  if (maxRow > 1) {
    track.style.height = ((maxRow + 1) * ROW_H + 12) + 'px';
  }
}

function shortTime(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

// ════════════════════════════════════════════
//  SESSION MODAL
// ════════════════════════════════════════════
function openSession(id) {
  const session = Storage.getSessions().find(s => s.id === id);
  if (!session) return;

  const label = session.label || (session.type === 'conversation' ? 'Conversation' : 'Work Session');
  const time = new Date(session.startTime).toLocaleString('ko-KR');
  const typeLabel = session.type === 'conversation' ? 'Conversation' : 'Work';
  document.getElementById('modalTitle').textContent = label;

  let body = `
    <div class="detail-meta">
      <span class="detail-pill detail-pill--${session.type}">${typeLabel}</span>
      <span>${time}</span>
      <span class="detail-dot">·</span>
      <span>${formatDuration(session.duration)}</span>
    </div>`;

  if (session.type === 'conversation' && session.analysis) {
    const a = session.analysis;
    const speakerColors = ['#2563eb','#7c3aed','#059669','#d97706'];

    body += `<div class="detail-section">
      <div class="detail-section-title">Summary</div>
      <p class="detail-summary">${escHtml(a.summary || '')}</p>
    </div>`;

    const speakerHTML = Object.entries(a.speakerRatios || {}).map(([n, p], i) => `
      <div class="speaker-row">
        <span class="speaker-name">${escHtml(n)}</span>
        <div class="speaker-bar-wrap"><div class="speaker-bar-fill" style="width:${p}%;background:${speakerColors[i % speakerColors.length]}"></div></div>
        <span class="speaker-pct">${p}%</span>
      </div>`).join('');
    if (speakerHTML) {
      body += `<div class="detail-section">
        <div class="detail-section-title">Speaker Ratio</div>
        <div class="speaker-bars">${speakerHTML}</div>
      </div>`;
    }

    if (a.logic && (a.logic.pros?.length || a.logic.cons?.length)) {
      const prosHTML = (a.logic.pros || []).map(p => `<li>${escHtml(p)}</li>`).join('');
      const consHTML = (a.logic.cons || []).map(c => `<li>${escHtml(c)}</li>`).join('');
      body += `<div class="detail-section">
        <div class="detail-section-title">Logic Flow</div>
        <div class="logic-grid">
          <div class="logic-col logic-col--pros">
            <div class="logic-head">Strengths</div>
            <ul class="logic-list">${prosHTML}</ul>
          </div>
          <div class="logic-col logic-col--cons">
            <div class="logic-head">Improvements</div>
            <ul class="logic-list">${consHTML}</ul>
          </div>
        </div>
      </div>`;
    }

    if ((a.keywords || []).length) {
      const kwHTML = a.keywords.map(k => `<span class="keyword-tag">${escHtml(k)}</span>`).join('');
      body += `<div class="detail-section">
        <div class="detail-section-title">Keywords</div>
        <div class="keyword-tags">${kwHTML}</div>
      </div>`;
    }

    if ((a.actionItems || []).length) {
      const aiHTML = a.actionItems.map(i => `<div class="action-item">${escHtml(i)}</div>`).join('');
      body += `<div class="detail-section">
        <div class="detail-section-title">Action Items</div>
        <div class="action-items">${aiHTML}</div>
      </div>`;
    }
  }

  if (session.type === 'conversation' && session.transcript?.length) {
    let txHTML = '';
    session.transcript.forEach(t => {
      txHTML += `<div class="transcript-entry">
        <span class="transcript-speaker">${escHtml(t.speaker)}</span>
        <span class="transcript-line">${escHtml(t.text)}</span>
      </div>`;
    });
    body += `<div class="detail-section">
      <div class="detail-section-title">Full Transcript</div>
      <div class="transcript-full">${txHTML}</div>
    </div>`;
  } else if (session.type === 'work') {
    body += `<div class="detail-section">
      <div class="detail-section-title">Notes</div>
      <p class="detail-summary">Work session — focused on <strong>${escHtml(label)}</strong>. No transcript captured for work mode.</p>
    </div>`;
  }

  body += `<div class="detail-actions">
    <button class="detail-danger" onclick="deleteSession('${id}')">Delete session</button>
  </div>`;

  document.getElementById('modalBody').innerHTML = body;
  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}

function deleteSession(id) {
  Storage.deleteSession(id);
  closeModal();
  if (currentView === 'day') renderDay(currentDayKey);
  else renderCarousel();
}

// ════════════════════════════════════════════
//  WIDGET LAUNCHER
// ════════════════════════════════════════════
function openWidget() {
  const w = 320, h = 220;
  const left = screen.width - w - 20;
  const top = 60;
  window.open('widget.html', 'FlowLogWidget',
    `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=no,toolbar=no,menubar=no,location=no,status=no`
  );
}

// ════════════════════════════════════════════
//  SAMPLE DATA (8 days, varied content)
// ════════════════════════════════════════════
function loadSampleData() {
  if (!confirm('Load sample data? This will add 8 days of example sessions.')) return;

  const now = new Date();
  const today9 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0).getTime();

  // [dayOffset, sessions[]] — sessions = {type, label, startMin (mins from 09:00 of that day), durMin, transcript?}
  const seed = [
    [0, [
      ['work', 'UX 기획 문서 작성', 0, 90],
      ['conversation', '클라이언트 킥오프', 90, 60, fullTranscript()],
      ['work', '경쟁사 리서치', 240, 75],
      ['work', '프레젠테이션 준비', 420, 45],
    ]],
    [1, [
      ['work', '와이어프레임 디자인', 60, 120],
      ['conversation', '팀 스탠드업', 300, 30],
      ['work', '디자인 시스템 정비', 360, 90],
    ]],
    [2, [
      ['conversation', '사용자 인터뷰 #1', 60, 60],
      ['conversation', '사용자 인터뷰 #2', 240, 60],
      ['conversation', '사용자 인터뷰 #3', 360, 60],
      ['work', '인터뷰 노트 정리', 480, 60],
    ]],
    [3, [
      ['work', '시장 분석 보고서', 30, 150],
      ['conversation', 'PM 1:1', 270, 30],
    ]],
    [4, [
      ['work', '리서치 플랜 작성', 0, 75],
      ['work', '데이터 정리', 120, 105],
      ['conversation', '디자이너 리뷰', 360, 45],
    ]],
    [5, []], // empty day skipped naturally
    [6, [
      ['work', '경쟁사 분석', 60, 90],
      ['conversation', 'B2B 세일즈 콜', 210, 50],
      ['work', '제안서 초안', 330, 120],
    ]],
    [7, [
      ['conversation', 'FGI 그룹 1', 30, 90],
      ['conversation', 'FGI 그룹 2', 180, 90],
      ['work', 'FGI 결과 정리', 330, 120],
    ]],
  ];

  const dayMs = 86400000;

  seed.forEach(([offset, sessions]) => {
    sessions.forEach(([type, label, startMin, durMin, transcript]) => {
      const start = today9 - offset * dayMs + startMin * 60000;
      const duration = durMin * 60000;
      const tx = transcript || [];
      const analysis = type === 'conversation' && tx.length ? Analysis.analyze(tx, label) : null;
      Storage.addSession({
        id: genId(),
        type, label,
        startTime: start,
        endTime: start + duration,
        duration,
        transcript: tx,
        analysis,
      });
    });
  });

  if (currentView === 'day') renderDay(currentDayKey);
  else renderCarousel();
}

function fullTranscript() {
  const base = Date.now() - 60 * 60000;
  return [
    { speaker: 'You', text: '안녕하세요, 오늘 미팅 참석해 주셔서 감사합니다. 먼저 프로젝트 방향성에 대해 간단히 정리하고 시작하겠습니다.', timestamp: base },
    { speaker: 'Other', text: '네, 저도 기대가 됩니다. 어떤 방식으로 진행할 계획인가요?', timestamp: base + 50000 },
    { speaker: 'You', text: '먼저 사용자 리서치를 진행하고, 그다음으로 FGI 인터뷰를 통해 핵심 니즈를 도출할 예정입니다. 따라서 일정은 약 3주를 잡았습니다.', timestamp: base + 110000 },
    { speaker: 'Other', text: '좋습니다. 다음 달까지 보고서 받아볼 수 있을까요?', timestamp: base + 180000 },
    { speaker: 'You', text: '네, 다음 주 중으로 인터뷰 일정 확정하고, 결론적으로 한 달 안에 보고서를 전달드릴 수 있습니다.', timestamp: base + 240000 },
    { speaker: 'Other', text: '감사합니다. 인터뷰 대상자는 몇 명 정도 예상하시나요?', timestamp: base + 320000 },
    { speaker: 'You', text: '특히 IDI 5명, FGI 그룹 2개로 총 15명 내외를 계획하고 있습니다. 결과를 정리해서 공유드리겠습니다.', timestamp: base + 400000 },
  ];
}

// ════════════════════════════════════════════
//  Util
// ════════════════════════════════════════════
function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}
