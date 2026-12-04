/* =====================================================
   BLOG KỸ THUẬT ADMIN — blog.js
   - Trình soạn thảo Blog cho Admin (viết, xem trước, lưu nháp, xuất bản, sửa, xóa)
   - Hiển thị mục Blog công khai (#blog) + trình đọc bài (#blogReaderModal)
   - Đồng bộ hai chiều với Bảng quản trị (#forum-admin-panel) & mục Bài viết (#posts)
   ===================================================== */
(function () {
  'use strict';

  const BLOG_STORAGE_KEY  = 'admin_blog_posts_v1';
  const BLOG_DELETED_KEY  = 'admin_blog_deleted_v1';
  const ADMIN_SESSION_KEY = 'forum_admin_v4';

  const BLOG_CATEGORIES = {
    'huong-dan':   'Hướng dẫn chuyên sâu',
    'kinh-nghiem': 'Kinh nghiệm sửa chữa',
    'canh-bao':    'Cảnh báo phần cứng',
    'meo-hay':     'Mẹo tối ưu',
  };

  const SEED_BLOG_POSTS = [
    {
      id: 'blog-seed-1',
      title: 'Kinh nghiệm kiểm tra laptop không lên nguồn: 5 sai lầm người mới hay mắc',
      category: 'kinh-nghiem',
      status: 'published',
      author: 'Admin',
      cover: 'images/khong-len-nguon-checklist.svg',
      excerpt: 'Nhiều trường hợp máy chỉ lỗi sạc, kẹt tĩnh điện hoặc chạm thiết bị ngoại vi nhưng lại bị vội kết luận hỏng mainboard.',
      tags: ['Nguồn', 'Checklist', 'Kinh nghiệm'],
      content: `## 1. Bỏ qua bước kiểm tra nguồn ngoài và đầu cắm
Trước khi mở máy, luôn kiểm tra lại ổ cắm điện, dây nguồn AC và adapter bằng máy đo hoặc sạc chuẩn cùng thông số. Không ít ca "chết nguồn" thực chất chỉ do dây nguồn số 8 bị đứt ngầm hoặc đầu jack lỏng.

## 2. Chưa ngắt toàn bộ thiết bị ngoại vi
USB hỏng, đầu đọc thẻ hoặc dock Type-C bị chạm nguồn 5V có thể khiến mạch bảo vệ trên mainboard ngắt khởi động ngay lập tức.

## 3. Áp dụng cùng một cách xả tĩnh điện cho mọi dòng máy
- Kiểm tra tài liệu model trước khi nhấn giữ nút nguồn hoặc dùng lỗ pin reset.
- Không chọc vật kim loại vào khe tản nhiệt hoặc cổng kết nối.

> Lưu ý an toàn: Nếu ngửi thấy mùi khét, thấy vết cháy hoặc pin có dấu hiệu phồng, dừng cấp nguồn ngay và chuyển kỹ thuật viên xử lý phần cứng.`,
      createdAt: Date.now() - 4 * 86400000,
      updatedAt: Date.now() - 4 * 86400000,
    },
    {
      id: 'blog-seed-2',
      title: 'Phân biệt lỗi RAM, SSD và Windows khi gặp màn hình xanh BSOD',
      category: 'huong-dan',
      status: 'published',
      author: 'Admin',
      cover: '',
      excerpt: 'Một mã Stop Code đơn lẻ không đủ khẳng định linh kiện hỏng. Bài viết hướng dẫn cách đối chiếu nhật ký lỗi và khoanh vùng chính xác.',
      tags: ['BSOD', 'RAM', 'SSD', 'Windows 11'],
      content: `## Đọc đúng ý nghĩa của Stop Code
Các mã như \`MEMORY_MANAGEMENT\` hoặc \`IRQL_NOT_LESS_OR_EQUAL\` chỉ cho biết vùng xảy ra xung đột tại thời điểm crash, chưa chứng minh thanh RAM chắc chắn lỗi.

## Quy trình khoanh vùng 4 bước
1. Hỏi thời điểm xuất hiện lỗi: sau khi cập nhật Windows, cài driver mới hay khi chạy tác vụ nặng.
2. Kiểm tra file hệ thống bằng lệnh \`sfc /scannow\` trong Command Prompt (Admin).
3. Kiểm tra sức khỏe ổ đĩa bằng **CrystalDiskInfo** trước khi chạy các bài test nặng.
4. Dùng **Windows Memory Diagnostic** (\`mdsched.exe\`) hoặc **MemTest86** để xác minh RAM.

> Mẹo nhỏ: Luôn sao lưu dữ liệu quan trọng trước khi gỡ driver hệ thống hoặc cài lại Windows.`,
      createdAt: Date.now() - 2 * 86400000,
      updatedAt: Date.now() - 2 * 86400000,
    },
    {
      id: 'blog-seed-3',
      title: 'Cảnh báo rủi ro khi sử dụng sạc Type-C không rõ nguồn gốc và pin phồng',
      category: 'canh-bao',
      status: 'published',
      author: 'Admin',
      cover: '',
      excerpt: 'Sạc PD kém chất lượng gây dao động áp trên đường USB-C, trong khi pin lithium phồng tiềm ẩn nguy cơ cháy nổ và cong mainboard.',
      tags: ['Pin', 'USB-C PD', 'An toàn'],
      content: `## Dấu hiệu pin cần thay thế ngay
- Touchpad bị đội lên hoặc vỏ dưới kênh bất thường.
- Phần trăm pin nhảy vọt từ 40% xuống 0% chỉ trong vài phút.
- Máy chỉ chạy khi cắm sạc, rút sạc tắt ngay dù báo còn nhiều pin.

## Lưu ý với bộ sạc USB-C Power Delivery
- Chọn củ sạc đạt chuẩn công suất (65W / 100W) và cáp có chip E-Marker khi sạc laptop công suất cao.
- Tránh vừa chơi game nặng vừa dùng sạc điện thoại công suất thấp vì gây nóng mạch sạc và tụt pin ngược.

> Tuyệt đối không chọc thủng, ép phẳng hoặc tiếp tục sạc thử pin đã bị phồng.`,
      createdAt: Date.now() - 1 * 86400000,
      updatedAt: Date.now() - 1 * 86400000,
    },
  ];

  const $ = (id) => document.getElementById(id);

  function isAdmin() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  }

  function getDeletedIds() {
    try {
      const arr = JSON.parse(localStorage.getItem(BLOG_DELETED_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function markSeedDeleted(id) {
    const set = getDeletedIds();
    set.add(id);
    localStorage.setItem(BLOG_DELETED_KEY, JSON.stringify([...set]));
  }

  function loadBlogPosts() {
    let stored = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(BLOG_STORAGE_KEY) || '[]');
      if (Array.isArray(parsed)) stored = parsed;
    } catch {
      stored = [];
    }
    const deleted = getDeletedIds();
    const ids = new Set(stored.map((p) => p.id));
    const missingSeeds = SEED_BLOG_POSTS.filter((s) => !ids.has(s.id) && !deleted.has(s.id));
    if (missingSeeds.length) {
      const merged = [...stored, ...missingSeeds].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      localStorage.setItem(BLOG_STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
    return stored.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function saveBlogPosts(posts) {
    localStorage.setItem(BLOG_STORAGE_KEY, JSON.stringify(posts));
  }

  function estimateReadMinutes(text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 180));
  }

  function formatBlogDate(ts) {
    return new Date(ts || Date.now()).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* Render inline **bold** và `code` an toàn bằng DOM nodes */
  function appendInlineFormatted(parent, text) {
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIndex = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      }
      lastIndex = tokenRe.lastIndex;
    }
    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  /* Render Markdown nhẹ sang DOM Fragment (chống XSS 100%) */
  function renderBlogBodyToElement(container, rawText) {
    if (!container) return;
    container.textContent = '';
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    let listEl = null;
    let listType = '';

    const flushList = () => {
      if (listEl) {
        container.appendChild(listEl);
        listEl = null;
        listType = '';
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        continue;
      }

      if (line.startsWith('### ')) {
        flushList();
        const h4 = document.createElement('h4');
        appendInlineFormatted(h4, line.slice(4));
        container.appendChild(h4);
      } else if (line.startsWith('## ')) {
        flushList();
        const h3 = document.createElement('h3');
        appendInlineFormatted(h3, line.slice(3));
        container.appendChild(h3);
      } else if (line.startsWith('> ')) {
        flushList();
        const bq = document.createElement('blockquote');
        bq.className = 'blog-quote';
        appendInlineFormatted(bq, line.slice(2));
        container.appendChild(bq);
      } else if (/^[-*]\s+/.test(line)) {
        if (listType !== 'ul') {
          flushList();
          listEl = document.createElement('ul');
          listType = 'ul';
        }
        const li = document.createElement('li');
        appendInlineFormatted(li, line.replace(/^[-*]\s+/, ''));
        listEl.appendChild(li);
      } else if (/^\d+\.\s+/.test(line)) {
        if (listType !== 'ol') {
          flushList();
          listEl = document.createElement('ol');
          listType = 'ol';
        }
        const li = document.createElement('li');
        appendInlineFormatted(li, line.replace(/^\d+\.\s+/, ''));
        listEl.appendChild(li);
      } else {
        flushList();
        const p = document.createElement('p');
        appendInlineFormatted(p, line);
        container.appendChild(p);
      }
    }
    flushList();
  }

  /* ═══════════════════════════════════════════════
     TRẠNG THÁI & HIỂN THỊ MỤC BLOG (#blog)
  ═══════════════════════════════════════════════ */
  let activeBlogCat = 'all';
  let blogSearchQuery = '';
  let editingBlogId = '';
  let lastReaderFocus = null;

  function getFilteredBlogPosts() {
    const admin = isAdmin();
    const q = blogSearchQuery.toLowerCase();
    return loadBlogPosts().filter((p) => {
      if (!admin && p.status !== 'published') return false;
      if (activeBlogCat !== 'all' && p.category !== activeBlogCat) return false;
      if (q) {
        const hay = `${p.title} ${p.excerpt} ${p.content} ${(p.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderBlogGrid() {
    const grid = $('blogGrid');
    const countEl = $('blogCountLine');
    const toolbar = $('blog-admin-toolbar');
    if (toolbar) toolbar.hidden = !isAdmin();
    if (!grid) return;

    const posts = getFilteredBlogPosts();
    if (countEl) {
      countEl.textContent = `Đang hiển thị ${posts.length} bài Blog`;
    }

    if (!posts.length) {
      grid.innerHTML = '<div class="forum-empty blog-empty">Chưa có bài Blog phù hợp với bộ lọc hiện tại.</div>';
      return;
    }

    grid.innerHTML = posts.map((p) => {
      const catLabel = BLOG_CATEGORIES[p.category] || 'Blog kỹ thuật';
      const readMin  = estimateReadMinutes(p.content);
      const isDraft  = p.status !== 'published';
      const tagsHtml = (p.tags || []).slice(0, 4).map((t) => `<span class="ptag">${escapeHtml(t)}</span>`).join('');
      const coverHtml = p.cover
        ? `<div class="blog-card-cover"><img src="${escapeHtml(p.cover)}" alt="${escapeHtml(p.title)}" loading="lazy"></div>`
        : `<div class="blog-card-banner cat-${escapeHtml(p.category || 'huong-dan')}"><span>${escapeHtml(catLabel)}</span></div>`;

      return `
      <article class="blog-card ${isDraft ? 'blog-card-draft' : ''}" data-blog-id="${escapeHtml(p.id)}">
        ${coverHtml}
        <div class="blog-card-body">
          <div class="blog-card-meta">
            <span class="blog-cat-badge cat-${escapeHtml(p.category || 'huong-dan')}">${escapeHtml(catLabel)}</span>
            ${isDraft ? '<span class="fpost-status pending">📝 Bản nháp</span>' : ''}
            <span class="blog-meta-date">${formatBlogDate(p.createdAt)} · ${readMin} phút đọc</span>
          </div>
          <h3 class="blog-card-title">
            <button type="button" class="blog-title-btn" data-id="${escapeHtml(p.id)}">${escapeHtml(p.title)}</button>
          </h3>
          <p class="blog-card-excerpt">${escapeHtml(p.excerpt)}</p>
          ${tagsHtml ? `<div class="post-tags">${tagsHtml}</div>` : ''}
          ${isAdmin() ? `
          <div class="kb-card-actions blog-card-admin-bar">
            <button type="button" class="kb-card-btn edit blog-edit-act" data-id="${escapeHtml(p.id)}">✏ Sửa</button>
            <button type="button" class="kb-card-btn copy blog-toggle-pub-act" data-id="${escapeHtml(p.id)}">${isDraft ? '🚀 Xuất bản' : '📥 Chuyển nháp'}</button>
            <button type="button" class="kb-card-btn delete blog-del-act" data-id="${escapeHtml(p.id)}">🗑 Xóa</button>
          </div>` : ''}
          <div class="blog-card-footer">
            <span class="blog-author-chip">✍ ${escapeHtml(p.author || 'Admin')}</span>
            <button type="button" class="blog-read-btn" data-id="${escapeHtml(p.id)}">Đọc bài viết →</button>
          </div>
        </div>
      </article>`;
    }).join('');

    grid.querySelectorAll('.blog-read-btn, .blog-title-btn').forEach((btn) => {
      btn.addEventListener('click', () => openBlogReader(btn.dataset.id));
    });
    grid.querySelectorAll('.blog-edit-act').forEach((btn) => {
      btn.addEventListener('click', () => loadPostIntoStudio(btn.dataset.id, true));
    });
    grid.querySelectorAll('.blog-toggle-pub-act').forEach((btn) => {
      btn.addEventListener('click', () => toggleBlogPublish(btn.dataset.id));
    });
    grid.querySelectorAll('.blog-del-act').forEach((btn) => {
      btn.addEventListener('click', () => deleteBlogPost(btn.dataset.id));
    });
  }

  /* ═══════════════════════════════════════════════
     TRÌNH ĐỌC BLOG MODAL (#blogReaderModal)
  ═══════════════════════════════════════════════ */
  function openBlogReader(id) {
    const post = loadBlogPosts().find((p) => p.id === id);
    const modal = $('blogReaderModal');
    const backdrop = $('blogReaderBackdrop');
    if (!post || !modal || !backdrop) return;
    if (!isAdmin() && post.status !== 'published') return;

    lastReaderFocus = document.activeElement;
    const catLabel = BLOG_CATEGORIES[post.category] || 'Blog kỹ thuật';
    const readMin  = estimateReadMinutes(post.content);

    const catEl = $('blogReaderCat');
    if (catEl) {
      catEl.className = `blog-cat-badge cat-${post.category || 'huong-dan'}`;
      catEl.textContent = catLabel;
    }
    const metaEl = $('blogReaderMeta');
    if (metaEl) {
      metaEl.textContent = `${post.author || 'Admin'} · ${formatBlogDate(post.createdAt)} · ${readMin} phút đọc`;
    }
    const titleEl = $('blogReaderTitle');
    if (titleEl) titleEl.textContent = post.title;
    const excerptEl = $('blogReaderExcerpt');
    if (excerptEl) excerptEl.textContent = post.excerpt;

    const coverWrap = $('blogReaderCoverWrap');
    const coverImg  = $('blogReaderCoverImg');
    if (coverWrap && coverImg) {
      if (post.cover) {
        coverImg.src = post.cover;
        coverImg.alt = post.title;
        coverWrap.hidden = false;
      } else {
        coverWrap.hidden = true;
      }
    }

    renderBlogBodyToElement($('blogReaderContent'), post.content);

    const tagsWrap = $('blogReaderTags');
    if (tagsWrap) {
      tagsWrap.innerHTML = (post.tags || []).map((t) => `<span class="ptag">${escapeHtml(t)}</span>`).join('');
    }

    modal.hidden = false;
    backdrop.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('blogReaderClose')?.focus(), 40);
  }

  function closeBlogReader() {
    const modal = $('blogReaderModal');
    const backdrop = $('blogReaderBackdrop');
    if (!modal || !backdrop) return;
    modal.hidden = true;
    backdrop.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastReaderFocus && typeof lastReaderFocus.focus === 'function') lastReaderFocus.focus();
  }

  /* ═══════════════════════════════════════════════
     ADMIN BLOG STUDIO (#admin-blog-studio)
  ═══════════════════════════════════════════════ */
  function openAdminBlogTab(scrollAndFocus = true) {
    const tabBtn = document.querySelector('.admin-tab-btn[data-atab="blog"]');
    if (tabBtn) tabBtn.click();
    if (scrollAndFocus) {
      $('admin-blog-studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => $('blogEdTitle')?.focus(), 300);
    }
  }

  function loadPostIntoStudio(id, jump = false) {
    if (!isAdmin()) return;
    const post = loadBlogPosts().find((p) => p.id === id);
    if (!post) return;
    editingBlogId = post.id;
    renderAdminBlogStudio();
    if (jump) openAdminBlogTab(true);
  }

  function toggleBlogPublish(id) {
    if (!isAdmin()) return;
    const posts = loadBlogPosts();
    const target = posts.find((p) => p.id === id);
    if (!target) return;
    target.status = target.status === 'published' ? 'draft' : 'published';
    target.updatedAt = Date.now();
    saveBlogPosts(posts);
    syncAllBlogViews();
  }

  function deleteBlogPost(id) {
    if (!isAdmin()) return;
    if (!window.confirm('Bạn có chắc muốn xóa bài Blog này không?')) return;
    if (SEED_BLOG_POSTS.some((s) => s.id === id)) markSeedDeleted(id);
    const next = loadBlogPosts().filter((p) => p.id !== id);
    saveBlogPosts(next);
    if (editingBlogId === id) editingBlogId = '';
    syncAllBlogViews();
  }

  function renderAdminBlogStudio() {
    const container = $('admin-blog-studio');
    const badge = $('admin-blog-count');
    const posts = loadBlogPosts();
    if (badge) badge.textContent = posts.length > 0 ? String(posts.length) : '';
    if (!container) return;

    if (!isAdmin()) {
      container.textContent = '';
      return;
    }

    const editingPost = editingBlogId ? posts.find((p) => p.id === editingBlogId) : null;

    container.innerHTML = `
      <div class="blog-studio-card">
        <div class="blog-studio-head">
          <div>
            <h4>${editingPost ? '✏ Đang chỉnh sửa bài Blog' : '✍ Trình soạn thảo Blog cho Admin'}</h4>
            <p class="mod-desc" style="margin:0">Viết bài chia sẻ kỹ thuật, nhật ký sửa chữa hoặc cảnh báo. Hỗ trợ <code>## Tiêu đề</code>, <code>- Danh sách</code>, <code>1. Thứ tự</code>, <code>**đậm**</code>, <code>\`code\`</code>, <code>&gt; Ghi chú</code>.</p>
          </div>
          <div class="admin-actions">
            <button type="button" class="admin-restore-btn" id="blogStudioJumpBtn">↑ Xem mục Blog</button>
            ${editingPost ? '<button type="button" class="admin-revoke-btn" id="blogStudioResetBtn">+ Soạn bài mới</button>' : ''}
          </div>
        </div>

        <form id="blogStudioForm" novalidate>
          <div class="blog-studio-grid">
            <div class="admin-login-field kb-col-full">
              <label for="blogEdTitle">Tiêu đề bài Blog <span class="req">*</span></label>
              <input type="text" id="blogEdTitle" maxlength="180" placeholder="Ví dụ: Kinh nghiệm xử lý laptop mất nguồn 3V/5V trên dòng Dell Latitude" value="${escapeHtml(editingPost?.title || '')}" required>
            </div>

            <div class="admin-login-field">
              <label for="blogEdCat">Chuyên mục</label>
              <select id="blogEdCat">
                <option value="huong-dan" ${editingPost?.category === 'huong-dan' ? 'selected' : ''}>Hướng dẫn chuyên sâu</option>
                <option value="kinh-nghiem" ${editingPost?.category === 'kinh-nghiem' ? 'selected' : ''}>Kinh nghiệm sửa chữa</option>
                <option value="canh-bao" ${editingPost?.category === 'canh-bao' ? 'selected' : ''}>Cảnh báo phần cứng</option>
                <option value="meo-hay" ${editingPost?.category === 'meo-hay' ? 'selected' : ''}>Mẹo tối ưu</option>
              </select>
            </div>

            <div class="admin-login-field">
              <label for="blogEdStatus">Trạng thái hiển thị</label>
              <select id="blogEdStatus">
                <option value="published" ${(!editingPost || editingPost.status === 'published') ? 'selected' : ''}>🚀 Xuất bản công khai</option>
                <option value="draft" ${editingPost?.status === 'draft' ? 'selected' : ''}>📝 Bản nháp (chỉ Admin thấy)</option>
              </select>
            </div>

            <div class="admin-login-field">
              <label for="blogEdTags">Thẻ (cách nhau dấu phẩy)</label>
              <input type="text" id="blogEdTags" placeholder="Dell, Nguồn, Kinh nghiệm" value="${escapeHtml((editingPost?.tags || []).join(', '))}">
            </div>

            <div class="admin-login-field">
              <label for="blogEdCover">Ảnh bìa (URL hoặc đường dẫn nội bộ)</label>
              <div class="blog-cover-row">
                <input type="text" id="blogEdCover" placeholder="images/khong-len-nguon-checklist.svg" value="${escapeHtml(editingPost?.cover || '')}">
                <button type="button" class="admin-revoke-btn" id="blogPickSampleCoverBtn" title="Dùng ảnh checklist có sẵn">Ảnh mẫu</button>
              </div>
            </div>

            <div class="admin-login-field kb-col-full">
              <label for="blogEdExcerpt">Tóm tắt ngắn <span class="req">*</span></label>
              <textarea id="blogEdExcerpt" rows="2" maxlength="400" placeholder="Đoạn mở đầu ngắn gọn thu hút người đọc..." required>${escapeHtml(editingPost?.excerpt || '')}</textarea>
            </div>

            <div class="admin-login-field kb-col-full">
              <div class="blog-editor-bar">
                <label for="blogEdContent" style="margin:0">Nội dung bài Blog <span class="req">*</span></label>
                <div class="blog-md-tools">
                  <button type="button" class="blog-md-btn" data-ins="## Tiêu đề mục\n">H2</button>
                  <button type="button" class="blog-md-btn" data-ins="**in đậm**">B</button>
                  <button type="button" class="blog-md-btn" data-ins="\`lệnh / mã lỗi\`">Code</button>
                  <button type="button" class="blog-md-btn" data-ins="- Ý thứ nhất\n- Ý thứ hai\n">List</button>
                  <button type="button" class="blog-md-btn" data-ins="> Lưu ý quan trọng: ">Note</button>
                  <button type="button" class="blog-md-btn preview-btn" id="blogPreviewToggleBtn">👁 Xem trước</button>
                </div>
              </div>
              <textarea id="blogEdContent" rows="8" maxlength="12000" placeholder="Viết nội dung bài Blog tại đây..." required>${escapeHtml(editingPost?.content || '')}</textarea>
            </div>
          </div>

          <div class="blog-live-preview" id="blogLivePreview" hidden>
            <div class="blog-live-preview-label">👁 Xem trước nội dung Blog</div>
            <div class="blog-reader-content" id="blogLivePreviewBody"></div>
          </div>

          <div class="blog-sync-box">
            <label class="mod-switch-row" style="margin-bottom:0">
              <input type="checkbox" id="blogSyncKbCheck">
              <span>Đồng thời tạo thẻ tóm tắt trong mục <strong>Bài viết chẩn đoán (#posts)</strong> để lọc theo Hãng &amp; Vấn đề</span>
            </label>
            <div class="blog-sync-fields" id="blogSyncFields" hidden>
              <select id="blogSyncProblem" aria-label="Chuyên mục bài viết">
                <option value="nguon">Nguồn</option>
                <option value="manhinh">Màn hình</option>
                <option value="hieunang">Hiệu năng</option>
                <option value="nhiet">Quá nhiệt</option>
                <option value="mang">Mạng / WiFi</option>
                <option value="pin">Pin / Sạc</option>
                <option value="ocung">Ổ cứng</option>
                <option value="banphim">Bàn phím</option>
                <option value="ram">RAM</option>
                <option value="phanmem" selected>Phần mềm / Windows</option>
                <option value="am-thanh">Âm thanh</option>
                <option value="camera">Camera / USB</option>
              </select>
              <select id="blogSyncLevel" aria-label="Mức xử lý">
                <option value="tu-sua">✔ Tự sửa được</option>
                <option value="tho">🔧 Cần thợ</option>
              </select>
            </div>
          </div>

          <div class="admin-login-error" id="blogStudioErr" hidden role="alert"></div>
          <div class="mod-save-row">
            <button type="submit" class="admin-approve-btn" id="blogStudioSubmitBtn">${editingPost ? '💾 Cập nhật bài Blog' : '🚀 Đăng bài Blog'}</button>
            <button type="button" class="admin-revoke-btn" id="blogSaveDraftBtn">📝 Lưu nháp</button>
            <span class="mod-inline-status" id="blogStudioStatus" aria-live="polite"></span>
          </div>
        </form>
      </div>

      <div class="blog-studio-list-wrap">
        <h4 class="blog-studio-list-title">📚 Danh sách bài Blog đã tạo (${posts.length})</h4>
        <div class="admin-pending-list">
          ${posts.map((p) => `
            <div class="admin-item">
              <div class="admin-item-title">${escapeHtml(p.title)}</div>
              <div class="admin-item-meta">
                ${p.status === 'published'
                  ? '<span class="fpost-status approved">✔ Đã xuất bản</span>'
                  : '<span class="fpost-status pending">📝 Bản nháp</span>'}
                <span>${escapeHtml(BLOG_CATEGORIES[p.category] || p.category)}</span> ·
                <span>${formatBlogDate(p.createdAt)}</span> ·
                <span>${estimateReadMinutes(p.content)} phút đọc</span>
              </div>
              <div class="admin-item-content">${escapeHtml(p.excerpt)}</div>
              <div class="admin-actions">
                <button type="button" class="admin-restore-btn bs-read-btn" data-id="${escapeHtml(p.id)}">👁 Đọc</button>
                <button type="button" class="admin-approve-btn bs-edit-btn" data-id="${escapeHtml(p.id)}">✏ Sửa</button>
                <button type="button" class="admin-revoke-btn bs-pub-btn" data-id="${escapeHtml(p.id)}">${p.status === 'published' ? '📥 Chuyển nháp' : '🚀 Xuất bản'}</button>
                <button type="button" class="admin-delete-btn bs-del-btn" data-id="${escapeHtml(p.id)}">🗑 Xóa</button>
              </div>
            </div>`).join('')}
        </div>
      </div>
    `;

    $('blogStudioJumpBtn')?.addEventListener('click', () => {
      $('blog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('blogStudioResetBtn')?.addEventListener('click', () => {
      editingBlogId = '';
      renderAdminBlogStudio();
    });
    $('blogPickSampleCoverBtn')?.addEventListener('click', () => {
      const inp = $('blogEdCover');
      if (inp) inp.value = 'images/khong-len-nguon-checklist.svg';
    });

    const syncCheck  = $('blogSyncKbCheck');
    const syncFields = $('blogSyncFields');
    syncCheck?.addEventListener('change', () => {
      if (syncFields) syncFields.hidden = !syncCheck.checked;
    });

    const contentInp = $('blogEdContent');
    const previewBox = $('blogLivePreview');
    const previewBody = $('blogLivePreviewBody');
    const updatePreview = () => {
      if (previewBox && !previewBox.hidden && previewBody && contentInp) {
        renderBlogBodyToElement(previewBody, contentInp.value || '(Chưa có nội dung)');
      }
    };
    contentInp?.addEventListener('input', updatePreview);

    $('blogPreviewToggleBtn')?.addEventListener('click', () => {
      if (!previewBox) return;
      previewBox.hidden = !previewBox.hidden;
      updatePreview();
    });

    container.querySelectorAll('.blog-md-btn[data-ins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!contentInp) return;
        const snippet = btn.dataset.ins.replace(/\\n/g, '\n');
        const start = contentInp.selectionStart ?? contentInp.value.length;
        const end = contentInp.selectionEnd ?? contentInp.value.length;
        contentInp.value = contentInp.value.slice(0, start) + snippet + contentInp.value.slice(end);
        contentInp.focus();
        updatePreview();
      });
    });

    const submitBlog = (forceStatus = null) => {
      const errEl = $('blogStudioErr');
      if (errEl) errEl.hidden = true;

      const title    = ($('blogEdTitle')?.value || '').trim();
      const category = $('blogEdCat')?.value || 'huong-dan';
      const status   = forceStatus || $('blogEdStatus')?.value || 'published';
      const cover    = ($('blogEdCover')?.value || '').trim();
      const excerpt  = ($('blogEdExcerpt')?.value || '').trim();
      const content  = ($('blogEdContent')?.value || '').trim();
      const tags     = ($('blogEdTags')?.value || '').split(',').map((t) => t.trim()).filter(Boolean);

      const showErr = (m) => {
        if (errEl) { errEl.textContent = m; errEl.hidden = false; }
      };
      if (title.length < 6) return showErr('Tiêu đề bài Blog cần tối thiểu 6 ký tự.');
      if (excerpt.length < 10) return showErr('Tóm tắt ngắn cần tối thiểu 10 ký tự.');
      if (content.length < 20) return showErr('Nội dung bài Blog cần tối thiểu 20 ký tự.');

      const list = loadBlogPosts();
      const existing = editingBlogId ? list.find((p) => p.id === editingBlogId) : null;
      const now = Date.now();
      const post = {
        id: existing ? existing.id : `blog-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        category,
        status,
        author: 'Admin',
        cover,
        excerpt,
        tags: tags.length ? tags : [BLOG_CATEGORIES[category] || 'Blog'],
        content,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };

      const nextList = existing
        ? list.map((p) => (p.id === post.id ? post : p))
        : [post, ...list];
      saveBlogPosts(nextList);

      if (syncCheck?.checked && status === 'published' && window.CamNangKB?.upsertFromBlog) {
        window.CamNangKB.upsertFromBlog({
          blogId: post.id,
          title: post.title,
          excerpt: post.excerpt,
          problem: $('blogSyncProblem')?.value || 'phanmem',
          level: $('blogSyncLevel')?.value || 'tu-sua',
          tags: post.tags,
          content: post.content,
        });
      }

      const wasEditing = Boolean(existing);
      editingBlogId = '';
      syncAllBlogViews();

      const statusMsg = $('blogStudioStatus');
      if (statusMsg) {
        statusMsg.textContent = status === 'draft'
          ? '📝 Đã lưu bản nháp!'
          : (wasEditing ? '✔ Đã cập nhật bài Blog!' : '🚀 Đã xuất bản bài Blog mới!');
        statusMsg.className = 'mod-inline-status ok';
      }
    };

    $('blogStudioForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      submitBlog(null);
    });
    $('blogSaveDraftBtn')?.addEventListener('click', () => submitBlog('draft'));

    container.querySelectorAll('.bs-read-btn').forEach((b) =>
      b.addEventListener('click', () => openBlogReader(b.dataset.id)));
    container.querySelectorAll('.bs-edit-btn').forEach((b) =>
      b.addEventListener('click', () => loadPostIntoStudio(b.dataset.id, false)));
    container.querySelectorAll('.bs-pub-btn').forEach((b) =>
      b.addEventListener('click', () => toggleBlogPublish(b.dataset.id)));
    container.querySelectorAll('.bs-del-btn').forEach((b) =>
      b.addEventListener('click', () => deleteBlogPost(b.dataset.id)));
  }

  function syncAllBlogViews() {
    renderBlogGrid();
    renderAdminBlogStudio();
    window.dispatchEvent(new CustomEvent('camnang:blog-change'));
  }

  function initBlog() {
    $('blogOpenComposerBtn')?.addEventListener('click', () => openAdminBlogTab(true));

    document.querySelectorAll('#blogCatPills .forum-brand-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#blogCatPills .forum-brand-btn').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        activeBlogCat = btn.dataset.bcat || 'all';
        renderBlogGrid();
      });
    });

    const searchEl = $('blogSearchInput');
    if (searchEl) {
      let t;
      searchEl.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          blogSearchQuery = searchEl.value.trim();
          renderBlogGrid();
        }, 200);
      });
    }

    $('blogReaderClose')?.addEventListener('click', closeBlogReader);
    $('blogReaderBackdrop')?.addEventListener('click', closeBlogReader);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('blogReaderModal') && !$('blogReaderModal').hidden) {
        e.preventDefault();
        closeBlogReader();
      }
    });

    window.addEventListener('camnang:admin-change', () => {
      if (!isAdmin()) editingBlogId = '';
      renderBlogGrid();
      renderAdminBlogStudio();
    });

    window.CamNangBlog = {
      getCount: () => loadBlogPosts().length,
      getPublishedCount: () => loadBlogPosts().filter((p) => p.status === 'published').length,
      renderAdminTab: renderAdminBlogStudio,
      openComposer: () => openAdminBlogTab(true),
    };

    renderBlogGrid();
    renderAdminBlogStudio();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBlog);
  } else {
    initBlog();
  }
})();
