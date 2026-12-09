---
id: ch04-desktop-electron
chapter: 4
title: "Windows 바탕화면 셸: @study-daily/desktop (Electron)"
summary: "웹 화면을 Windows 바탕화면 위젯으로 띄우고, contextIsolation 보안 경계 너머로 로컬 Obsidian 파일 쓰기·Win32 바탕화면 고정·로컬 Loopback OAuth·격리된 스모크 테스트를 제공하는 Electron 셸을 해부합니다."
audience: ["zero-base", "junior"]
reading_time_min: 20
prerequisites: ["./03-web-ui-state.md"]
interactive_slots: []
prev: "./03-web-ui-state.md"
next: "./05-mobile-android.md"
codebase_commit: "a1785bf"
---

<a id="ch04"></a>

# Chapter 4. Windows 바탕화면 셸: `@study-daily/desktop` (Electron)

3장에서 만든 `@study-daily/web-ui`는 그 자체로 훌륭한 웹 앱이지만, 일반 크롬 브라우저 안에 갇혀 있으면 할 수 없는 일들이 있습니다.

1. 내 컴퓨터의 `D:\ObsidianVault\` 폴더에 자동으로 `.md` 마크다운 파일을 저장할 수 없습니다.
2. 다른 창을 최소화해도 **Windows 바탕화면 배경 바로 위에 액자처럼 고정**되어 있을 수 없습니다.
3. PC를 켤 때 자동으로 트레이(시계 옆 작은 아이콘)에 상주할 수 없습니다.

이 OS 특권 기능들을 안전하게 제공하기 위해 `web-ui`를 감싸는 Windows 전용 집이 바로 `apps/desktop`(**Electron**)입니다.

---

## 1. 기초 개념 먼저 잡기: 프로세스, Electron Main/Renderer, IPC, FFI

> [!NOTE]
> **기초 개념: 프로세스(Process), Electron Main vs Renderer, IPC, 보안 샌드박스**
>
> - **프로세스(Process)**: 운영체제(Windows) 위에서 독립된 메모리 공간을 가지고 실행되는 하나의 프로그램 작업 단위입니다.
> - **Electron Main 프로세스 (`main.ts`)**: 집주인(관리자) 프로세스입니다. Node.js 환경에서 돌아가며, 파일 읽기/쓰기, 창 생성, 트레이 아이콘, Windows OS API 호출 같은 **모든 강력한 권한**을 가집니다.
> - **Electron Renderer 프로세스 (`web-ui`)**: 집 안의 손님(화면) 프로세스입니다. 크롬 브라우저 엔진 위에서 React UI를 그립니다. 보안상 내 컴퓨터 하드디스크에 직접 접근하지 못하도록 격리(Sandbox)되어 있습니다.
> - **Preload (`preload.cts`)와 IPC(Inter-Process Communication)**: 손님(Renderer)이 집주인(Main)에게 "이 파일 좀 저장해 주세요"라고 부탁할 때 사용하는 **유리창 너머의 좁은 접수 창구**입니다. 허가된 14개 요청 양식만 통과시키고 나머지는 전부 차단합니다.

---

## 2. Mermaid #4: Electron Main / Preload / Renderer IPC 및 옵시디언 볼트 기록 흐름

```mermaid
flowchart LR
  subgraph Renderer["Renderer 프로세스 (격리된 웹뷰 · contextIsolation: true)"]
    WEB["apps/web-ui\nReact UI · platformBridge.ts"]
  end

  subgraph Bridge["Preload 보안 경계 (preload.cts)"]
    API["window.desktopAPI\ncontextBridge로 노출된 14개 IPC 채널"]
  end

  subgraph Main["Main 프로세스 (Node.js · OS 특권 계층)"]
    MAIN["main.ts\nIPC 런타임 페이로드 검증 · 트레이 · 창 관리"]
    SNAP["study-daily-snapshot.json\n로컬 스냅샷 영구 저장"]
    OBS["obsidianWriter.ts\n경로 이탈 검증 · Atomic 임시파일 Rename"]
    WIN32["winDesktopPin.ts\nkoffi FFI → user32.dll 호출"]
    OAUTH["oauthLoopback.ts\n127.0.0.1:0 임시 HTTP 서버 + PKCE"]
  end

  subgraph HostOS["Windows OS 및 외부 서비스"]
    VAULT["로컬 Obsidian Vault (.md 파일)"]
    DESKTOP_LAYER["Windows 바탕화면 (Progman / WorkerW)"]
    GOOGLE["Google OAuth 2.0 서버"]
  end

  WEB -->|"허용된 메서드만 호출"| API
  API <-->|"ipcRenderer.invoke / ipcMain.handle"| MAIN
  MAIN --> SNAP
  MAIN --> OBS --> VAULT
  MAIN --> WIN32 --> DESKTOP_LAYER
  MAIN --> OAUTH <--> GOOGLE
```

---

## 3. `main.ts` & `preload.cts`: 왜 "좁은 14개 창구"만 열어두는가?

### 한눈에 보기
[apps/desktop/src/main.ts](../../apps/desktop/src/main.ts)는 앱의 모든 창(위젯 창, 대시보드 창)과 트레이 아이콘, IPC 핸들러를 총괄하는 관제탑이며, [apps/desktop/src/preload.cts](../../apps/desktop/src/preload.cts)는 웹 UI에 `window.desktopAPI` 객체만 노출하는 보안 검문소입니다.

### 왜 존재하는가?

> [!IMPORTANT]
> **왜 존재하는가? — `contextIsolation: true` + `nodeIntegration: false` 보안 원칙**
>
> 초보자가 Electron 앱을 만들 때 가장 흔히 저지르는 위험한 지름길은 `nodeIntegration: true`를 켜서 React 코드 안에서 바로 `fs.writeFileSync`나 `child_process.exec`를 부르는 것입니다.
>
> 만약 외부 웹사이트 링크나 서드파티 라이브러리, XSS 취약점을 통해 악성 스크립트가 Renderer 화면 안에 단 한 줄이라도 실행되면, 그 스크립트가 사용자의 컴퓨터 전체 파일 삭제나 랜섬웨어 실행까지 곧장 할 수 있게 됩니다.
>
> StudyDaily는 **`nodeIntegration: false`, `contextIsolation: true`**를 엄격하게 지키고, `preload.cts`의 `contextBridge.exposeInMainWorld('desktopAPI', ...)`를 통해 오직 아래 **14개의 명시적 IPC 채널**만 열어둡니다.

### 노출된 14개 IPC 채널 목록

| 영역 | IPC 채널 이름 | 역할 |
| :--- | :--- | :--- |
| **스냅샷 저장소** | `snapshot:load`, `snapshot:save`, `snapshot:changed` | `userData/study-daily-snapshot.json` 읽기/쓰기 및 위젯↔대시보드 창 간 실시간 변경 브로드캐스트 |
| **Obsidian 볼트** | `obsidian:write-memo`, `obsidian:reconcile-daily`, `obsidian:write-weekly`, `obsidian:pick-vault` | 폴더 선택 다이얼로그 및 마크다운 안전 기록 |
| **창·바탕화면 제어** | `window:set-mode`, `window:set-pin-strategy`, `window:open-dashboard` | 항상 위(`floating`) ↔ 바탕화면 고정(`desktop`) 전환, 고정 전략 변경, 대시보드 창 열기 |
| **OS·외부 연동** | `app:set-auto-launch`, `shell:open-external`, `oauth:google-start`, `oauth:google-refresh` | Windows 시작 프로그램 등록, 기본 브라우저로 안전하게 링크 열기, Google OAuth 시작/갱신 |

또한 `main.ts`는 Renderer에서 넘어온 모든 IPC 인자를 믿지 않고 런타임에 검증(예: `shell:open-external`은 `https://` 또는 `http://` URL만 허용하여 로컬 실행 파일 `file://`이나 `cmd:` 스킴 실행을 원천 차단)합니다.

---

## 4. `winDesktopPin.ts`: Windows 바탕화면 배경 위에 위젯을 붙이는 두 가지 전략

### 한눈에 보기
[apps/desktop/src/winDesktopPin.ts](../../apps/desktop/src/winDesktopPin.ts)는 Electron 창을 일반 프로그램 창처럼 Alt+Tab 목록에 띄우지 않고, **Windows 바탕화면 배경화면 바로 위(그리고 아이콘/다른 창들 뒤)**에 포스트잇처럼 붙여주는 모듈입니다.

> [!NOTE]
> **기초 개념: Win32 API와 FFI(`koffi`)**
>
> - **Win32 API (`user32.dll`)**: Windows 운영체제가 창을 만들고, 순서를 바꾸고, 부모 창에 붙이기 위해 내부적으로 제공하는 C 언어 기반 함수 모음입니다.
> - **FFI(Foreign Function Interface)**: JavaScript(Node.js) 코드에서 C/C++로 만들어진 운영체제 라이브러리(`user32.dll`)의 함수를 직접 호출할 수 있게 연결해 주는 통역 라이브러리입니다. StudyDaily는 네이티브 C++ 컴파일 툴체인 없이도 가볍게 동작하는 `koffi`를 사용합니다.

### 왜 두 가지 전략(`bottom-layer` vs `workerw`)이 공존하는가?

> [!IMPORTANT]
> **왜 존재하는가? — Windows 11 24H2 호환성 위기 대응**
>
> Windows에서 바탕화면 위젯을 구현하는 고전적인 기법은 `Progman` 창에 비공개 메시지 `0x052C`를 보내 `WorkerW`라는 배경 레이어 창을 생성한 뒤, `SetParent`로 위젯을 그 자식으로 붙이는 **`workerw` 전략**입니다.
>
> 하지만 **Windows 11 24H2 업데이트 이후** Microsoft가 바탕화면 컴포지터 구조를 변경하면서, 일부 환경에서 `WorkerW`에 붙인 창이 클릭이 먹히지 않거나 바탕화면 뒤로 사라지는 문제가 보고되었습니다.
>
> 그래서 StudyDaily는 두 가지 전략을 모두 구현하고 사용자가 설정에서 즉시 바꿀 수 있게 설계했습니다.
> - **`bottom-layer` (기본값, Win11 24H2 안전)**: `SetParent`로 강제 이식하지 않고, `WS_EX_TOOLWINDOW` 스타일로 작업표시줄·Alt+Tab에서 숨긴 뒤 `SetWindowPos(..., HWND_BOTTOM)`으로 항상 모든 일반 창의 맨 아래(바탕화면 바로 위)에 유지합니다.
> - **`workerw` (고전 방식)**: `FindWindowW("Progman")` → `SendMessageTimeoutW(0x052c)` → `EnumWindows`로 `SHELLDLL_DefView` 옆의 `WorkerW`를 찾아 `SetParent`로 부착합니다.

---

## 5. `obsidianWriter.ts`: Single Writer 원칙, Atomic Write, 경로 이탈 방어

### 한눈에 보기
[apps/desktop/src/obsidianWriter.ts](../../apps/desktop/src/obsidianWriter.ts)는 `@study-daily/core`의 `obsidianFormatter.ts`가 만들어 준 마크다운 문자열을 **실제 내 PC의 Obsidian 볼트 폴더에 안전하게 기록하는 유일한 파일 기록기**입니다.

### 왜 존재하는가? — 3가지 핵심 불변 규칙

> [!IMPORTANT]
> **왜 존재하는가? — Single Writer(단일 기록자) 아키텍처**
>
> StudyDaily는 PC와 스마트폰 둘 다에서 사용하지만, **Obsidian `.md` 파일에 직접 쓰는 주체는 오직 PC 데스크톱(`obsidianWriter.ts`) 단 하나**로 제한합니다.
>
> 만약 Android 앱도 클라우드 드라이브(Syncthing, Google Drive, Obsidian Sync) 폴더에 동시에 `.md` 파일을 쓰고 PC도 동시에 쓴다면 어떻게 될까요? 두 기기가 1초 차이로 같은 날짜의 `2026-12-09.md`를 수정하는 순간, **`2026-12-09 (conflicted copy).md` 같은 동기화 충돌 파일이 쏟아져** 볼트가 엉망이 됩니다.
>
> 대신 모바일은 오직 **Firebase Firestore 스냅샷만 갱신**하고, PC 앱이 깨어났을 때 최신 스냅샷을 읽어 `obsidianWriter.ts` 한 곳에서만 멱등하게 `.md` 파일을 갱신하는 **Single Writer** 구조를 채택했습니다.

### 파일 손상과 해킹을 막는 2중 안전장치

1. **원자적 쓰기 (`writeAtomicUtf8`)**:
   기존 `2026-12-09.md` 파일에 바로 덮어쓰다가 정전이나 앱 강제 종료가 나면 파일이 반쯤 잘려 영구 손상될 수 있습니다. `obsidianWriter.ts`는 먼저 같은 폴더에 임시 파일(`.tmp`)을 완전히 써서 디스크에 기록한 뒤, OS의 원자적 `rename` 연산으로 원본 파일과 단숨에 교체합니다.
2. **경로 이탈 방어 (`resolveInsideVault`)**:
   만약 악의적이거나 잘못된 노트 제목에 `../../../../Windows/System32/evil.md` 같은 상위 폴더 이동 문자(`..`)가 섞여 있다면 볼트 바깥의 중요 파일을 덮어쓸 위험(Path Traversal 취약점)이 있습니다.
   `resolveInsideVault`는 `path.resolve`로 절대 경로를 계산한 뒤 `path.relative(vaultRoot, targetPath)`가 `..`로 시작하거나 드라이브가 다르면 즉시 예외를 던져 볼트 바깥 접근을 100% 차단합니다.

---

## 6. `oauthLoopback.ts`: 데스크톱 앱에서 구글 로그인을 안전하게 완료하는 법

> [!NOTE]
> **기초 개념: OAuth 2.0 Loopback과 PKCE (`S256`)**
>
> - **OAuth 2.0**: 내 구글 비밀번호를 StudyDaily 앱에 직접 알려주지 않고, Google 공식 로그인 화면에서 "캘린더 접근 허용"을 누르면 Google이 임시 출입증(액세스 토큰)만 발급해 주는 표준 인증 방식입니다.
> - **Loopback (`127.0.0.1:0`)**: Google은 보안상 Electron 내장 브라우저 안에서의 로그인을 막아두었습니다. 대신 StudyDaily가 내 PC 안에서만 열리는 임시 우체통(`http://127.0.0.1:<랜덤포트>`)을 잠깐 열고, 사용자의 정식 크롬/엣지 브라우저로 로그인을 유도한 뒤, 로그인 완료 우편물(인가 코드)을 내 PC 우체통으로 돌려받는 방식입니다.
> - **PKCE (`S256`)**: 로그인을 시작할 때 비밀 암호(`code_verifier`)의 해시값(`code_challenge`)을 Google에 먼저 보내고, 나중에 코드를 토큰으로 바꿀 때 원본 비밀 암호를 증명해 중간 가로채기 공격을 막는 보안 장치입니다.

[apps/desktop/src/oauthLoopback.ts](../../apps/desktop/src/oauthLoopback.ts)는:
1. OS가 비어있는 포트를 자동 배정하도록 `127.0.0.1`의 포트 `0`에 임시 HTTP 서버를 띄웁니다.
2. 무작위 `state`(CSRF 위조 요청 방어)와 PKCE `code_verifier`/`code_challenge`를 생성하고, `access_type=offline`(리프레시 토큰 발급용)을 포함해 기본 브라우저를 엽니다.
3. 콜백 요청이 도착하면 `state` 일치 여부를 검증한 뒤 인가 코드를 Google 토큰 엔드포인트로 교환해 `idToken`, `accessToken`, `refreshToken`을 반환하고, 임시 서버를 즉시 닫습니다.

---

## 7. `trayIcon.ts` & 격리된 Electron DOM 스모크 테스트 (`STUDY_DAILY_SMOKE_TEST=1`)

[apps/desktop/src/trayIcon.ts](../../apps/desktop/src/trayIcon.ts)는 시스템 트레이 아이콘과 우클릭 메뉴(위젯 보이기/숨기기, 대시보드 열기, 바탕화면 고정 전환, 종료)를 관리합니다. 트레이에서 모드를 바꾸면 `study-daily-snapshot.json`을 갱신하고 열려 있는 모든 창에 `snapshot:changed` 이벤트를 브로드캐스트해 UI 상태를 일치시킵니다.

### 실전 엔지니어링: 라이브 앱과 충돌하지 않는 자동 스모크 테스트

> [!WARNING]
> **실전 버그 & 방어 사례: `process_singleton_win.cc` 싱글 인스턴스 잠금 충돌**
>
> Electron 앱은 사용자가 아이콘을 두 번 눌렀을 때 위젯이 두 개 뜨지 않도록 `app.requestSingleInstanceLock()`을 사용합니다. 그런데 평소 내 PC 바탕화면에 StudyDaily 위젯이 켜져 있는 상태에서 빌드 검증용 스모크 테스트(`STUDY_DAILY_SMOKE_TEST=1`)를 돌리면, **이미 실행 중인 라이브 앱이 `userData` 잠금을 쥐고 있어서 테스트 프로세스가 `Error code: 32`로 즉시 종료되는 문제**가 발생했습니다.
>
> 이를 해결하기 위해 `main.ts`는 `STUDY_DAILY_SMOKE_TEST=1` 환경 변수가 켜져 있을 때:
> 1. `requestSingleInstanceLock()`을 호출하기 **직전에** `app.setPath('userData', 임시디렉터리)`로 격리된 폴더를 지정해 라이브 위젯과 충돌하지 않게 합니다.
> 2. 위젯 창과 대시보드 창을 실제로 로드해 `#root` DOM에 React 화면이 정상 마운트되었는지(실제 검증 수치: 위젯 `8,332`자, 대시보드 `11,035`자)와 콘솔/페이지 오류가 0건인지 자동 검증합니다.
> 3. 테스트 종료(`will-quit`) 시 생성했던 임시 `userData` 디렉터리를 흔적 없이 삭제합니다.

---

## 8. 핵심 요약 체크리스트

- Electron은 **Main(OS 특권)**과 **Renderer(격리된 웹 UI)** 프로세스로 분리되며, `preload.cts`가 단 14개의 IPC 채널만 허용하는 보안 경계 역할을 합니다.
- `winDesktopPin.ts`는 `koffi` Win32 FFI로 Windows 11 24H2에 안전한 `bottom-layer`와 고전 `workerw` 두 가지 바탕화면 고정 전략을 지원합니다.
- `obsidianWriter.ts`는 **Single Writer 원칙**, **임시 파일 후 원자적 Rename**, **`path.relative` 경로 이탈 방어**로 사용자의 Obsidian 볼트를 보호합니다.
- `oauthLoopback.ts`는 `127.0.0.1:0` 임시 서버 + PKCE(`S256`) + `state` 검증으로 데스크톱 Google 로그인을 안전하게 처리합니다.

---

[← 3장: 얼굴과 신경망 `@study-daily/web-ui`](./03-web-ui-state.md) | [목차](./README.md) | [다음 챕터: 5장 Android 셸 `@study-daily/mobile` →](./05-mobile-android.md)
