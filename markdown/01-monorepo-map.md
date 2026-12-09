---
id: ch01-monorepo-map
chapter: 1
title: "전체 지도: 모노레포와 4개의 워크스페이스가 나뉜 이유"
summary: "StudyDaily 저장소가 packages/core, apps/web-ui, apps/desktop, apps/mobile 4개의 워크스페이스로 나뉜 구조적 이유와 절대 깨지지 않는 단방향 의존성 규칙을 해설합니다."
audience: ["zero-base", "junior"]
reading_time_min: 15
prerequisites: ["./README.md"]
interactive_slots: []
prev: "./README.md"
next: "./02-core-brain.md"
codebase_commit: "a1785bf"
---

<a id="ch01"></a>

# Chapter 1. 전체 지도: 모노레포와 4개의 워크스페이스가 나뉜 이유

소프트웨어 프로젝트를 처음 열었을 때 가장 먼저 마주치는 것은 수십 개의 폴더와 파일입니다. 초보자는 "어디부터 봐야 하지?"라며 길을 잃기 쉽고, 주니어 개발자도 폴더가 왜 이렇게 쪼개져 있는지 모르면 엉뚱한 곳에 코드를 넣다가 구조 전체를 꼬이게 만듭니다.

이 장에서는 StudyDaily 최상위 폴더가 **왜 정확히 4개의 워크스페이스(Workspace)로 나뉘어 있는지**, 그리고 그 사이에 **어떤 일방통행 법칙**이 흐르고 있는지를 지도를 펼치듯 살펴봅니다.

---

## 1. 기초 개념 먼저 잡기: 모노레포와 워크스페이스

> [!NOTE]
> **기초 개념: 저장소(Repository), 패키지(Package), 모노레포(Monorepo), 의존성(Dependency)**
>
> - **저장소(Repository)**: 프로젝트의 모든 소스 코드와 변경 이력(Git 커밋 기록)을 보관하는 하나의 큰 프로젝트 폴더입니다.
> - **패키지(Package)**: 독립된 역할을 맡고 자기만의 명찰(`package.json`)을 가진 코드 묶음입니다. 레고 블록 한 세트라고 생각하면 됩니다.
> - **모노레포(Monorepo, Monolithic Repository)**: 서로 협력하는 여러 개의 패키지(예: 핵심 로직, 웹 화면, 윈도우 앱, 안드로이드 앱)를 **하나의 Git 저장소 안에 나란히 넣어 관리**하는 방식입니다. StudyDaily의 루트 [package.json](../../package.json)에 적힌 `"workspaces": ["packages/*", "apps/*"]`가 바로 이 선언입니다.
> - **의존성(Dependency)**: "A 패키지가 일하려면 B 패키지의 기능을 불러다 써야 한다"는 관계입니다. `A → B`로 화살표를 그리며, 이때 **A가 B에 의존한다**고 말합니다.

### 왜 저장소를 4개로 찢지 않고 모노레포 하나에 담았을까?

만약 `core`, `web-ui`, `desktop`, `mobile`을 4개의 서로 다른 Git 저장소로 쪼개 두었다면 어떤 일이 벌어질까요?

예를 들어 "논문(Paper)에 `targetDate` 필드를 하나 추가하자"는 작은 기능 변경 하나를 하려면, ① `core` 저장소를 고치고 npm에 새 버전을 배포한 뒤, ② `web-ui` 저장소에서 버전을 올리고, ③ `desktop`과 `mobile` 저장소도 각각 다시 커밋해야 합니다. 1인 또는 소규모 팀에게는 엄청난 마찰입니다.

반면 모노레포에서는 **단 한 번의 커밋**으로 `core`의 타입을 바꾸고, 그 타입을 쓰는 `web-ui`와 `desktop`, `mobile`의 코드가 깨지지 않는지 `npm run typecheck` 한 줄로 즉시 검증할 수 있습니다.

---

## 2. 한눈에 보기: 4개 워크스페이스의 역할 비유

StudyDaily는 **"하나의 두뇌, 하나의 얼굴, 두 개의 몸(집)"** 구조입니다.

| 워크스페이스 폴더 | 패키지 이름 | 일상 비유 | 맡고 있는 유일한 책임 |
| :--- | :--- | :--- | :--- |
| `packages/core` | `@study-daily/core` | **두뇌 (요리 레시피북 & 계산기)** | 오늘 무엇을 공부할지 계산하고, 마크다운 텍스트를 조립하고, 캘린더·Firebase 규칙을 처리하는 **순수 비즈니스 로직** |
| `apps/web-ui` | `@study-daily/web-ui` | **얼굴과 신경망 (UI 화면)** | 사용자가 보고 클릭하는 React 19 + Tailwind v4 화면. 버튼 클릭을 받아 `core`에 계산을 맡기고, OS 기능은 `platformBridge`를 통해 요청 |
| `apps/desktop` | `@study-daily/desktop` | **Windows 집 (데스크톱 셸)** | `web-ui`를 Windows 바탕화면 위젯 창으로 띄우고, Win32 API로 바탕화면에 고정하며, 내 컴퓨터 Obsidian 폴더에 `.md` 파일을 직접 저장하는 Electron 앱 |
| `apps/mobile` | `@study-daily/mobile` | **Android 집 (모바일 셸)** | `web-ui`를 Android WebView(Capacitor) 안에 띄우고, 홈 화면 위젯·빠른 메모·YouTube 공유 팝업·네이티브 Google 로그인을 Java로 제공하는 Android 앱 |

---

## 3. Mermaid #1: 4-워크스페이스 전체 구조와 단방향 의존성 맵

아래 다이어그램에서 **화살표의 방향**을 유심히 보세요. 화살표는 "A가 B를 가져다 쓴다(import한다)"를 뜻합니다. 역방향 화살표는 단 하나도 없습니다.

```mermaid
flowchart TB
  subgraph External["외부 세계 및 운영체제"]
    OS_WIN["Windows OS (Win32 API / 로컬 Obsidian 폴더)"]
    OS_AND["Android OS (홈 위젯 / Intent 공유 / Credential Manager)"]
    CLOUD["외부 클라우드 (Firebase Firestore / Google Calendar / YouTube / arXiv)"]
  end

  subgraph Apps["apps/ — 실행 가능한 플랫폼 껍데기 및 UI"]
    DESKTOP["apps/desktop (@study-daily/desktop)\nElectron Main · Preload · Win32 · Obsidian Writer"]
    MOBILE["apps/mobile (@study-daily/mobile)\nCapacitor · Android Java 홈 위젯 · 네이티브 OAuth"]
    WEBUI["apps/web-ui (@study-daily/web-ui)\nReact 19 · Tailwind v4 · 상태 훅 · platformBridge"]
  end

  subgraph Packages["packages/ — 환경 독립적 공유 두뇌"]
    CORE_MAIN["packages/core (@study-daily/core)\n도메인 타입 · 일일 플래너 · 순수 리듀서 · 포매터"]
    CORE_FB["packages/core/firebase (@study-daily/core/firebase)\n지연 로드 전용 Firebase Auth · Firestore 어댑터"]
  end

  DESKTOP -->|"dist HTML/JS 로드 및 IPC 제공"| WEBUI
  MOBILE -->|"WebView 번들 로드 및 Java 플러그인 제공"| WEBUI
  DESKTOP -->|"도메인 타입 및 포매터 import"| CORE_MAIN
  WEBUI -->|"도메인 로직 및 리듀서 import"| CORE_MAIN
  WEBUI -.->|"Firebase 활성화 시에만 동적 import"| CORE_FB

  DESKTOP -->|"파일 시스템 쓰기 및 창 고정"| OS_WIN
  MOBILE -->|"RemoteViews 및 OAuth 인텐트"| OS_AND
  CORE_MAIN -->|"표준 HTTP fetch 호출"| CLOUD
  CORE_FB -->|"Firestore 실시간 동기화"| CLOUD
```

---

## 4. 왜 이렇게 나눴는가? — 핵심 설계 질문 3가지

이 구조는 보기 좋으라고 나눈 것이 아닙니다. 각 경계를 무너뜨렸을 때 어떤 일이 벌어지는지를 따져보면 존재 이유가 선명해집니다.

### 질문 A. 왜 `packages/core`는 React, Electron, Android를 절대 `import`하면 안 되는가?

> [!IMPORTANT]
> **왜 존재하는가? — 실행 환경 독립성(Environment Independence)**
>
> `packages/core`는 **"브라우저도 없고, Windows도 없고, Android도 없는 순수한 JavaScript/TypeScript 계산 공간"**을 지킵니다. [packages/core/package.json](../../packages/core/package.json)의 `dependencies`를 열어보면 React도, Electron도, Capacitor도 없습니다. 오직 선택적으로 지연 로드되는 `firebase`와 순수 TypeScript 코드만 존재합니다.

만약 `packages/core` 안의 일일 학습량 계산 함수가 `window.localStorage`나 `document.getElementById`, 혹은 Electron의 `fs.writeFileSync`를 직접 호출했다고 가정해 봅시다. 그 순간 세 가지 재앙이 일어납니다.

1. **재사용 불가**: 브라우저용 `window`에 기대는 코드는 Node.js 기반 Electron Main 프로세스에서 실행할 수 없고, 반대로 Node.js의 `fs`에 기대는 코드는 Android WebView에서 즉시 크래시합니다.
2. **테스트 비용 폭증**: "책을 10일 안에 300페이지 읽으려면 하루에 30페이지씩 배정해야 한다"는 단순한 수학 규칙을 테스트하기 위해 브라우저나 Electron 창을 매번 띄워야 합니다. `core`가 순수하기 때문에 StudyDaily는 43개의 핵심 단위 테스트를 Vitest로 **1초 남짓**에 끝냅니다.
3. **규칙 불일치**: PC, 모바일 웹뷰, 테스트 코드가 각자 자기 환경에 맞게 계산 코드를 복사해서 조금씩 고치다 보면 "PC에서는 오늘 3강인데 폰에서는 4강이 뜨는" 버그가 생깁니다.

### 질문 B. 왜 `apps/web-ui`를 데스크톱과 모바일이 공유하는가?

Windows 데스크톱 앱과 Android 모바일 앱의 화면을 완전히 따로(예: Windows는 C# WPF, Android는 Kotlin Jetpack Compose로) 만들었다면, 버튼 하나를 추가하거나 필터 로직을 고칠 때마다 **두 번 구현하고 두 번 버그를 잡아야** 합니다.

StudyDaily는 학습 대시보드와 위젯 UI를 `apps/web-ui` 한 곳에서 **React 19 + Tailwind CSS v4**로 개발합니다. 그런 다음 빌드된 정적 웹 자산(`apps/web-ui/dist/`)을:
- `apps/desktop`은 Electron 브라우저 창(`BrowserWindow`) 안에 그대로 띄우고,
- `apps/mobile`은 Capacitor의 Android WebView(`cap sync android`) 안에 그대로 복사해 띄웁니다.

덕분에 UI 개선 한 번이 **웹 브라우저, Windows 바탕화면 위젯, Android 앱 세 곳에 동시에 반영**됩니다.

### 질문 C. 그럼에도 왜 `apps/desktop`과 `apps/mobile`이라는 껍데기가 따로 필요한가?

웹 브라우저 기술(`web-ui`)만으로는 운영체제 깊숙한 기능을 다룰 수 없기 때문입니다. 웹 브라우저는 보안상 사용자의 하드디스크에 마음대로 파일을 쓸 수 없고, Windows 바탕화면 배경 바로 위에 창을 고정할 수도 없으며, Android 홈 화면 위젯이나 YouTube 앱의 "공유하기" 메뉴에 자신을 등록할 수도 없습니다.

따라서 각 플랫폼의 **고유한 OS 특권**만 최소한으로 분리해 담당하는 셸(Shell)을 둡니다.
- `apps/desktop`: 로컬 파일시스템(Obsidian `.md` 파일 쓰기), Windows Win32 바탕화면 고정, 트레이 아이콘, 로컬 Loopback OAuth 서버.
- `apps/mobile`: Android 홈 화면 네이티브 위젯(`AppWidgetProvider`), 0.3초 만에 뜨는 빠른 메모·YouTube 공유 팝업(`Activity`), Google Play Services 기반 네이티브 로그인.

> [!TIP]
> **주니어 개발자 심화 노트: 의존성 역전(DIP)과 "도메인 코어 → 플랫폼 셸" 경계**
>
> 클린 아키텍처(Clean Architecture)나 헥사고날 아키텍처(Ports & Adapters) 관점에서 보면 StudyDaily의 배치는 교과서적입니다.
> - **안쪽 원(Domain Core)**: `packages/core` — 외부 환경(OS, UI 프레임워크)을 전혀 모릅니다. HTTP 요청이나 저장소가 필요할 때도 `fetchImpl` 함수나 `SyncStore` 인터페이스(Port)만 주입받습니다.
> - **중간 원(Application & UI)**: `apps/web-ui` — `platformBridge.ts`라는 어댑터 계층을 통해 자신이 지금 브라우저인지, Electron인지, Android인지 숨깁니다.
> - **바깥쪽 원(Infrastructure / Shell)**: `apps/desktop`, `apps/mobile` — 실제 파일시스템, Win32 DLL, Android `SharedPreferences`, OS OAuth를 구현(Adapter)해 안쪽에 공급합니다.
>
> 바깥쪽 기술(예: Electron 버전 업그레이드나 Android OAuth SDK 교체)이 바뀌어도 안쪽 `packages/core`의 코드는 단 한 줄도 수정할 필요가 없습니다.

---

## 5. 루트 스크립트로 보는 빌드 순서 (의존성이 곧 빌드 순서)

단방향 의존성 규칙은 프로젝트 최상위 [package.json](../../package.json)의 빌드 명령어 순서에도 그대로 드러납니다.

```text
1. packages/core  빌드 (TypeScript → dist/ ESM 자바스크립트 + 타입 정의 .d.ts)
       ↓
2. apps/web-ui    빌드 (Vite가 @study-daily/core를 묶어 apps/web-ui/dist/ 생성)
       ↓
3a. apps/desktop  빌드 (Electron TypeScript 컴파일 + web-ui/dist/ 로드)
3b. apps/mobile   빌드 (cap sync로 web-ui/dist/를 Android assets에 복사 + Gradle APK 빌드)
```

만약 `core`가 `web-ui`를 참조하는 순환 의존성(Circular Dependency)이 하나라도 생긴다면, "1번을 빌드하려면 2번이 필요하고, 2번을 빌드하려면 1번이 필요한" 교착 상태에 빠져 빌드 자체가 성립하지 않습니다. **깨끗한 단방향 의존성은 곧 예측 가능한 빌드와 빠른 검증의 출발점**입니다.

---

## 6. 핵심 요약 체크리스트

- StudyDaily는 하나의 Git 저장소 안에 4개 워크스페이스(`core`, `web-ui`, `desktop`, `mobile`)를 둔 **모노레포**입니다.
- `packages/core`는 React, Electron, Android를 전혀 모르는 **순수 두뇌**입니다.
- `apps/web-ui`는 데스크톱과 모바일이 함께 쓰는 **공유 화면**이며, OS 전용 기능은 `apps/desktop`과 `apps/mobile` 셸이 각각 맡습니다.
- 의존성 화살표는 항상 **바깥(셸/UI) → 안쪽(Core)** 단방향으로만 흐릅니다.

---

[← 프롤로그](./README.md) | [목차](./README.md) | [다음 챕터: 2장 두뇌 `@study-daily/core` →](./02-core-brain.md)
