# FlowLog

업무 소요 시간 트래킹과 커뮤니케이션 품질 진단을 결합한 통합 생산성 대시보드 + 플로팅 위젯.

> 100% 순수 HTML/CSS/JavaScript — 빌드 도구·번들러·외부 의존성 없음. GitHub Pages에 그대로 올라갑니다.

## 구성

| 화면 | 파일 | 역할 |
|---|---|---|
| 대시보드 | `index.html` | 일/주간 통계, 세션 리스트, 화법 분석 리포트 |
| 플로팅 위젯 | `widget.html` | Always-on-top 스톱워치 + 모드 토글 + STT |
| 세션 상세 | `index.html`의 모달 | 발화 비율, 키워드, 논리 전개 장단점, 액션 아이템, 풀 트랜스크립트 |

## 사용

1. `index.html`을 연다.
2. 사이드바의 **Launch Widget** 클릭 → 작은 팝업으로 위젯이 뜬다.
3. 위젯에서 모드 선택 (`Work` / `Convo`) 후 **Start**.
4. 위젯은 비호버 시 45% 투명도로 흐려져 작업을 가리지 않는다 (호버 시 100%).
5. **Stop** 시 세션이 저장되고 대시보드가 실시간으로 업데이트된다.
6. 빈 상태에서 빠르게 보고 싶다면 사이드바 **Load Sample Data**.

위젯과 대시보드는 `BroadcastChannel`로 통신한다. 별도 서버 없음.

## 단축키 (위젯)

- `Space` — Start / Pause / Resume
- `Esc`   — Stop & Save

## 화법 분석 (rule-based, 클라이언트 전용)

- **Speaker Ratio** — 발화량 비율
- **Keywords** — 한글 불용어 제거 후 빈도 상위 8개
- **Logic Flow** — 논리 연결어, 발화 비율, 평균 문장 길이, 필러워드 빈도, 질문 빈도를 기반으로 강점/개선점 자동 도출
- **Action Items** — `해야`, `검토`, `확인`, `정리`, `전달`, `미팅`, `follow-up` 등 패턴 매칭

> 더 정교한 분석이 필요하면 `js/stt.js`의 `Analysis` 객체를 LLM API 호출로 교체하면 된다.

## STT 지원

- Web Speech API 사용 (`window.SpeechRecognition` / `webkitSpeechRecognition`)
- Chrome / Edge 권장. Safari 일부 미지원.
- 권한: 첫 사용 시 마이크 허용 필요.

## 데이터

- 모든 세션은 `localStorage` (`flowlog_sessions`)에 저장.
- 백엔드 없음. 브라우저 단위로 격리됨.
- 시크릿 창에서는 세션이 유지되지 않음.

## GH Pages 배포

```bash
git add .
git commit -m "deploy"
git push origin main
```

저장소 Settings → Pages → Branch `main` / `/ (root)` 선택 후 저장.
공개 URL은 `https://<user>.github.io/<repo>/` 형태.

## 디렉토리

```
flowlog/
├── index.html        # 대시보드
├── widget.html       # 플로팅 위젯
├── css/
│   ├── dashboard.css
│   └── widget.css
└── js/
    ├── storage.js    # localStorage + BroadcastChannel
    ├── stt.js        # Web Speech API + rule-based Analysis
    ├── charts.js     # Canvas 도넛/바 차트 (의존성 없음)
    ├── dashboard.js  # 대시보드 렌더링
    └── widget.js     # 위젯 동작
```
