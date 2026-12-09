---
id: ch03-web-ui-state
chapter: 3
title: "얼굴과 신경망: @study-daily/web-ui 상태 관리와 UI 모듈화"
summary: "React 19 기반 공유 화면(@study-daily/web-ui)이 브라우저·Electron·Android 세 환경을 하나로 추상화하는 platformBridge, 3,937줄 거대 Context를 6개 모듈로 해체한 상태 계층, 그리고 렌더링·드래프트 격리 UI 구조를 해부합니다."
audience: ["zero-base", "junior"]
reading_time_min: 25
prerequisites: ["./02-core-brain.md"]
interactive_slots:
  - id: "stale-closure-race-demo"
    title: "Stale Closure 비동기 경합 시뮬레이터"
  - id: "render-boundary-visualizer"
    title: "컴포넌트 상태 소유 경계 및 리렌더링 시각화"
prev: "./02-core-brain.md"
next: "./04-desktop-electron.md"
codebase_commit: "a1785bf"
---

<a id="ch03"></a>

# Chapter 3. 얼굴과 신경망: `@study-daily/web-ui` 상태 관리와 UI 모듈화

2장에서 다룬 `@study-daily/core`가 "계산만 담당하는 두뇌"라면, `apps/web-ui`는 사용자의 눈에 보이고 클릭에 반응하는 **얼굴이자 신경망**입니다. 이 패키지는 React 19와 Tailwind CSS v4로 작성되어 있으며, **웹 브라우저, Windows 데스크톱(Electron), Android 모바일(Capacitor WebView) 세 곳에서 똑같이 실행**됩니다.

이 장에서는 React 입문자가 가장 어려워하는 "상태 관리와 리렌더링"의 원리부터, 주니어 개발자가 실무에서 반드시 마주치는 **거대 Context 분해, 비동기 경합(Race Condition) 방어, 직렬 Promise 큐, 상태 소유 경계 설계**까지 StudyDaily의 실제 코드를 따라가며 파헤칩니다.

---

## 1. 기초 개념 먼저 잡기: 컴포넌트, 상태, 훅, 비동기 경합

> [!NOTE]
> **기초 개념: 컴포넌트(Component), 상태(State), 리렌더링(Re-render), 커스텀 훅(Custom Hook)**
>
> - **컴포넌트(Component)**: 화면을 구성하는 레고 조각입니다. "유튜브 카드 한 장", "메모 입력 팝업 창", "상단 진행률 바" 각각이 하나의 컴포넌트입니다.
> - **상태(State)**: 화면에 표시되는 살아있는 기억(데이터)입니다. 예를 들어 "오늘 완료한 항목 목록"이나 "사용자가 입력창에 타이핑 중인 글자"가 상태입니다.
> - **리렌더링(Re-render)**: 상태가 바뀔 때 React가 그 상태를 들고 있는 컴포넌트와 그 자식 컴포넌트의 화면을 다시 계산해 그리는 과정입니다. 상태를 너무 높은 곳에 두면 글자 하나 칠 때마다 화면 전체가 다시 그려져 느려집니다.
> - **커스텀 훅(Custom Hook, `use...`)**: 여러 상태와 부수 효과(서버 통신, 파일 동기화 등)를 재사용 가능하고 역할이 분명한 하나의 신경 다발로 묶어낸 React 함수입니다.

이제 조금 더 깊은 개념 두 가지를 일상 비유로 이해해 봅시다.

> [!NOTE]
> **기초 개념: 클로저(Closure)와 비동기 경합(Race Condition)**
>
> - **클로저(Closure)**: 어떤 함수가 만들어질 당시의 주변 변수 값을 **기억 속에 사진처럼 찍어 간직하는 성질**입니다. 편리하지만, 0.5초 뒤에 끝나는 비동기 작업이 "0.5초 전의 옛날 사진(Stale Snapshot)"을 들고 현재 데이터를 덮어써 버리는 사고의 원인이 되기도 합니다.
> - **비동기 경합(Race Condition)**: 두 개의 작업이 거의 동시에 출발했는데, **누가 먼저 끝나느냐에 따라 결과가 달라지거나 앞선 작업의 결과가 지워지는 버그**입니다. 예를 들어 "할 일 A 체크"와 "할 일 B 체크"가 0.1초 간격으로 실행되었을 때, B가 A의 체크 결과를 모르는 옛날 데이터 위에 저장해 버리면 A의 체크가 감쪽같이 사라집니다.

---

## 2. `bridge/platformBridge.ts`: 세 플랫폼을 하나로 묶는 어댑터

### 한눈에 보기
[apps/web-ui/src/bridge/platformBridge.ts](../../apps/web-ui/src/bridge/platformBridge.ts)는 해외여행용 **멀티 전원 어댑터**입니다. 한국(웹 브라우저), 미국(Windows Electron), 유럽(Android Capacitor) 콘센트 모양은 모두 다르지만, UI 컴포넌트들은 오직 `platformBridge`라는 통일된 플러그 하나만 꽂아 씁니다.

### 왜 존재하는가?

> [!IMPORTANT]
> **왜 존재하는가? — 플랫폼 분기 코드의 전염 차단 + 런타임 경계 검증**
>
> 만약 `platformBridge.ts`가 없고 30개의 UI 컴포넌트가 제각각 `if (window.desktopAPI) ... else if (Capacitor.isNativePlatform()) ...`를 직접 짰다고 상상해 보세요.
> 1. Electron IPC 채널 이름이나 Android 플러그인 메서드 이름을 하나 바꿀 때마다 수십 개 UI 파일을 뒤져야 합니다.
> 2. 더 심각한 것은 **외부에서 들어오는 깨진 데이터**입니다. `localStorage`, Electron IPC, Android `SharedPreferences`에서 넘어온 JSON 문자열은 TypeScript 컴파일러가 런타임에 검사해 주지 못합니다.

`platformBridge.ts`는 세 가지 핵심 책임을 한곳에 봉인합니다.
1. **실행 환경 추상화**: `loadLocalSnapshot()`, `saveLocalSnapshot()`, `startGoogleOAuthFlow()`, `refreshGoogleOAuthToken()`, `saveAndroidWidgetSnapshot()`, `consumeAndroidPendingActions()` 같은 단일 API를 제공합니다. 내부에서 Electron이면 `window.desktopAPI`를, Android면 Capacitor의 `StudyWidget` 플러그인을, 일반 웹이면 `localStorage`를 자동으로 호출합니다.
2. **런타임 경계 파서(Boundary Parser)**: `parseAppDataSnapshotValue`, `parseStoredGoogleToken`, `parseAndroidPendingActions`가 외부에서 들어온 JSON을 그대로 `as AppDataSnapshot`으로 강제 형변환하지 않고, 필수 필드 타입을 실제로 검증한 뒤 손상된 데이터는 안전하게 무시합니다.
3. **안전한 링크 열기**: 일반 웹에서는 `window.open`, Electron에서는 `desktopAPI.openExternal`을 호출해 위젯 창 자체가 외부 웹사이트로 이동해 버리는 사고를 막습니다.

---

## 3. `state/` 6개 모듈 해부: 3,937줄 거대 Context를 어떻게 쪼갰는가?

초기 프로토타입 시절, StudyDaily의 [AppContext.tsx](../../apps/web-ui/src/state/AppContext.tsx)는 무려 **3,937줄**짜리 거대 파일 하나였습니다. Firebase 로그인, 로컬 캐시, 20여 가지 CRUD 액션, Obsidian 파일 동기화, Google Calendar 연동, Android 위젯 리플레이, 환경 변수 설정 파싱이 모두 한 파일 안에 뒤엉켜 있었습니다.

리팩토링을 거쳐 현재 `apps/web-ui/src/state/`는 **명확한 단일 책임을 가진 6개 모듈**로 분해되었고, `AppContext.tsx`는 **776줄**(-80%)로 가벼워졌습니다.

| 모듈 파일 | 전담하는 단일 책임 | 분리하지 않았을 때의 문제 |
| :--- | :--- | :--- |
| [AppContext.tsx](../../apps/web-ui/src/state/AppContext.tsx) | **조율자(Orchestrator)**: `snapshot` 상태 보관, `commitSnapshot` 제공, Local ↔ Firebase 스토어 전환, 포그라운드 복귀 재동기화 | 모든 도메인/외부 연동 세부 로직이 섞여 한 줄 고칠 때마다 부작용 범위를 가늠할 수 없음 |
| [useStudyActions.ts](../../apps/web-ui/src/state/useStudyActions.ts) | **도메인 CRUD**: 재생목록·영상·책·논문·TODO·메모 추가/수정/삭제/체크 토글을 `snapshotMutations` 순수 리듀서와 연결 | UI 액션 추가 시 Firebase/Calendar 코드까지 같은 파일에서 수정해야 하는 충돌 발생 |
| [useObsidianSync.ts](../../apps/web-ui/src/state/useObsidianSync.ts) | **Obsidian 볼트 직렬 동기화**: 데스크톱 환경에서 데일리 노트 재조정(reconcile), 메모 즉시 기록, 주간 리포트 쓰기를 **직렬 Promise 큐**로 보장 | 빠른 연속 클릭 시 두 개의 파일 쓰기 요청이 동시에 실행되어 마크다운 파일이 덮어써지거나 손상됨 |
| [useGoogleCalendarSync.ts](../../apps/web-ui/src/state/useGoogleCalendarSync.ts) | **Google Calendar 연동 & 토큰 수명주기**: 오늘 일정 조회, `📚`→`✅` 전환, HTTP 401 감지 시 자동 토큰 갱신 및 단 1회 재시도 | 모든 캘린더 호출마다 401 재시도 보일러플레이트를 중복 작성하거나, 동시 갱신 요청이 중복 발생함 |
| [useAndroidWidgetSync.ts](../../apps/web-ui/src/state/useAndroidWidgetSync.ts) | **Android 홈 위젯 양방향 브리지**: 네이티브 `pending_actions` 큐 회수·리플레이 + 최신 `buildCompactWidgetSnapshot` 푸시 | 오프라인 체크 리플레이 로직이 일반 웹/데스크톱 로직과 뒤엉켜 유지보수가 어려워짐 |
| [settingsConfig.ts](../../apps/web-ui/src/state/settingsConfig.ts) | **환경 설정 경계**: `.env` 기본값 병합, Firebase 설정 6개 필수 키 검증, 데모 리셋 시 자격 증명 보존 | 설정 초기화 버튼 한 번으로 사용자의 Firebase/API 키까지 전부 날아가는 사고 발생 |

---

## 4. Mermaid #3: `AppContext` + 5개 훅 협력 구조 및 함수형 커밋 시퀀스

```mermaid
sequenceDiagram
  actor User as 사용자 (위젯 / 대시보드)
  participant UI as WidgetView / DashboardView
  participant Actions as useStudyActions
  participant Ctx as AppContext (snapshotRef + commitSnapshot)
  participant Core as snapshotMutations (순수 리듀서)
  participant Store as Local / FirebaseSyncStore
  participant Obs as useObsidianSync (직렬 Promise 큐)
  participant Cal as useGoogleCalendarSync (401 자동 재시도)

  User->>UI: 할 일 완료 체크 클릭
  UI->>Actions: toggleTaskCompletion(task)
  Actions->>Ctx: commitSnapshot((prev) => toggleTaskCompletionInSnapshot(prev, task))
  Note over Ctx: snapshotRef.current(최신 상태)를 prev로 전달하여 Stale Closure 차단
  Ctx->>Core: 순수 리듀서 실행 → 새 AppDataSnapshot 반환
  Ctx->>Ctx: snapshotRef.current = next & setSnapshot(next)
  par 다중 싱크 비동기 전파
    Ctx->>Store: saveSnapshot(next) (로컬 캐시 + Firestore)
    Actions->>Cal: runWithCalendarAuth → 📚 일정을 ✅ 완료로 전환
    Ctx->>Obs: scheduleDailyNoteReconcile (직렬 큐 + dirty 플래그)
  end
```

---

## 5. `state/` 내부의 3대 핵심 동시성 패턴 (주니어 필독)

### 패턴 1. 함수형 `commitSnapshot((prev) => ...)` — 비동기 Stale Snapshot 유실 방어

초기 코드에서는 `toggleTask`나 `addYoutubePlaylist` 같은 비동기 함수들이 클로저에 잡힌 `snapshot` 변수를 직접 읽어 `commitSnapshot(mutate(snapshot))`처럼 호출했습니다.

만약 사용자가 ① 유튜브 재생목록 불러오기(네트워크 1.5초 소요)를 누른 직후, ② 그 1.5초 사이에 다른 할 일 체크박스를 눌렀다면 어떻게 될까요? 1.5초 뒤 재생목록 불러오기가 끝났을 때, 옛날 `snapshot`을 기준으로 새 스냅샷을 덮어쓰면서 **방금 체크한 할 일이 통째로 증발하는 유실 경합(Lost Update Race)**이 일어납니다.

현재 `AppContext.tsx`는 **Mutable Ref(`snapshotRef.current`) + 함수형 업데이터**를 도입해 이 7곳의 경합 지점을 한 번에 제거했습니다.

```ts
// 최신 상태를 항상 snapshotRef.current에서 꺼내 순수 변환 함수에 넘긴다
const commitSnapshot = useCallback(
  (updater: AppDataSnapshot | ((prev: AppDataSnapshot) => AppDataSnapshot)) => {
    const prev = snapshotRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    snapshotRef.current = next;
    setSnapshot(next);
    // 로컬 캐시 + 클라우드 스토어 저장 + 데스크톱/모바일 위젯 동기화
    ...
    return next;
  },
  [...]
);
```

<!-- interactive-slot: id="stale-closure-race-demo" title="Stale Closure 비동기 경합 시뮬레이터" data-source="apps/web-ui/src/state/AppContext.tsx" -->

### 패턴 2. `useObsidianSync.ts`의 직렬 Promise 큐 + Dirty Flag

사용자가 PC 위젯에서 할 일 5개를 1초 만에 "탁, 탁, 탁, 탁, 탁" 연달아 체크하면 Obsidian 데일리 노트 동기화 요청도 5번 발생합니다. 이를 병렬로 디스크에 쏘면 파일 내용이 꼬이거나, 중간 체크 상태가 마지막 체크 상태를 뒤늦게 덮어쓸 수 있습니다.

[useObsidianSync.ts](../../apps/web-ui/src/state/useObsidianSync.ts)는 두 겹의 장치로 이를 막습니다.
1. **`enqueueVaultJob`**: 모든 파일 쓰기 작업(메모 즉시 기록, 데일리 노트 재조정, 주간 리포트 쓰기)을 하나의 Promise 체인 뒤에 한 줄로 세워 **항상 한 번에 하나씩 순서대로** 실행합니다.
2. **`flushScheduledRef` + `dirtyAfterScheduleRef` 재플러시 루프**: 현재 데일리 노트를 디스크에 쓰고 있는 도중에 또 다른 체크가 발생하면 즉시 새 쓰기를 띄우지 않고 `dirtyAfterScheduleRef.current = true` 깃발만 세워둡니다. 진행 중이던 쓰기가 끝난 직후 깃발을 확인해 **가장 최신 스냅샷으로 단 한 번만 추가 플러시**합니다.

### 패턴 3. `useGoogleCalendarSync.ts`의 `runWithCalendarAuth`와 갱신 중복 제거

Google OAuth 액세스 토큰은 보통 1시간이면 만료됩니다. 토큰이 만료된 상태에서 캘린더 조회와 일정 완료 기록이 동시에 실행되면 둘 다 `HTTP 401 Unauthorized`를 맞고 동시에 리프레시 요청을 날릴 위험이 있습니다.

[useGoogleCalendarSync.ts](../../apps/web-ui/src/state/useGoogleCalendarSync.ts)는:
- `googleTokenRefreshRef`에 진행 중인 토큰 갱신 Promise를 캐싱해, 동시에 3개의 캘린더 작업이 401을 만나도 **토큰 갱신 네트워크 요청은 딱 1번만 실행**되고 나머지는 그 결과를 공유합니다.
- `runWithCalendarAuth` 고차 함수로 모든 캘린더 작업을 감싸, 401 발생 시 **갱신 → 단 1회 재시도** 흐름을 일관되게 강제합니다.

---

## 6. `components/` UI 계층: 화면 분해와 "상태 소유 경계" 설계

화면 진입점인 [App.tsx](../../apps/web-ui/src/App.tsx)는 URL 쿼리 파라미터(`?mode=dashboard`, `?mode=quick-memo`, 기본값 `widget`)를 읽어 적절한 화면을 렌더링하며, Android 하드웨어 뒤로가기 커스텀 이벤트(`studydaily:back`)를 수신해 열린 모달 → 대시보드 → 위젯 순으로 자연스럽게 닫습니다.

리팩토링을 통해 두 개의 거대 화면 컴포넌트 역시 섹션·탭 단위로 깔끔하게 쪼개졌습니다.

- [WidgetView.tsx](../../apps/web-ui/src/components/WidgetView.tsx): **1,460줄 → 407줄**
  - `widget/` 4개 섹션: [YouTubeWidgetSection.tsx](../../apps/web-ui/src/components/widget/YouTubeWidgetSection.tsx), [BookWidgetSection.tsx](../../apps/web-ui/src/components/widget/BookWidgetSection.tsx), [PaperWidgetSection.tsx](../../apps/web-ui/src/components/widget/PaperWidgetSection.tsx), [ManualTodoWidgetSection.tsx](../../apps/web-ui/src/components/widget/ManualTodoWidgetSection.tsx)
- [DashboardView.tsx](../../apps/web-ui/src/components/DashboardView.tsx): **1,984줄 → 193줄**
  - `dashboard/` 4개 패널·탭: [YouTubeDashboardPanel.tsx](../../apps/web-ui/src/components/dashboard/YouTubeDashboardPanel.tsx), [CalendarDashboardTab.tsx](../../apps/web-ui/src/components/dashboard/CalendarDashboardTab.tsx), [ObsidianDashboardTab.tsx](../../apps/web-ui/src/components/dashboard/ObsidianDashboardTab.tsx), [SettingsSyncDashboardTab.tsx](../../apps/web-ui/src/components/dashboard/SettingsSyncDashboardTab.tsx) (책·논문 탭은 [BooksDashboardPanel.tsx](../../apps/web-ui/src/components/BooksDashboardPanel.tsx), [PapersDashboardPanel.tsx](../../apps/web-ui/src/components/PapersDashboardPanel.tsx) 재사용)

### 왜 단순히 파일만 쪼개지 않고 "상태 소유권"까지 내려보냈는가?

> [!TIP]
> **주니어 개발자 심화 노트: 상태 위치(State Colocation)가 성능과 버그를 결정한다**
>
> 파일을 4개로 쪼개더라도 모든 `useState`를 부모 컴포넌트에 그대로 남겨두고 props로 내려주기만 하면 "코드 길이만 쪼개진 가짜 모듈화"에 불과합니다. StudyDaily는 **상태를 그 상태가 실제로 쓰이는 가장 가까운 자식 컴포넌트로 내려보냈습니다.**
>
> 1. **타이핑 리렌더링 격리**: [ManualTodoWidgetSection.tsx](../../apps/web-ui/src/components/widget/ManualTodoWidgetSection.tsx)가 `newTodoTitle` 입력 상태를 직접 소유합니다. 사용자가 TODO 입력창에 30글자를 타이핑해도 `WidgetView` 전체(유튜브·책·논문·캘린더 스트립)는 **단 한 번도 리렌더링되지 않습니다.**
> 2. **탭 간 드래프트 격리**: 과거 `DashboardView`가 옵시디언 설정 폼과 Firebase JSON 설정 폼 상태를 한꺼번에 들고 있었을 때는, 4번 탭의 Firebase JSON 입력칸에 잘못된 문법이 남아 있으면 **3번 옵시디언 탭에서 "저장" 버튼을 눌러도 조용히 실패하는 버그**가 있었습니다. 이제 [ObsidianDashboardTab.tsx](../../apps/web-ui/src/components/dashboard/ObsidianDashboardTab.tsx)는 `obsidianDraft`만, [SettingsSyncDashboardTab.tsx](../../apps/web-ui/src/components/dashboard/SettingsSyncDashboardTab.tsx)는 `firebaseJsonInput`만 독립적으로 소유해 이 버그가 구조적으로 불가능해졌습니다.

<!-- interactive-slot: id="render-boundary-visualizer" title="컴포넌트 상태 소유 경계 및 리렌더링 시각화" data-source="apps/web-ui/src/components/WidgetView.tsx" -->

### `components/shared/`: 조용하지만 든든한 공통 인프라

- [useModalDismiss.ts](../../apps/web-ui/src/components/shared/useModalDismiss.ts): 모든 모달(`MemoModal`, `ConfirmDialog`, `QuickAddVideoModal`)이 PC의 `Escape` 키와 Android의 `studydaily:back` 이벤트를 일관되게 처리하도록 통합했습니다. 모달이 이벤트를 처리하면 `e.preventDefault()`를 호출해 상위 `AppShell`이 대시보드까지 같이 닫아버리는 현상을 막습니다.
- [BookCreateForm.tsx](../../apps/web-ui/src/components/shared/BookCreateForm.tsx): 책 추가 폼 검증 결과를 판별 유니온(`{ ok: true; input } | { ok: false; error }`)으로 반환해 TypeScript가 실패 케이스를 강제로 처리하게 합니다.
- [constants.ts](../../apps/web-ui/src/components/shared/constants.ts): 위젯 투명도 상한·하한(`MIN_GLASS_OPACITY`, `MAX_GLASS_OPACITY`) 같은 매직 넘버를 단일 상수로 명명해 UI 슬라이더와 설정 보정 로직의 기준을 일치시켰습니다.

---

## 7. 핵심 요약 체크리스트

- `platformBridge.ts`는 웹·Electron·Android 환경 차이를 숨기고 외부 JSON을 런타임에 검증하는 **유일한 플랫폼 관문**입니다.
- 3,937줄짜리 `AppContext.tsx`를 6개 모듈(`AppContext`, `useStudyActions`, `useObsidianSync`, `useGoogleCalendarSync`, `useAndroidWidgetSync`, `settingsConfig`)로 분해해 책임을 격리했습니다.
- `commitSnapshot((prev) => ...)` 함수형 업데이터, `useObsidianSync`의 직렬 Promise 큐 + Dirty Flag, `useGoogleCalendarSync`의 401 단일 갱신 래퍼가 비동기 경합을 방어합니다.
- 입력 상태(`newTodoTitle`)와 탭 드래프트(`obsidianDraft`, `firebaseJsonInput`)를 각 자식 컴포넌트에 가두어 불필요한 리렌더링과 탭 간 저장 간섭을 없앴습니다.

---

[← 2장: 두뇌 `@study-daily/core`](./02-core-brain.md) | [목차](./README.md) | [다음 챕터: 4장 Windows 셸 `@study-daily/desktop` →](./04-desktop-electron.md)
