'use strict';

const STT = {
  recognition: null,
  isListening: false,
  transcript: [],
  currentSpeaker: 'You',
  speakerToggleThreshold: 4000,
  lastSpeechTime: 0,
  onTranscript: null,
  onError: null,

  isSupported() {
    return 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window;
  },

  init() {
    if (!this.isSupported()) return false;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = new SR();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = 'ko-KR';
    this.recognition.maxAlternatives = 1;

    this.recognition.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          const text = res[0].transcript.trim();
          if (!text) continue;
          const now = Date.now();
          // Simulate speaker diarization: switch speaker after silence gap
          if (this.lastSpeechTime && now - this.lastSpeechTime > this.speakerToggleThreshold) {
            this.currentSpeaker = this.currentSpeaker === 'You' ? 'Other' : 'You';
          }
          this.lastSpeechTime = now;
          this.transcript.push({ speaker: this.currentSpeaker, text, timestamp: now });
          if (this.onTranscript) this.onTranscript(this.transcript, text, false);
        } else {
          interim += res[0].transcript;
        }
      }
      if (interim && this.onTranscript) this.onTranscript(this.transcript, interim, true);
    };

    this.recognition.onerror = e => {
      if (e.error === 'no-speech') return;
      if (this.onError) this.onError(e.error);
    };

    this.recognition.onend = () => {
      if (this.isListening) {
        try { this.recognition.start(); } catch {}
      }
    };

    return true;
  },

  start() {
    if (!this.recognition && !this.init()) return false;
    this.isListening = true;
    this.transcript = [];
    this.lastSpeechTime = 0;
    this.currentSpeaker = 'You';
    try { this.recognition.start(); return true; } catch { return false; }
  },

  stop() {
    this.isListening = false;
    try { this.recognition.stop(); } catch {}
    return this.transcript.slice();
  },

  getTranscript() { return this.transcript.slice(); }
};

// ─── AI Analysis (rule-based, no backend needed) ──────────────────────────
const Analysis = {
  analyze(transcript, label) {
    const text = transcript.map(t => t.text).join(' ');
    const words = text.toLowerCase().split(/\s+/).filter(w => w.length > 1);

    return {
      summary: this.generateSummary(transcript, label),
      keywords: this.extractKeywords(words),
      speakerRatios: this.calcSpeakerRatios(transcript),
      actionItems: this.extractActionItems(transcript),
      wordCount: words.length,
      turnCount: transcript.length,
    };
  },

  generateSummary(transcript, label) {
    if (!transcript.length) return '대화 내용이 없습니다.';
    const speakers = [...new Set(transcript.map(t => t.speaker))];
    const turns = transcript.length;
    const words = transcript.reduce((a, t) => a + t.text.split(' ').length, 0);
    const ctx = label ? `"${label}" 세션` : '세션';
    return `${ctx}에서 ${speakers.join(', ')} 총 ${turns}번의 발화, 약 ${words}단어가 교환되었습니다. ` +
      `주요 발화자는 ${this.getDominantSpeaker(transcript)}이며, ` +
      `전반적으로 ${this.assessTone(transcript)} 흐름을 보였습니다.`;
  },

  getDominantSpeaker(transcript) {
    const counts = {};
    transcript.forEach(t => { counts[t.speaker] = (counts[t.speaker] || 0) + t.text.length; });
    return Object.entries(counts).sort((a,b) => b[1]-a[1])[0]?.[0] || 'Unknown';
  },

  assessTone(transcript) {
    const text = transcript.map(t => t.text).join(' ').toLowerCase();
    const questions = (text.match(/\?|어떻게|왜|무엇|언제|어디/g) || []).length;
    if (questions > transcript.length * 0.4) return '질의 중심적인';
    if (transcript.length > 20) return '활발한 상호작용';
    return '간결하고 집중적인';
  },

  extractKeywords(words) {
    const STOP = new Set(['이','가','은','는','을','를','의','에','와','과','도','로','으로','에서','이다','있다','하다','것','수','그','더','및','또','이런','저런','하지','않','없']);
    const freq = {};
    words.forEach(w => {
      const clean = w.replace(/[.,!?;:'"()]/g, '');
      if (clean.length >= 2 && !STOP.has(clean)) freq[clean] = (freq[clean] || 0) + 1;
    });
    return Object.entries(freq).sort((a,b) => b[1]-a[1]).slice(0,8).map(([w]) => w);
  },

  calcSpeakerRatios(transcript) {
    const totals = {};
    transcript.forEach(t => { totals[t.speaker] = (totals[t.speaker] || 0) + t.text.length; });
    const sum = Object.values(totals).reduce((a,b) => a+b, 1);
    const result = {};
    Object.entries(totals).forEach(([s,v]) => { result[s] = Math.round(v / sum * 100); });
    return result;
  },

  extractActionItems(transcript) {
    const ACTION_PATTERNS = [
      /(?:해야|할게|하겠|검토|확인|정리|보내|전달|준비|작성|수정|업데이트|미팅|회의|공유|연락|follow.?up)/i,
    ];
    return transcript
      .filter(t => ACTION_PATTERNS.some(p => p.test(t.text)))
      .map(t => t.text.trim())
      .slice(0, 5);
  }
};
