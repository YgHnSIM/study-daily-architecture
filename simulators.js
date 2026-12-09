// Interactive Architecture Simulators for StudyDaily Learning Web Page
(function () {
  const SAMPLE_VIDEOS = [
    { id: 'vid-1', title: '1강. 신경망 역전파 직관', minutes: 14 },
    { id: 'vid-2', title: '2강. 옵티마이저와 학습률', minutes: 18 },
    { id: 'vid-3', title: '3강. 트랜스포머 어텐션', minutes: 26 },
    { id: 'vid-4', title: '4강. 레이어 정규화 비교', minutes: 15 },
    { id: 'vid-5', title: '5강. 파인튜닝과 LoRA', minutes: 22 },
  ];

  function createFrame(slot, title, source) {
    slot.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'sim-header';
    header.innerHTML =
      `<p class="sim-title">${title}</p>` +
      (source ? `<span class="sim-source">${source}</span>` : '');
    const body = document.createElement('div');
    body.className = 'sim-body';
    slot.append(header, body);
    return body;
  }

  // 1. Daily Queue Simulator (Ch. 2 - dailyPlanner.ts)
  function mountDailyQueueSimulator(slot, title, source) {
    const body = createFrame(slot, title, source);
    body.innerHTML = `
      <div class="sim-grid-2">
        <div class="sim-panel">
          <p class="sim-panel-title">저장 상태 입력 (원천 사실만 변경)</p>
          <div class="sim-control-group">
            <label class="sim-control-label" for="sim-book-pages">
              <span>책 남은 페이지</span>
              <output id="sim-book-pages-out">180p</output>
            </label>
            <input id="sim-book-pages" class="sim-range" type="range" min="20" max="420" step="10" value="180">
          </div>
          <div class="sim-control-group" style="margin-top:12px;">
            <label class="sim-control-label" for="sim-book-days">
              <span>목표일까지 남은 공부 요일</span>
              <output id="sim-book-days-out">9일</output>
            </label>
            <input id="sim-book-days" class="sim-range" type="range" min="1" max="30" step="1" value="9">
          </div>
          <div class="sim-control-group" style="margin-top:12px;">
            <label class="sim-control-label" for="sim-yt-budget">
              <span>YouTube 하루 시간 예산</span>
              <output id="sim-yt-budget-out">35분</output>
            </label>
            <input id="sim-yt-budget" class="sim-range" type="range" min="15" max="90" step="5" value="35">
          </div>
        </div>

        <div class="sim-panel">
          <p class="sim-panel-title">deriveDailyPlan() 실시간 파생 결과</p>
          <ul class="sim-task-list" id="sim-derived-list"></ul>
          <p id="sim-derived-summary" style="margin:12px 0 0;font-size:0.875rem;color:var(--ink-muted);"></p>
        </div>
      </div>
    `;

    const pagesEl = body.querySelector('#sim-book-pages');
    const daysEl = body.querySelector('#sim-book-days');
    const budgetEl = body.querySelector('#sim-yt-budget');
    const pagesOut = body.querySelector('#sim-book-pages-out');
    const daysOut = body.querySelector('#sim-book-days-out');
    const budgetOut = body.querySelector('#sim-yt-budget-out');
    const listEl = body.querySelector('#sim-derived-list');
    const summaryEl = body.querySelector('#sim-derived-summary');

    function recompute() {
      const remainingPages = Number(pagesEl.value);
      const studyDays = Number(daysEl.value);
      const minuteBudget = Number(budgetEl.value);

      pagesOut.textContent = `${remainingPages}p`;
      daysOut.textContent = `${studyDays}일`;
      budgetOut.textContent = `${minuteBudget}분`;

      const dailyPages = Math.ceil(remainingPages / studyDays);
      const selectedVideos = [];
      let usedMinutes = 0;
      for (const vid of SAMPLE_VIDEOS) {
        if (selectedVideos.length === 0 || usedMinutes + vid.minutes <= minuteBudget) {
          selectedVideos.push(vid);
          usedMinutes += vid.minutes;
        } else {
          break;
        }
      }

      const itemsHtml = [
        `<li class="sim-task-item"><span>책: 운영체제 공룡책 (오늘 목표치)</span><span class="sim-task-meta">${dailyPages}p / 일</span></li>`,
        ...selectedVideos.map(
          (v) =>
            `<li class="sim-task-item"><span>YouTube: ${v.title}</span><span class="sim-task-meta">${v.minutes}분</span></li>`
        ),
      ].join('');

      listEl.innerHTML = itemsHtml;
      summaryEl.textContent = `오늘 파생된 항목 ${selectedVideos.length + 1}건 (영상 합계 ${usedMinutes}분 / 예산 ${minuteBudget}분). DB에는 오늘 큐를 저장하지 않고 원천 값으로 매번 순수 계산합니다.`;
    }

    pagesEl.addEventListener('input', recompute);
    daysEl.addEventListener('input', recompute);
    budgetEl.addEventListener('input', recompute);
    recompute();
  }

  // 2. Paper 3-Pass Stepper (Ch. 2 - paperSource.ts)
  function mountPaperThreePassStepper(slot, title, source) {
    const body = createFrame(slot, title, source);
    let currentPass = 0;

    body.innerHTML = `
      <div class="pass-steps" role="group" aria-label="논문 3-Pass 단계 선택">
        <button type="button" class="pass-step-btn" data-pass="1">1차 Pass: 구조·제목·결론 훑기</button>
        <button type="button" class="pass-step-btn" data-pass="2">2차 Pass: 그림·핵심 아이디어</button>
        <button type="button" class="pass-step-btn" data-pass="3">3차 Pass: 수식·실험 정독</button>
      </div>
      <div class="sim-action-row">
        <button type="button" class="sim-primary-btn" id="sim-pass-advance">다음 Pass 완료 처리</button>
        <button type="button" class="zoom-btn" id="sim-pass-reset">초기화</button>
      </div>
      <div class="sim-panel">
        <p class="sim-panel-title">AppDataSnapshot.papers[0] 실시간 상태 전이</p>
        <pre class="sim-pre" id="sim-paper-json"></pre>
      </div>
    `;

    const buttons = [...body.querySelectorAll('.pass-step-btn')];
    const advanceBtn = body.querySelector('#sim-pass-advance');
    const resetBtn = body.querySelector('#sim-pass-reset');
    const jsonEl = body.querySelector('#sim-paper-json');

    function render() {
      buttons.forEach((btn) => {
        const p = Number(btn.dataset.pass);
        btn.classList.toggle('is-done', p <= currentPass);
        btn.classList.toggle('is-active', p === currentPass + 1);
      });
      advanceBtn.disabled = currentPass >= 3;
      advanceBtn.textContent =
        currentPass >= 3 ? '3-Pass 정독 완료' : `${currentPass + 1}차 Pass 완료 처리`;

      const status =
        currentPass === 0 ? 'unread' : currentPass < 3 ? 'in-progress' : 'completed';
      const nextTask =
        currentPass < 3 ? `pass-${currentPass + 1}` : null;

      const snapshotObj = {
        id: 'paper-attention-2017',
        title: 'Attention Is All You Need',
        arxivId: '1706.03762',
        completedPasses: currentPass,
        status,
        nextDerivedTask: nextTask,
      };
      jsonEl.textContent = JSON.stringify(snapshotObj, null, 2);
    }

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        currentPass = Number(btn.dataset.pass);
        render();
      });
    });
    advanceBtn.addEventListener('click', () => {
      if (currentPass < 3) {
        currentPass += 1;
        render();
      }
    });
    resetBtn.addEventListener('click', () => {
      currentPass = 0;
      render();
    });
    render();
  }

  // 3. Bundle Split Visualizer (Ch. 2 - package.json ./firebase subpath)
  function mountBundleSplitVisualizer(slot, title, source) {
    const body = createFrame(slot, title, source);
    let splitMode = 'after';

    body.innerHTML = `
      <fieldset class="mode-segmented" aria-label="번들 비교 상태" style="width:fit-content;">
        <legend class="sr-only">번들 분리 전후 비교</legend>
        <input type="radio" name="bundle-cmp" id="bundle-before" value="before">
        <label for="bundle-before">분리 전 (index.ts 통합)</label>
        <input type="radio" name="bundle-cmp" id="bundle-after" value="after" checked>
        <label for="bundle-after">분리 후 (./firebase 서브패스)</label>
      </fieldset>

      <div class="sim-panel">
        <div class="bundle-bar-row">
          <div class="sim-control-label">
            <span>초기 메인 JS 번들 (첫 화면 차단)</span>
            <output id="sim-bundle-main-val">489.35 kB</output>
          </div>
          <div class="bundle-bar-track">
            <div class="bundle-bar-seg bundle-bar-main" id="sim-bar-main" style="inline-size:46%;"></div>
            <div class="bundle-bar-seg bundle-bar-fb" id="sim-bar-fb" style="inline-size:0%;"></div>
          </div>
        </div>

        <div class="bundle-bar-row" style="margin-bottom:0;">
          <div class="sim-control-label">
            <span>지연 로드 청크 (Firebase 로그인 시에만 요청)</span>
            <output id="sim-bundle-lazy-val">554.22 kB</output>
          </div>
          <div class="bundle-bar-track">
            <div class="bundle-bar-seg bundle-bar-lazy" id="sim-bar-lazy" style="inline-size:52%;"></div>
          </div>
        </div>
      </div>

      <p id="sim-bundle-note" style="margin:0;font-size:0.875rem;color:var(--ink-secondary);"></p>
    `;

    const mainVal = body.querySelector('#sim-bundle-main-val');
    const lazyVal = body.querySelector('#sim-bundle-lazy-val');
    const barMain = body.querySelector('#sim-bar-main');
    const barFb = body.querySelector('#sim-bar-fb');
    const barLazy = body.querySelector('#sim-bar-lazy');
    const note = body.querySelector('#sim-bundle-note');

    function render() {
      if (splitMode === 'before') {
        mainVal.textContent = '1,063.36 kB (gzip 275.15 kB)';
        lazyVal.textContent = '0 kB (메인 번들에 강제 합산됨)';
        barMain.style.inlineSize = '46%';
        barFb.style.inlineSize = '54%';
        barLazy.style.inlineSize = '0%';
        note.textContent =
          '분리 전에는 로컬 모드 사용자도 첫 화면을 열기 전에 554 kB짜리 Firebase SDK를 전부 내려받아 파싱해야 했습니다.';
      } else {
        mainVal.textContent = '489.35 kB (gzip 137.63 kB · -54%)';
        lazyVal.textContent = '554.22 kB (gzip 134.11 kB · 필요 시 동적 import)';
        barMain.style.inlineSize = '46%';
        barFb.style.inlineSize = '0%';
        barLazy.style.inlineSize = '52%';
        note.textContent =
          '분리 후 packages/core/dist/index.js는 147개 순수 도메인 심볼만 노출(Firebase 0건)하여 초기 번들을 절반 이하로 줄였습니다.';
      }
    }

    body.querySelectorAll('input[name="bundle-cmp"]').forEach((input) => {
      input.addEventListener('change', (e) => {
        splitMode = e.target.value;
        render();
      });
    });
    render();
  }

  // 4. Stale Closure Race Condition Simulator (Ch. 3 - AppContext.tsx)
  function mountStaleClosureRaceDemo(slot, title, source) {
    const body = createFrame(slot, title, source);
    let strategy = 'functional';
    let running = false;

    body.innerHTML = `
      <div class="sim-action-row" style="justify-content:space-between;">
        <fieldset class="mode-segmented" aria-label="상태 업데이트 방식">
          <legend class="sr-only">커밋 방식 선택</legend>
          <input type="radio" name="race-mode" id="race-stale" value="stale">
          <label for="race-stale">옛날 방식 (Closure snapshot)</label>
          <input type="radio" name="race-mode" id="race-func" value="functional" checked>
          <label for="race-func">현재 방식 (commitSnapshot prev)</label>
        </fieldset>
        <button type="button" class="sim-primary-btn" id="sim-race-run">비동기 경합 시나리오 실행</button>
      </div>

      <div class="sim-grid-2">
        <div class="sim-panel">
          <p class="sim-panel-title">실행 타임라인</p>
          <ul class="race-log" id="sim-race-log">
            <li>상단의 실행 버튼을 눌러 1.5초 재생목록 조회와 0.4초 할 일 체크의 동시 경합을 관찰하세요.</li>
          </ul>
        </div>
        <div class="sim-panel">
          <p class="sim-panel-title">최종 AppDataSnapshot 결과</p>
          <pre class="sim-pre" id="sim-race-result"></pre>
        </div>
      </div>
    `;

    const runBtn = body.querySelector('#sim-race-run');
    const logEl = body.querySelector('#sim-race-log');
    const resultEl = body.querySelector('#sim-race-result');

    const initialState = {
      playlistCount: 1,
      todoDone: false,
    };
    resultEl.textContent = JSON.stringify(initialState, null, 2);

    body.querySelectorAll('input[name="race-mode"]').forEach((input) => {
      input.addEventListener('change', (e) => {
        strategy = e.target.value;
      });
    });

    function appendLog(text, cls) {
      const li = document.createElement('li');
      li.textContent = text;
      if (cls) li.className = cls;
      logEl.appendChild(li);
    }

    runBtn.addEventListener('click', () => {
      if (running) return;
      running = true;
      runBtn.disabled = true;
      logEl.innerHTML = '';

      let currentSnapshot = { ...initialState };
      const capturedAtStart = { ...currentSnapshot };
      resultEl.textContent = JSON.stringify(currentSnapshot, null, 2);

      appendLog('0.0초: 재생목록 불러오기 시작 (현재 todoDone: false 기억)');

      setTimeout(() => {
        currentSnapshot = { ...currentSnapshot, todoDone: true };
        resultEl.textContent = JSON.stringify(currentSnapshot, null, 2);
        appendLog('0.4초: 사용자가 할 일 체크 클릭 → todoDone: true 반영됨', 'ok');
      }, 400);

      setTimeout(() => {
        if (strategy === 'stale') {
          currentSnapshot = {
            ...capturedAtStart,
            playlistCount: capturedAtStart.playlistCount + 1,
          };
          appendLog(
            '1.2초: 재생목록 응답 도착 → 0.0초의 옛날 snapshot으로 덮어써 todoDone: true가 증발함!',
            'bug'
          );
        } else {
          currentSnapshot = {
            ...currentSnapshot,
            playlistCount: currentSnapshot.playlistCount + 1,
          };
          appendLog(
            '1.2초: 재생목록 응답 도착 → snapshotRef.current(prev) 위에 병합하여 두 변경 모두 보존!',
            'ok'
          );
        }
        resultEl.textContent = JSON.stringify(currentSnapshot, null, 2);
        running = false;
        runBtn.disabled = false;
      }, 1200);
    });
  }

  // 5. Render Boundary Visualizer (Ch. 3 - WidgetView.tsx)
  function mountRenderBoundaryVisualizer(slot, title, source) {
    const body = createFrame(slot, title, source);
    let architecture = 'after';
    const counts = {
      widget: 1,
      yt: 1,
      book: 1,
      paper: 1,
      todo: 1,
    };

    body.innerHTML = `
      <fieldset class="mode-segmented" aria-label="상태 소유 구조" style="width:fit-content;">
        <legend class="sr-only">상태 소유 구조 비교</legend>
        <input type="radio" name="render-mode" id="render-before" value="before">
        <label for="render-before">리팩토링 전 (WidgetView 소유)</label>
        <input type="radio" name="render-mode" id="render-after" value="after" checked>
        <label for="render-after">리팩토링 후 (ManualTodoWidgetSection 소유)</label>
      </fieldset>

      <div class="sim-control-group">
        <label class="sim-control-label" for="sim-todo-input">
          <span>여기에 TODO 할 일을 직접 타이핑해 보세요</span>
          <output id="sim-keystroke-out">입력 0회</output>
        </label>
        <input id="sim-todo-input" class="sim-text-input" type="text" placeholder="예: 3장 아키텍처 정리하기">
      </div>

      <div class="render-tree">
        <div class="render-node" data-node="widget"><span>WidgetView (부모 컨테이너)</span><span class="render-count">렌더 1회</span></div>
        <div class="render-node" data-node="yt"><span>YouTubeWidgetSection</span><span class="render-count">렌더 1회</span></div>
        <div class="render-node" data-node="book"><span>BookWidgetSection</span><span class="render-count">렌더 1회</span></div>
        <div class="render-node" data-node="paper"><span>PaperWidgetSection</span><span class="render-count">렌더 1회</span></div>
        <div class="render-node" data-node="todo"><span>ManualTodoWidgetSection (입력창 소유)</span><span class="render-count">렌더 1회</span></div>
      </div>
    `;

    const inputEl = body.querySelector('#sim-todo-input');
    const keyOut = body.querySelector('#sim-keystroke-out');
    let keystrokes = 0;

    function updateNodes(targets, flashClass) {
      targets.forEach((key) => {
        counts[key] += 1;
        const el = body.querySelector(`[data-node="${key}"]`);
        if (!el) return;
        el.querySelector('.render-count').textContent = `렌더 ${counts[key]}회`;
        el.classList.remove('flash-bad', 'flash-good');
        void el.offsetWidth;
        el.classList.add(flashClass);
        setTimeout(() => el.classList.remove(flashClass), 260);
      });
    }

    inputEl.addEventListener('input', () => {
      keystrokes += 1;
      keyOut.textContent = `입력 ${keystrokes}회`;
      if (architecture === 'before') {
        updateNodes(['widget', 'yt', 'book', 'paper', 'todo'], 'flash-bad');
      } else {
        updateNodes(['todo'], 'flash-good');
      }
    });

    body.querySelectorAll('input[name="render-mode"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        architecture = e.target.value;
      });
    });
  }

  const REGISTRY = {
    'daily-queue-simulator': mountDailyQueueSimulator,
    'paper-three-pass-stepper': mountPaperThreePassStepper,
    'bundle-split-visualizer': mountBundleSplitVisualizer,
    'stale-closure-race-demo': mountStaleClosureRaceDemo,
    'render-boundary-visualizer': mountRenderBoundaryVisualizer,
  };

  window.mountStudyDailySimulators = function mountStudyDailySimulators(rootEl) {
    rootEl.querySelectorAll('.interactive-slot[data-slot-id]').forEach((slot) => {
      const id = slot.dataset.slotId;
      const mount = REGISTRY[id];
      if (mount) {
        mount(slot, slot.dataset.slotTitle || id, slot.dataset.slotSource || '');
      }
    });
  };
})();
