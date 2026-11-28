/* script.js — Cẩm Nang Sửa Chữa */
document.addEventListener('DOMContentLoaded', () => {
  const state = { brand: 'all', problem: 'all', level: 'all', search: '' };

  const postsGrid = document.getElementById('postsGrid');
  const allCards = Array.from(postsGrid.querySelectorAll('.post-card'));
  const resultsCount = document.getElementById('resultsCount');
  const emptyState = document.getElementById('emptyState');
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  const clearBtn = document.getElementById('clearFilters');
  const activeFiltersEl = document.getElementById('activeFilters');
  const searchHints = document.getElementById('searchHints');

  const GROUP_LABELS = { brand: 'Hãng', problem: 'Vấn đề', level: 'Mức xử lý' };

  /** Bỏ dấu tiếng Việt để tìm không phân biệt dấu */
  function stripDiacritics(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  }

  function normalizeQuery(str) {
    return stripDiacritics(str).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  /** Token match: tránh khớp chuỗi con vô nghĩa quá ngắn */
  function textMatches(haystackNorm, queryNorm) {
    if (!queryNorm) return true;
    if (haystackNorm.includes(queryNorm)) return true;
    const tokens = queryNorm.split(' ').filter(Boolean);
    if (tokens.length > 1) {
      return tokens.every((t) => t.length < 2 || haystackNorm.includes(t));
    }
    return false;
  }

  // Chỉ mục tìm kiếm từ toàn bộ nội dung card (không dùng innerHTML với query)
  const searchIndex = allCards.map((card) => {
    const parts = [
      card.dataset.keywords || '',
      card.querySelector('.post-title')?.textContent || '',
      card.querySelector('.post-excerpt')?.textContent || '',
      card.querySelector('.post-category')?.textContent || '',
      Array.from(card.querySelectorAll('.ptag')).map((el) => el.textContent).join(' '),
      card.querySelector('.post-detail')?.textContent || ''
    ];
    return {
      card,
      brand: card.dataset.brand || '',
      problem: card.dataset.problem || '',
      level: card.dataset.level || '',
      textNorm: normalizeQuery(parts.join(' '))
    };
  });

  function hasActiveFilters() {
    return state.brand !== 'all' || state.problem !== 'all' || state.level !== 'all' || !!state.search;
  }

  function updateClearButton() {
    clearBtn.disabled = !hasActiveFilters();
  }

  function updateSearchClear() {
    searchClear.classList.toggle('visible', searchInput.value.length > 0);
  }

  function updateActiveFilters() {
    activeFiltersEl.textContent = '';
    activeFiltersEl.classList.remove('has-filters');

    const chips = [];
    ['brand', 'problem', 'level'].forEach((group) => {
      if (state[group] === 'all') return;
      const btn = document.querySelector(`.tag[data-group="${group}"][data-value="${state[group]}"]`);
      if (!btn) return;
      chips.push({ group, value: state[group], label: `${GROUP_LABELS[group]}: ${btn.textContent.trim()}` });
    });
    if (state.search) {
      chips.push({ group: 'search', value: state.search, label: `Tìm: “${state.search}”` });
    }

    if (!chips.length) return;

    activeFiltersEl.classList.add('has-filters');
    const label = document.createElement('span');
    label.className = 'active-filters-label';
    label.textContent = 'Đang lọc:';
    activeFiltersEl.appendChild(label);

    chips.forEach((chip) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'active-chip';
      btn.setAttribute('aria-label', `Bỏ lọc ${chip.label}`);

      const text = document.createElement('span');
      text.textContent = chip.label;
      const x = document.createElement('span');
      x.className = 'chip-x';
      x.setAttribute('aria-hidden', 'true');
      x.textContent = '×';

      btn.appendChild(text);
      btn.appendChild(x);
      btn.addEventListener('click', () => {
        if (chip.group === 'search') {
          searchInput.value = '';
          state.search = '';
          updateSearchClear();
        } else {
          setGroupValue(chip.group, 'all');
        }
        applyFilters();
      });
      activeFiltersEl.appendChild(btn);
    });
  }

  function setGroupValue(group, value) {
    state[group] = value;
    document.querySelectorAll(`.tag[data-group="${group}"]`).forEach((b) => {
      const active = b.dataset.value === value;
      b.classList.toggle('tag-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function applyFilters() {
    const q = normalizeQuery(state.search);
    let visible = 0;

    searchIndex.forEach((item) => {
      const matchBrand = state.brand === 'all' || item.brand.split(/\s+/).includes(state.brand);
      const matchProblem = state.problem === 'all' || item.problem.split(/\s+/).includes(state.problem);
      const matchLevel = state.level === 'all' || item.level.split(/\s+/).includes(state.level);
      const matchSearch = textMatches(item.textNorm, q);

      const show = matchBrand && matchProblem && matchLevel && matchSearch;
      item.card.classList.toggle('hidden', !show);
      item.card.setAttribute('aria-hidden', show ? 'false' : 'true');
      if (show) visible += 1;
    });

    resultsCount.textContent =
      visible === allCards.length && !hasActiveFilters()
        ? `Đang hiển thị tất cả ${visible} bài viết`
        : `Hiển thị ${visible} / ${allCards.length} bài viết`;

    const empty = visible === 0;
    emptyState.setAttribute('aria-hidden', empty ? 'false' : 'true');
    updateClearButton();
    updateActiveFilters();
  }

  // Tag filters
  document.querySelectorAll('.tag').forEach((btn) => {
    btn.addEventListener('click', () => {
      setGroupValue(btn.dataset.group, btn.dataset.value);
      applyFilters();
    });
  });

  // Search
  let searchTimer;
  function commitSearch() {
    state.search = searchInput.value.trim();
    updateSearchClear();
    applyFilters();
  }

  searchInput.addEventListener('input', () => {
    updateSearchClear();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(commitSearch, 180);
  });
  searchInput.addEventListener('search', commitSearch);
  searchInput.addEventListener('change', commitSearch);

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    state.search = '';
    updateSearchClear();
    applyFilters();
    searchInput.focus();
  });

  function clearAllFilters() {
    state.brand = 'all';
    state.problem = 'all';
    state.level = 'all';
    state.search = '';
    searchInput.value = '';
    updateSearchClear();
    ['brand', 'problem', 'level'].forEach((g) => setGroupValue(g, 'all'));
    applyFilters();
  }

  clearBtn.addEventListener('click', clearAllFilters);
  document.getElementById('emptyClearSearch')?.addEventListener('click', () => {
    searchInput.value = '';
    state.search = '';
    updateSearchClear();
    applyFilters();
    searchInput.focus();
  });
  document.getElementById('emptyClearAll')?.addEventListener('click', clearAllFilters);

  // Gợi ý từ tiêu đề / từ khóa thật trên trang
  const hintQueries = [
    'không lên nguồn',
    'BSOD',
    'IRQL_NOT_LESS_OR_EQUAL',
    'pin không sạc',
    'powercfg',
    'RAM',
    'WiFi',
    'SSD'
  ].filter((q) => searchIndex.some((item) => textMatches(item.textNorm, normalizeQuery(q))));

  hintQueries.slice(0, 6).forEach((q) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-hint';
    btn.textContent = q;
    btn.addEventListener('click', () => {
      searchInput.value = q;
      state.search = q;
      updateSearchClear();
      applyFilters();
      searchInput.focus();
    });
    searchHints.appendChild(btn);
  });

  // Expand / collapse posts
  document.querySelectorAll('.post-toggle').forEach((btn) => {
    const targetId = btn.dataset.target;
    const detail = document.getElementById(targetId);
    if (!detail) return;

    // Đồng bộ trạng thái ban đầu
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', targetId);
    detail.hidden = true;

    btn.addEventListener('click', () => {
      const isOpen = detail.classList.contains('open');
      const nextOpen = !isOpen;
      detail.classList.toggle('open', nextOpen);
      detail.hidden = !nextOpen;
      btn.classList.toggle('open', nextOpen);
      btn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      btn.textContent = nextOpen ? 'Thu gọn ↑' : 'Xem chi tiết ↓';
      btn.closest('.post-card')?.classList.toggle('is-open', nextOpen);
    });
  });

  // Ảnh thiếu / tải được → cập nhật figure
  document.querySelectorAll('.detail-figure img').forEach((img) => {
    const fig = img.closest('.detail-figure');
    const markMissing = () => fig?.classList.add('missing');
    const markOk = () => fig?.classList.remove('missing');
    img.addEventListener('error', markMissing);
    img.addEventListener('load', markOk);
    if (img.complete) {
      if (img.naturalWidth === 0) markMissing();
      else markOk();
    }
  });

  // Mobile drawer (a11y)
  const hamburger = document.getElementById('hamburger');
  const navDrawer = document.getElementById('navDrawer');
  const drawerClose = document.getElementById('drawerClose');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  let lastFocus = null;

  function getDrawerFocusables() {
    return Array.from(
      navDrawer.querySelectorAll('a, button, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.hasAttribute('disabled'));
  }

  function openDrawer() {
    lastFocus = document.activeElement;
    navDrawer.classList.add('open');
    drawerBackdrop.classList.add('open');
    navDrawer.hidden = false;
    drawerBackdrop.hidden = false;
    hamburger.setAttribute('aria-expanded', 'true');
    hamburger.setAttribute('aria-label', 'Đóng menu');
    document.body.classList.add('drawer-open');
    (drawerClose || getDrawerFocusables()[0])?.focus();
  }

  function closeDrawer() {
    navDrawer.classList.remove('open');
    drawerBackdrop.classList.remove('open');
    navDrawer.hidden = true;
    drawerBackdrop.hidden = true;
    hamburger.setAttribute('aria-expanded', 'false');
    hamburger.setAttribute('aria-label', 'Mở menu');
    document.body.classList.remove('drawer-open');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  hamburger.addEventListener('click', () => {
    if (navDrawer.classList.contains('open')) closeDrawer();
    else openDrawer();
  });
  drawerClose.addEventListener('click', closeDrawer);
  drawerBackdrop.addEventListener('click', closeDrawer);
  navDrawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeDrawer));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navDrawer.classList.contains('open')) {
      e.preventDefault();
      closeDrawer();
      return;
    }
    if (e.key !== 'Tab' || !navDrawer.classList.contains('open')) return;
    const focusables = getDrawerFocusables();
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Back to top
  const backTop = document.getElementById('backTop');
  const onScroll = () => {
    backTop.classList.toggle('visible', window.scrollY > 300);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  backTop.addEventListener('click', () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });

  // Smooth anchors
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (!id || id === '#') return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const top = target.getBoundingClientRect().top + window.scrollY - 64;
      window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  updateSearchClear();
  applyFilters();
});
