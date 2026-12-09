---
id: ch09-html-extension-blueprint
chapter: 9
title: "향후 반응형 HTML 인터랙티브 학습 웹페이지 확장 청사진"
summary: "docs/architecture/ 아래의 마크다운 챕터 묶음을 본문 수정 없이 반응형·인터랙티브 HTML 학습 웹페이지로 빌드하기 위한 파이프라인, UI 컴포넌트 매핑, 그리고 5개 인터랙티브 슬롯의 데이터 계약을 설계합니다."
audience: ["zero-base", "junior"]
reading_time_min: 15
prerequisites: ["./README.md", "./02-core-brain.md", "./03-web-ui-state.md"]
interactive_slots: []
prev: "./08-architecture-evolution.md"
next: "./glossary.md"
codebase_commit: "a1785bf"
---

<a id="ch09"></a>

# Chapter 9. 향후 반응형 HTML 인터랙티브 학습 웹페이지 확장 청사진

지금까지 작성한 `docs/architecture/`의 11개 마크다운 파일은 그 자체로도 GitHub, VS Code, Obsidian에서 깔끔하게 읽히는 교과서입니다. 하지만 처음 기획할 때부터 우리는 한 걸음 더 내다보았습니다.

**"나중에 이 문서를 기반으로 다이어그램 확대/축소, 입문/주니어 난이도 필터, 그리고 사용자가 직접 숫자를 바꿔가며 돌려보는 반응형 HTML 학습 웹페이지로 확장한다."**

이 장에서는 **본문 마크다운을 단 한 줄도 다시 쓰지 않고**, 지금의 `docs/architecture/*.md`를 그대로 입력(Content Source)으로 삼아 인터랙티브 HTML 웹 교과서로 컴파일하는 구체적인 설계 청사진을 제시합니다.

---

## 1. 전체 변환 파이프라인 아키텍처

마크다운 원천 파일에서 반응형 HTML 웹 앱으로 이어지는 빌드 파이프라인은 매우 단순하고 깔끔합니다.

```text
docs/architecture/*.md (YAML Frontmatter + GFM Callout + Mermaid + interactive-slot)
        │
        ▼  [1단계: 파싱] gray-matter (프런트매터) + unified/remark (마크다운 AST)
        │
        ▼  [2단계: 변환] 커스텀 플러그인 3종
        │   ├─ Callout 플러그인: [!NOTE]/[IMPORTANT]/[TIP]/[WARNING] → 시맨틱 HTML 카드
        │   ├─ Mermaid 플러그인: ```mermaid → SVG + Pan/Zoom 뷰포트 래퍼
        │   └─ Slot 플러그인: <!-- interactive-slot: id="..." --> → React/JS 마운트 컨테이너
        │
        ▼  [3단계: 출력] Vite 정적 빌드 (단일 SPA 또는 챕터별 정적 HTML)
           └─ 선택 사항: @study-daily/core를 브라우저 번들에 직접 import해
              가짜 모형이 아닌 "진짜 StudyDaily 엔진"으로 시뮬레이터 구동!
```

> [!IMPORTANT]
> **왜 이 구조가 강력한가? — 단일 원천(Single Source of Truth) 문서 파이프라인**
>
> 마크다운 문서와 HTML 웹페이지를 따로 관리하면 한 달만 지나도 내용이 어긋나기 시작합니다. 반면 이 청사진처럼 **`docs/architecture/*.md`를 유일한 원천으로 두고 HTML은 빌드 산출물로만 생성**하면, 마크다운 한 곳만 고쳐도 GitHub 문서와 반응형 HTML 교과서가 항상 100% 일치합니다.

---

## 2. 마크다운 규약 → 반응형 HTML/CSS 컴포넌트 매핑 명세

모든 챕터에 일관되게 심어둔 4가지 규약은 HTML 빌드 시 아래와 같이 자동 변환됩니다.

### 2.1 YAML Frontmatter → 내비게이션 매니페스트
각 파일 상단의 메타데이터를 수집해 `chapters.json` 매니페스트를 자동 생성합니다.
- `chapter`, `title`, `summary`: 좌측 고정 사이드바 목차(모바일에서는 햄버거 드로어)와 SEO `<title>` / `<meta>` 태그 생성.
- `reading_time_min`: 챕터 상단 "예상 학습 시간 약 25분" 배지 및 상단 스크롤 읽기 진행률 바 표시.
- `prev`, `next`: 페이지 하단 이전/다음 챕터 이동 카드 자동 연결.
- `codebase_commit`: 문서 기준 커밋 해시 배지 표시 (`commit a1785bf`).

### 2.2 GFM 콜아웃 4종 → 난이도 모드 연동 UI 카드

웹페이지 상단 헤더에 **`[ 입문 모드 | 전체 보기 | 주니어 모드 ]`** 세그먼트 스위치를 배치하고, HTML `<body data-mode="zero-base | all | junior">` 속성과 CSS만으로 즉시 표시 상태를 전환합니다.

| 마크다운 콜아웃 | 변환될 HTML 컴포넌트 | 입문 모드 (`zero-base`) | 주니어 모드 (`junior`) |
| :--- | :--- | :---: | :---: |
| `> [!NOTE]` (기초 개념) | `<details class="callout-note" open>` | 기본 펼침 (강조) | 기본 접힘 (클릭 시 열림) |
| `> [!IMPORTANT]` (왜 존재하는가) | `<aside class="callout-why">` | 항상 펼침 (핵심) | 항상 펼침 (핵심) |
| `> [!TIP]` (주니어 심화 노트) | `<details class="callout-tip">` | 기본 접힘 (부담 완화) | 기본 펼침 (강조) |
| `> [!WARNING]` (실전 버그 사례) | `<aside class="callout-bug">` | 항상 펼침 | 항상 펼침 |

### 2.3 Mermaid 6종 → Pan & Zoom 인터랙티브 다이어그램
모바일 화면에서 넓은 시퀀스 다이어그램이 깨지거나 글자가 작아지는 문제를 막기 위해, 모든 ```` ```mermaid ```` 블록을 반응형 뷰포트 컨테이너로 감싸고:
- 마우스 휠 / 핀치 줌 확대·축소 (`svg-pan-zoom` 또는 CSS transform)
- "전체 화면으로 크게 보기" 모달 버튼
- 다크 모드 / 라이트 모드 자동 테마 연동(`mermaid.initialize({ theme })`)을 제공합니다.

### 2.4 반응형 레이아웃 브레이크포인트 설계
- **데스크톱 (`>= 1200px`)**: 3단 레이아웃 — 좌측 챕터 목차(260px) | 중앙 본문(최대 760px, 가독성 최적 행폭) | 우측 현재 챕터 소제목 스파이(220px).
- **태블릿 (`768px ~ 1199px`)**: 2단 레이아웃 — 좌측 접이식 목차 | 중앙 본문.
- **모바일 (`< 768px`)**: 1단 레이아웃 — 상단 고정 바(목차 드로어 + 입문/주니어 토글 + 읽기 진행률 바) + 터치 친화적 가로 스크롤 표 및 줌 가능한 다이어그램.

---

## 3. 본문에 예약된 5개 `interactive-slot` 위젯 스펙

2장과 3장 본문에는 이미 5개의 HTML 마운트 주석(`<!-- interactive-slot: ... -->`)이 정확한 교육 위치에 심어져 있습니다. HTML 변환기는 이 주석을 `<div data-interactive-slot="<id>"></div>`로 치환한 뒤 각 위젯을 마운트합니다.

| 슬롯 ID | 배치 챕터 | 인터랙티브 학습 경험 | 데이터/로직 원천 |
| :--- | :---: | :--- | :--- |
| `daily-queue-simulator` | [2장](./02-core-brain.md) | 사용자가 슬라이더로 "책 남은 페이지", "목표 마감일", "유튜브 하루 시간 예산(분)"을 움직이면 **실제 `@study-daily/core`의 `deriveDailyPlan` 함수**가 브라우저에서 즉석 실행되어 오늘의 학습 큐를 실시간 출력 | `packages/core/src/engine/dailyPlanner.ts` |
| `paper-three-pass-stepper` | [2장](./02-core-brain.md) | 논문 카드의 `1차 훑기 → 2차 핵심 → 3차 정독` 버튼을 직접 눌러보며 상태 전이와 완료 기록이 `AppDataSnapshot` JSON 안에서 어떻게 변하는지 좌우 분할 화면으로 실시간 관찰 | `packages/core/src/sources/paperSource.ts` |
| `bundle-split-visualizer` | [2장](./02-core-brain.md) | 토글 버튼 하나로 "분리 전(`index.ts` 통합, 1,063 kB)" vs "분리 후(`./firebase` 서브패스, 489 kB + 554 kB 지연 로드)"의 네트워크 로딩 폭포수(Waterfall)와 초기 부팅 시간 차이를 애니메이션 막대로 비교 | `packages/core/package.json` 실측 데이터 |
| `stale-closure-race-demo` | [3장](./03-web-ui-state.md) | "재생목록 불러오기(1.5초)"와 "할 일 체크(즉시)" 버튼을 연달아 눌렀을 때, **옛날 방식(클로저 `snapshot` 참조)**에서는 체크가 증발하는 반면 **현재 방식(`commitSnapshot((prev) => ...)`)**에서는 두 변경이 모두 보존되는 과정을 타임라인 애니메이션으로 체험 | `apps/web-ui/src/state/AppContext.tsx` |
| `render-boundary-visualizer` | [3장](./03-web-ui-state.md) | 가짜 위젯의 TODO 입력창에 글자를 타이핑할 때, **리팩토링 전(전체 `WidgetView` 빨간색 깜빡임)**과 **리팩토링 후(`ManualTodoWidgetSection` 한 칸만 초록색 깜빡임)**의 리렌더링 범위를 시각적으로 대조 | `apps/web-ui/src/components/WidgetView.tsx` |

> [!TIP]
> **주니어 개발자 심화 노트: `@study-daily/core`가 순수하기 때문에 가능한 마법**
>
> 1장과 2장에서 `packages/core`를 React·Electron·Firebase로부터 완전히 격리해 둔 덕분에, 향후 만들 정적 HTML 학습 웹페이지가 **별도 백엔드 서버 없이도 `@study-daily/core`를 그대로 `import`해 진짜 `deriveDailyPlan`과 `snapshotMutations`를 브라우저 안에서 돌려볼 수 있습니다.** 좋은 아키텍처는 문서화 단계에서도 이렇게 보상을 돌려줍니다.

---

## 4. 확장 구현 권장 순서 (향후 실행 로드맵)

추후 이 HTML 학습 웹페이지를 실제로 구축할 때는 다음 3단계로 점진 확장하는 것이 가장 효율적입니다.

1. **Phase 1 (정적 사이트 뼈대)**: `docs/architecture/*.md`를 읽어 3단 반응형 레이아웃, YAML 목차, 4종 콜아웃 카드, `입문 / 주니어` 난이도 토글, Mermaid Pan-Zoom을 렌더링하는 경량 Vite 페이지 구축.
2. **Phase 2 (용어 사전 툴팁 자동 연결)**: [glossary.md](./glossary.md)의 용어 목록을 읽어 본문에 등장하는 핵심 용어(예: `모노레포`, `멱등성`, `PKCE`, `Stale Closure`) 위에 마우스를 올리면 즉석 정의 팝오버 표시.
3. **Phase 3 (5개 인터랙티브 슬롯 마운트)**: `@study-daily/core`를 연결해 `daily-queue-simulator`부터 차례대로 5개 시뮬레이터를 마운트.

---

[← 8장: 살아있는 아키텍처 교훈](./08-architecture-evolution.md) | [목차](./README.md) | [부록: 제로베이스 핵심 용어 사전 →](./glossary.md)
