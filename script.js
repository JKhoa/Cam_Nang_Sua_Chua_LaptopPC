/* script.js — Cẩm Nang Sửa Chữa */
document.addEventListener('DOMContentLoaded', () => {
  const state = { brand: 'all', problem: 'all', level: 'all', search: '' };

  const postsGrid = document.getElementById('postsGrid');
  let allCards = [];
  let searchIndex = [];
  const resultsCount = document.getElementById('resultsCount');
  const emptyState = document.getElementById('emptyState');
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  const clearBtn = document.getElementById('clearFilters');
  const activeFiltersEl = document.getElementById('activeFilters');
  const searchHints = document.getElementById('searchHints');

  const GROUP_LABELS = { brand: 'Hãng', problem: 'Vấn đề', level: 'Mức xử lý' };
  const KB_STORAGE_KEY = 'kb_admin_posts_v1';
  const ADMIN_SESSION_KEY = 'forum_admin_v4';
  const KB_PROBLEM_LABELS = {
    nguon: 'Nguồn',
    manhinh: 'Màn hình',
    hieunang: 'Hiệu năng',
    nhiet: 'Quá nhiệt',
    mang: 'Mạng / WiFi',
    pin: 'Pin / Sạc',
    ocung: 'Ổ cứng',
    banphim: 'Bàn phím',
    ram: 'RAM',
    phanmem: 'Phần mềm',
    'am-thanh': 'Âm thanh',
    camera: 'Camera / USB',
  };
  const KB_LEVEL_LABELS = {
    'tu-sua': '✔ Tự sửa được',
    tho: '🔧 Cần thợ',
  };

  function isAdminSession() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  }

  function loadKbPosts() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KB_STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveKbPosts(list) {
    localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(list));
  }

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

  function buildSearchIndex() {
    allCards = Array.from(postsGrid.querySelectorAll('.post-card'));
    searchIndex = allCards.map((card) => {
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
  }

  buildSearchIndex();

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

  // Expand / collapse posts (hỗ trợ cả bài viết tạo động bởi Admin)
  function bindToggleButton(btn) {
    if (!btn || btn.dataset.bound === '1') return;
    const targetId = btn.dataset.target;
    const detail = document.getElementById(targetId);
    if (!detail) return;

    btn.dataset.bound = '1';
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
  }

  document.querySelectorAll('.post-toggle').forEach(bindToggleButton);

  /* ── ADMIN QUẢN LÝ BÀI VIẾT CẨM NANG (ĐỒNG BỘ VỚI BỘ LỌC & ADMIN PANEL) ── */
  const kbToolbar = document.getElementById('kb-admin-toolbar');
  const kbCreateBtn = document.getElementById('kbCreateBtn');
  const kbModal = document.getElementById('kbPostModal');
  const kbModalBackdrop = document.getElementById('kbPostModalBackdrop');
  const kbModalClose = document.getElementById('kbPostModalClose');
  const kbCancelBtn = document.getElementById('kbCancelBtn');
  const kbForm = document.getElementById('kbPostForm');
  const kbFormError = document.getElementById('kbFormError');
  let lastKbFocus = null;

  function escapeKbHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function articleToStaticHtml(post) {
    const primaryLevel = post.level.includes('tho') && !post.level.startsWith('tu-sua') ? 'tho' : 'tu-sua';
    const levelLabel = KB_LEVEL_LABELS[primaryLevel] || KB_LEVEL_LABELS['tu-sua'];
    const catLabel = KB_PROBLEM_LABELS[post.problem] || post.problem;
    const detailId = `detail-${post.id}`;
    const tagsHtml = (post.tags || []).map((t) => `<span class="ptag">${escapeKbHtml(t)}</span>`).join('');
    const signsHtml = (post.signs || []).length
      ? `<div class="detail-block"><h4>Dấu hiệu nhận biết</h4><ul>${post.signs.map((s) => `<li>${escapeKbHtml(s)}</li>`).join('')}</ul></div>`
      : '';
    const stepsHtml = (post.steps || []).length
      ? `<div class="detail-block"><h4>Kiểm tra &amp; xử lý từng bước</h4><ol>${post.steps.map((s) => `<li>${escapeKbHtml(s)}</li>`).join('')}</ol></div>`
      : '';
    const noteHtml = post.note
      ? `<div class="detail-note${post.noteDanger ? ' danger' : ''}">${escapeKbHtml(post.note)}</div>`
      : '';

    return `<article class="post-card" data-brand="${escapeKbHtml(post.brands.join(' '))}" data-keywords="${escapeKbHtml(post.keywords || '')}" data-level="${escapeKbHtml(post.level)}" data-problem="${escapeKbHtml(post.problem)}">
<div class="post-meta">
<span class="post-category ${escapeKbHtml(post.problem)}">${escapeKbHtml(catLabel)}</span>
<span class="post-level ${primaryLevel}">${levelLabel}</span>
</div>
<h2 class="post-title">${escapeKbHtml(post.title)}</h2>
<p class="post-excerpt">${escapeKbHtml(post.excerpt)}</p>
<div class="post-tags">${tagsHtml}</div>
<button aria-controls="${escapeKbHtml(detailId)}" aria-expanded="false" class="post-toggle" data-target="${escapeKbHtml(detailId)}" type="button">Xem chi tiết ↓</button>
<div aria-label="Chi tiết: ${escapeKbHtml(post.title)}" class="post-detail" hidden="" id="${escapeKbHtml(detailId)}" role="region">${signsHtml}${stepsHtml}${noteHtml}</div>
</article>`;
  }

  async function copyKbHtml(post) {
    const htmlStr = articleToStaticHtml(post);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(htmlStr);
        window.alert('✔ Đã sao chép mã HTML <article> của bài viết vào clipboard!');
        return;
      }
    } catch { /* fallback below */ }
    window.prompt('Sao chép mã HTML <article> dưới đây:', htmlStr);
  }

  function buildKbCardElement(post) {
    const article = document.createElement('article');
    article.className = 'post-card kb-custom-post';
    article.dataset.kbId = post.id;
    article.dataset.brand = (post.brands || ['all']).join(' ');
    article.dataset.keywords = post.keywords || '';
    article.dataset.level = post.level || 'tu-sua';
    article.dataset.problem = post.problem || 'phanmem';

    const primaryLevel = post.level.includes('tho') && !post.level.startsWith('tu-sua') ? 'tho' : 'tu-sua';
    const meta = document.createElement('div');
    meta.className = 'post-meta';

    const catSpan = document.createElement('span');
    catSpan.className = `post-category ${post.problem}`;
    catSpan.textContent = KB_PROBLEM_LABELS[post.problem] || post.problem;
    meta.appendChild(catSpan);

    const adminTag = document.createElement('span');
    adminTag.className = 'kb-custom-badge';
    adminTag.textContent = 'Admin tạo';
    meta.appendChild(adminTag);

    const lvlSpan = document.createElement('span');
    lvlSpan.className = `post-level ${primaryLevel}`;
    lvlSpan.textContent = KB_LEVEL_LABELS[primaryLevel] || KB_LEVEL_LABELS['tu-sua'];
    meta.appendChild(lvlSpan);

    const titleEl = document.createElement('h2');
    titleEl.className = 'post-title';
    titleEl.textContent = post.title;

    const excerptEl = document.createElement('p');
    excerptEl.className = 'post-excerpt';
    excerptEl.textContent = post.excerpt;

    const tagsEl = document.createElement('div');
    tagsEl.className = 'post-tags';
    (post.tags || []).forEach((tagText) => {
      const s = document.createElement('span');
      s.className = 'ptag';
      s.textContent = tagText;
      tagsEl.appendChild(s);
    });

    const adminBar = document.createElement('div');
    adminBar.className = 'kb-card-actions';
    adminBar.hidden = !isAdminSession();

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'kb-card-btn edit';
    editBtn.textContent = '✏ Sửa';
    editBtn.addEventListener('click', () => openKbModal(post));

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'kb-card-btn copy';
    copyBtn.textContent = '📋 Copy HTML';
    copyBtn.addEventListener('click', () => copyKbHtml(post));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'kb-card-btn delete';
    delBtn.textContent = '🗑 Xóa';
    delBtn.addEventListener('click', () => deleteKbPost(post.id));

    adminBar.appendChild(editBtn);
    adminBar.appendChild(copyBtn);
    adminBar.appendChild(delBtn);

    const detailId = `detail-${post.id}`;
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'post-toggle';
    toggleBtn.dataset.target = detailId;
    toggleBtn.textContent = 'Xem chi tiết ↓';

    const detailDiv = document.createElement('div');
    detailDiv.className = 'post-detail';
    detailDiv.id = detailId;
    detailDiv.setAttribute('role', 'region');
    detailDiv.setAttribute('aria-label', `Chi tiết: ${post.title}`);

    if (post.signs && post.signs.length) {
      const b1 = document.createElement('div');
      b1.className = 'detail-block';
      const h4 = document.createElement('h4');
      h4.textContent = 'Dấu hiệu nhận biết';
      const ul = document.createElement('ul');
      post.signs.forEach((s) => {
        const li = document.createElement('li');
        li.textContent = s;
        ul.appendChild(li);
      });
      b1.appendChild(h4);
      b1.appendChild(ul);
      detailDiv.appendChild(b1);
    }

    if (post.steps && post.steps.length) {
      const b2 = document.createElement('div');
      b2.className = 'detail-block';
      const h4 = document.createElement('h4');
      h4.textContent = 'Kiểm tra & xử lý từng bước';
      const ol = document.createElement('ol');
      post.steps.forEach((s) => {
        const li = document.createElement('li');
        li.textContent = s;
        ol.appendChild(li);
      });
      b2.appendChild(h4);
      b2.appendChild(ol);
      detailDiv.appendChild(b2);
    }

    if (post.note) {
      const noteDiv = document.createElement('div');
      noteDiv.className = `detail-note${post.noteDanger ? ' danger' : ''}`;
      noteDiv.textContent = post.note;
      detailDiv.appendChild(noteDiv);
    }

    article.appendChild(meta);
    article.appendChild(titleEl);
    article.appendChild(excerptEl);
    if (tagsEl.childElementCount) article.appendChild(tagsEl);
    article.appendChild(adminBar);
    article.appendChild(toggleBtn);
    article.appendChild(detailDiv);

    return article;
  }

  function renderCustomKbCards() {
    postsGrid.querySelectorAll('.kb-custom-post').forEach((el) => el.remove());
    const customPosts = loadKbPosts();
    for (let i = customPosts.length - 1; i >= 0; i -= 1) {
      const card = buildKbCardElement(customPosts[i]);
      postsGrid.prepend(card);
    }
    postsGrid.querySelectorAll('.kb-custom-post .post-toggle').forEach(bindToggleButton);
    buildSearchIndex();
    applyFilters();
  }

  function syncKbAdminUi() {
    const admin = isAdminSession();
    if (kbToolbar) kbToolbar.hidden = !admin;
    postsGrid.querySelectorAll('.kb-card-actions').forEach((el) => {
      el.hidden = !admin;
    });
    if (!admin && kbModal && !kbModal.hidden) {
      closeKbModal();
    }
    renderKbAdminPanelTab();
  }

  function openKbModal(post = null) {
    if (!isAdminSession() || !kbModal || !kbModalBackdrop || !kbForm) return;
    lastKbFocus = document.activeElement;
    kbForm.reset();
    if (kbFormError) kbFormError.hidden = true;

    const modalTitle = document.getElementById('kbModalTitle');
    document.getElementById('kbPostId').value = post ? post.id : '';
    if (modalTitle) {
      modalTitle.textContent = post ? '✏ Chỉnh sửa bài viết Cẩm Nang' : '📚 Tạo bài viết Cẩm Nang mới';
    }

    const brandInputs = Array.from(document.querySelectorAll('#kbBrandChecks input[type="checkbox"]'));
    if (post) {
      document.getElementById('kbTitle').value = post.title || '';
      document.getElementById('kbProblem').value = post.problem || 'nguon';
      document.getElementById('kbLevel').value = post.level || 'tu-sua';
      document.getElementById('kbExcerpt').value = post.excerpt || '';
      document.getElementById('kbTags').value = (post.tags || []).join(', ');
      document.getElementById('kbKeywords').value = post.keywords || '';
      document.getElementById('kbSigns').value = (post.signs || []).join('\n');
      document.getElementById('kbSteps').value = (post.steps || []).join('\n');
      document.getElementById('kbNote').value = post.note || '';
      document.getElementById('kbNoteDanger').checked = Boolean(post.noteDanger);
      const setB = new Set(post.brands || ['all']);
      brandInputs.forEach((inp) => { inp.checked = setB.has(inp.value); });
    } else {
      brandInputs.forEach((inp) => {
        inp.checked = ['all', 'dell', 'hp', 'asus', 'lenovo', 'acer'].includes(inp.value);
      });
    }

    kbModal.hidden = false;
    kbModalBackdrop.hidden = false;
    kbModal.setAttribute('aria-hidden', 'false');
    kbModalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => document.getElementById('kbTitle')?.focus(), 40);
  }

  function closeKbModal() {
    if (!kbModal || !kbModalBackdrop) return;
    kbModal.hidden = true;
    kbModalBackdrop.hidden = true;
    kbModal.setAttribute('aria-hidden', 'true');
    kbModalBackdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastKbFocus && typeof lastKbFocus.focus === 'function') lastKbFocus.focus();
  }

  function deleteKbPost(id) {
    if (!isAdminSession()) return;
    if (!window.confirm('Bạn có chắc muốn xóa bài viết Cẩm Nang này không?')) return;
    const next = loadKbPosts().filter((p) => p.id !== id);
    saveKbPosts(next);
    renderCustomKbCards();
    renderKbAdminPanelTab();
    window.dispatchEvent(new CustomEvent('camnang:kb-change'));
  }

  function renderKbAdminPanelTab() {
    const container = document.getElementById('admin-kb-tools');
    const badge = document.getElementById('admin-kb-count');
    const posts = loadKbPosts();
    if (badge) badge.textContent = posts.length > 0 ? String(posts.length) : '';
    if (!container) return;

    container.textContent = '';
    if (!isAdminSession()) return;

    const topBar = document.createElement('div');
    topBar.className = 'admin-kb-topbar';

    const info = document.createElement('p');
    info.className = 'admin-kb-desc';
    info.textContent = 'Tạo và quản lý bài viết kỹ thuật trong mục Cẩm Nang (#posts). Bài viết mới tự động đồng bộ vào lưới bài viết, bộ lọc Hãng/Vấn đề/Mức xử lý và thanh tìm kiếm.';

    const btnGroup = document.createElement('div');
    btnGroup.className = 'admin-actions';

    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'admin-approve-btn';
    createBtn.textContent = '+ Tạo bài viết Cẩm Nang';
    createBtn.addEventListener('click', () => openKbModal(null));

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'admin-restore-btn';
    jumpBtn.textContent = '↑ Xem mục Bài viết';
    jumpBtn.addEventListener('click', () => {
      document.getElementById('posts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    btnGroup.appendChild(createBtn);
    btnGroup.appendChild(jumpBtn);
    topBar.appendChild(info);
    topBar.appendChild(btnGroup);
    container.appendChild(topBar);

    const listWrap = document.createElement('div');
    listWrap.className = 'admin-pending-list';

    if (!posts.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty-msg';
      empty.textContent = 'Chưa có bài viết Cẩm Nang nào do Admin tạo thêm (đang có 23 bài viết gốc trong hệ thống).';
      listWrap.appendChild(empty);
    } else {
      posts.forEach((p) => {
        const item = document.createElement('div');
        item.className = 'admin-item';

        const title = document.createElement('div');
        title.className = 'admin-item-title';
        title.textContent = p.title;

        const meta = document.createElement('div');
        meta.className = 'admin-item-meta';
        meta.textContent = `${KB_PROBLEM_LABELS[p.problem] || p.problem} · ${p.level} · ${(p.brands || []).join(', ')}`;

        const excerpt = document.createElement('div');
        excerpt.className = 'admin-item-content';
        excerpt.textContent = p.excerpt;

        const acts = document.createElement('div');
        acts.className = 'admin-actions';

        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'admin-restore-btn';
        viewBtn.textContent = '👁 Xem bài';
        viewBtn.addEventListener('click', () => {
          const el = postsGrid.querySelector(`[data-kb-id="${p.id}"]`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'admin-approve-btn';
        editBtn.textContent = '✏ Sửa';
        editBtn.addEventListener('click', () => openKbModal(p));

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'admin-revoke-btn';
        copyBtn.textContent = '📋 Copy HTML';
        copyBtn.addEventListener('click', () => copyKbHtml(p));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'admin-delete-btn';
        delBtn.textContent = '🗑 Xóa';
        delBtn.addEventListener('click', () => deleteKbPost(p.id));

        acts.appendChild(viewBtn);
        acts.appendChild(editBtn);
        acts.appendChild(copyBtn);
        acts.appendChild(delBtn);

        item.appendChild(title);
        item.appendChild(meta);
        item.appendChild(excerpt);
        item.appendChild(acts);
        listWrap.appendChild(item);
      });
    }

    container.appendChild(listWrap);
  }

  kbCreateBtn?.addEventListener('click', () => openKbModal(null));
  kbModalClose?.addEventListener('click', closeKbModal);
  kbCancelBtn?.addEventListener('click', closeKbModal);
  kbModalBackdrop?.addEventListener('click', closeKbModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && kbModal && !kbModal.hidden) {
      e.preventDefault();
      closeKbModal();
    }
  });

  kbForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isAdminSession()) return;
    if (kbFormError) kbFormError.hidden = true;

    const editId = document.getElementById('kbPostId')?.value.trim() || '';
    const title = document.getElementById('kbTitle')?.value.trim() || '';
    const problem = document.getElementById('kbProblem')?.value || 'nguon';
    const level = document.getElementById('kbLevel')?.value || 'tu-sua';
    const excerpt = document.getElementById('kbExcerpt')?.value.trim() || '';
    const tagsRaw = document.getElementById('kbTags')?.value || '';
    const keywords = document.getElementById('kbKeywords')?.value.trim() || '';
    const signsRaw = document.getElementById('kbSigns')?.value || '';
    const stepsRaw = document.getElementById('kbSteps')?.value || '';
    const note = document.getElementById('kbNote')?.value.trim() || '';
    const noteDanger = Boolean(document.getElementById('kbNoteDanger')?.checked);
    const brands = Array.from(document.querySelectorAll('#kbBrandChecks input:checked')).map((i) => i.value);

    const showErr = (msg) => {
      if (kbFormError) {
        kbFormError.textContent = msg;
        kbFormError.hidden = false;
      }
    };

    if (title.length < 6) return showErr('Tiêu đề bài viết cần ít nhất 6 ký tự.');
    if (!brands.length) return showErr('Vui lòng chọn ít nhất 1 hãng áp dụng.');
    if (excerpt.length < 12) return showErr('Mô tả ngắn cần ít nhất 12 ký tự.');

    const steps = stepsRaw.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!steps.length) return showErr('Vui lòng nhập ít nhất 1 bước kiểm tra / xử lý.');

    const signs = signsRaw.split('\n').map((s) => s.trim()).filter(Boolean);
    const tags = tagsRaw.split(',').map((s) => s.trim()).filter(Boolean);

    const existingList = loadKbPosts();
    const nextPost = {
      id: editId || `kb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      problem,
      level,
      brands,
      excerpt,
      tags: tags.length ? tags : ['Admin', KB_PROBLEM_LABELS[problem] || 'Kỹ thuật'],
      keywords,
      signs,
      steps,
      note,
      noteDanger,
      updatedAt: Date.now(),
    };

    const idx = existingList.findIndex((p) => p.id === nextPost.id);
    if (idx >= 0) existingList[idx] = nextPost;
    else existingList.unshift(nextPost);

    saveKbPosts(existingList);
    renderCustomKbCards();
    closeKbModal();
    renderKbAdminPanelTab();
    window.dispatchEvent(new CustomEvent('camnang:kb-change'));

    const createdCard = postsGrid.querySelector(`[data-kb-id="${nextPost.id}"]`);
    if (createdCard && !createdCard.classList.contains('hidden')) {
      createdCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  window.addEventListener('camnang:admin-change', syncKbAdminUi);
  window.CamNangKB = {
    getCount: () => loadKbPosts().length,
    renderAdminTab: renderKbAdminPanelTab,
    openCreateModal: () => openKbModal(null),
    upsertFromBlog: (data) => {
      if (!isAdminSession() || !data?.title) return;
      const kbId = `kb-from-${data.blogId || Date.now()}`;
      const list = loadKbPosts();
      const lines = String(data.content || '')
        .split('\n')
        .map((s) => s.replace(/^[#>\-*\d.\s]+/, '').trim())
        .filter(Boolean)
        .slice(0, 6);
      const nextPost = {
        id: kbId,
        title: data.title,
        problem: data.problem || 'phanmem',
        level: data.level || 'tu-sua',
        brands: ['all', 'dell', 'hp', 'asus', 'lenovo', 'acer', 'msi', 'pc'],
        excerpt: data.excerpt || '',
        tags: Array.isArray(data.tags) && data.tags.length ? data.tags : ['Blog Admin'],
        keywords: `${data.title} ${(data.tags || []).join(' ')}`,
        signs: [],
        steps: lines.length ? lines : [data.excerpt || data.title],
        note: 'Xem bài phân tích đầy đủ tại mục Blog Kỹ Thuật.',
        noteDanger: false,
        updatedAt: Date.now(),
      };
      const idx = list.findIndex((p) => p.id === kbId);
      if (idx >= 0) list[idx] = nextPost;
      else list.unshift(nextPost);
      saveKbPosts(list);
      renderCustomKbCards();
      renderKbAdminPanelTab();
      window.dispatchEvent(new CustomEvent('camnang:kb-change'));
    },
  };

  renderCustomKbCards();
  syncKbAdminUi();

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
