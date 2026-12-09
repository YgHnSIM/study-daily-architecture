---
id: ch06-data-lifecycle
chapter: 6
title: "데이터 생명주기 End-to-End 추적 (실전 시나리오 4선)"
summary: "앞선 1~5장에서 배운 4개 워크스페이스가 실제 사용자 행동 앞에서 어떻게 하나의 오케스트라처럼 협력하는지 4가지 End-to-End 시나리오와 Desktop/Android OAuth 2.0 비교 시퀀스로 추적합니다."
audience: ["zero-base", "junior"]
reading_time_min: 20
prerequisites: ["./02-core-brain.md", "./03-web-ui-state.md", "./04-desktop-electron.md", "./05-mobile-android.md"]
interactive_slots: []
prev: "./05-mobile-android.md"
next: "./07-security-and-testing.md"
codebase_commit: "a1785bf"
---

<a id="ch06"></a>

# Chapter 6. 데이터 생명주기 End-to-End 추적 (실전 시나리오 4선)

지금까지 우리는 자동차의 엔진(`core`), 계기판과 핸들(`web-ui`), 윈도우 차체(`desktop`), 안드로이드 차체(`mobile`)를 부품별로 분해해서 살펴보았습니다. 이제 시동을 걸고 **실제 사용자가 버튼을 눌렀을 때 데이터가 시작점부터 끝점까지 어떤 길을 따라 여행하는지** 네 가지 실전 시나리오로 따라가 보겠습니다.

> [!NOTE]
> **제로베이스 입문자 읽기 팁**
>
> 이 장은 앞선 2~5장의 내용을 하나로 꿰어주는 **"종합 지도"**입니다. 각 시나리오의 번호를 따라가며 "아, 그래서 `core`에 리듀서가 있었고, `web-ui`에 직렬 큐가 있었고, `desktop`이 Single Writer 역할을 맡는구나!"라는 연결 고리를 느껴 보세요.

---

## 시나리오 1. PC 바탕화면 위젯에서 YouTube 강의 완료 체크 시 벌어지는 7단계 연쇄 반응

사용자가 Windows 바탕화면 위젯에서 `딥러닝 기초 3강 (18분)` 옆의 체크박스를 클릭했습니다. 눈앞에서는 0.05초 만에 체크 표시가 켜지지만, 내부에서는 **7단계의 정교한 연쇄 반응**이 일어납니다.

1. **UI 이벤트 수신 (`YouTubeWidgetSection.tsx`)**: 체크박스 클릭 핸들러가 `useStudyActions.ts`의 `toggleTaskCompletion(task)`를 호출합니다.
2. **함수형 상태 커밋 (`AppContext.tsx` + `snapshotMutations.ts`)**: `commitSnapshot((prev) => toggleTaskCompletionInSnapshot(prev, task, todayStr))`가 실행됩니다. `prev`는 클로저 옛날 값이 아니라 항상 `snapshotRef.current`에서 꺼낸 최신 상태입니다. 순수 리듀서는 해당 영상의 `completed`를 `true`로 바꾸고 `completedTasks` 맵에 완료 기록을 추가한 **새 불변 스냅샷**을 반환합니다.
3. **즉각적인 UI 재계산 (`dailyPlanner.ts`)**: `setSnapshot(next)`로 React가 새 상태를 받으면 `deriveDailyPlan(next, todayStr)`가 완료 카운트와 진행률 링을 즉시 다시 계산해 화면에 그립니다.
4. **로컬 디스크 영구 저장 (`platformBridge.ts` → `preload.cts` → `main.ts`)**: `desktopAPI.saveSnapshot(next)` IPC가 호출되어 Electron Main 프로세스가 `userData/study-daily-snapshot.json`에 기록하고, 만약 대시보드 창도 열려 있다면 `snapshot:changed`로 즉시 동기화합니다.
5. **클라우드 실시간 동기화 (`FirebaseSyncStore.saveSnapshot`)**: Firebase 로그인 상태라면 `stripUndefined`로 정제된 스냅샷이 Firestore 문서 `users/{uid}/state/snapshot`에 업로드됩니다. 몇 초 안에 사용자의 스마트폰에도 변경이 전파됩니다.
6. **Google Calendar 타임블록 전환 (`useGoogleCalendarSync.ts` + `googleCalendarClient.ts`)**: `runWithCalendarAuth` 안에서 `extendedProperties.private.studyDailyTaskId`가 일치하는 오늘의 `📚 딥러닝 기초 3강` 일정을 찾아 `✅ 딥러닝 기초 3강` 완료 이벤트로 자동 갱신합니다. (토큰이 만료돼 HTTP 401이 돌아오면 자동으로 리프레시 후 1회 재시도합니다.)
7. **Obsidian 데일리 노트 안전 병합 (`useObsidianSync.ts` → `obsidianFormatter.ts` → `obsidianWriter.ts`)**: `enqueueVaultJob` 직렬 큐가 실행되어 기존 `2026-12-09.md`를 읽고, 사용자의 일기 본문은 건드리지 않은 채 `<!-- study-daily:log:start/end -->` 블록만 최신 완료 목록으로 치환한 뒤, 임시 파일 → 원자적 `rename`으로 디스크에 기록합니다.

---

## 시나리오 2. 지하철 오프라인 모바일 위젯 체크 + 빠른 메모 → 귀가 후 PC Obsidian 자동 저장

이 시나리오는 **"네트워크가 없는 모바일 + Single Writer PC"** 구조가 어떻게 단 한 건의 데이터도 잃지 않고 하나로 수렴하는지 보여줍니다.

1. **오프라인 체크 (지하철 안)**: 사용자가 스마트폰 홈 화면 위젯에서 `운영체제 p.41-60` 체크박스를 탭합니다. `StudyWidgetProvider` → `StudyWidgetStore.toggleTaskAndQueueAction()`이 `synchronized` 잠금 아래 `snapshot_json`을 낙관적으로 토글하고 `pending_actions_json`에 `toggle` 액션을 추가합니다.
2. **오프라인 빠른 메모**: 이어서 위젯의 메모 아이콘을 누릅니다. WebView 없이 0.2초 만에 `QuickMemoActivity` 팝업이 뜨고, 사용자가 `"페이지 테이블 다단계 구조 핵심 정리"`라고 입력 후 저장합니다. `StudyWidgetStore.queueQuickMemo()`가 `pending_actions_json` 끝에 `memo` 액션을 추가합니다.
3. **온라인 복귀 및 모바일 앱 실행**: 지하철에서 내려 StudyDaily 앱을 엽니다. `useAndroidWidgetSync.ts`가 `StudyWidgetPlugin.consumePendingActions()`를 호출해 큐에 쌓여있던 `[toggle, memo]` 2개 액션을 원자적으로 회수합니다.
4. **동일한 Core 리듀서 리플레이**: `useAndroidWidgetSync`는 각 액션을 `commitSnapshot` 안에서 `snapshotMutations.ts`의 `toggleTaskCompletionInSnapshot`, `saveTaskMemoInSnapshot`으로 순서대로 재생합니다. 모바일 앱 자체 로직이 아니라 **PC와 똑같은 순수 리듀서**를 거치므로 책의 `currentPage` 증가와 메모 구조가 100% 동일하게 반영됩니다.
5. **클라우드 업로드 & 위젯 재투영**: 갱신된 스냅샷이 Firestore에 저장되고, `buildCompactWidgetSnapshot(next)`가 다시 Android `SharedPreferences`로 내려가 홈 위젯 캐시를 최신화합니다.
6. **귀가 후 PC 자동 플러시 (Single Writer)**: 집에서 Windows PC를 켜면 Electron 앱의 `FirebaseSyncStore.subscribe()`가 Firestore의 최신 스냅샷을 수신합니다. PC의 `useObsidianSync.ts`가 변경을 감지해 `obsidianWriter.ts`를 호출하고, 사용자가 지하철에서 적은 메모 노트와 데일리 노트 로그가 **충돌 복사본 없이** PC Obsidian 볼트에 자동으로 생성됩니다.

---

## 시나리오 3. 모바일 YouTube 앱에서 "공유 → StudyDaily"로 영상 담기

1. **OS 공유 인텐트 수신**: YouTube 앱에서 흥미로운 강의를 보고 "공유 → StudyDaily"를 선택합니다. Android OS가 `ACTION_SEND` 인텐트로 `ShareVideoActivity.java`를 즉시 띄웁니다.
2. **링크 자동 분류 및 백그라운드 제목 조회**: `ShareVideoActivity`가 `youtu.be/...` 또는 `youtube.com/watch?v=...` URL을 감지해 영상 모드로 전환하고, 백그라운드 스레드에서 YouTube oEmbed API로 영상 제목을 가져와 `volatile fetchedTitleHint`에 채웁니다.
3. **큐 적재 후 즉시 복귀**: 사용자가 "추가"를 누르면 `StudyWidgetStore.appendPendingAction()`이 `add_video` 액션을 `pending_actions_json`에 저장하고 팝업이 바로 닫혀 YouTube 시청 흐름이 끊기지 않습니다.
4. **앱 복귀 시 자동 병합**: 다음에 StudyDaily 앱을 열면 `useAndroidWidgetSync`가 `add_video`를 리플레이해 개별 YouTube 학습 목록에 등록하고, Firestore를 통해 PC 바탕화면 위젯에도 즉시 나타납니다. (arXiv 링크나 DOI를 공유했을 때도 똑같은 파이프라인으로 `add_paper` 액션이 흘러 논문 목록에 추가됩니다.)

---

## 시나리오 4. 앱 최초 부팅 시 로컬 캐시 vs 데모 데이터 vs 클라우드 덮어쓰기 방지

> [!IMPORTANT]
> **왜 이 시나리오가 결정적인가? — "새 기기 로그인 시 빈 데이터로 클라우드를 날리는 참사" 방어**
>
> 클라우드 동기화 앱에서 가장 치명적인 버그는, 사용자가 새 PC나 폰에 앱을 처음 설치하고 로그인했을 때 **"새 기기의 빈 데모 스냅샷"이 서버의 소중한 기존 학습 기록을 덮어써 버리는 사고**입니다.

StudyDaily는 `AppContext.tsx`의 부팅 상태 머신과 `FirebaseSyncStore`의 캐시 구분 로직으로 이 사고를 3중으로 막습니다.

1. **초기 부팅 판별 (`getInitialBootState`)**: 앱이 켜질 때 로컬 저장소(`study-daily-snapshot.json` 또는 `localStorage`)에 저장된 스냅샷이 있으면 즉시 화면에 띄워 체감 부팅 속도를 높입니다. 저장된 값이 없고 과거에 클라우드와 연결된 이력(`cloudLinked` 플래그)이 있다면, 성급하게 데모 데이터를 "진짜 데이터"로 확정해 업로드하지 않고 서버 동기화 완료를 기다립니다.
2. **서버 우선 조회 (`FirebaseSyncStore.loadSnapshot`)**: Firebase 로그인 직후에는 로컬 캐시만 믿지 않고 `getDocFromServer(this.docRef)`로 서버 최신 문서를 먼저 요청합니다. 서버에 문서가 존재하면 무조건 서버 스냅샷을 채택합니다.
3. **`!snap.metadata.fromCache` 가드**: 서버에 정말로 문서가 없는 최초 신규 사용자일 때만 초기 스냅샷을 업로드합니다. 이때 반드시 `if (!snap.metadata.fromCache)` 조건을 확인합니다. **오프라인 상태라서 로컬 캐시에 문서가 비어 보인 것(`fromCache === true`)을 "서버에도 데이터가 없다"고 착각해 덮어쓰는 치명적 실수를 원천 차단**하는 핵심 안전장치입니다.

---

## Mermaid #6: OAuth 2.0 인증 비교 시퀀스 (Desktop Loopback vs Android Native)

마지막으로, 똑같은 "Google 로그인 & 캘린더 권한 획득"이 Windows와 Android에서 어떻게 다른 OS 보안 규칙을 존중하며 동일한 결과(`idToken` + `accessToken`)로 수렴하는지 나란히 비교해 보겠습니다.

```mermaid
sequenceDiagram
  box Windows Desktop (Electron + Loopback)
    participant D_UI as web-ui (platformBridge)
    participant D_MAIN as oauthLoopback.ts (127.0.0.1:0)
    participant D_BR as 시스템 기본 브라우저
  end
  participant G as Google OAuth / Play Services
  box Android Mobile (Capacitor + Java)
    participant A_UI as web-ui (platformBridge)
    participant A_PLG as StudyWidgetPlugin.java
    participant A_SYS as CredentialManager + AuthClient
  end

  Note over D_UI,D_BR: 경로 A — Windows Desktop (PKCE S256 + Loopback)
  D_UI->>D_MAIN: desktopAPI.startGoogleOAuth()
  D_MAIN->>D_MAIN: 127.0.0.1:0 임시 서버 시작 + state/PKCE 생성
  D_MAIN->>D_BR: Google OAuth URL 열기 (access_type=offline)
  D_BR->>G: 사용자 로그인 및 스코프 동의
  G-->>D_MAIN: http://127.0.0.1:PORT/callback?code=...&state=...
  D_MAIN->>D_MAIN: state 검증 후 code + code_verifier 교환
  D_MAIN->>G: POST /token
  G-->>D_MAIN: idToken + accessToken + refreshToken
  D_MAIN-->>D_UI: 토큰 반환 후 임시 서버 종료

  Note over A_UI,A_SYS: 경로 B — Android Mobile (2단계 네이티브 API)
  A_UI->>A_PLG: StudyWidget.startGoogleOAuth()
  A_PLG->>A_SYS: 1단계 CredentialManager (GetSignInWithGoogleOption)
  A_SYS->>G: 원탭 계정 선택
  G-->>A_PLG: Google idToken 반환
  A_PLG->>A_SYS: 2단계 Identity.getAuthorizationClient (Calendar/YouTube 스코프)
  A_SYS->>G: 권한 인가 (필요 시 MainActivity 동의 런처 실행)
  G-->>A_PLG: Google accessToken 반환
  A_PLG-->>A_UI: idToken + accessToken 반환

  Note over D_UI,A_UI: 공통 종착점: signInWithGoogleIdToken()으로 Firebase Auth 로그인 완료
```

두 플랫폼의 내부 구현은 완전히 다르지만, `platformBridge.ts` 밖으로 나오는 결과물은 똑같이 `{ idToken, accessToken }`으로 통일됩니다. 이것이 바로 1장에서 강조한 **플랫폼 경계 추상화의 힘**입니다.

---

## 핵심 요약 체크리스트

- 체크박스 클릭 한 번이 `순수 리듀서 → 로컬 저장 → Firestore → Google Calendar → PC Obsidian`까지 일관되게 전파됩니다.
- 모바일 오프라인 조작은 `pending_actions_json` 큐를 거쳐 나중에 `core`의 동일한 리듀서로 리플레이되므로 기기 간 규칙 불일치가 없습니다.
- 앱 부팅 시 `cloudLinked`와 `!snap.metadata.fromCache` 가드가 빈 로컬 캐시로 클라우드 데이터를 덮어쓰는 사고를 차단합니다.
- Desktop(Loopback + PKCE)과 Android(CredentialManager + AuthorizationClient)는 각 OS의 권장 보안 방식으로 OAuth를 수행한 뒤 `platformBridge`에서 하나의 인터페이스로 합쳐집니다.

---

[← 5장: Android 네이티브 셸 `@study-daily/mobile`](./05-mobile-android.md) | [목차](./README.md) | [다음 챕터: 7장 보안, 경계 방어, 검증 아키텍처 →](./07-security-and-testing.md)
