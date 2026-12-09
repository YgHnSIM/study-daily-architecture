(function () {
  const DATA = window.STUDYDAILY_DOCS;
  if (!DATA || !Array.isArray(DATA.chapters)) return;

  const CHAPTER_BY_ID = new Map(DATA.chapters.map((ch) => [ch.id, ch]));
  const VISITED_KEY = 'studydaily-arch-visited-v1';
  const MODE_KEY = 'studydaily-arch-mode-v1';

  const chapterNavEl = document.getElementById('chapter-nav');
  const labsNavEl = document.getElementById('labs-nav');
  const visitedCountEl = document.getElementById('visited-count');
  const visitedFillEl = document.getElementById('visited-fill');
  const metaStripEl = document.getElementById('chapter-meta-strip');
  const articleEl = document.getElementById('chapter-article');
  const pagerEl = document.getElementById('chapter-pager');
  const tocListEl = document.getElementById('on-page-toc-list');
  const sidebarEl = document.getElementById('chapter-sidebar');
  const scrimEl = document.getElementById('drawer-scrim');
  const menuToggleBtn = document.getElementById('menu-toggle');
  const themeToggleBtn = document.getElementById('theme-toggle');
  const glossaryTriggerBtn = document.getElementById('glossary-trigger');
  const glossaryModal = document.getElementById('glossary-modal');
  const glossarySearchInput = document.getElementById('glossary-search-input');
  const glossaryResultsEl = document.getElementById('glossary-results');
  const mermaidModal = document.getElementById('mermaid-modal');
  const mermaidModalViewport = document.getElementById('mermaid-modal-viewport');
  const mermaidModalCanvas = document.getElementById('mermaid-modal-canvas');
  const zoomLevelLabel = document.getElementById('zoom-level-label');

  let currentChapterId = DATA.chapters[0].id;
  let activeObserver = null;
  let mermaidRenderTicket = 0;

  function loadVisited() {
    try {
      const parsed = JSON.parse(localStorage.getItem(VISITED_KEY) || '[]');
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  function saveVisited(set) {
    try {
      localStorage.setItem(VISITED_KEY, JSON.stringify([...set]));
    } catch {}
  }

  const visitedChapters = loadVisited();

  // =========================================================
  // Dark Mode Two-State Toggle (modern-web-guidance `dark-mode-toggle`)
  // =========================================================
  function getEffectiveTheme() {
    let stored = null;
    try {
      stored = localStorage.getItem('color-scheme');
    } catch {}
    if (stored === 'dark' || stored === 'light') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function syncMetaColorScheme(value) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.content = value === 'dark' || value === 'light' ? value : 'light dark';
    }
  }

  themeToggleBtn.addEventListener('click', () => {
    const rendered = getEffectiveTheme();
    const target = rendered === 'dark' ? 'light' : 'dark';
    const systemPref = window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';

    if (target === systemPref) {
      try {
        localStorage.removeItem('color-scheme');
      } catch {}
      syncMetaColorScheme('light dark');
    } else {
      try {
        localStorage.setItem('color-scheme', target);
      } catch {}
      syncMetaColorScheme(target);
    }
    renderMermaidDiagrams();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      syncMetaColorScheme(e.newValue);
      renderMermaidDiagrams();
    }
  });

  // =========================================================
  // Scroll Progress Indicator Fallback (modern-web-guidance)
  // =========================================================
  if (!CSS.supports('animation-timeline', 'scroll()')) {
    const progressBar = document.getElementById('reading-progress');
    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      progressBar.style.transform = `scaleX(${ratio})`;
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
  }

  // =========================================================
  // Dialog Light-Dismiss Fallback (modern-web-guidance `dialog`)
  // =========================================================
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    }
  }

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  }

  // =========================================================
  // Audience Mode Switch (zero-base / all / junior)
  // =========================================================
  function applyAudienceMode(mode) {
    document.body.dataset.mode = mode;
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {}

    articleEl.querySelectorAll('details[data-callout="note"]').forEach((el) => {
      el.open = mode === 'zero-base' || mode === 'all';
    });
    articleEl.querySelectorAll('details[data-callout="tip"]').forEach((el) => {
      el.open = mode === 'junior' || mode === 'all';
    });
  }

  const savedMode = (() => {
    try {
      return localStorage.getItem(MODE_KEY) || 'all';
    } catch {
      return 'all';
    }
  })();

  document.querySelectorAll('input[name="audience-mode"]').forEach((radio) => {
    if (radio.value === savedMode) radio.checked = true;
    radio.addEventListener('change', (e) => applyAudienceMode(e.target.value));
  });

  // =========================================================
  // Mobile Sidebar Drawer
  // =========================================================
  function setDrawerOpen(open) {
    sidebarEl.classList.toggle('is-open', open);
    scrimEl.hidden = !open;
    menuToggleBtn.setAttribute('aria-expanded', String(open));
  }

  menuToggleBtn.addEventListener('click', () => {
    setDrawerOpen(!sidebarEl.classList.contains('is-open'));
  });

  scrimEl.addEventListener('click', () => setDrawerOpen(false));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebarEl.classList.contains('is-open')) {
      setDrawerOpen(false);
    }
  });

  // =========================================================
  // Sidebar Chapter List & Interactive Labs Shortcuts
  // =========================================================
  function renderSidebar() {
    chapterNavEl.innerHTML = DATA.chapters
      .map((ch) => {
        const numLabel =
          ch.chapter === 0 ? '00' : ch.chapter === 10 ? '부록' : `${ch.chapter}장`;
        const shortTitle = ch.title.replace(/^프롤로그:\s*|^부록:\s*/, '');
        const isCurrent = ch.id === currentChapterId;
        const isDone = visitedChapters.has(ch.id);
        return (
          `<a href="#${ch.id}" class="chapter-nav-item" data-chapter="${ch.id}"${
            isCurrent ? ' aria-current="page"' : ''
          }>` +
            `<span class="nav-ch-num">${numLabel}</span>` +
            `<span>${shortTitle}</span>` +
            (isDone ? `<span class="nav-ch-check" aria-hidden="true">✓</span>` : '') +
          `</a>`
        );
      })
      .join('');

    const total = DATA.chapters.length;
    const done = visitedChapters.size;
    visitedCountEl.textContent = `${done} / ${total}`;
    visitedFillEl.style.inlineSize = `${Math.round((done / total) * 100)}%`;

    const slots = [];
    for (const ch of DATA.chapters) {
      for (const s of ch.interactiveSlots || []) {
        slots.push({ chapterId: ch.id, id: s.id, title: s.title });
      }
    }
    labsNavEl.innerHTML = slots
      .map(
        (s) =>
          `<li><a href="#${s.chapterId}" class="lab-link" data-chapter="${s.chapterId}" data-slot-target="${s.id}">${s.title}</a></li>`
      )
      .join('');
  }

  // =========================================================
  // Mermaid Rendering & Pan/Zoom Modal
  // =========================================================
  async function renderMermaidDiagrams() {
    if (typeof window.mermaid === 'undefined') return;
    const ticket = ++mermaidRenderTicket;
    const theme = getEffectiveTheme() === 'dark' ? 'dark' : 'default';
    window.mermaid.initialize({
      startOnLoad: false,
      theme,
      securityLevel: 'loose',
      fontFamily: '"Pretendard Variable", Pretendard, sans-serif',
    });

    const stages = [...articleEl.querySelectorAll('.mermaid-stage[data-mermaid-source]')];
    for (let idx = 0; idx < stages.length; idx++) {
      if (ticket !== mermaidRenderTicket) return;
      const stage = stages[idx];
      const src = stage.dataset.mermaidSource;
      try {
        const renderId = `mmd-${ticket}-${idx}`;
        const { svg } = await window.mermaid.render(renderId, src);
        if (ticket !== mermaidRenderTicket) return;
        stage.innerHTML = svg;
      } catch {
        stage.innerHTML = `<pre class="sim-pre">${src}</pre>`;
      }
    }
  }

  // Pan & Zoom state for #mermaid-modal
  let zoomScale = 1;
  let panX = 0;
  let panY = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;

  function applyModalTransform() {
    mermaidModalCanvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomScale})`;
    zoomLevelLabel.textContent = `${Math.round(zoomScale * 100)}%`;
  }

  function resetModalTransform() {
    zoomScale = 1;
    panX = 0;
    panY = 0;
    applyModalTransform();
  }

  document.getElementById('zoom-in-btn').addEventListener('click', () => {
    zoomScale = Math.min(3, zoomScale + 0.25);
    applyModalTransform();
  });

  document.getElementById('zoom-out-btn').addEventListener('click', () => {
    zoomScale = Math.max(0.5, zoomScale - 0.25);
    applyModalTransform();
  });

  document.getElementById('zoom-reset-btn').addEventListener('click', resetModalTransform);

  mermaidModalViewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      zoomScale = Math.min(3, Math.max(0.5, zoomScale + delta));
      applyModalTransform();
    },
    { passive: false }
  );

  mermaidModalViewport.addEventListener('pointerdown', (e) => {
    dragging = true;
    dragStartX = e.clientX - panX;
    dragStartY = e.clientY - panY;
    mermaidModalViewport.setPointerCapture(e.pointerId);
  });

  mermaidModalViewport.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    panX = e.clientX - dragStartX;
    panY = e.clientY - dragStartY;
    applyModalTransform();
  });

  mermaidModalViewport.addEventListener('pointerup', () => {
    dragging = false;
  });

  // =========================================================
  // On-Page Heading Scroll Spy
  // =========================================================
  function setupOnPageToc(chapter) {
    if (activeObserver) {
      activeObserver.disconnect();
      activeObserver = null;
    }

    if (!chapter.headings || chapter.headings.length === 0) {
      tocListEl.innerHTML = '';
      return;
    }

    tocListEl.innerHTML = chapter.headings
      .map(
        (h) =>
          `<li><a href="#${chapter.id}/${h.id}" class="level-${h.level}" data-heading-id="${h.id}">${h.text}</a></li>`
      )
      .join('');

    const links = [...tocListEl.querySelectorAll('a[data-heading-id]')];
    const linkMap = new Map(links.map((a) => [a.dataset.headingId, a]));

    activeObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.id;
          links.forEach((a) => a.classList.remove('active'));
          linkMap.get(id)?.classList.add('active');
        }
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: 0 }
    );

    chapter.headings.forEach((h) => {
      const target = document.getElementById(h.id);
      if (target) activeObserver.observe(target);
    });
  }

  // =========================================================
  // Chapter Renderer
  // =========================================================
  function renderChapter(chapterId, options = {}) {
    const chapter = CHAPTER_BY_ID.get(chapterId) || DATA.chapters[0];
    currentChapterId = chapter.id;
    visitedChapters.add(chapter.id);
    saveVisited(visitedChapters);

    const chapterTag =
      chapter.chapter === 0
        ? '프롤로그'
        : chapter.chapter === 10
        ? '부록'
        : `Chapter ${chapter.chapter}`;

    metaStripEl.innerHTML =
      `<span>${chapterTag}</span>` +
      `<span>예상 학습 약 ${chapter.readingTimeMin}분</span>` +
      `<span>기준 커밋 ${chapter.commit}</span>`;

    articleEl.innerHTML = chapter.html;

    // Pager
    const prevCh = chapter.prevId ? CHAPTER_BY_ID.get(chapter.prevId) : null;
    const nextCh = chapter.nextId ? CHAPTER_BY_ID.get(chapter.nextId) : null;
    pagerEl.innerHTML =
      (prevCh
        ? `<a href="#${prevCh.id}" class="pager-link prev" data-chapter="${prevCh.id}">` +
            `<span class="pager-dir">← 이전 챕터</span>` +
            `<span class="pager-title">${prevCh.title}</span>` +
          `</a>`
        : '<span></span>') +
      (nextCh
        ? `<a href="#${nextCh.id}" class="pager-link next" data-chapter="${nextCh.id}">` +
            `<span class="pager-dir">다음 챕터 →</span>` +
            `<span class="pager-title">${nextCh.title}</span>` +
          `</a>`
        : '');

    renderSidebar();
    applyAudienceMode(document.body.dataset.mode || savedMode);
    if (typeof window.mountStudyDailySimulators === 'function') {
      window.mountStudyDailySimulators(articleEl);
    }
    setupOnPageToc(chapter);
    renderMermaidDiagrams();

    if (options.updateHash !== false) {
      const nextHash = options.anchor
        ? `#${chapter.id}/${options.anchor}`
        : `#${chapter.id}`;
      if (window.location.hash !== nextHash) {
        history.pushState(null, '', nextHash);
      }
    }

    if (options.slotTarget) {
      const slotEl = articleEl.querySelector(
        `[data-slot-id="${CSS.escape(options.slotTarget)}"]`
      );
      if (slotEl) {
        slotEl.scrollIntoView({ behavior: 'auto', block: 'center' });
        return;
      }
    }

    if (options.anchor) {
      const anchorEl = document.getElementById(options.anchor);
      if (anchorEl) {
        anchorEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        return;
      }
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  // =========================================================
  // Searchable Glossary Dialog
  // =========================================================
  function renderGlossaryResults(query) {
    const q = (query || '').trim().toLowerCase();
    const list = DATA.glossaryTerms.filter(
      (item) =>
        !q ||
        item.term.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );

    if (list.length === 0) {
      glossaryResultsEl.innerHTML =
        '<p style="color:var(--ink-muted);margin:12px 0;">일치하는 용어가 없습니다.</p>';
      return;
    }

    glossaryResultsEl.innerHTML = list
      .map(
        (item) =>
          `<div class="glossary-card">` +
            `<div class="glossary-card-top">` +
              `<span class="glossary-term">${item.term}</span>` +
              `<span class="glossary-cat">${item.category}</span>` +
            `</div>` +
            `<p class="glossary-def">${item.definition}</p>` +
            `<div class="glossary-links">${item.chapters
              .map(
                (c) =>
                  `<a href="#${c.id}" class="glossary-jump-link" data-chapter="${c.id}">${c.label}에서 보기</a>`
              )
              .join('')}</div>` +
          `</div>`
      )
      .join('');
  }

  glossaryTriggerBtn.addEventListener('click', () => {
    glossarySearchInput.value = '';
    renderGlossaryResults('');
    glossaryModal.showModal();
  });

  glossarySearchInput.addEventListener('input', (e) => {
    renderGlossaryResults(e.target.value);
  });

  // =========================================================
  // Delegated Navigation & Interactive Click Handlers
  // =========================================================
  document.addEventListener('click', (e) => {
    const chapterLink = e.target.closest('a[data-chapter]');
    if (chapterLink) {
      e.preventDefault();
      const chId = chapterLink.dataset.chapter;
      const anchor = chapterLink.dataset.anchor || null;
      const slotTarget = chapterLink.dataset.slotTarget || null;
      if (glossaryModal.open) glossaryModal.close();
      setDrawerOpen(false);
      renderChapter(chId, { anchor, slotTarget });
      return;
    }

    const headingLink = e.target.closest('a[data-heading-id]');
    if (headingLink) {
      e.preventDefault();
      const target = document.getElementById(headingLink.dataset.headingId);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const zoomBtn = e.target.closest('button[data-zoom-diagram]');
    if (zoomBtn) {
      const fig = zoomBtn.closest('.mermaid-figure');
      const svg = fig?.querySelector('.mermaid-stage svg');
      if (svg) {
        mermaidModalCanvas.innerHTML = '';
        const clone = svg.cloneNode(true);
        clone.style.maxWidth = 'none';
        clone.style.width = 'min(85vw, 960px)';
        clone.style.height = 'auto';
        mermaidModalCanvas.appendChild(clone);
        resetModalTransform();
        mermaidModal.showModal();
      }
      return;
    }

    const copyBtn = e.target.closest('.code-copy-btn');
    if (copyBtn) {
      const code = copyBtn.closest('.code-block')?.querySelector('pre code')?.textContent || '';
      if (navigator.clipboard) {
        navigator.clipboard.writeText(code).then(() => {
          copyBtn.textContent = '복사됨';
          setTimeout(() => {
            copyBtn.textContent = '복사';
          }, 1400);
        });
      }
    }
  });

  document.getElementById('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    setDrawerOpen(false);
    renderChapter('prologue');
  });

  function resolveHashAndRender() {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) {
      renderChapter('prologue', { updateHash: false });
      return;
    }
    const [chId, anchor] = raw.split('/');
    if (CHAPTER_BY_ID.has(chId)) {
      renderChapter(chId, { anchor: anchor || null, updateHash: false });
    } else {
      renderChapter('prologue', { updateHash: false });
    }
  }

  window.addEventListener('hashchange', resolveHashAndRender);
  resolveHashAndRender();
})();
