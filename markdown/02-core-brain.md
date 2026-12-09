---
id: ch02-core-brain
chapter: 2
title: "두뇌: @study-daily/core 내부 설계와 순수 함수 아키텍처"
summary: "StudyDaily의 모든 비즈니스 규칙이 모여 있는 @study-daily/core 패키지의 6개 하위 계층(types, utils, sources, engine, sinks, sync)과 초기 번들 크기를 절반 이하로 줄인 ./firebase 서브패스 격리 전략을 해부합니다."
audience: ["zero-base", "junior"]
reading_time_min: 25
prerequisites: ["./01-monorepo-map.md"]
interactive_slots:
  - id: "daily-queue-simulator"
    title: "일일 학습 큐 계산기 시뮬레이터"
  - id: "paper-three-pass-stepper"
    title: "논문 3-Pass 상태 전이 시뮬레이터"
  - id: "bundle-split-visualizer"
    title: "서브패스 분리 전/후 번들 크기 비교기"
prev: "./01-monorepo-map.md"
next: "./03-web-ui-state.md"
codebase_commit: "a1785bf"
---

<a id="ch02"></a>

# Chapter 2. 두뇌: `@study-daily/core` 내부 설계와 순수 함수 아키텍처

1장에서 우리는 `packages/core`가 StudyDaily의 **순수한 두뇌**라는 것을 배웠습니다. 이제 두뇌의 뚜껑을 열고 안쪽 신경 구조가 어떻게 생겼는지 하나씩 들여다볼 차례입니다.

`packages/core/src/` 안에는 총 6개의 폴더(`types`, `utils`, `sources`, `engine`, `sinks`, `sync`)가 있습니다. 각각의 이름은 우연히 지은 것이 아니라 **"데이터가 어디서 들어와(sources) → 어떤 규칙으로 가공되고(engine) → 어디로 나가거나 저장되는가(sinks / sync)"**라는 데이터 파이프라인의 단계를 그대로 반영합니다.

---

## 1. 기초 개념 먼저 잡기: 순수 함수, 불변성, 리듀서

> [!NOTE]
> **기초 개념: 타입(Type), 순수 함수(Pure Function), 불변성(Immutability), 리듀서(Reducer)**
>
> - **타입(Type)**: 데이터가 어떤 모양이어야 하는지 미리 정해둔 설계도입니다. 예를 들어 "책은 반드시 `제목(글자)`과 `전체 페이지 수(숫자)`를 가져야 한다"고 못 박아두면, 실수로 페이지 수에 글자를 넣었을 때 프로그램을 실행하기도 전에 컴퓨터가 오류를 잡아줍니다.
> - **순수 함수(Pure Function)**: **같은 재료를 넣으면 언제, 어디서 실행하든 항상 똑같은 결과**를 내놓으며, 바깥 세상(파일, 인터넷, 전역 변수)을 몰래 바꾸지 않는 함수입니다. 전자계산기의 `2 + 3 = 5`와 같습니다.
> - **불변성(Immutability)**: 기존 데이터 종이 위에 지우개로 고쳐 쓰지 않고, **변경된 부분만 반영한 새 복사본 종이**를 만들어 반환하는 원칙입니다. React는 "종이 주소가 새것으로 바뀌었는가?"를 보고 화면을 다시 그리기 때문에 불변성이 매우 중요합니다.
> - **리듀서(Reducer)**: `(현재 상태, 사용자의 행동) → 새로운 상태` 형태로 동작하는 순수 함수입니다. "현재 스냅샷에서 3번 할 일을 완료 처리한 **새 스냅샷**을 돌려줘" 같은 역할을 합니다.

---

## 2. Mermaid #2: `@study-daily/core` 내부 레이어 및 `./firebase` 서브패스 격리도

```mermaid
flowchart TB
  subgraph PublicEntry["공개 출입구 (package.json exports)"]
    ENTRY_MAIN["@study-daily/core (dist/index.js)\n147개 순수 도메인 심볼 · Firebase 0건"]
    ENTRY_FB["@study-daily/core/firebase (dist/sync/firebaseStore.js)\nFirebase Auth · Firestore 지연 로드 전용"]
  end

  subgraph CoreLayers["packages/core/src 내부 계층"]
    TYPES["types/domain.ts\n단일 진실 공급원 (AppDataSnapshot 및 닫힌 유니온)"]
    UTILS["utils/\ndate · schedule · orderedList · http"]
    SOURCES["sources/\nyoutubeSource · bookSource · paperSource · manualSource"]
    ENGINE["engine/\ndailyPlanner (읽기/파생) · snapshotMutations (쓰기/리듀서)"]
    SINKS["sinks/\nobsidianFormatter · weeklyReview · googleCalendarClient"]
    SYNC_LOCAL["sync/store.ts · demoData.ts\nSyncStore 인터페이스 · LocalMemorySyncStore"]
    SYNC_FB["sync/firebaseStore.ts\nFirebaseSyncStore · initFirebaseClient"]
  end

  ENTRY_MAIN --> TYPES
  ENTRY_MAIN --> UTILS
  ENTRY_MAIN --> SOURCES
  ENTRY_MAIN --> ENGINE
  ENTRY_MAIN --> SINKS
  ENTRY_MAIN --> SYNC_LOCAL

  ENTRY_FB --> SYNC_FB
  SYNC_FB --> TYPES
  SYNC_FB --> SYNC_LOCAL

  ENGINE --> SOURCES
  ENGINE --> UTILS
  ENGINE --> TYPES
  SOURCES --> UTILS
  SOURCES --> TYPES
  SINKS --> UTILS
  SINKS --> TYPES
```

이 그림에서 가장 먼저 눈에 띄는 점은 **출입구가 두 개(`@study-daily/core`와 `@study-daily/core/firebase`)로 갈라져 있다**는 사실입니다. 이 분리가 왜 초기 로딩 속도를 2배 이상 개선했는지는 이 장의 마지막 섹션에서 수치와 함께 자세히 파헤칩니다.

---

## 3. 계층 1 — `types/domain.ts`: 모든 데이터의 단일 진실 공급원(SSOT)

### 한눈에 보기
[packages/core/src/types/domain.ts](../../packages/core/src/types/domain.ts)는 StudyDaily라는 회사의 **공식 양식집(표준 서식)**입니다. 웹 UI, Windows 데스크톱, Android 위젯, Firebase 클라우드, Obsidian 포매터 모두가 이 파일에 적힌 단 하나의 데이터 양식을 약속하고 대화합니다.

### 왜 존재하는가?

> [!IMPORTANT]
> **왜 존재하는가? — 단일 진실 공급원(SSOT, Single Source of Truth)**
>
> StudyDaily는 사용자의 모든 학습 데이터(재생목록, 개별 영상, 책, 논문, 수동 TODO, 메모, 완료 기록, 설정)를 **`AppDataSnapshot`**이라는 **단 하나의 루트 객체** 안에 담습니다.
>
> 만약 데이터를 "책 테이블", "영상 테이블", "설정 파일", "완료 기록 파일"처럼 여러 조각으로 찢어 각자 따로 동기화했다면 어떻게 될까요? 네트워크가 잠깐 끊겼을 때 "영상은 삭제됐는데 완료 기록은 남아있는" 반쪽짜리 불일치 상태가 생기고, 오프라인 복구 로직이 기하급수적으로 복잡해집니다.
>
> 개인 학습자의 데이터 총량은 수십~수백 KB에 불과하므로, 전체를 하나의 `AppDataSnapshot` 문서로 묶어 원자적(Atomic)으로 읽고 쓰는 전략이 **압도적으로 단순하고 일관적**입니다.

### 내부 구조와 핵심 설계 포인트

`domain.ts` 안에는 주니어 개발자가 눈여겨볼 타입 설계가 세 가지 들어 있습니다.

1. **닫힌 유니온(Closed Union) 타입 `TaskSourceType`**:
   ```ts
   export type TaskSourceType =
     | 'youtube-playlist'
     | 'youtube-video'
     | 'book'
     | 'paper'
     | 'manual';
   ```
   단순히 `sourceType: string`으로 열어두지 않고 정확히 5개 문자열로 닫아두었습니다. 덕분에 새로운 학습 소스를 추가하거나 `switch` 분기를 짤 때 한 군데라도 빼먹으면 TypeScript 컴파일러가 즉시 경고합니다.

2. **타입이 보장된 `TaskItemMetadata`**:
   과거에 `meta?: Record<string, unknown>`(아무거나 들어가는 주머니)처럼 느슨하게 쓰면 오타가 나도 컴파일러가 잡지 못합니다. StudyDaily는 `bookId`, `paperId`, `videoId`, `pass`, `startPage`, `endPage`, `url`, `durationMinutes` 등을 명시한 `TaskItemMetadata` 인터페이스를 사용해 메타데이터 접근의 안전성을 높였습니다.

3. **설정과 런타임 상태의 명확한 경계**:
   `AppSettings`에는 사용자의 영구 설정(Obsidian 볼트 경로, 투명도, 위젯 고정 전략, Firebase 웹 설정 등)이 들어가고, `AppDataSnapshot`의 `updatedAt` 타임스탬프와 `completedTasks` 맵이 동기화 기준점 역할을 합니다.

---

## 4. 계층 2 — `utils/`: 작지만 강력한 범용 엔진 4총사

비즈니스 규칙 곳곳에서 반복적으로 쓰이는 순수 도구들은 `packages/core/src/utils/`에 격리되어 있습니다.

| 파일 | 역할과 일상 비유 | 왜 따로 분리했는가? |
| :--- | :--- | :--- |
| [date.ts](../../packages/core/src/utils/date.ts) | 날짜 문자열(`YYYY-MM-DD`) 계산, 요일 판별, 주차(ISO Week) 계산 | JavaScript `Date` 객체는 타임존(UTC vs 한국 KST) 버그가 잦습니다. 날짜 파싱/덧셈을 한 곳으로 모아야 "자정이 지나면 어제 할 일이 사라지는" 타임존 버그를 일괄 차단할 수 있습니다. |
| [schedule.ts](../../packages/core/src/utils/schedule.ts) | 최대 5년(1,825일) 앞을 시뮬레이션하는 학습 요일 스케줄러 + `buildTaskMemoIndex` | 책 마감일 역산과 유튜브 완료 예정일 계산이 똑같은 "공부 요일 세기" 로직을 공유합니다. 중복 구현을 없애고, 메모 검색도 `O(N)` 반복 스캔 대신 `Map` 기반 **`O(1)` 인덱스**로 끌어올렸습니다. |
| [orderedList.ts](../../packages/core/src/utils/orderedList.ts) | `order` 번호 재정렬, 위/아래 이동, 드래그 앤 드롭 인덱스 이동 | 재생목록, 개별 영상, 책, 논문, TODO 다섯 곳 모두 순서를 바꿀 수 있습니다. 매번 배열 조작 코드를 복사하면 경계 인덱스(0번 미만, 마지막 초과) 버그가 5배로 늘어납니다. |
| [http.ts](../../packages/core/src/utils/http.ts) | 타임아웃이 적용된 `fetchWithTimeout` 래퍼 | 네트워크가 느리거나 방화벽에 막혔을 때 기본 `fetch`는 무한 대기할 수 있습니다. `AbortController` 기반 타임아웃을 공통화해 UI가 영원히 멈추는 현상을 막습니다. |

> [!TIP]
> **주니어 개발자 심화 노트: `buildTaskMemoIndex`의 시간 복잡도 개선**
>
> 오늘 할 일이 $T$개이고 사용자가 쌓아둔 메모가 $M$개일 때, 할 일 카드를 그릴 때마다 `memos.filter(m => m.taskId === task.id)`를 호출하면 매 렌더링마다 $O(T \times M)$ 연산이 발생합니다. [schedule.ts](../../packages/core/src/utils/schedule.ts)의 `buildTaskMemoIndex`는 메모 배열을 한 번만 훑어 `Map<string, StudyMemo[]>`을 만들어 두므로, 이후 모든 조회를 $O(1)$ 상수 시간으로 줄입니다.

---

## 5. 계층 3 — `sources/`: 4가지 학습 매체의 고유 알고리즘

StudyDaily가 다루는 네 가지 학습 자료는 겉보기엔 모두 "오늘의 체크박스 한 줄"로 보이지만, **"오늘 무엇을 얼마나 꺼내올 것인가?"**라는 계산 규칙은 매체마다 완전히 다릅니다.

| 파일 | 매체 | 핵심 스케줄링 알고리즘 |
| :--- | :--- | :--- |
| [youtubeSource.ts](../../packages/core/src/sources/youtubeSource.ts) | YouTube 재생목록 / 단일 영상 | **개수 예산(`count`) vs 시간 예산(`minutes`)** 두 가지 모드를 지원합니다. 예: "하루 40분 예산"이면 15분+20분=35분짜리 두 강의를 배정하고, 다음 30분짜리는 내일로 넘깁니다. YouTube Data API v3로 재생목록과 영상 길이(ISO 8601 `PT15M30S`)를 파싱하고, 단일 영상은 oEmbed 폴백도 지원합니다. |
| [bookSource.ts](../../packages/core/src/sources/bookSource.ts) | 책 (종이책 / PDF) | **고정 페이지 할당 vs 목표일 역산(`targetDate`)** 두 모드를 지원합니다. 남은 페이지 수를 오늘부터 목표일까지의 "실제 공부 요일 수"로 나누어 올림(`Math.ceil`)하므로, 어제 못 읽었어도 내일부터 자동으로 하루 분량이 재조정됩니다. |
| [paperSource.ts](../../packages/core/src/sources/paperSource.ts) | 학술 논문 (arXiv / DOI) | 스탠퍼드 Keshav 교수의 **3-Pass 논문 읽기법**을 모델링합니다. `1차(구조 훑기)` → `2차(핵심 이해)` → `3차(세부·수식 정독)` 상태 전이를 추적하며, arXiv Atom XML과 Semantic Scholar API로 제목·저자·연도를 자동 조회합니다. |
| [manualSource.ts](../../packages/core/src/sources/manualSource.ts) | 수동 TODO | 일반 텍스트 할 일을 생성할 뿐만 아니라, 사용자가 TODO 입력창에 YouTube URL이나 arXiv/DOI 링크를 그대로 붙여넣었을 때 자동으로 감지해 영상·논문 항목으로 승격시키는 진입점과 협력합니다. |

<!-- interactive-slot: id="paper-three-pass-stepper" title="논문 3-Pass 상태 전이 시뮬레이터" data-source="packages/core/src/sources/paperSource.ts" -->

> [!IMPORTANT]
> **왜 존재하는가? — 매체별 알고리즘 격리**
>
> 유튜브 재생목록 시간 예산 계산과 책 마감일 페이지 역산, 논문 3-Pass 로직을 `dailyPlanner.ts` 한 파일에 다 섞어놓으면 2,000줄짜리 스파게티 코드가 됩니다. 매체별로 `sources/` 파일을 분리해 두었기 때문에, "책 계산식만 고치고 싶을 때" `bookSource.ts`와 그 테스트만 열면 다른 매체를 망가뜨릴 걱정 없이 안전하게 수정할 수 있습니다.

---

## 6. 계층 4 — `engine/`: 저장 상태 vs 파생 상태, 그리고 순수 리듀서

`packages/core/src/engine/`에는 딱 두 개의 파일이 있습니다. 하지만 이 두 파일이 StudyDaily 두뇌의 심장입니다.
1. **읽기 엔진**: [dailyPlanner.ts](../../packages/core/src/engine/dailyPlanner.ts)
2. **쓰기 엔진**: [snapshotMutations.ts](../../packages/core/src/engine/snapshotMutations.ts)

### 6.1 `dailyPlanner.ts`: 저장 상태(Persisted)와 파생 상태(Derived)를 나누는 이유

초보자가 가장 흔히 하는 설계 실수는 **"오늘의 할 일 목록(`todayTasks`)" 자체를 데이터베이스에 저장하는 것**입니다.

만약 `todayTasks`를 DB에 저장해 두면 어떤 문제가 생길까요?
- 어제 밤에 저장해 둔 `todayTasks`가 오늘 아침에도 그대로 남아있어, 자정이 지나도 목록이 갱신되지 않습니다.
- 사용자가 책의 목표일을 바꾸거나 재생목록의 하루 공부량을 `2강 → 3강`으로 바꿨을 때, DB에 저장된 `todayTasks`를 일일이 찾아서 수동으로 뜯어고쳐야 합니다. 하나라도 빼먹으면 데이터가 꼬입니다.

StudyDaily는 정반대 전략을 씁니다.
- **저장 상태 (`AppDataSnapshot`)**: 원천 사실(책의 현재 페이지, 어떤 영상이 완료되었는지, 목표일, 설정)만 저장합니다.
- **파생 상태 (`deriveDailyPlan(snapshot, todayStr)`)**: 오늘 날짜와 원천 스냅샷을 입력받아, **매번 즉석에서 순수 함수로 `todayTasks`, 완료 통계, 카테고리별 진행률을 계산**해 냅니다.

```text
AppDataSnapshot (원천 사실) + "2026-12-09" (오늘 날짜)
                    │
                    ▼  deriveDailyPlan() [순수 함수]
   DailyPlan { tasks, completedCount, totalCount, ... }
```

<!-- interactive-slot: id="daily-queue-simulator" title="일일 학습 큐 계산기 시뮬레이터" data-source="packages/core/src/engine/dailyPlanner.ts" -->

또한 `dailyPlanner.ts`에는 **`buildCompactWidgetSnapshot`** 함수도 들어 있습니다. Android 홈 화면 위젯(`SharedPreferences`)에는 수백 KB의 전체 스냅샷을 넣을 필요가 없기 때문에, 홈 화면에 당장 표시할 "오늘의 할 일 요약본"만 가볍게 투영(Projection)해 내려주는 역할입니다.

### 6.2 `snapshotMutations.ts`: 웹 UI와 Android 위젯 리플레이가 공유하는 단일 리듀서

[packages/core/src/engine/snapshotMutations.ts](../../packages/core/src/engine/snapshotMutations.ts)는 약 1,612줄 규모의 **순수 상태 변환 함수(Reducer) 모음**입니다.

"할 일 체크 토글", "메모 저장", "책 추가/수정/삭제", "논문 Pass 완료", "영상 추가", "순서 이동" 같은 모든 상태 변경이 이 파일 안의 순수 함수로 정의되어 있습니다.

> [!IMPORTANT]
> **왜 존재하는가? — PC, 웹, Android 위젯의 동작 일치를 보장하는 단일 규칙 엔진**
>
> StudyDaily에서 데이터를 바꾸는 경로는 두 갈래입니다.
> 1. 사용자가 PC나 모바일 앱 화면(`useStudyActions.ts`)에서 버튼을 직접 클릭할 때
> 2. 사용자가 **오프라인 상태에서 Android 홈 화면 위젯**을 눌러 쌓아둔 `pendingActions` 큐를, 나중에 앱을 열었을 때(`useAndroidWidgetSync.ts`) 한꺼번에 재생(Replay)할 때
>
> 두 경로 모두 똑같은 `snapshotMutations.ts`의 리듀서 함수(예: `toggleTaskCompletionInSnapshot`, `saveTaskMemoInSnapshot`)를 호출합니다. 덕분에 **"PC에서 체크할 때와 Android 위젯에서 체크할 때 책 페이지 증가량이나 완료 기록 형식이 다르게 저장되는" 불일치가 원천적으로 불가능**합니다.

---

## 7. 계층 5 — `sinks/`: 외부 세계로 내보내기 (Obsidian & Google Calendar)

데이터가 들어오는 곳을 `sources`라고 부른다면, 가공된 결과가 흘러나가는 출구를 **싱크(Sinks)**라고 부릅니다.

### 7.1 `obsidianFormatter.ts` & `weeklyReview.ts`: Safe Merge와 멱등성

> [!NOTE]
> **기초 개념: 멱등성(Idempotency)**
>
> 엘리베이터의 "닫힘" 버튼이나 1층 버튼을 1번 누르든 10번 연달아 누르든 결과는 똑같이 "1층으로 이동"입니다. 이처럼 **같은 작업을 여러 번 반복 실행해도 처음 한 번 실행했을 때와 결과가 완전히 동일한 성질**을 멱등성이라고 합니다.

Obsidian 사용자의 마크다운 노트는 **사람도 직접 편집하고, StudyDaily 앱도 자동으로 기록하는 공유 문서**입니다. 만약 앱이 파일 전체를 무작정 덮어쓰면 사용자가 정성껏 적어둔 개인 생각이나 YAML 프런트매터(태그, 별칭 등)가 모두 날아갑니다. 반대로 파일 끝에 무조건 이어 붙이기(append)만 하면 동기화가 3번 돌 때 똑같은 로그가 3번 중복 기록됩니다.

[packages/core/src/sinks/obsidianFormatter.ts](../../packages/core/src/sinks/obsidianFormatter.ts)는 **HTML 주석 경계 마커(Safe Merge Marker)**로 이 두 문제를 동시에 해결합니다.

```markdown
---
tags: [study, my-custom-tag]
---
# 2026-12-09 오늘의 회고
내가 직접 적은 일기 내용은 앱이 절대 건드리지 않습니다!

<!-- study-daily:log:start -->
- [x] [[딥러닝 기초 3강]] (YouTube · 18분)
- [x] [[운영체제 공룡책 p.41-60]] (책 · 20p)
<!-- study-daily:log:end -->
```

- `upsertTaskMemoNote`: `<!-- study-daily:memo:start -->` ~ `<!-- study-daily:memo:end -->` 구간만 정확히 교체하고, 그 바깥에 사용자가 적은 본문과 커스텀 YAML 프런트매터 속성은 100% 보존합니다.
- `upsertDailyStudyLogEntry`: `<!-- study-daily:log:start -->` ~ `<!-- study-daily:log:end -->` 구간만 최신 완료 목록으로 치환합니다. 이 함수를 하루에 100번 호출해도 결과 파일은 1번 호출했을 때와 토씨 하나 다르지 않습니다(완벽한 **멱등성**).
- [weeklyReview.ts](../../packages/core/src/sinks/weeklyReview.ts) 역시 같은 철학으로 주간 학습 통계 리포트 마크다운을 생성합니다.

> [!TIP]
> **주니어 개발자 심화 노트: 포매터(`core`)와 파일 쓰기(`desktop`)를 왜 떼어놨는가?**
>
> `obsidianFormatter.ts`는 **"기존 파일 문자열 + 새 데이터 → 병합된 새 문자열"**을 계산할 뿐, 디스크에 파일을 절대 직접 쓰지 않습니다. 실제 디스크 쓰기는 4장에서 다룰 `apps/desktop/src/obsidianWriter.ts`가 맡습니다. 덕분에 파일 시스템 권한이나 가짜 디스크 없이도 모든 Safe Merge 엣지 케이스(프런트매터 보존, 마커 중복, 줄바꿈 정규화)를 순수 단위 테스트로 완벽하게 검증할 수 있습니다.

### 7.2 `googleCalendarClient.ts`: `📚` 타임블록 ↔ `✅` 완료 기록 수명주기

[packages/core/src/sinks/googleCalendarClient.ts](../../packages/core/src/sinks/googleCalendarClient.ts)는 Google Calendar REST API와 통신하여 학습 계획을 캘린더에 투영합니다.

- **일정 식별 전략**: 일정 제목만 보고 내 앱이 만든 일정인지 추측하면 사용자가 제목을 수정했을 때 매칭이 깨집니다. 대신 Google Calendar API가 제공하는 비공개 확장 속성 `extendedProperties.private.studyDailyTaskId`와 `studyDailyKind`에 태스크 고유 ID를 심어둡니다.
- **상태 전이**: 공부 계획을 잡으면 `📚 [강의명]` 타임블록을 생성하고, 학습을 완료 체크하면 같은 `studyDailyTaskId`를 가진 기존 일정을 찾아 `✅ [강의명]`으로 전환(또는 새 완료 이벤트 기록)합니다.
- **401 에러 전파**: `tryMatchOrConvertExistingStudyEvent`는 토큰 만료(HTTP 401)를 임의로 삼키지 않고 호출자(`useGoogleCalendarSync`)에게 그대로 던져, 상위 훅이 자동으로 OAuth 토큰을 갱신하고 단 1회 재시도할 수 있게 합니다.

> [!WARNING]
> **실전 버그 & 방어 사례: `params.fetchImpl(...)`의 `Illegal invocation` 함정**
>
> 과거 `googleCalendarClient.ts`와 `youtubeSource.ts`에서 외부 주입된 `fetch`를 `params.fetchImpl(url, init)`처럼 객체 속성 형태로 호출했다가, Android WebView에서 **`Failed to execute 'fetch' on 'Window': Illegal invocation`** 오류가 발생했습니다. 브라우저의 네이티브 `window.fetch`는 호출 시 `this`가 반드시 `Window`여야 하는데, `params.fetchImpl(...)`로 부르면 `this`가 `params` 객체로 바인딩되기 때문입니다.
>
> 현재는 `const { fetchImpl } = params; await fetchImpl(url, init);`처럼 반드시 구조 분해(또는 독립 함수 호출)로 `this` 바인딩을 끊어 호출하며, 이 사건의 전말은 [8장 교훈 3](./08-architecture-evolution.md#lesson-3)에서 자세히 해부합니다.

---

## 8. 계층 6 — `sync/`와 `./firebase` 서브패스 격리 (번들 54% 절감의 비밀)

`packages/core/src/sync/`에는 두 개의 핵심 파일이 있습니다.
- [store.ts](../../packages/core/src/sync/store.ts): 저장소가 지켜야 할 약속(`SyncStore` 인터페이스: `loadSnapshot`, `saveSnapshot`, `subscribe`)과 오프라인/로컬 환경용 `LocalMemorySyncStore`.
- [firebaseStore.ts](../../packages/core/src/sync/firebaseStore.ts): Google Firebase Auth + Cloud Firestore를 구현한 `FirebaseSyncStore`와 초기화 도우미(`initFirebaseClient`, `signInWithGoogleIdToken`, `watchAuthUser`).

### `FirebaseSyncStore`의 실전 방어 설계 3가지
1. **`stripUndefined` 정제**: Firestore는 객체 안에 값이 `undefined`인 필드가 하나라도 있으면 저장을 거부하고 예외를 던집니다. `saveSnapshot`은 저장 직전 `JSON.parse(JSON.stringify(value))`로 `undefined` 키를 깔끔하게 제거합니다.
2. **Android WebView 전용 `forceLongPolling`**: 일반 웹·데스크톱에서는 `experimentalAutoDetectLongPolling` + 다중 탭 캐시(`persistentMultipleTabManager`)를 쓰지만, Android WebView에서는 WebChannel 스트림이 간헐적으로 멈추는 현상을 막기 위해 `experimentalForceLongPolling: true` 모드로 초기화합니다.
3. **지수 백오프(Exponential Backoff) 자동 재연결**: `subscribe()`의 `onSnapshot` 리스너가 네트워크 단절로 끊기면 2초 → 4초 → 8초 → 최대 15초 간격으로 `enableNetwork(this.db)`를 호출해 자동으로 실시간 구독을 복구합니다.

### 배럴 파일(Barrel File) 함정과 `./firebase` 서브패스 분리

> [!NOTE]
> **기초 개념: 번들링(Bundling), 배럴 파일(Barrel File), 코드 스플리팅(Code Splitting)**
>
> - **번들링**: 수백 개의 TypeScript/JS 파일을 브라우저가 빠르게 내려받을 수 있게 몇 개의 압축된 JS 덩어리(번들)로 묶는 과정입니다(StudyDaily에서는 Vite가 담당).
> - **배럴 파일(`index.ts`)**: 여러 파일의 기능을 한곳에 모아 다시 내보내는(`export * from ...`) 현관문 같은 파일입니다.
> - **코드 스플리팅(지연 로드)**: 당장 첫 화면에 필요 없는 무거운 코드(예: Firebase SDK)를 별도 파일로 떼어두었다가, 실제로 그 기능이 켜질 때만 뒤늦게 내려받는 최적화 기법입니다.

과거에는 `packages/core/src/index.ts` 배럴 파일이 `firebaseStore.ts`까지 한꺼번에 `export`하고 있었습니다. 그 결과, 사용자가 로컬 모드로만 쓰거나 첫 화면을 막 띄우는 순간에도 **거대한 Firebase SDK(약 554 kB)**가 메인 JS 번들에 통째로 딸려 들어왔습니다.

이를 해결하기 위해 [packages/core/package.json](../../packages/core/package.json)의 `exports` 맵을 둘로 나누었습니다.

```json
"exports": {
  ".": {
    "types": "./dist/index.d.ts",
    "import": "./dist/index.js"
  },
  "./firebase": {
    "types": "./dist/sync/firebaseStore.d.ts",
    "import": "./dist/sync/firebaseStore.js"
  }
}
```

- 기본 출입구 `@study-daily/core` (`dist/index.js`): **147개 순수 도메인 심볼만 노출, Firebase 심볼 0개**.
- 분리된 출입구 `@study-daily/core/firebase` (`dist/sync/firebaseStore.js`): `web-ui`가 Firebase 설정이 실제로 존재할 때만 `await import('@study-daily/core/firebase')`로 동적 로드합니다.

그 결과 실제 Vite 프로덕션 빌드에서 측정된 효과는 극적이었습니다.

| 구분 | 초기 메인 JS 번들 | Gzip 전송 크기 | Firebase 청크 |
| :--- | :---: | :---: | :--- |
| **분리 전** (`index.ts`에 통합) | `1,063.36 kB` | `275.15 kB` | 메인 번들에 강제 포함 |
| **분리 후** (`./firebase` 서브패스) | **`489.35 kB` (-54%)** | **`137.63 kB` (-50%)** | `firebaseStore-*.js` (`554.22 kB`, 지연 로드) |

<!-- interactive-slot: id="bundle-split-visualizer" title="서브패스 분리 전/후 번들 크기 비교기" data-source="packages/core/package.json" -->

---

## 9. 핵심 요약 체크리스트

- `AppDataSnapshot`은 StudyDaily의 **단일 진실 공급원(SSOT)**이며, 오늘의 할 일 목록은 DB에 저장하지 않고 `deriveDailyPlan` 순수 함수로 매번 파생합니다.
- 모든 상태 변경은 `snapshotMutations.ts`의 **순수 리듀서**를 통하므로, 웹 UI와 Android 오프라인 위젯 리플레이가 100% 같은 규칙으로 동작합니다.
- `obsidianFormatter.ts`는 **Safe Merge 마커**로 사용자 편집을 보존하며 **멱등성**을 보장합니다.
- `@study-daily/core/firebase` **서브패스 분리**로 초기 메인 웹 번들을 `1,063.36 kB`에서 `489.35 kB`로 절반 이상 줄였습니다.

---

[← 1장: 전체 지도](./01-monorepo-map.md) | [목차](./README.md) | [다음 챕터: 3장 얼굴과 신경망 `@study-daily/web-ui` →](./03-web-ui-state.md)
