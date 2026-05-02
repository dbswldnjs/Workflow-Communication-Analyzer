'use strict';

let timerInterval = null;
let elapsed = 0;
let startTimestamp = null;
let isRunning = false;
let isPaused = false;
let currentMode = 'work';
let sttReady = false;
let currentTranscript = [];

const pill = document.getElementById('pill');
const controls = document.getElementById('controls');
const timerDisplay = document.getElementById('timerDisplay');
const timerLarge = document.getElementById('timerLarge');
const modeDot = document.getElementById('modeDot');
const modeLabel = document.getElementById('modeLabel');
const startBtn = document.getElementById('startBtn');
const startLabel = document.getElementById('startLabel');
const startIcon = document.getElementById('startIcon');
const stopBtn = document.getElementById('stopBtn');
const taskInput = document.getElementById('taskInput');
const sttStatus = document.getElementById('sttStatus');
const sttStatusText = document.getElementById('sttStatusText');
const transcriptPreview = document.getElementById('transcriptPreview');
const transcriptText = document.getElementById('transcriptText');

// ─── Hover expand ─────────────────────────────
let hoverTimeout;
document.querySelector('.widget').addEventListener('mouseenter', () => {
  clearTimeout(hoverTimeout);
  controls.classList.add('visible');
  document.body.style.minHeight = 'unset';
});
document.querySelector('.widget').addEventListener('mouseleave', () => {
  if (!isRunning) {
    hoverTimeout = setTimeout(() => controls.classList.remove('visible'), 400);
  }
});

// ─── Mode ─────────────────────────────────────
function setMode(mode) {
  if (isRunning) return;
  currentMode = mode;

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  if (mode === 'work') {
    modeDot.className = 'mode-dot';
    modeLabel.textContent = 'Work';
    taskInput.placeholder = 'What are you working on?';
    startBtn.classList.remove('conv-mode');
    sttStatus.style.display = 'none';
    transcriptPreview.style.display = 'none';
  } else {
    modeDot.className = 'mode-dot conv';
    modeLabel.textContent = 'Convo';
    taskInput.placeholder = 'Meeting / interview label…';
    startBtn.classList.add('conv-mode');
  }
}

// ─── Timer ────────────────────────────────────
function toggleTimer() {
  if (!isRunning && !isPaused) {
    startTimer();
  } else if (isRunning) {
    pauseTimer();
  } else if (isPaused) {
    resumeTimer();
  }
}

function startTimer() {
  elapsed = 0;
  startTimestamp = Date.now();
  isRunning = true;
  isPaused = false;
  currentTranscript = [];

  document.querySelector('.widget').classList.add('is-running');
  modeDot.classList.add('running');
  startLabel.textContent = 'Pause';
  startIcon.innerHTML = `<rect x="2" y="2" width="2.5" height="6" rx="0.5" fill="currentColor"/><rect x="5.5" y="2" width="2.5" height="6" rx="0.5" fill="currentColor"/>`;
  stopBtn.disabled = false;

  if (currentMode === 'conversation') {
    startSTT();
  }

  timerInterval = setInterval(tick, 500);
  Storage.broadcast({ type: 'WIDGET_ONLINE' });
  controls.classList.add('visible');
}

function pauseTimer() {
  isRunning = false;
  isPaused = true;
  clearInterval(timerInterval);
  modeDot.classList.remove('running');
  startLabel.textContent = 'Resume';
  startIcon.innerHTML = `<polygon points="3,2 8,5 3,8" fill="currentColor"/>`;
  if (currentMode === 'conversation') {
    sttStatusText.textContent = 'Paused';
  }
}

function resumeTimer() {
  startTimestamp = Date.now() - elapsed;
  isRunning = true;
  isPaused = false;
  modeDot.classList.add('running');
  startLabel.textContent = 'Pause';
  startIcon.innerHTML = `<rect x="2" y="2" width="2.5" height="6" rx="0.5" fill="currentColor"/><rect x="5.5" y="2" width="2.5" height="6" rx="0.5" fill="currentColor"/>`;
  if (currentMode === 'conversation') {
    sttStatusText.textContent = 'Listening…';
  }
  timerInterval = setInterval(tick, 500);
}

function stopTimer() {
  if (!isRunning && !isPaused) return;
  clearInterval(timerInterval);
  const duration = isRunning ? Date.now() - startTimestamp : elapsed;

  isRunning = false;
  isPaused = false;
  document.querySelector('.widget').classList.remove('is-running');
  modeDot.classList.remove('running');
  startLabel.textContent = 'Start';
  startIcon.innerHTML = `<polygon points="3,2 8,5 3,8" fill="currentColor"/>`;
  stopBtn.disabled = true;

  let transcript = [];
  let analysis = null;

  if (currentMode === 'conversation') {
    transcript = STT.stop();
    sttStatus.style.display = 'none';
    transcriptPreview.style.display = 'none';
    analysis = Analysis.analyze(transcript, taskInput.value.trim());
  }

  const session = {
    id: genId(),
    type: currentMode,
    label: taskInput.value.trim() || (currentMode === 'conversation' ? 'Conversation' : 'Work Session'),
    startTime: Date.now() - duration,
    endTime: Date.now(),
    duration: Math.max(duration, 1000),
    transcript,
    analysis,
  };

  Storage.addSession(session);

  elapsed = 0;
  updateTimerDisplay(0);
  taskInput.value = '';
  controls.classList.remove('visible');
}

function tick() {
  elapsed = Date.now() - startTimestamp;
  updateTimerDisplay(elapsed);
}

function updateTimerDisplay(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const hms = h > 0
    ? `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`
    : `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  const short = h > 0
    ? `${h}h${String(m).padStart(2,'0')}m`
    : `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;

  timerDisplay.textContent = short;
  timerLarge.textContent = hms;
}

// ─── STT ──────────────────────────────────────
function startSTT() {
  if (!STT.isSupported()) {
    sttStatus.style.display = 'flex';
    sttStatusText.textContent = 'STT not supported in this browser';
    return;
  }

  STT.onTranscript = (full, last, isInterim) => {
    if (!isInterim && last) {
      const lines = full.slice(-3).map(t => `[${t.speaker}] ${t.text}`).join('\n');
      transcriptText.textContent = lines || 'Waiting for speech…';
    }
    currentTranscript = full;
  };

  STT.onError = err => {
    sttStatusText.textContent = `Error: ${err}`;
  };

  const ok = STT.start();
  if (ok) {
    sttStatus.style.display = 'flex';
    sttStatusText.textContent = 'Listening…';
    transcriptPreview.style.display = 'block';
  } else {
    sttStatusText.textContent = 'Mic permission denied';
    sttStatus.style.display = 'flex';
  }
}

// ─── Keyboard shortcut ───────────────────────
document.addEventListener('keydown', e => {
  if (e.target === taskInput) return;
  if (e.code === 'Space') { e.preventDefault(); toggleTimer(); }
  if (e.code === 'Escape' && (isRunning || isPaused)) stopTimer();
});

// ─── Notify dashboard on close ───────────────
window.addEventListener('beforeunload', () => {
  if (isRunning || isPaused) stopTimer();
  Storage.broadcast({ type: 'WIDGET_OFFLINE' });
});

// ─── Init ────────────────────────────────────
setMode('work');
Storage.broadcast({ type: 'WIDGET_ONLINE' });
