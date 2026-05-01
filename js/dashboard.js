'use strict';

let currentSection = 'today';
let barChartType = 'work';
let channel = null;

// ─── Init ─────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setDateLabel();
  refreshDashboard();
  setupNav();
  setupBarToggle();
  channel = Storage.listen(msg => {
    if (['SESSION_ADDED','SESSION_DELETED','SESSIONS_CLEARED'].includes(msg.type)) {
      refreshDashboard();
      document.getElementById('liveIndicator').style.display = 'flex';
      setTimeout(() => { document.getElementById('liveIndicator').style.display = 'none'; }, 3000);
    }
    if (msg.type === 'WIDGET_ONLINE') {
      setWidgetStatus(true);
    }
    if (msg.type === 'WIDGET_OFFLINE') {
      setWidgetStatus(false);
    }
  });
});

function setDateLabel() {
  const now = new Date();
  const opts = { weekday:'long', year:'numeric', month:'long', day:'numeric' };
  document.getElementById('pageDate').textContent = now.toLocaleDateString('ko-KR', opts);
}

function setWidgetStatus(online) {
  const dot = document.querySelector('.status-dot');
  const txt = document.querySelector('.status-text');
  dot.classList.toggle('online', online);
  txt.textContent = online ? 'Widget online' : 'Widget offline';
}

// ─── Navigation ───────────────────────────────
function setupNav() {
  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      el.classList.add('active');
      currentSection = el.dataset.section;
      updateTitle(currentSection);
      refreshDashboard();
    });
  });
}

function updateTitle(section) {
  const titles = { today: 'Today', week: 'This Week', reports: 'Reports', archive: 'Archive' };
  document.getElementById('pageTitle').textContent = titles[section] || section;
}

// ─── Refresh ──────────────────────────────────
function refreshDashboard() {
  const dateStr = new Date().toDateString();
  const stats = Storage.getStats(dateStr);
  renderStats(stats);
  renderDonut(stats);
  renderBarChart();
  renderSessions(stats.daySessions);
  renderReport();
}

// ─── Stats Cards ──────────────────────────────
function renderStats(stats) {
  document.getElementById('statTotalTime').textContent = formatHM(stats.totalMs);
  document.getElementById('statTotalSub').textContent =
    stats.daySessions.length ? `${stats.daySessions.length} session${stats.daySessions.length !== 1 ? 's' : ''}` : 'No sessions recorded';

  document.getElementById('statWorkSessions').textContent = stats.workSessions.length;
  document.getElementById('statWorkSub').textContent =
    stats.workMs ? formatDuration(stats.workMs) + ' total' : 'None today';

  document.getElementById('statConvSessions').textContent = stats.convSessions.length;
  document.getElementById('statConvSub').textContent =
    stats.convMs ? formatDuration(stats.convMs) + ' total' : 'None today';

  if (stats.topTask) {
    document.getElementById('statTopTask').textContent = stats.topTask[0];
    document.getElementById('statTopSub').textContent = formatDuration(stats.topTask[1]);
  } else {
    document.getElementById('statTopTask').textContent = '—';
    document.getElementById('statTopSub').textContent = 'No tasks logged';
  }
}

// ─── Donut Chart ──────────────────────────────
function renderDonut(stats) {
  const canvas = document.getElementById('donutChart');
  const sessions = Storage.getSessions().filter(s => new Date(s.startTime).toDateString() === new Date().toDateString());

  // Group by label
  const groups = {};
  sessions.forEach(s => {
    const key = s.type === 'conversation' ? '💬 Conversations' : (s.label || 'Untitled Work');
    groups[key] = (groups[key] || 0) + s.duration;
  });

  const palette = ['#2563eb','#7c3aed','#059669','#d97706','#0891b2','#9333ea','#dc2626'];
  const segments = Object.entries(groups).map(([name, value], i) => ({ name, value, color: palette[i % palette.length] }));

  Charts.drawDonut(canvas, segments);

  const totalH = (stats.totalMs / 3600000).toFixed(1);
  document.getElementById('donutTotal').textContent = totalH + 'h';

  const legend = document.getElementById('donutLegend');
  legend.innerHTML = segments.length ? segments.map((s, i) => `
    <div class="legend-item">
      <div class="legend-dot" style="background:${s.color}"></div>
      <span class="legend-name">${s.name}</span>
      <span class="legend-val">${formatDuration(s.value)}</span>
    </div>
  `).join('') : '<div style="font-size:12px;color:#9ca3af">No data yet</div>';
}

// ─── Bar Chart ────────────────────────────────
function setupBarToggle() {
  document.querySelectorAll('.chart-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chart-toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      barChartType = btn.dataset.type;
      renderBarChart();
    });
  });
}

function renderBarChart() {
  const canvas = document.getElementById('barChart');
  const days = Storage.getWeeklyStats();
  requestAnimationFrame(() => {
    Charts.drawBar(canvas, days, barChartType);
  });
}

// ─── Sessions List ────────────────────────────
function renderSessions(sessions) {
  const list = document.getElementById('sessionsList');
  if (!sessions.length) {
    list.innerHTML = `<div class="empty-state">
      <div class="empty-icon">◌</div>
      <p>No sessions yet. Launch the widget to start tracking.</p>
    </div>`;
    return;
  }

  list.innerHTML = sessions.map(s => {
    const d = new Date(s.startTime);
    const dateStr = `${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}/${d.getFullYear()}`;
    const label = s.label || (s.type === 'conversation' ? 'Conversation' : 'Untitled Work');
    const icon = s.type === 'conversation' ? '💬' : '⏱';
    const typeLabel = s.type === 'conversation' ? 'Conversation' : 'Work';
    return `<div class="session-item">
      <div class="session-thumb ${s.type}">${icon}</div>
      <div class="session-info">
        <div class="session-name">${escHtml(label)}</div>
        <div class="session-meta">${dateStr} · ${formatDuration(s.duration)}</div>
      </div>
      <div class="session-right">
        <div class="session-dots"><span></span><span></span><span></span></div>
        <button class="session-arrow-btn" onclick="openSession('${s.id}')" title="View details">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M3 11L11 3M11 3H6M11 3v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>
    </div>`;
  }).join('');
}

// ─── Report Card ──────────────────────────────
function renderReport() {
  const conv = Storage.getLatestConversation();
  const badge = document.getElementById('reportBadge');
  const content = document.getElementById('reportContent');

  if (!conv || !conv.analysis) {
    badge.style.display = 'none';
    content.innerHTML = `<div class="empty-state">
      <div class="empty-icon">◌</div>
      <p>No conversation recorded yet. Switch widget to Conversation mode to begin.</p>
    </div>`;
    return;
  }

  badge.style.display = 'inline-block';
  const a = conv.analysis;
  const label = conv.label || 'Conversation';
  const time = new Date(conv.startTime).toLocaleString('ko-KR', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });

  const speakerColors = ['#2563eb','#7c3aed','#059669','#d97706'];
  const speakerRatioHTML = Object.entries(a.speakerRatios || {}).map(([name, pct], i) => `
    <div class="speaker-row">
      <span class="speaker-name">${escHtml(name)}</span>
      <div class="speaker-bar-wrap">
        <div class="speaker-bar-fill" style="width:${pct}%;background:${speakerColors[i % speakerColors.length]}"></div>
      </div>
      <span class="speaker-pct">${pct}%</span>
    </div>
  `).join('');

  const keywordsHTML = (a.keywords || []).map(k => `<span class="keyword-tag">${escHtml(k)}</span>`).join('');

  const actionsHTML = (a.actionItems || []).length
    ? (a.actionItems).map(item => `<div class="action-item">${escHtml(item)}</div>`).join('')
    : '<div style="font-size:12px;color:#9ca3af">No action items detected</div>';

  content.innerHTML = `
    <div style="font-size:11.5px;color:#9ca3af;margin-bottom:14px">${escHtml(label)} · ${time}</div>
    <div class="report-section">
      <div class="report-section-title">Summary</div>
      <div class="report-summary">${escHtml(a.summary || '')}</div>
    </div>
    ${speakerRatioHTML ? `<div class="report-section">
      <div class="report-section-title">Speaker Ratio</div>
      <div class="speaker-bars">${speakerRatioHTML}</div>
    </div>` : ''}
    ${keywordsHTML ? `<div class="report-section">
      <div class="report-section-title">Keywords</div>
      <div class="keyword-tags">${keywordsHTML}</div>
    </div>` : ''}
    <div class="report-section">
      <div class="report-section-title">Action Items</div>
      <div class="action-items">${actionsHTML}</div>
    </div>
  `;
}

// ─── Session Modal ────────────────────────────
function openSession(id) {
  const session = Storage.getSessions().find(s => s.id === id);
  if (!session) return;

  const label = session.label || (session.type === 'conversation' ? 'Conversation' : 'Work Session');
  const time = new Date(session.startTime).toLocaleString('ko-KR');
  document.getElementById('modalTitle').textContent = label;

  let body = `<div style="font-size:12px;color:#9ca3af;margin-bottom:16px">${time} · ${formatDuration(session.duration)}</div>`;

  if (session.type === 'conversation' && session.transcript?.length) {
    body += `<div class="transcript-full">`;
    session.transcript.forEach(t => {
      body += `<div class="transcript-entry">
        <span class="transcript-speaker">${escHtml(t.speaker)}</span>
        <span class="transcript-line">${escHtml(t.text)}</span>
      </div>`;
    });
    body += `</div>`;
  } else if (session.type === 'work') {
    body += `<div style="font-size:13px;color:#6b7280">Work session — no transcript available.</div>`;
  } else {
    body += `<div style="font-size:13px;color:#6b7280">No transcript captured.</div>`;
  }

  body += `<div style="margin-top:20px;padding-top:16px;border-top:1px solid #f0eeeb;display:flex;gap:8px;justify-content:flex-end">
    <button onclick="deleteSession('${id}')" style="background:none;border:1px solid #fecaca;color:#dc2626;border-radius:7px;padding:7px 14px;font-size:12px;cursor:pointer;font-family:inherit">Delete</button>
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
  refreshDashboard();
}

function clearTodaySessions() {
  if (!confirm('Clear all sessions from today?')) return;
  Storage.clearToday();
  refreshDashboard();
}

// ─── Widget Launcher ──────────────────────────
function openWidget() {
  const w = 320, h = 220;
  const left = screen.width - w - 20;
  const top = 60;
  window.open('widget.html', 'FlowLogWidget',
    `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=no,toolbar=no,menubar=no,location=no,status=no`
  );
}

// ─── Sample Data ──────────────────────────────
function loadSampleData() {
  if (!confirm('Load sample data? This will add example sessions to today.')) return;

  const now = Date.now();
  const day = 86400000;

  const samples = [
    { type:'work', label:'UX 기획 문서 작성', duration: 5400000, offset: 7200000 },
    { type:'work', label:'경쟁사 리서치', duration: 2700000, offset: 3600000 },
    { type:'conversation', label:'클라이언트 킥오프 미팅', duration: 3600000, offset: 1800000,
      transcript: [
        { speaker:'You', text:'안녕하세요, 오늘 미팅 참석해 주셔서 감사합니다. 프로젝트 방향성에 대해 이야기해 보겠습니다.', timestamp: now - 1800000 },
        { speaker:'Other', text:'네, 저도 기대가 됩니다. 어떤 방식으로 진행할 계획인가요?', timestamp: now - 1750000 },
        { speaker:'You', text:'먼저 사용자 리서치를 진행하고, FGI 인터뷰를 통해 핵심 니즈를 도출할 예정입니다.', timestamp: now - 1700000 },
        { speaker:'Other', text:'좋습니다. 일정은 어떻게 되나요? 다음 달까지 완료 가능할까요?', timestamp: now - 1650000 },
        { speaker:'You', text:'네, 3주 안에 리서치를 마무리하고 보고서를 전달드릴 수 있습니다. 다음 주 중으로 인터뷰 일정을 확인하겠습니다.', timestamp: now - 1600000 },
        { speaker:'Other', text:'감사합니다. 인터뷰 대상자는 몇 명 정도 예상하시나요?', timestamp: now - 1550000 },
        { speaker:'You', text:'IDI 5명, FGI 그룹 2개로 총 15명 내외를 계획하고 있습니다. 결과를 정리해서 공유드리겠습니다.', timestamp: now - 1500000 },
      ]
    },
    { type:'work', label:'프레젠테이션 준비', duration: 1800000, offset: 600000 },
  ];

  samples.forEach((s, i) => {
    const start = now - s.offset - (i * 300000);
    const analysis = s.transcript ? Analysis.analyze(s.transcript, s.label) : null;
    Storage.addSession({
      id: genId(),
      type: s.type,
      label: s.label,
      startTime: start,
      endTime: start + s.duration,
      duration: s.duration,
      transcript: s.transcript || [],
      analysis,
    });
  });

  refreshDashboard();
}

// ─── Util ─────────────────────────────────────
function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
