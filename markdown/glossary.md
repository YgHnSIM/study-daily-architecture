---
id: appendix-glossary
chapter: 10
title: "부록: 제로베이스 핵심 용어 사전 (Glossary)"
summary: "StudyDaily 아키텍처 해설서 전편에 등장하는 40개 핵심 개발·아키텍처 용어를 비개발자 친화적 설명, 일상 비유, 그리고 등장 챕터 링크와 함께 정리한 사전입니다."
audience: ["zero-base", "junior"]
reading_time_min: 12
prerequisites: []
interactive_slots: []
prev: "./09-html-extension-blueprint.md"
next: null
codebase_commit: "a1785bf"
---

<a id="glossary"></a>

# 부록: 제로베이스 핵심 용어 사전 (Glossary)

본문을 읽다가 낯선 개발 용어가 나오면 언제든 이곳으로 돌아와 10초 만에 뜻을 확인하세요. 향후 [9장 HTML 학습 웹페이지](./09-html-extension-blueprint.md)로 확장할 때는 이 파일이 본문 **자동 용어 툴팁(Hover Popover)**의 데이터 원천으로도 사용됩니다.

---

## 1. 프로젝트 구조 · 빌드 · 모듈

| 용어 | 비개발자 친화적 설명 & 일상 비유 | 등장 챕터 |
| :--- | :--- | :---: |
| **모노레포 (Monorepo)** | 서로 협력하는 여러 패키지(`core`, `web-ui`, `desktop`, `mobile`)를 하나의 Git 저장소 안에 함께 보관·관리하는 구조. 한 지붕 아래 여러 부서가 모인 본사 건물과 같습니다. | [1장](./01-monorepo-map.md) |
| **워크스페이스 (Workspace)** | 모노레포 안에서 각자 독립된 `package.json`을 가진 하위 프로젝트 단위. | [1장](./01-monorepo-map.md) |
| **의존성 (Dependency)** | A 모듈이 동작하기 위해 B 모듈의 코드를 가져다 써야 하는 관계 (`A → B`). StudyDaily는 항상 바깥(셸/UI)에서 안쪽(`core`)으로만 흐르는 단방향 의존성을 지킵니다. | [1장](./01-monorepo-map.md) |
| **번들링 (Bundling)** | 수십~수백 개의 코드 파일을 브라우저가 빠르게 내려받을 수 있도록 몇 개의 최적화된 JS 파일로 묶는 작업(Vite 담당). | [2장](./02-core-brain.md) |
| **배럴 파일 (Barrel File)** | 폴더 안의 여러 파일 기능을 한 파일(`index.ts`)에서 모아 다시 내보내는 현관문. 무거운 SDK까지 함께 내보내면 초기 번들이 불어나는 함정이 생깁니다. | [2장](./02-core-brain.md), [8장](./08-architecture-evolution.md) |
| **서브패스 익스포트 (Subpath Export)** | 하나의 패키지에 기본 입구(`@study-daily/core`) 외에 별도 전용 입구(`@study-daily/core/firebase`)를 열어 무거운 기능을 격리하는 기법. | [2장](./02-core-brain.md), [8장](./08-architecture-evolution.md) |
| **코드 스플리팅 (Code Splitting)** | 당장 필요 없는 큰 기능(Firebase SDK 등)을 별도 청크 파일로 떼어두고, 실제로 필요할 때만 지연 로드(Lazy Load)해 초기 로딩을 빠르게 만드는 최적화. | [2장](./02-core-brain.md) |
| **YAGNI** | *"You Aren't Gonna Need It (지금 당장 필요하지 않다)"*의 약자. 실제 쓰임이 없는 추상화를 미리 만들어 두면 자산이 아니라 유지보수 부채가 된다는 원칙. | [8장](./08-architecture-evolution.md) |

---

## 2. 도메인 모델 · 함수형 설계 · 데이터 동기화

| 용어 | 비개발자 친화적 설명 & 일상 비유 | 등장 챕터 |
| :--- | :--- | :---: |
| **단일 진실 공급원 (SSOT)** | Single Source of Truth. 여러 곳에 중복 복사해 두지 않고, 오직 한 곳(`AppDataSnapshot`)만을 공식 원본으로 삼는 설계 원칙. | [2장](./02-core-brain.md), [9장](./09-html-extension-blueprint.md) |
| **닫힌 유니온 (Closed Union)** | 허용되는 값의 종류를 정확히 몇 가지로 못 박아 둔 TypeScript 타입(예: 5가지 `TaskSourceType`). 오타나 분기 누락을 컴파일 시점에 잡아냅니다. | [2장](./02-core-brain.md) |
| **순수 함수 (Pure Function)** | 같은 입력을 주면 언제나 같은 출력을 반환하고, 외부 상태(파일, 네트워크, 전역 변수)를 몰래 바꾸지 않는 계산기 같은 함수. | [2장](./02-core-brain.md) |
| **불변성 (Immutability)** | 기존 객체 안의 값을 직접 고쳐 쓰지 않고, 변경 사항이 반영된 새 복사본 객체를 만들어 돌려주는 원칙. | [2장](./02-core-brain.md) |
| **리듀서 (Reducer)** | `(현재 스냅샷, 변경 액션) → 새 스냅샷` 형태로 상태 전이를 표현하는 순수 함수(`snapshotMutations.ts`). | [2장](./02-core-brain.md), [3장](./03-web-ui-state.md) |
| **저장 상태 vs 파생 상태** | 원본 사실만 DB에 보관하고(저장 상태), "오늘 할 일 목록·진행률"처럼 계산으로 얻을 수 있는 값은 매번 순수 함수로 산출(파생 상태)하는 전략. | [2장](./02-core-brain.md) |
| **멱등성 (Idempotency)** | 같은 작업을 1번 실행하든 100번 반복 실행하든 결과가 완전히 똑같은 성질. Obsidian 데일리 노트 재조정의 핵심 원리. | [2장](./02-core-brain.md) |
| **Safe Merge (안전 병합)** | `<!-- study-daily:log:start/end -->` 주석 마커 사이 구간만 교체하여 사용자가 직접 쓴 글과 프런트매터를 100% 보존하는 문서 갱신 기법. | [2장](./02-core-brain.md), [4장](./04-desktop-electron.md) |
| **싱글 라이터 (Single Writer)** | 충돌 파일 생성을 막기 위해 실제 로컬 Obsidian 파일에 쓰는 주체를 오직 PC 데스크톱 앱 한 곳으로 제한하는 아키텍처 원칙. | [4장](./04-desktop-electron.md), [6장](./06-data-lifecycle.md) |
| **원자적 쓰기 (Atomic Write)** | 원본 파일을 직접 덮어쓰지 않고 임시 파일에 끝까지 쓴 뒤 한 번에 이름 바꾸기(`rename`)로 교체해, 쓰기 도중 끊겨도 파일이 반쪽 나지 않게 지키는 기법. | [4장](./04-desktop-electron.md) |
| **지수 백오프 (Exponential Backoff)** | 네트워크 재연결이 실패할 때 2초 → 4초 → 8초 → 15초처럼 대기 시간을 점차 늘리며 서버 부하 없이 자동 복구를 시도하는 전략. | [2장](./02-core-brain.md) |
| **시간 복잡도 `O(1)` vs `O(N)`** | 데이터가 $N$개 있을 때 `O(N)`은 처음부터 끝까지 훑어 시간이 늘어나지만, `O(1)`은 사전(Map) 색인으로 데이터 양과 무관하게 즉시 찾아냅니다. | [2장](./02-core-brain.md) |

---

## 3. React UI · 상태 관리 · 동시성

| 용어 | 비개발자 친화적 설명 & 일상 비유 | 등장 챕터 |
| :--- | :--- | :---: |
| **컴포넌트 (Component)** | 화면을 이루는 재사용 가능한 UI 블록(카드, 탭, 모달 등). | [3장](./03-web-ui-state.md) |
| **리렌더링 (Re-render)** | 상태가 바뀔 때 React가 해당 컴포넌트와 그 자식들의 화면을 다시 계산해 갱신하는 과정. | [3장](./03-web-ui-state.md) |
| **커스텀 훅 (Custom Hook)** | 상태와 부수 효과 로직을 `use...` 함수로 묶어 관심사를 깔끔하게 분리하는 React 패턴. | [3장](./03-web-ui-state.md) |
| **상태 위치 (State Colocation)** | 상태를 무조건 최상단에 두지 않고, 그 상태가 실제로 쓰이는 가장 가까운 자식 컴포넌트에 두어 불필요한 리렌더링과 간섭 버그를 막는 원칙. | [3장](./03-web-ui-state.md), [8장](./08-architecture-evolution.md) |
| **클로저 (Closure) & Stale Snapshot** | 함수가 만들어질 당시의 옛날 변수 값을 붙잡고 있는 현상. 비동기 완료 시점에 옛날 스냅샷을 기준으로 덮어쓰면 최신 변경이 증발합니다. | [3장](./03-web-ui-state.md) |
| **비동기 경합 (Race Condition)** | 동시에 출발한 두 작업의 완료 순서에 따라 결과가 꼬이거나 앞선 수정이 덮어써지는 버그. | [3장](./03-web-ui-state.md) |
| **직렬 Promise 큐** | 여러 비동기 파일 쓰기 요청이 동시에 겹치지 않도록 Promise 체인 뒤에 한 줄로 세워 순서대로 실행하는 패턴(`enqueueVaultJob`). | [3장](./03-web-ui-state.md) |
| **어댑터 / 브리지 패턴** | 서로 다른 플랫폼(웹, Electron, Android)의 제각각인 인터페이스를 하나의 통일된 API(`platformBridge.ts`)로 감싸는 설계 패턴. | [3장](./03-web-ui-state.md) |
| **`this` 바인딩 / `Illegal invocation`** | JS에서 함수를 `obj.fn()`처럼 부르면 `this`가 `obj`로 묶이는데, 브라우저의 네이티브 `window.fetch`는 `this`가 `Window`가 아니면 보안/규격 예외를 던집니다. | [2장](./02-core-brain.md), [8장](./08-architecture-evolution.md) |

---

## 4. 데스크톱(Electron) · 모바일(Android) · OS

| 용어 | 비개발자 친화적 설명 & 일상 비유 | 등장 챕터 |
| :--- | :--- | :---: |
| **프로세스 (Process)** | OS 위에서 독립된 메모리를 가지고 실행되는 프로그램 단위. Electron은 Main(관리자)과 Renderer(화면) 프로세스로 나뉩니다. | [4장](./04-desktop-electron.md) |
| **Context Isolation & Preload** | Renderer 웹 화면이 OS/Node.js 권한에 직접 닿지 못하게 격리하고, `preload.cts`가 허가한 좁은 API(`desktopAPI`)만 건네주는 Electron 보안 모델. | [4장](./04-desktop-electron.md) |
| **IPC (프로세스 간 통신)** | 격리된 Renderer 프로세스와 특권 Main 프로세스가 메시지를 주고받는 공식 통신 통로(StudyDaily는 14개 채널 사용). | [4장](./04-desktop-electron.md) |
| **FFI (`koffi`) & Win32 API** | JS 코드에서 Windows 운영체제의 C 라이브러리(`user32.dll`) 함수를 직접 호출해 바탕화면 고정 등을 수행하는 연결 기술. | [4장](./04-desktop-electron.md) |
| **WebView & Capacitor** | 모바일 앱 안에 내장되는 크롬 브라우저 부품(WebView)과, 웹 앱을 감싸 네이티브 Java 기능과 이어주는 프레임워크(Capacitor). | [5장](./05-mobile-android.md) |
| **`RemoteViews` & `AppWidgetProvider`** | Android 홈 화면 런처에 위젯 UI를 그려 넣기 위한 네이티브 전용 뷰 시스템(WebView 사용 불가). | [5장](./05-mobile-android.md) |
| **`SharedPreferences`** | Android 앱이 가벼운 키-값 데이터를 로컬에 빠르게 저장·조회하는 경량 저장소(`snapshot_json`, `pending_actions_json`). | [5장](./05-mobile-android.md) |
| **`Intent` (`ACTION_SEND`)** | Android 앱끼리 작업 요청이나 공유 링크를 전달하는 OS 표준 메시지 봉투. | [5장](./05-mobile-android.md) |
| **스레드, `synchronized`, `volatile`** | 하나의 프로세스 안의 동시 실행 일꾼(스레드)들이 공유 데이터를 망가뜨리지 않게 줄 세우는 잠금(`synchronized`)과 최신 메모리 가시성 보장(`volatile`). | [5장](./05-mobile-android.md) |
| **낙관적 업데이트 (Optimistic Update)** | 서버 응답이나 메인 앱 부팅을 기다리지 않고, 사용자 탭 즉시 화면을 먼저 바꾼 뒤 백그라운드/큐로 동기화하는 반응성 기법. | [5장](./05-mobile-android.md) |

---

## 5. 보안 · 인증 · 테스트

| 용어 | 비개발자 친화적 설명 & 일상 비유 | 등장 챕터 |
| :--- | :--- | :---: |
| **인증(AuthN) vs 인가(AuthZ)** | 인증은 "너는 누구인가?(신원 확인, `idToken`)", 인가는 "이 리소스에 접근할 권한이 있는가?(권한 확인, `accessToken`·`firestore.rules`)". | [5장](./05-mobile-android.md), [7장](./07-security-and-testing.md) |
| **OAuth 2.0 Loopback & PKCE** | 데스크톱 앱이 임시 로컬 서버(`127.0.0.1:0`)와 일회용 해시 증명(`S256`)을 사용해 기본 브라우저에서 안전하게 구글 로그인을 끝내는 표준 규격. | [4장](./04-desktop-electron.md), [6장](./06-data-lifecycle.md) |
| **경로 이탈 (Path Traversal)** | `../../` 같은 상위 폴더 기호를 끼워 넣어 허용된 볼트 폴더 바깥의 시스템 파일을 읽거나 덮어쓰려는 보안 위협(`path.relative`로 방어). | [4장](./04-desktop-electron.md), [7장](./07-security-and-testing.md) |
| **테넌트 격리 (Tenant Isolation)** | 여러 사용자가 같은 클라우드 DB를 쓰더라도 `request.auth.uid == userId` 규칙으로 서로의 데이터를 완전히 차단하는 보안 구조. | [7장](./07-security-and-testing.md) |
| **경계 검증 (Boundary Validation)** | 외부에서 들어온 JSON, IPC 인자, 파일 경로를 신뢰하지 않고 입구에서 런타임에 모양과 안전성을 검사하는 방어 습관. | [3장](./03-web-ui-state.md), [7장](./07-security-and-testing.md) |
| **스모크 테스트 (Smoke Test)** | 완성된 앱을 실제로 실행해 화면(`#root` DOM)이 크래시와 콘솔 오류 없이 정상 기동하는지 확인하는 최종 점검 테스트. | [4장](./04-desktop-electron.md), [7장](./07-security-and-testing.md) |

---

[← 9장: 향후 HTML 확장 청사진](./09-html-extension-blueprint.md) | [목차](./README.md)
