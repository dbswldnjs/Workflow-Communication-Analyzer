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
      logic: this.assessLogic(transcript),
      wordCount: words.length,
      turnCount: transcript.length,
    };
  },

  assessLogic(transcript) {
    const pros = [], cons = [];
    if (!transcript.length) return { pros, cons };

    const text = transcript.map(t => t.text).join(' ');
    const yourTurns = transcript.filter(t => t.speaker === 'You');
    const yourText = yourTurns.map(t => t.text).join(' ');
    const ratios = this.calcSpeakerRatios(transcript);
    const yourRatio = ratios['You'] || 0;

    // Sentence length variance (rhythm)
    const sentLens = yourText.split(/[.!?。]/).filter(s => s.trim()).map(s => s.trim().length);
    const avgLen = sentLens.length ? sentLens.reduce((a,b)=>a+b,0) / sentLens.length : 0;

    // Connectives (logical flow markers)
    const connectivesRe = /(따라서|그래서|그러므로|즉|특히|예를\s들어|첫째|둘째|먼저|다음으로|마지막|최종적으로|결론적으로)/g;
    const connectiveHits = (yourText.match(connectivesRe) || []).length;

    // Filler words / hedges
    const fillerRe = /(아이|어움|뭐야|그런가|사실|좌른|말하자면|그건|아니|되게|일단)/g;
    const fillerHits = (yourText.match(fillerRe) || []).length;

    // Questions asked vs answered
    const questions = (text.match(/[?？]|어떻게|왜|무엇|언제|어디|하나요|가요/g) || []).length;

    // ── Pros ──
    if (connectiveHits >= 2) pros.push(`논리 연결어 사용 ${connectiveHits}회 — 명확한 전개 구조`);
    if (yourRatio >= 35 && yourRatio <= 65) pros.push(`발화 비율 ${yourRatio}% — 균형 있는 상호작용`);
    if (questions >= Math.max(2, transcript.length * 0.15)) pros.push(`질문 ${questions}건 — 적극적인 확인 및 경청`);
    if (avgLen >= 25 && avgLen <= 80) pros.push(`평균 문장 ${Math.round(avgLen)}자 — 적절한 호흡/리듬`);
    if (transcript.length >= 8 && fillerHits / Math.max(yourTurns.length,1) < 0.3) pros.push(`필러워드 적음 — 자신감 있는 전달`);

    // ── Cons ──
    if (yourRatio > 70) cons.push(`발화 비율 ${yourRatio}% — 상대방 말할 틈 부족`);
    if (yourRatio < 25 && yourTurns.length > 0) cons.push(`발화 비율 ${yourRatio}% — 주도적 참여 적음`);
    if (connectiveHits === 0 && yourTurns.length >= 4) cons.push('논리 연결어 부재 — 주장의 흐름 불명확');
    if (fillerHits / Math.max(yourTurns.length,1) >= 0.4) cons.push(`필러워드 ${fillerHits}회 — 핵심 전달력 저하`);
    if (avgLen > 120) cons.push(`평균 ${Math.round(avgLen)}자의 긴 문장 — 요점 축약 필요`);
    if (avgLen < 12 && yourTurns.length >= 4) cons.push(`평균 ${Math.round(avgLen)}자로 짧은 발화 — 근거/설명 보강 필요`);
    if (questions === 0 && transcript.length >= 8) cons.push('질문 없음 — 상대방 의도 파악 기회 부족');

    if (!pros.length) pros.push('특이 항목 없음 — 더 긴 대화 샘플 필요');
    if (!cons.length) cons.push('주요 개선점 감지되지 않음');

    return { pros: pros.slice(0,4), cons: cons.slice(0,4) };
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
