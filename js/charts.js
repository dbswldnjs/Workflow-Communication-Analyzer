'use strict';

const Charts = {
  COLORS: ['#2563eb','#7c3aed','#059669','#d97706','#dc2626','#0891b2','#9333ea'],

  drawDonut(canvas, segments, opts = {}) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const size = opts.size || 160;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2, cy = size / 2;
    const r = size * 0.42;
    const inner = r * 0.62;
    const total = segments.reduce((a, s) => a + s.value, 0);

    if (total === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx, cy, inner, 0, Math.PI * 2, true);
      ctx.fillStyle = '#f0eeeb';
      ctx.fill();
      return;
    }

    let angle = -Math.PI / 2;
    segments.forEach((seg, i) => {
      const sweep = (seg.value / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, angle, angle + sweep);
      ctx.closePath();
      ctx.fillStyle = seg.color || this.COLORS[i % this.COLORS.length];
      ctx.fill();
      angle += sweep;
    });

    ctx.beginPath();
    ctx.arc(cx, cy, inner, 0, Math.PI * 2);
    ctx.fillStyle = opts.bg || '#ffffff';
    ctx.fill();

    // Gap lines
    angle = -Math.PI / 2;
    segments.forEach(seg => {
      const sweep = (seg.value / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + inner * Math.cos(angle), cy + inner * Math.sin(angle));
      ctx.lineTo(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
      ctx.strokeStyle = opts.bg || '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      angle += sweep;
    });
  },

  drawBar(canvas, days, type = 'work', opts = {}) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.offsetWidth || 400;
    const H = 160;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const padL = 40, padR = 12, padT = 8, padB = 28;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const maxMs = Math.max(...days.map(d => type === 'work' ? d.workMs : d.convMs), 3600000);
    const rounded = Math.ceil(maxMs / 3600000) * 3600000;

    // Grid lines
    ctx.strokeStyle = '#f0eeeb';
    ctx.lineWidth = 1;
    [0, 0.25, 0.5, 0.75, 1].forEach(t => {
      const y = padT + innerH * (1 - t);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
    });

    // Y labels
    ctx.fillStyle = '#9ca3af';
    ctx.font = `${10 * dpr / dpr}px -apple-system, system-ui, sans-serif`;
    ctx.textAlign = 'right';
    [0, 0.5, 1].forEach(t => {
      const h = (rounded * t) / 3600000;
      const y = padT + innerH * (1 - t) + 4;
      ctx.fillText(h === 0 ? '0h' : `${h}h`, padL - 5, y);
    });

    const barW = Math.min(innerW / days.length * 0.5, 28);
    const gap = innerW / days.length;
    const color = type === 'work' ? '#2563eb' : '#7c3aed';
    const colorLight = type === 'work' ? '#dbeafe' : '#ede9fe';
    const today = new Date().toDateString();

    days.forEach((d, i) => {
      const ms = type === 'work' ? d.workMs : d.convMs;
      const ratio = ms / rounded;
      const bh = Math.max(ratio * innerH, ms > 0 ? 3 : 0);
      const x = padL + gap * i + gap / 2 - barW / 2;
      const y = padT + innerH - bh;
      const isToday = d.date.toDateString() === today;

      // Background bar
      ctx.fillStyle = '#f5f4f2';
      ctx.beginPath();
      ctx.roundRect(x, padT, barW, innerH, 4);
      ctx.fill();

      // Value bar
      if (ms > 0) {
        ctx.fillStyle = isToday ? color : colorLight;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, bh, 4);
        ctx.fill();
      }

      // Day label
      ctx.fillStyle = isToday ? '#111' : '#9ca3af';
      ctx.font = isToday
        ? `600 ${10.5 * dpr / dpr}px -apple-system, system-ui, sans-serif`
        : `${10.5 * dpr / dpr}px -apple-system, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(d.label, x + barW / 2, H - padB + 14);
    });
  }
};

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
    this.beginPath();
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.quadraticCurveTo(x + w, y, x + w, y + r);
    this.lineTo(x + w, y + h - r);
    this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    this.lineTo(x + r, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r);
    this.lineTo(x, y + r);
    this.quadraticCurveTo(x, y, x + r, y);
    this.closePath();
  };
}
