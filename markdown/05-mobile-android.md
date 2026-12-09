---
id: ch05-mobile-android
chapter: 5
title: "Android 네이티브 셸과 홈 위젯: @study-daily/mobile (Capacitor + Java)"
summary: "React 웹 앱을 Android WebView로 감싸는 Capacitor 하이브리드 구조와 함께, 홈 위젯·빠른 메모·YouTube 공유 팝업·Google 로그인을 순수 Java 네이티브로 구현한 아키텍처 이유와 동시성 방어를 해부합니다."
audience: ["zero-base", "junior"]
reading_time_min: 22
prerequisites: ["./03-web-ui-state.md", "./04-desktop-electron.md"]
interactive_slots: []
prev: "./04-desktop-electron.md"
next: "./06-data-lifecycle.md"
codebase_commit: "a1785bf"
---

<a id="ch05"></a>

# Chapter 5. Android 네이티브 셸과 홈 위젯: `@study-daily/mobile` (Capacitor + Java)

4장에서 Windows 데스크톱이 Electron을 통해 OS 특권을 얻었다면, Android 스마트폰에서는 **`apps/mobile` (Capacitor + Java)**가 그 역할을 맡습니다.

그런데 `apps/mobile` 안쪽을 들여다보면 아주 흥미로운 이중 구조를 발견하게 됩니다.
- **메인 앱 화면**은 `apps/web-ui`(React 웹 앱)를 그대로 Android WebView 안에서 띄웁니다.
- 반면 **홈 화면 위젯, 빠른 메모 팝업, YouTube/논문 공유 팝업, Google 로그인**은 React가 아니라 **순수 Android Java 코드(7개 클래스)**로 직접 작성되어 있습니다.

왜 굳이 Java 코드를 7개나 따로 짰을까요? 이 질문의 답을 이해하면 모바일 하이브리드 아키텍처의 핵심 트레이드오프를 완전히 꿰뚫게 됩니다.

---

## 1. 기초 개념 먼저 잡기: WebView, Capacitor, RemoteViews, Intent, 스레드

> [!NOTE]
> **기초 개념: WebView, 하이브리드 앱(Capacitor), `RemoteViews`, `SharedPreferences`, `Intent`**
>
> - **WebView(웹뷰)**: 모바일 앱 화면 안에 내장할 수 있는 "주소창 없는 크롬 브라우저 부품"입니다.
> - **Capacitor(커패시터)**: 우리가 만든 웹 앱(`apps/web-ui/dist/`)을 Android APK 안에 포장해 WebView로 띄우고, JavaScript와 Android Java 코드가 서로 함수를 부를 수 있게 다리(Plugin Bridge)를 놓아주는 프레임워크입니다.
> - **`RemoteViews` & `AppWidgetProvider`**: Android 홈 화면(런처)에 붙는 위젯은 일반 앱 화면과 다른 프로세스(홈 런처)가 대신 그려줍니다. 보안과 메모리 제약 때문에 Android는 홈 위젯에서 WebView나 React를 실행하는 것을 아예 금지하고, 제한된 네이티브 UI 설계도(`RemoteViews`)만 허용합니다.
> - **`SharedPreferences`**: Android 앱이 가벼운 키-값(Key-Value) 문자열을 로컬 디스크에 빠르게 읽고 쓰는 초경량 보관함입니다.
> - **`Intent`(인텐트)**: Android 앱들끼리 "YouTube 앱에서 이 영상 링크를 StudyDaily로 공유해 줘!"처럼 작업과 데이터를 넘겨주는 공식 편지 봉투입니다.

---

## 2. 왜 홈 위젯·빠른 메모·공유 팝업은 React가 아니라 Java 네이티브인가?

> [!IMPORTANT]
> **왜 존재하는가? — OS 제약 + 0.3초 즉시 반응(Zero WebView Boot) 원칙**
>
> 만약 빠른 메모나 YouTube 공유 버튼을 누를 때마다 메인 Capacitor WebView 전체를 띄웠다면 어떤 사용자 경험이 되었을까요?
> 1. **홈 화면 위젯은 애초에 WebView가 불가능**: Android OS가 홈 런처 안에 브라우저 엔진을 넣는 것을 원천 차단합니다.
> 2. **부팅 지연(Cold Start) 제거**: 지하철에서 YouTube 영상을 보다가 "공유 → StudyDaily"를 눌렀는데 WebView와 React, Firebase가 부팅되느라 3~4초간 흰 화면이 뜬다면 사용자는 다시는 그 기능을 쓰지 않습니다. 순수 Java `Activity`(`QuickMemoActivity`, `ShareVideoActivity`)는 WebView를 아예 올리지 않고 **0.2~0.3초 만에 팝업이 뜨고 저장 직후 닫힙니다.**
> 3. **오프라인 내성**: 비행기 모드나 지하철 터널에서도 네이티브 팝업은 즉시 `SharedPreferences`의 오프라인 큐에 작업을 적재하고 끝냅니다.

---

## 3. Android Java 7개 클래스의 역할 지도

`apps/mobile/android/app/src/main/java/com/studydaily/app/` 아래의 7개 파일은 각각 뚜렷한 단일 책임을 가집니다.

| Java 클래스 | 일상 비유 | 맡고 있는 핵심 책임 |
| :--- | :--- | :--- |
| [MainActivity.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/MainActivity.java) | **정문 로비 & 안전 경비원** | Capacitor `BridgeActivity` 상속, `StudyWidgetPlugin` 등록, 상단 노치·키보드 `WindowInsets` 여백 보정, 하드웨어 뒤로가기 → JS `studydaily:back` 전달, Google OAuth 동의창 런처 호스팅 |
| [StudyWidgetStore.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/StudyWidgetStore.java) | **자물쇠 달린 오프라인 사물함** | `SharedPreferences("study_daily_widget")`에 경량 스냅샷(`snapshot_json`)과 오프라인 작업 큐(`pending_actions_json`)를 `synchronized` 잠금으로 안전하게 읽고 쓰기 |
| [StudyWidgetProvider.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/StudyWidgetProvider.java) | **홈 화면 게시판 관리자** | Android 홈 위젯 갱신, 체크박스 탭 브로드캐스트 수신(낙관적 즉시 토글 + 큐 적재), 메모 버튼 탭 시 `QuickMemoActivity` 실행 |
| [StudyWidgetRemoteViewsService.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/StudyWidgetRemoteViewsService.java) | **위젯 목록 인쇄기** | `StudyWidgetStore`의 오늘 할 일 목록을 Android 홈 위젯의 스크롤 가능한 `ListView`(`RemoteViewsFactory`) 행으로 변환 |
| [QuickMemoActivity.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/QuickMemoActivity.java) | **포스트잇 메모 팝업** | WebView 부팅 없이 즉시 뜨는 네이티브 대화상자. 사용자가 메모를 입력하고 저장하면 `StudyWidgetStore.queueQuickMemo()`에 적재 후 즉시 종료 |
| [ShareVideoActivity.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/ShareVideoActivity.java) | **링크 분류 우체통** | YouTube·브라우저의 `ACTION_SEND` 공유 인텐트를 받아 YouTube URL / arXiv / DOI를 자동 판별하고, 백그라운드에서 제목 힌트를 조회한 뒤 `add_video` 또는 `add_paper` 큐에 적재 |
| [StudyWidgetPlugin.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/StudyWidgetPlugin.java) | **JS ↔ Java 통역사** | Capacitor 커스텀 플러그인(`@CapacitorPlugin(name = "StudyWidget")`). 웹 UI가 스냅샷 저장, 큐 회수, 네이티브 Google 로그인/토큰 갱신을 호출하는 4개 창구 제공 |

---

## 4. Mermaid #5: Android 홈 위젯 오프라인 체크 → 리플레이 → PC 옵시디언 반영 시퀀스

이 다이어그램은 StudyDaily 아키텍처의 백미인 **"오프라인 모바일 네이티브 조작 → 웹뷰 리플레이 → 클라우드 → PC Single Writer"** 전체 흐름을 보여줍니다.

```mermaid
sequenceDiagram
  actor User as 사용자 (지하철 오프라인)
  participant Widget as StudyWidgetProvider (홈 위젯)
  participant Store as StudyWidgetStore (SharedPreferences)
  participant Plugin as StudyWidgetPlugin (Capacitor Bridge)
  participant Sync as useAndroidWidgetSync (web-ui)
  participant Core as snapshotMutations (core 순수 리듀서)
  participant FB as Firebase Firestore
  participant PC as PC Desktop (useObsidianSync + obsidianWriter)

  User->>Widget: 홈 위젯에서 할 일 체크박스 탭 (오프라인)
  Widget->>Store: toggleTaskAndQueueAction() [synchronized]
  Store->>Store: snapshot_json 낙관적 즉시 토글 + pending_actions_json에 toggle 추가
  Widget-->>User: 0.1초 만에 체크된 UI로 즉시 갱신

  Note over User,PC: 나중에 온라인 복귀 후 StudyDaily 앱 실행
  Sync->>Plugin: consumePendingActions()
  Plugin->>Store: consumePendingActionsJson() [원자적 읽기 후 비우기]
  Store-->>Sync: [{ type: "toggle", taskId, completed, ... }]
  Sync->>Core: commitSnapshot((prev) => toggleTaskCompletionInSnapshot(prev, ...))
  Core-->>Sync: 새 AppDataSnapshot
  Sync->>FB: FirebaseSyncStore.saveSnapshot(next)
  Sync->>Plugin: saveWidgetSnapshot(buildCompactWidgetSnapshot(next))

  FB-->>PC: onSnapshot 실시간 푸시 수신
  PC->>PC: useObsidianSync 직렬 큐 → obsidianWriter.ts 원자적 Safe Merge
```

---

## 5. 핵심 Java 모듈 내부 설계 깊게 파기

### 5.1 `MainActivity.java`: 웹뷰와 Android 시스템의 자연스러운 융합

웹 앱을 단순히 WebView에 띄우기만 하면 모바일 사용자가 즉시 불편함을 느끼는 지점이 두 군데 있습니다.
1. **노치(Display Cutout)·상태바·가상 키보드 겹침**: `MainActivity.java`는 `ViewCompat.setOnApplyWindowInsetsListener`로 시스템 상태바, 펀치홀 노치, IME 소프트 키보드 높이를 계산해 WebView 컨테이너의 패딩을 실시간 보정합니다.
2. **하드웨어 뒤로가기 버튼**: 기본 설정대로 두면 모달이 열려 있을 때 Android 뒤로가기 버튼을 누르는 순간 앱 전체가 툭 꺼져버립니다. `MainActivity.java`는 뒤로가기 콜백을 가로채 WebView에 `window.dispatchEvent(new CustomEvent('studydaily:back', { cancelable: true }))`를 먼저 쏩니다. 3장에서 본 `useModalDismiss.ts`나 `App.tsx`가 모달·대시보드를 닫으며 `e.preventDefault()`를 호출하면 앱이 종료되지 않고, 더 이상 닫을 화면이 없을 때만 기본 종료 동작을 수행합니다.

### 5.2 `StudyWidgetStore.java`: 낙관적 업데이트 + `synchronized` 동시성 방어

> [!NOTE]
> **기초 개념: 스레드(Thread)와 `synchronized` / `volatile`**
>
> - **스레드(Thread)**: 하나의 프로그램 프로세스 안에서 동시에 일을 처리하는 여러 명의 일꾼입니다. 예를 들어 UI 화면을 그리는 일꾼(메인 스레드)과 인터넷에서 제목을 받아오는 일꾼(백그라운드 스레드)이 따로 뜁니다.
> - **`synchronized`**: 여러 일꾼이 동시에 같은 사물함(`SharedPreferences`)을 열어 내용을 읽고 수정하다가 서로의 작업을 덮어쓰지 못하도록, **한 번에 한 일꾼만 열쇠를 쥐고 들어가게 줄을 세우는 자물쇠**입니다.
> - **`volatile`**: 백그라운드 일꾼이 바꾼 변수 값(`fetchedTitleHint`)을 메인 UI 일꾼이 옛날 CPU 캐시 값으로 착각하지 않고 **항상 최신 메모리 값으로 즉시 보도록 보장**하는 표시입니다.

사용자가 홈 위젯에서 할 일을 탭하면, `StudyWidgetStore.toggleTaskAndQueueAction()`은 한 번의 `synchronized` 잠금 안에서 **두 가지 일을 동시에 처리**합니다.
1. **`snapshot_json` 낙관적(Optimistic) 갱신**: 위젯 화면에 당장 체크 표시가 찍히도록 캐시된 스냅샷의 완료 상태를 즉시 뒤집습니다.
2. **`pending_actions_json` 이벤트 큐 적재**: 나중에 메인 앱이 켜졌을 때 `core`의 순수 리듀서(`snapshotMutations.ts`)가 공식적으로 처리할 수 있도록 `{ type: "toggle", ... }` 작업 기록을 큐 끝에 붙입니다.

그리고 메인 앱이 `consumePendingActionsJson()`을 호출하면 역시 `synchronized` 잠금 아래에서 큐를 통째로 꺼내고 빈 배열로 비우므로, **같은 오프라인 체크가 두 번 중복 적용되거나 유실되는 레이스 컨디션을 차단**합니다.

### 5.3 `ShareVideoActivity.java`: YouTube · arXiv · DOI 지능형 파싱과 비동기 제목 힌트

[ShareVideoActivity.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/ShareVideoActivity.java)는 사용자가 다른 앱에서 "공유 → StudyDaily"를 눌렀을 때 전달된 텍스트에서 세 종류의 학습 자료를 자동으로 식별합니다.
- **YouTube 영상**: `youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtube-nocookie.com`, `youtu.be` 링크를 인식해 `add_video`로 분류합니다.
- **arXiv 논문**: `arxiv.org/abs/...`, `arXiv:2401.12345` 접두사 형태를 우선 매칭하고, 텍스트에 `http(s)://` URL이 없을 때만 문장 속 순수 arXiv 번호 토큰(`2401.12345`)을 유연하게 추출합니다(다른 일반 웹사이트 URL 속 숫자 패턴을 논문으로 오인하는 버그를 막기 위한 설계).
- **DOI 논문**: `10.xxxx/...` 형식의 학술 논문 식별자를 인식해 `add_paper`로 분류합니다.

팝업이 열리는 즉시 백그라운드 스레드에서 YouTube oEmbed 또는 Semantic Scholar API로 제목을 조회해 `volatile fetchedTitleHint`에 채워두므로, 사용자가 저장 버튼을 누를 때 제목을 직접 타이핑하지 않아도 깔끔한 제목이 자동 입력됩니다.

### 5.4 `StudyWidgetPlugin.java`: Android 네이티브 Google 로그인 (Credential Manager + AuthorizationClient)

웹 브라우저용 `signInWithPopup`은 Android WebView 안에서 Google 보안 정책(`disallowed_useragent`)에 막히거나 새 탭 전환 시 세션이 끊깁니다. 그래서 [StudyWidgetPlugin.java](../../apps/mobile/android/app/src/main/java/com/studydaily/app/StudyWidgetPlugin.java)는 Android 공식 네이티브 인증 파이프라인을 2단계로 조합합니다.

1. **1단계 — 신원 인증 (`CredentialManager` + `GetSignInWithGoogleOption`)**: Android 시스템 계정을 띄워 원탭으로 Google **`idToken`**을 발급받습니다. 이 `idToken`은 이후 `web-ui`가 Firebase Auth의 `signInWithGoogleIdToken()`에 넘겨 Firestore 로그인을 완료하는 데 씁니다.
2. **2단계 — API 권한 인가 (`Identity.getAuthorizationClient`)**: Google Calendar 및 YouTube 읽기 스코프에 대한 **`accessToken`**을 발급받습니다. 최초 동의 화면이 필요하면 `MainActivity`의 `ActivityResultLauncher<IntentSenderRequest>`를 통해 네이티브 동의 창을 띄우며, 동시 요청 충돌은 `PENDING_OAUTH_LOCK` 동기화 블록으로 직렬화합니다.

> [!TIP]
> **주니어 개발자 심화 노트: 왜 인증(`idToken`)과 인가(`accessToken`)를 두 단계로 나눴는가?**
>
> 최신 Google Android 인증 가이드라인에서는 사용자 로그인(Authentication — "너는 누구인가?", Credential Manager)과 외부 API 접근 허가(Authorization — "캘린더를 수정해도 되는가?", AuthorizationClient)를 명확히 분리합니다. 덕분에 `refreshGoogleAccessToken()`을 호출할 때는 다시 로그인 팝업을 띄우지 않고도 백그라운드에서 `AuthorizationClient`만으로 만료된 캘린더 액세스 토큰을 조용히 재발급받을 수 있습니다.

---

## 6. 핵심 요약 체크리스트

- `apps/mobile`은 메인 UI를 `web-ui`(Capacitor WebView)로 공유하되, **OS 제약(홈 위젯)과 0.3초 즉시 반응(빠른 메모·공유 팝업)**이 필요한 4가지 접점만 순수 Java로 구현한 실용적 하이브리드 구조입니다.
- `StudyWidgetStore.java`는 `SharedPreferences` + 낙관적 업데이트 + `pending_actions_json` 큐 + `synchronized` 잠금으로 오프라인 위젯 조작을 안전하게 버퍼링합니다.
- `MainActivity.java`는 노치/키보드 `WindowInsets` 보정과 `studydaily:back` 커스텀 이벤트 전달로 웹뷰가 네이티브 앱처럼 자연스럽게 동작하게 만듭니다.
- `StudyWidgetPlugin.java`는 `CredentialManager`(`idToken`)와 `AuthorizationClient`(`accessToken`)를 조합해 Android WebView 제약을 정면으로 우회합니다.

---

[← 4장: Windows 셸 `@study-daily/desktop`](./04-desktop-electron.md) | [목차](./README.md) | [다음 챕터: 6장 데이터 생명주기 End-to-End 추적 →](./06-data-lifecycle.md)
