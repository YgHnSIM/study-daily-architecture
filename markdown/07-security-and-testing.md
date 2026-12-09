---
id: ch07-security-and-testing
chapter: 7
title: "보안, 경계 방어, 검증(테스트) 아키텍처"
summary: "인증과 인가의 차이, firestore.rules의 UID 테넌트 격리, 3중 경계 방어선(JSON·IPC·파일시스템), 그리고 StudyDaily의 4단계 자동 검증 피라미드를 해설합니다."
audience: ["zero-base", "junior"]
reading_time_min: 18
prerequisites: ["./04-desktop-electron.md", "./06-data-lifecycle.md"]
interactive_slots: []
prev: "./06-data-lifecycle.md"
next: "./08-architecture-evolution.md"
codebase_commit: "a1785bf"
---

<a id="ch07"></a>

# Chapter 7. 보안, 경계 방어, 검증(테스트) 아키텍처

기능이 잘 돌아가는 앱과 **믿고 매일 쓸 수 있는 안전한 앱**을 가르는 차이는 두 가지입니다.
1. **"나쁜 데이터나 권한 없는 요청이 시스템 경계(Boundary)를 넘지 못하게 막는가?"** (보안과 경계 방어)
2. **"코드를 고쳤을 때 기존 기능이 망가지지 않았다는 것을 추측이 아니라 기계적 증거로 증명하는가?"** (검증 아키텍처)

---

## 1. 기초 개념 먼저 잡기: 인증 vs 인가, 경계 검증, 테스트의 종류

> [!NOTE]
> **기초 개념: 인증(Authentication) vs 인가(Authorization), 경계 검증, 테스트 피라미드**
>
> - **인증(Authentication)**: "당신이 정말 홍길동 본인이 맞습니까?"를 확인하는 절차입니다. 공항 출입국 심사대에서 여권을 보여주는 것과 같습니다. (Google 로그인 → `idToken`)
> - **인가(Authorization)**: "홍길동 씨가 이 사물함을 열 권한이 있습니까?"를 확인하는 절차입니다. 비행기 탑승권의 좌석 번호와 내 자리가 맞는지 확인하는 것과 같습니다. (`firestore.rules`, Google Calendar 스코프)
> - **경계 검증(Boundary Validation)**: 내 앱 바깥(인터넷, 로컬 저장소, 다른 프로세스)에서 들어오는 데이터는 언제든 깨지거나 조작될 수 있다고 가정하고, **입구에서 모양과 안전성을 검사**하는 습관입니다.
> - **단위 테스트 / 통합 테스트 / 스모크 테스트**:
>   - **단위 테스트(Unit Test)**: 부품 하나(예: 책 페이지 계산 함수)가 단독으로 정확한지 밀리초 단위로 검사합니다.
>   - **통합 테스트(Integration Test)**: 부품과 실제 환경(예: 실제 디스크 폴더 쓰기)이 맞물려 잘 돌아가는지 검사합니다.
>   - **스모크 테스트(Smoke Test)**: 완성된 앱을 실제로 켜서 "연기가 나지 않고 화면이 정상적으로 뜨는가?"를 확인합니다.

---

## 2. 클라우드 보안의 최후 보루: `firestore.rules`

초보자가 Firebase를 처음 쓸 때 가장 많이 오해하는 사실이 있습니다. *"프론트엔드 코드에 Firebase `apiKey`와 `projectId`가 노출되어 있으면 해킹당하는 것 아닌가요?"*

결론부터 말하면 **Firebase 웹 설정값(`apiKey` 등)은 비밀번호가 아니라 "건물 주소"입니다.** 누구나 주소를 알 수 있기 때문에, 진짜 보안은 클라이언트 화면을 숨기는 것이 아니라 **Firebase 서버 문 앞의 경비 규칙([firestore.rules](../../firestore.rules))**에서 강제해야 합니다.

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

> [!IMPORTANT]
> **왜 존재하는가? — 서버 측 테넌트 격리(Tenant Isolation)**
>
> 단 3줄짜리 규칙이지만 강력합니다.
> - `request.auth != null`: 반드시 Firebase Auth로 정식 로그인한 사용자여야 합니다.
> - `request.auth.uid == userId`: 설령 악의적인 사용자가 다른 사람의 `userId`를 알아내어 직접 HTTP 요청을 쏴도, **토큰에 서명된 본인 `uid`와 경로의 `{userId}`가 일치하지 않으면 Firestore 서버가 즉시 `PERMISSION_DENIED`로 거부**합니다.
> - 명시적으로 허용(`allow`)되지 않은 나머지 모든 경로는 기본 거부(Deny by Default)됩니다.

---

## 3. StudyDaily의 3중 경계 방어선 (Defense in Depth)

TypeScript의 타입 검사는 **컴파일(빌드) 시점에만 존재**하고, 앱이 실제로 실행되는 런타임에는 사라집니다. 따라서 신뢰할 수 없는 외부 경계마다 런타임 방어선을 세 겹으로 쌓아 두었습니다.

| 방어선 | 지키는 경계 | 실제 코드 위치와 방어 기법 | 막아내는 사고 |
| :---: | :--- | :--- | :--- |
| **1선** | **외부 JSON · 로컬 스토리지 · 네트워크 경계** | [platformBridge.ts](../../apps/web-ui/src/bridge/platformBridge.ts) (`parseAppDataSnapshotValue`, `parseStoredGoogleToken`, `parseAndroidPendingActions`), [settingsConfig.ts](../../apps/web-ui/src/state/settingsConfig.ts) (6개 필수 Firebase 키 검증), [http.ts](../../packages/core/src/utils/http.ts) (`fetchWithTimeout`) | 깨진 JSON이나 구버전 캐시 때문에 앱이 부팅 직후 하얀 화면으로 크래시하는 사고, 무한 네트워크 대기 |
| **2선** | **Electron 프로세스 경계 (Renderer ↔ Main)** | [preload.cts](../../apps/desktop/src/preload.cts) (`contextIsolation: true`, `nodeIntegration: false`, 14개 IPC만 노출), [main.ts](../../apps/desktop/src/main.ts) (IPC 페이로드 검증, `shell:open-external`의 `http(s):` 프로토콜 화이트리스트) | 웹뷰 취약점을 통한 임의 파일 접근, `file://`·`cmd:` 로컬 명령 실행 |
| **3선** | **로컬 파일시스템 경계 (Obsidian Vault)** | [obsidianWriter.ts](../../apps/desktop/src/obsidianWriter.ts) (`resolveInsideVault`의 `path.relative` 이탈 차단 + `writeAtomicUtf8` 임시 파일 후 Rename + Single Writer 원칙) | `../../` 경로 이탈(Path Traversal) 공격, 쓰기 도중 정전으로 인한 마크다운 파일 파손, 다중 기기 충돌 복사본 |

---

## 4. StudyDaily의 4단계 자동 검증 피라미드

아키텍처가 아무리 훌륭해도, 검증 수단이 느리거나 없으면 리팩토링은 곧 도박이 됩니다. StudyDaily는 **빠르고 저렴한 검사부터 무겁고 현실적인 검사까지 4단계 피라미드**로 품질을 증명합니다.

```text
               /\
              /  \    4단계: 패키징 & 실환경 스모크
             / 4  \   (격리 Electron DOM 마운트 + Capacitor sync + Gradle APK)
            /------\
           /   3    \ 3단계: 임시 볼트 파일시스템 통합 테스트
          /----------\ (apps/desktop/tests/obsidianWriter.test.mjs)
         /     2      \ 2단계: Vitest 순수 도메인 단위 테스트
        /--------------\ (packages/core 9개 파일 · 43개 테스트, ~1초)
       /       1        \ 1단계: 전 워크스페이스 TypeScript 정적 타입 검사
      /------------------\ (npm run typecheck — 테스트 코드 포함)
```

### 단계별 존재 이유와 실제 검증 범위

1. **1단계 — 정적 타입 검사 (`npm run typecheck`)**:
   - `packages/core` 본 코드뿐만 아니라 **[packages/core/tsconfig.test.json](../../packages/core/tsconfig.test.json)**까지 포함해 테스트 파일의 타입 불일치도 즉시 잡아냅니다.
   - 1장에서 본 모노레포 덕분에 `core`의 인터페이스 필드 이름을 하나 바꾸면 `web-ui`와 `desktop`의 모든 사용처가 몇 초 안에 전수 검사됩니다.
2. **2단계 — Vitest 단위 테스트 (`9`개 파일, `43`개 테스트)**:
   - `packages/core/src/__tests__/` 아래에서 일일 플래너, 책 목표일 역산, 논문 3-Pass, YouTube 시간 예산, Obsidian Safe Merge, 순수 리듀서, Google Calendar 401 전파, 브라우저 엄격 `fetch` 리시버(`this !== globalThis`) 회귀 테스트까지 **외부 네트워크나 브라우저 없이 약 1초 만에** 검증합니다.
3. **3단계 — 임시 볼트 통합 테스트 ([obsidianWriter.test.mjs](../../apps/desktop/tests/obsidianWriter.test.mjs))**:
   - OS의 임시 폴더(`os.tmpdir()`)에 가짜 Obsidian 볼트를 만든 뒤, 실제 디스크 I/O로 데일리 노트 재조정·메모 보존·경로 이탈(`../`) 거부가 완벽히 작동하는지 검증하고 테스트 종료 시 폴더를 자동 정리합니다.
4. **4단계 — 격리된 Electron DOM 스모크 + Android APK 빌드**:
   - `STUDY_DAILY_SMOKE_TEST=1`로 임시 `userData` 디렉터리에서 Electron 앱을 실제 기동해 위젯 창(`8,332`자 DOM)과 대시보드 창(`11,035`자 DOM)이 콘솔/페이지 오류 0건으로 마운트되는지 확인합니다.
   - 모바일은 `cap sync android` 후 Gradle `assembleDebug`로 Java 컴파일과 APK 패키징이 깨지지 않았음을 끝까지 확인합니다.

> [!TIP]
> **주니어 개발자 심화 노트: 왜 테스트 코드까지 `typecheck`에 포함해야 하는가?**
>
> 많은 프로젝트가 `tsconfig.json`에서 `__tests__` 폴더를 제외해 두었다가, 나중에 도메인 타입을 리팩토링했을 때 테스트 픽스처(가짜 데이터)가 옛날 타입 모양으로 썩어가며 거짓 양성(False Positive)을 만드는 함정에 빠집니다. StudyDaily는 `packages/core/tsconfig.test.json`을 루트 `typecheck` 스크립트에 명시적으로 연결해 **테스트 코드도 프로덕션 코드와 똑같은 타입 엄격성**을 유지합니다.

---

## 5. 핵심 요약 체크리스트

- `firestore.rules`는 클라이언트 비밀에 기대지 않고 서버 문 앞에서 `request.auth.uid == userId` 테넌트 격리를 강제합니다.
- JSON/API 파서 → Electron `preload` 14채널 IPC → `obsidianWriter` 경로 이탈·원자적 쓰기로 이어지는 **3중 경계 방어선**을 구축했습니다.
- `typecheck`(테스트 포함) → Vitest 43개 단위 테스트 → 임시 볼트 통합 테스트 → 격리 Electron DOM 스모크 & Gradle APK로 구성된 **4단계 검증 피라미드**가 안전한 리팩토링을 뒷받침합니다.

---

[← 6장: 데이터 생명주기 End-to-End 추적](./06-data-lifecycle.md) | [목차](./README.md) | [다음 챕터: 8장 살아있는 아키텍처 교훈 →](./08-architecture-evolution.md)
