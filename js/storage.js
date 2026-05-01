'use strict';

const SESSIONS_KEY = 'flowlog_sessions';
const CHANNEL_NAME = 'flowlog_channel';

const Storage = {
  getSessions() {
    try {
      return JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]');
    } catch { return []; }
  },

  saveSessions(sessions) {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  },

  addSession(session) {
    const sessions = this.getSessions();
    sessions.unshift(session);
    this.saveSessions(sessions);
    this.broadcast({ type: 'SESSION_ADDED', session });
    return session;
  },

  deleteSession(id) {
    const sessions = this.getSessions().filter(s => s.id !== id);
    this.saveSessions(sessions);
    this.broadcast({ type: 'SESSION_DELETED', id });
  },

  clearToday() {
    const today = new Date().toDateString();
    const sessions = this.getSessions().filter(s => new Date(s.startTime).toDateString() !== today);
    this.saveSessions(sessions);
    this.broadcast({ type: 'SESSIONS_CLEARED' });
  },

  getStats(dateStr) {
    const sessions = this.getSessions();
    const daySessions = sessions.filter(s => new Date(s.startTime).toDateString() === dateStr);
    const workSessions = daySessions.filter(s => s.type === 'work');
    const convSessions = daySessions.filter(s => s.type === 'conversation');

    const totalMs = daySessions.reduce((a, s) => a + s.duration, 0);
    const workMs = workSessions.reduce((a, s) => a + s.duration, 0);
    const convMs = convSessions.reduce((a, s) => a + s.duration, 0);

    const labelGroups = {};
    workSessions.forEach(s => {
      const lbl = s.label || 'Untitled';
      labelGroups[lbl] = (labelGroups[lbl] || 0) + s.duration;
    });
    const topTask = Object.entries(labelGroups).sort((a, b) => b[1] - a[1])[0];

    return { totalMs, workMs, convMs, workSessions, convSessions, daySessions, topTask };
  },

  getWeeklyStats() {
    const sessions = this.getSessions();
    const result = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toDateString();
      const day = sessions.filter(s => new Date(s.startTime).toDateString() === dateStr);
      result.push({
        date: d,
        label: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()],
        workMs: day.filter(s => s.type === 'work').reduce((a, s) => a + s.duration, 0),
        convMs: day.filter(s => s.type === 'conversation').reduce((a, s) => a + s.duration, 0),
      });
    }
    return result;
  },

  getLatestConversation() {
    return this.getSessions().find(s => s.type === 'conversation');
  },

  broadcast(msg) {
    try {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(msg);
      ch.close();
    } catch {}
  },

  listen(callback) {
    try {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = e => callback(e.data);
      return ch;
    } catch { return null; }
  }
};

function formatDuration(ms) {
  if (ms < 1000) return '0s';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

function formatHM(ms) {
  const m = Math.floor(ms / 60000);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${String(m % 60).padStart(2,'0')}m`;
  return `0h ${String(m).padStart(2,'0')}m`;
}

function formatTime(ms) {
  const totalS = Math.floor(ms / 1000);
  const h = Math.floor(totalS / 3600);
  const m = Math.floor((totalS % 3600) / 60);
  const s = totalS % 60;
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2,6);
}
