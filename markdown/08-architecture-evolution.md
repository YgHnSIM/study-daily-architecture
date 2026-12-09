---
id: ch08-architecture-evolution
chapter: 8
title: "살아있는 아키텍처 교훈: 실제 리팩토링에서 버린 것과 고친 것"
summary: "StudyDaily 코드베이스의 실제 리팩토링과 실전 버그 수정 이력에서 건져 올린 4가지 살아있는 아키텍처 교훈(미사용 추상화 삭제, 배럴 파일 함정, Android WebView fetch Illegal invocation, 크로스 탭 상태 오염)을 Before/After로 해부합니다."
audience: ["zero-base", "junior"]
reading_time_min: 18
prerequisites: ["./02-core-brain.md", "./03-web-ui-state.md"]
interactive_slots: []
prev: "./07-security-and-testing.md"
next: "./09-html-extension-blueprint.md"
codebase_commit: "a1785bf"
---

<a id="ch08"></a>

# Chapter 8. 살아있는 아키텍처 교훈: 실제 리팩토링에서 버린 것과 고친 것

교과서에 나오는 완성된 다이어그램만 보면 아키텍처가 처음부터 완벽하게 하늘에서 뚝 떨어진 것처럼 보이기 쉽습니다. 하지만 진짜 소프트웨어 아키텍처는 **과도한 설계를 과감히 덜어내고, 실제 기기에서 터진 버그의 근본 원인을 구조로 해결하는 과정** 속에서 단단해집니다.

이 장에서는 StudyDaily의 실제 리팩토링(`91307c3`)과 모바일 실기기 버그 수정(`a1785bf`) 과정에서 일어난 **4가지 생생한 케이스 스터디**를 기록합니다.

---

<a id="lesson-1"></a>

## 교훈 1. 아무도 쓰지 않는 추상화(`PluginRegistry`, `CoreEventBus`)는 미래 대비가 아니라 부채다

### Before: "나중에 쓸 것 같아서" 만들어 둔 빈 껍데기
초기 `packages/core`에는 그럴듯한 이름의 모듈 두 개가 있었습니다.
- `PluginRegistry`: 나중에 외부 개발자가 학습 소스 플러그인을 동적으로 꽂을 수 있게 만든 레지스트리
- `CoreEventBus`: 모듈 간 이벤트를 발행/구독(Pub/Sub)으로 느슨하게 연결하려고 만든 이벤트 버스

이름만 들으면 대단히 "엔터프라이즈급 아키텍처" 같아 보였습니다. 하지만 전체 코드베이스를 정밀 감사해 본 결과, **실제 프로덕션 코드에서 이 둘을 호출하는 곳은 단 0곳**이었습니다.

### After: 과감한 삭제와 닫힌 유니온(`TaskSourceType`) 채택
StudyDaily는 미사용 `PluginRegistry`와 `CoreEventBus`를 완전히 삭제하고, 현재 실제로 존재하는 5가지 소스 타입을 닫힌 유니온 `TaskSourceType`으로 직접 연결했습니다.

> [!IMPORTANT]
> **아키텍처 교훈 — YAGNI (You Aren't Gonna Need It)**
>
> 호출자가 0명인 추상화는 공짜가 아닙니다. 코드를 읽는 새 개발자(또는 6개월 뒤의 나)에게 *"어? 여기 플러그인 시스템이 있는데 내가 새 소스를 추가할 때 이걸 써야 하나?"*라는 **인지적 소음**을 만들고, 유지보수·타입 검사·번들 크기 비용을 영구히 청구합니다. **진짜 확장이 필요해지는 두 번째·세 번째 요구사항이 도착했을 때 추상화해도 결코 늦지 않습니다.**

---

<a id="lesson-2"></a>

## 교훈 2. 배럴 파일(`index.ts`) 하나가 초기 웹 번들을 2배로 불린다

### Before: 편의를 위해 모든 것을 한 현관문에 몰아넣다
2장에서 살펴보았듯, 초기 `packages/core/src/index.ts`는 도메인 함수들과 함께 `firebaseStore.ts`까지 한꺼번에 `export *`로 내보내고 있었습니다. 코드 한 줄로 모든 걸 `import { ... } from '@study-daily/core'` 할 수 있으니 편해 보였습니다.

하지만 번들러(Vite) 입장에서 `index.ts`가 `firebase/app`, `firebase/auth`, `firebase/firestore`와 강하게 묶여 있다 보니, **초기 화면 로딩에 필요 없는 554 kB짜리 Firebase SDK가 메인 번들에 통째로 딸려 들어와 초기 JS 번들이 `1,063.36 kB`까지 부풀어 올랐습니다.**

### After: `@study-daily/core/firebase` 서브패스 분리
`package.json`의 `exports` 맵에 `"./firebase"` 전용 서브패스를 신설하고 `index.ts`에서 Firebase 재수출을 제거했습니다. 그 결과:
- Node ESM에서 `packages/core/dist/index.js`를 검증하면 **147개 순수 심볼, Firebase 심볼 0개(`hasFirebase: false`)**로 깨끗하게 유지됩니다.
- 초기 메인 JS 번들이 `1,063.36 kB` → **`489.35 kB`(-54%)**, Gzip 크기가 `275.15 kB` → **`137.63 kB`(-50%)**로 절반 이하로 줄어들었습니다.

> [!TIP]
> **주니어 개발자 심화 노트: 번들 경계는 "파일 구조"가 아니라 "모듈 진입점(`exports`)"이 결정한다**
>
> 무거운 외부 SDK(Firebase, 차트 라이브러리, PDF 렌더러 등)는 절대 코어 배럴 파일(`index.ts`)에서 함께 재수출하지 마세요. 별도 서브패스 엔트리로 분리해 두면, 정적 분석과 `import()` 지연 로드가 완벽하게 작동합니다.

---

<a id="lesson-3"></a>

## 교훈 3. Node 테스트는 통과했는데 Android 실기기에서만 터진 `Illegal invocation` 버그 해부

> [!WARNING]
> **실전 버그 포스트모템 (commit `a1785bf`)**
>
> 실제 Android 스마트폰에 APK를 설치하고 캘린더를 조회하자 상단 배너에 충격적인 빨간 오류가 떴습니다.
>
> `캘린더 조회 실패: Failed to execute 'fetch' on 'Window': Illegal invocation`
>
> 이상한 점은 Vitest 단위 테스트 43개가 모두 초록불로 통과했고, TypeScript 타입 오류도 0건이었다는 것입니다. 도대체 무슨 일이 일어난 걸까요?

### 원인 해부: JavaScript `this` 바인딩의 숨겨진 함정

문제의 코드는 [googleCalendarClient.ts](../../packages/core/src/sinks/googleCalendarClient.ts)(2곳)와 [youtubeSource.ts](../../packages/core/src/sources/youtubeSource.ts)(1곳)에 있었습니다. 테스트 편의를 위해 외부에서 `fetchImpl` 함수를 `params` 객체 안에 담아 넘겨받았습니다.

```ts
// ❌ 버그 코드: params 객체의 메서드처럼 호출!
const res = await params.fetchImpl(url, init);
```

- **Node.js (Vitest)에서 통과한 이유**: 테스트에서 넘긴 가짜 함수 `vi.fn()`이나 Node의 undici `fetch`는 호출 시 `this`가 무엇인지 검사하지 않습니다.
- **Android WebView (실제 Chrome 엔진)에서 터진 이유**: 웹 브라우저의 네이티브 `window.fetch`는 WebIDL 명세상 호출될 때 **`this`가 반드시 `Window` 객체(또는 `undefined`)여야 합니다.** 그런데 `params.fetchImpl(url, init)`처럼 점(`.`) 표기법으로 호출하면 JavaScript 엔진이 **`this`를 `params` 객체로 바인딩**해 버립니다. Chrome WebView는 즉시 *"너 `Window`가 아닌 엉뚱한 객체(`params`) 위에서 `fetch`를 불렀어! Illegal invocation!"*이라며 `TypeError`를 던진 것입니다.

### 해결 및 영구 재발 방지

```ts
// ✅ 수정 코드: 구조 분해로 독립 함수로 꺼내 호출 (this === undefined)
const { fetchImpl } = params;
const res = await fetchImpl(url, init);
```

그리고 단순 수정에서 멈추지 않고, `googleCalendar.test.ts`와 `youtubeSource.test.ts`에 **실제 브라우저 `window.fetch`의 엄격한 리시버 검사를 흉내 내는 회귀 테스트**를 추가했습니다.

```ts
// 테스트용 엄격한 fetch 모킹: this가 globalThis나 undefined가 아니면 즉시 예외!
const strictFetch = function (this: unknown, url: string) {
  if (this !== undefined && this !== globalThis) {
    throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
  }
  ...
};
```

이제 미래에 누군가 실수로 다시 `params.fetchImpl(...)`로 되돌리면, Android 폰에 설치해 보기도 전에 **1초 만에 Vitest가 즉시 잡아냅니다.**

---

<a id="lesson-4"></a>

## 교훈 4. "보이지 않는 상태 공유"가 만든 탭 간 저장 실패 버그

### Before: 1,984줄 `DashboardView`가 모든 탭의 입력값을 한꺼번에 쥐고 있던 시절
초기 `DashboardView.tsx`는 3번 탭(Obsidian 볼트 설정)의 입력값과 4번 탭(Firebase JSON 설정)의 입력값을 부모 컴포넌트 한 곳에서 같이 관리하고, 하나의 거대한 저장 핸들러를 공유했습니다.

그 결과 기묘한 버그가 생겼습니다. 사용자가 4번 탭에서 Firebase JSON을 붙여넣다가 중괄호 하나를 빠뜨린 채 3번 Obsidian 탭으로 이동해 볼트 경로를 고치고 **"저장"** 버튼을 눌렀습니다. 그러자 화면에는 아무 에러도 안 보이는데 **4번 탭의 보이지 않는 JSON 검증이 먼저 실패해 3번 탭의 Obsidian 저장까지 조용히 취소(Silent Abort)**되어 버렸습니다.

### After: 탭별 드래프트 상태 완전 격리
3장에서 살펴본 대로, 리팩토링을 통해 [ObsidianDashboardTab.tsx](../../apps/web-ui/src/components/dashboard/ObsidianDashboardTab.tsx)는 자기만의 `obsidianDraft`만, [SettingsSyncDashboardTab.tsx](../../apps/web-ui/src/components/dashboard/SettingsSyncDashboardTab.tsx)는 자기만의 `firebaseJsonInput`만 소유하도록 분리했습니다.

> [!NOTE]
> **제로베이스 비유: 공용 서류철 vs 개별 서류봉투**
>
> 병원 접수처(3번 탭)와 약국 처방전(4번 탭)을 한 장의 신청서에 묶어두면, 약국 칸에 오타가 났을 때 병원 접수까지 거절됩니다. 서로 독립적인 업무는 각자의 서류봉투(로컬 상태)에 담아야 서로의 실수에 영향을 주지 않습니다.

---

## 핵심 요약 체크리스트

- **덜어내는 용기**: 호출자 0명인 `PluginRegistry`와 `CoreEventBus`를 지워 코드의 신호 대 잡음비를 높였습니다.
- **진입점 분리**: `./firebase` 서브패스 격리로 초기 번들을 54% 줄였습니다.
- **환경 차이의 테스트화**: Android WebView에서만 터진 `Illegal invocation` 버그를 Node 단위 테스트 안으로 끌어와 영구 방어했습니다.
- **상태 격리**: 보이지 않는 탭의 드래프트가 다른 탭의 저장을 망가뜨리지 않도록 상태 소유권을 각 탭으로 내렸습니다.

---

[← 7장: 보안, 경계 방어, 검증 아키텍처](./07-security-and-testing.md) | [목차](./README.md) | [다음 챕터: 9장 향후 HTML 확장 청사진 →](./09-html-extension-blueprint.md)
