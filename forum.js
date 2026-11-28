/* ===================================
   DIỄN ĐÀN CỘNG ĐỒNG — forum.js v2
   Backend: GitHub Issues API (online)
   Fallback: localStorage (offline)
   =================================== */
(function () {
  'use strict';

  /* ──────────────────────────────────────
     CẤU HÌNH — Thay đổi theo repo của bạn
  ────────────────────────────────────── */
  const GH_CONFIG = {
    owner: 'JKhoa',
    repo:  'Cam_Nang_Sua_Chua_LaptopPC',
    // Label dùng để đánh dấu bài diễn đàn trên GitHub Issues
    forumLabel: 'forum-post',
    // Personal Access Token (read-only, public_repo) — để trống nếu repo public
    // Giới hạn: 60 req/h khi không có token, 5000 req/h khi có token
    token: '',
  };

  /* ──────────────────────────────────────
     STORAGE & META
  ────────────────────────────────────── */
  const STORAGE_KEY   = 'forum_posts_v2';
  const META_KEY      = 'forum_meta_v2';
  const LIKED_KEY     = 'forum_liked_v2';
  const ADMIN_SESSION = 'forum_admin';
  const ADMIN_KEY     = 'camnangsua2024';
  const MAX_PER_DAY   = 5;
  const COOLDOWN_MS   = 3 * 60 * 1000; // 3 phút

  /* ──────────────────────────────────────
     BLACKLIST & AI FILTER
  ────────────────────────────────────── */
  const BAD_PATTERNS = [
    /\b(đ[uù]|d[uù])\s*[mM]/i,
    /\bc[oóòõọ]\s*c\b/i,
    /\bl[oóòõọ]\s*[nN]\b/i,
    /\bd[iíìịĩ]\s*[cCkK]/i,
    /\bd[uùúủũụ]\s*[cCkK]/i,
    /\bch[iíìịĩ]\s*[eêế]\s*[mM]\b/i,
    /\b[oóòõọ]\s*c\s*h[oóòõọ]\b/i,
    /\bm[eêếềệ]\s*[mM]\b/i,
    /\bc[aăâáàảãạắằẳẵặấầẩẫậ][cCk]\b/i,
    /\bvãi\b/i,
    /\bb[uùúủũụ][oóòõọ]\s*[nN]\b/i,
    /\bc[hH][oóòõọ]\s*[nN]\b/i,
    /\bclick\s+here\b/i,
    /\bfree\s+money\b/i,
    /\b(earn|make)\s+\$[\d,]+\b/i,
    /\bviagra\b/i,
    /\bcasino\b/i,
    /\b(cá\s*c\s*ư\s*ợ\s*c|cờ\s*bạc|cá\s*độ)\b/i,
    /\b(cho\s*vay|tín\s*dụng\s*đen|lãi\s*suất\s*thấp)\b/i,
  ];

  function hasSpamLinks(text) {
    return (text.match(/https?:\/\//gi) || []).length > 2;
  }

  function hasRepeatedChars(text) {
    return /(.)\\1{5,}/.test(text);
  }

  function aiFilter(title, content) {
    const combined = (title + ' ' + content).trim();
    if (!combined || combined.length < 20)
      return { ok: false, reason: 'Nội dung quá ngắn (tối thiểu 20 ký tự).' };
    for (const pat of BAD_PATTERNS) {
      if (pat.test(combined))
        return { ok: false, reason: 'Nội dung chứa từ ngữ không phù hợp.' };
    }
    if (hasSpamLinks(combined))
      return { ok: false, reason: 'Nội dung chứa quá nhiều liên kết (tối đa 2).' };
    if (hasRepeatedChars(combined))
      return { ok: false, reason: 'Nội dung có ký tự lặp bất thường.' };
    if (title.trim().length < 10)
      return { ok: false, reason: 'Tiêu đề quá ngắn (tối thiểu 10 ký tự).' };
    return { ok: true, reason: '' };
  }

  /* ──────────────────────────────────────
     RATE LIMITING
  ────────────────────────────────────── */
  function getMeta() {
    try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; }
    catch { return {}; }
  }
  function saveMeta(m) { localStorage.setItem(META_KEY, JSON.stringify(m)); }

  function checkRateLimit() {
    const meta = getMeta();
    const now = Date.now();
    const today = new Date().toDateString();
    if (meta.day !== today) { meta.day = today; meta.count = 0; }
    if (meta.count >= MAX_PER_DAY)
      return { ok: false, reason: `Bạn đã đăng ${MAX_PER_DAY} bài hôm nay. Quay lại ngày mai nhé!` };
    if (meta.lastPostTime && (now - meta.lastPostTime) < COOLDOWN_MS) {
      const remain = Math.ceil((COOLDOWN_MS - (now - meta.lastPostTime)) / 60000);
      return { ok: false, reason: `Vui lòng đợi thêm ${remain} phút trước khi đăng bài mới.` };
    }
    return { ok: true };
  }

  function recordPost() {
    const meta = getMeta();
    const today = new Date().toDateString();
    if (meta.day !== today) { meta.day = today; meta.count = 0; }
    meta.count = (meta.count || 0) + 1;
    meta.lastPostTime = Date.now();
    saveMeta(meta);
  }

  /* ──────────────────────────────────────
     GITHUB ISSUES API
  ────────────────────────────────────── */
  const GH_BASE = `https://api.github.com/repos/${GH_CONFIG.owner}/${GH_CONFIG.repo}`;

  function ghHeaders() {
    const h = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (GH_CONFIG.token) h['Authorization'] = `Bearer ${GH_CONFIG.token}`;
    return h;
  }

  /* Chuyển đổi GitHub Issue → bài diễn đàn */
  function issueToPost(issue) {
    // Parse metadata từ body issue
    // Format body: 
    //   [TYPE]: question|experience
    //   [BRAND]: dell|hp|...
    //   [AUTHOR]: Tên người dùng
    //   ---
    //   Nội dung thực sự
    let type = 'question', brand = '', author = 'Ẩn danh', content = '';
    const body = issue.body || '';
    const metaMatch = body.match(/^\[META\]([\s\S]*?)\[\/META\]\n?([\s\S]*)$/);
    if (metaMatch) {
      const metaStr = metaMatch[1];
      content = metaMatch[2].trim();
      const typeM = metaStr.match(/TYPE:(\w+)/);
      const brandM = metaStr.match(/BRAND:(\w+)/);
      const authorM = metaStr.match(/AUTHOR:([^\n]+)/);
      if (typeM) type = typeM[1];
      if (brandM) brand = brandM[1];
      if (authorM) author = authorM[1].trim();
    } else {
      content = body.trim();
    }

    // Map GitHub state → forum status
    // open + approved label → approved
    // open + no label → pending
    // closed → rejected
    const labels = (issue.labels || []).map(l => l.name);
    let status = 'pending';
    if (issue.state === 'closed') status = 'rejected';
    else if (labels.includes('approved')) status = 'approved';

    return {
      id: `gh-${issue.number}`,
      ghNumber: issue.number,
      type,
      title: issue.title,
      content,
      author,
      brand,
      timestamp: new Date(issue.created_at).getTime(),
      status,
      likes: issue.reactions?.['+1'] || 0,
      comments: [], // comments loaded separately if needed
      commentCount: issue.comments || 0,
      ghUrl: issue.html_url,
      source: 'github',
    };
  }

  /* Lấy bài từ GitHub Issues */
  async function fetchGitHubPosts() {
    try {
      const url = `${GH_BASE}/issues?labels=${encodeURIComponent(GH_CONFIG.forumLabel)}&state=all&per_page=50&sort=created&direction=desc`;
      const res = await fetch(url, { headers: ghHeaders() });
      if (!res.ok) throw new Error(`GitHub API: ${res.status}`);
      const issues = await res.json();
      return issues.map(issueToPost);
    } catch (err) {
      console.warn('GitHub API error, falling back to localStorage:', err.message);
      return null; // signal fallback
    }
  }

  /* Tạo bài mới qua GitHub Issues API */
  async function createGitHubPost(postData) {
    if (!GH_CONFIG.token) return null;
    const body = `[META]TYPE:${postData.type}\nBRAND:${postData.brand}\nAUTHOR:${postData.author}[/META]\n${postData.content}`;
    try {
      const res = await fetch(`${GH_BASE}/issues`, {
        method: 'POST',
        headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: postData.title,
          body,
          labels: [GH_CONFIG.forumLabel],
        }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  }

  /* Lấy comments từ GitHub Issue */
  async function fetchGitHubComments(ghNumber) {
    try {
      const url = `${GH_BASE}/issues/${ghNumber}/comments?per_page=50`;
      const res = await fetch(url, { headers: ghHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return data.map(c => ({
        id: `ghc-${c.id}`,
        author: c.user?.login || 'Ẩn danh',
        content: c.body,
        timestamp: new Date(c.created_at).getTime(),
      }));
    } catch { return []; }
  }

  /* ──────────────────────────────────────
     LOCAL STORAGE (fallback + offline)
  ────────────────────────────────────── */
  const SEED_POSTS = [
    {
      id: 'seed-1', type: 'experience',
      title: 'Cách tôi sửa lỗi BSOD MEMORY_MANAGEMENT trên Asus TUF',
      content: 'Máy mình bị BSOD liên tục khi chơi game. Sau khi chạy MemTest86 phát hiện 1 trong 2 thanh RAM lỗi. Rút cái hỏng ra, chạy với 1 thanh thì hết lỗi hoàn toàn. Mua RAM mới cắm vào là xong.\n\nTip: nên chạy MemTest ít nhất 2 pass để chắc chắn. Dùng slot RAM đúng cặp (thường A2+B2).',
      author: 'Hoàng TUF Gaming', brand: 'asus',
      timestamp: Date.now() - 7 * 86400000, status: 'approved', likes: 14,
      comments: [{ id: 'c1', author: 'Minh Laptop', content: 'Cảm ơn bạn! Mình cũng bị vấn đề tương tự, sẽ thử MemTest86.', timestamp: Date.now() - 6 * 86400000 }],
      commentCount: 1, source: 'local',
    },
    {
      id: 'seed-2', type: 'question',
      title: 'Dell XPS 15 bị thermal throttling nặng khi dùng Premiere, có ai gặp không?',
      content: 'Máy mình Dell XPS 15 9500, khi dùng Premiere render video thì CPU bị throttle xuống còn 800MHz. Nhiệt độ lên tới 97°C. Đã thổi khí nén sạch bụi rồi mà vẫn vậy. Có bạn nào biết cách fix không?',
      author: 'Nguyễn Editor', brand: 'dell',
      timestamp: Date.now() - 3 * 86400000, status: 'approved', likes: 8,
      comments: [
        { id: 'c2', author: 'Kỹ thuật viên Tuấn', content: 'Bạn thử thay keo tản nhiệt xem. XPS 15 hay bị khô keo. Dùng Thermal Grizzly Kryonaut là tốt nhất.', timestamp: Date.now() - 2 * 86400000 },
        { id: 'c3', author: 'Duy Dell', content: 'Ngoài ra dùng Dell Power Manager chọn chế độ "Cool" thay vì "Ultra Performance" nhé bạn.', timestamp: Date.now() - 1 * 86400000 },
      ],
      commentCount: 2, source: 'local',
    },
    {
      id: 'seed-3', type: 'experience',
      title: 'Hồi sinh laptop Lenovo IdeaPad pin không sạc — "Plugged in, not charging"',
      content: 'Máy Lenovo IdeaPad 5 của mình bị báo "Plugged in, not charging" dù cắm sạc.\n\nCách fix đơn giản nhất:\n1. Tắt máy\n2. Giữ nút nguồn 30 giây (xả tĩnh điện)\n3. Bật lại → pin sạc bình thường\n\nNếu vẫn không được: vào Lenovo Vantage → tắt "Conservation Mode". Tiết kiệm cả triệu không cần ra tiệm!',
      author: 'Phúc IdeaPad', brand: 'lenovo',
      timestamp: Date.now() - 5 * 86400000, status: 'approved', likes: 22,
      comments: [], commentCount: 0, source: 'local',
    },
    {
      id: 'seed-4', type: 'question',
      title: 'HP Pavilion WiFi cứ mất sau khi thức dậy từ sleep, phải restart driver thủ công',
      content: 'Mình dùng HP Pavilion 15, cứ sau khi máy ngủ (sleep/hibernate) thì WiFi mất kết nối. Phải vào Device Manager tắt rồi bật lại card WiFi mới được. Rất phiền. Ai có cách fix tự động không ạ?',
      author: 'Thu HP', brand: 'hp',
      timestamp: Date.now() - 1 * 86400000, status: 'approved', likes: 5,
      comments: [{ id: 'c4', author: 'Admin Site', content: 'Bạn thử: Device Manager → Network Adapters → Card WiFi → Properties → Power Management → Bỏ tick "Allow the computer to turn off this device to save power". Reboot thử nhé!', timestamp: Date.now() - 12 * 3600000 }],
      commentCount: 1, source: 'local',
    },
    {
      id: 'seed-5', type: 'experience',
      title: 'Fix lỗi màn hình ASUS flickering khi dùng pin — tắt Adaptive Sync',
      content: 'Màn hình ASUS Vivobook 15 bị nhấp nháy (flickering) khi chạy bằng pin. Cắm sạc thì hết ngay.\n\nFix: Vào Settings → System → Display → Graphics → Change default graphics settings → Bật "Hardware-accelerated GPU scheduling". Hoặc cập nhật driver màn hình từ ASUS Support.\n\nNguyên nhân: Adaptive Sync / ULMB xung đột với power saving mode khi dùng pin.',
      author: 'Lan ASUS', brand: 'asus',
      timestamp: Date.now() - 10 * 86400000, status: 'approved', likes: 11,
      comments: [], commentCount: 0, source: 'local',
    },
    {
      id: 'seed-6', type: 'question',
      title: 'Acer Aspire bị lỗi "No bootable device" sau khi cập nhật Windows, cần giúp đỡ',
      content: 'Máy Acer Aspire 5 của mình sau khi cập nhật Windows 11 xong tự restart và bị lỗi "No bootable device — insert boot disk and press any key". Vào BIOS thấy ổ SSD vẫn được nhận, nhưng không boot được. Có ai gặp rồi fix được không ạ?',
      author: 'Hùng Acer', brand: 'acer',
      timestamp: Date.now() - 2 * 86400000, status: 'approved', likes: 3,
      comments: [
        { id: 'c5', author: 'Kỹ thuật Minh', content: 'Bạn vào BIOS, kiểm tra Boot Order xem SSD có được ưu tiên không. Nếu rồi, thử "Secure Boot" → Disable, rồi boot lại. Nếu vẫn không được thì dùng USB boot Windows để repair.', timestamp: Date.now() - 1 * 86400000 },
      ],
      commentCount: 1, source: 'local',
    },
  ];

  function loadLocalPosts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  function saveLocalPosts(posts) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
  }

  function initLocalPosts() {
    const stored = loadLocalPosts();
    const ids = new Set(stored.map(p => p.id));
    const toAdd = SEED_POSTS.filter(p => !ids.has(p.id));
    if (toAdd.length) {
      const merged = [...toAdd, ...stored].sort((a, b) => b.timestamp - a.timestamp);
      saveLocalPosts(merged);
      return merged;
    }
    return stored;
  }

  /* ──────────────────────────────────────
     LIKED SET
  ────────────────────────────────────── */
  function getLikedSet() {
    try { return new Set(JSON.parse(localStorage.getItem(LIKED_KEY) || '[]')); }
    catch { return new Set(); }
  }
  function saveLikedSet(set) {
    localStorage.setItem(LIKED_KEY, JSON.stringify([...set]));
  }

  /* ──────────────────────────────────────
     HELPERS
  ────────────────────────────────────── */
  function formatTime(ts) {
    const diff = Date.now() - ts;
    const m = Math.floor(diff / 60000);
    if (m < 1)  return 'Vừa xong';
    if (m < 60) return `${m} phút trước`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} giờ trước`;
    const d = Math.floor(h / 24);
    if (d < 30) return `${d} ngày trước`;
    return new Date(ts).toLocaleDateString('vi-VN');
  }

  function getInitial(name) {
    return (name || 'Ẩ').trim().charAt(0).toUpperCase();
  }

  function genId() {
    return 'p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const BRAND_NAMES = {
    dell: 'Dell', hp: 'HP', asus: 'ASUS', lenovo: 'Lenovo',
    acer: 'Acer', apple: 'Apple / MacBook', msi: 'MSI', pc: 'PC Desktop', other: 'Khác',
  };

  /* ──────────────────────────────────────
     ADMIN
  ────────────────────────────────────── */
  function isAdmin() { return sessionStorage.getItem(ADMIN_SESSION) === '1'; }
  function setAdmin() { sessionStorage.setItem(ADMIN_SESSION, '1'); }

  /* ──────────────────────────────────────
     RENDER HELPERS
  ────────────────────────────────────── */
  function renderStatusBadge(status) {
    const map = {
      pending:  ['pending',  '⏳ Chờ duyệt'],
      approved: ['approved', '✔ Đã duyệt'],
      rejected: ['rejected', '✗ Từ chối'],
    };
    const [cls, label] = map[status] || ['pending', 'Chờ duyệt'];
    return `<span class="fpost-status ${cls}">${label}</span>`;
  }

  function renderTypeBadge(type) {
    if (type === 'question') return '<span class="fpost-type-badge question">❓ Hỏi đáp</span>';
    return '<span class="fpost-type-badge experience">💡 Kinh nghiệm</span>';
  }

  function renderSourceBadge(source, ghUrl) {
    if (source === 'github' && ghUrl) {
      return `<a class="fpost-source-badge github" href="${escapeHtml(ghUrl)}" target="_blank" rel="noopener" title="Xem trên GitHub">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"/></svg>
        GitHub
      </a>`;
    }
    return '';
  }

  function renderComments(post) {
    if (!post.comments || !post.comments.length) {
      const hasMore = post.commentCount > 0 && post.source === 'github';
      return `<p class="fcomment-empty">${hasMore ? `💬 Có ${post.commentCount} bình luận — <a href="${escapeHtml(post.ghUrl || '#')}" target="_blank" rel="noopener">Xem trên GitHub</a>` : 'Chưa có bình luận nào.'}</p>`;
    }
    return post.comments.map(c => `
      <div class="fcomment-item">
        <div class="fcomment-avatar">${escapeHtml(getInitial(c.author))}</div>
        <div class="fcomment-right">
          <div class="fcomment-body">${escapeHtml(c.content)}</div>
          <div class="fcomment-meta"><strong>${escapeHtml(c.author)}</strong> · ${formatTime(c.timestamp)}</div>
        </div>
      </div>
    `).join('');
  }

  function renderPost(post) {
    if (post.status === 'rejected' && !isAdmin()) return '';
    if (post.status === 'pending' && !isAdmin()) return '';

    const brandLabel = BRAND_NAMES[post.brand] || '';
    const commentCount = post.commentCount || (post.comments || []).length;
    const likeCount = post.likes || 0;
    const liked = getLikedSet().has(post.id);
    const isApproved = post.status === 'approved';

    return `
    <div class="fpost-card" data-post-id="${escapeHtml(post.id)}" data-type="${escapeHtml(post.type)}" data-brand="${escapeHtml(post.brand || '')}">
      <div class="fpost-header">
        ${renderTypeBadge(post.type)}
        ${(isAdmin()) ? renderStatusBadge(post.status) : ''}
        ${brandLabel ? `<span class="fpost-brand-tag">${escapeHtml(brandLabel)}</span>` : ''}
        ${renderSourceBadge(post.source, post.ghUrl)}
        <span class="fpost-meta-right">${formatTime(post.timestamp)}</span>
      </div>
      <h3 class="fpost-title">${escapeHtml(post.title)}</h3>
      <div class="fpost-author-row">
        <span class="fpost-author-avatar">${escapeHtml(getInitial(post.author))}</span>
        <span>${escapeHtml(post.author || 'Ẩn danh')}</span>
      </div>
      <div class="fpost-content" id="fcontent-${escapeHtml(post.id)}">
        <div class="fpost-content-text">${escapeHtml(post.content)}</div>
        <div class="fpost-content-fade"></div>
      </div>
      <div class="fpost-actions">
        <button type="button" class="fpost-action-btn like-btn ${liked ? 'liked' : ''}" data-id="${escapeHtml(post.id)}" aria-label="Thích bài viết">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="${liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          <span class="like-count">${likeCount}</span> Thích
        </button>
        <button type="button" class="fpost-action-btn comment-toggle-btn" data-id="${escapeHtml(post.id)}" aria-expanded="false" aria-label="Xem bình luận">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span class="comment-count">${commentCount}</span> Bình luận
        </button>
        <button type="button" class="fpost-read-more" data-id="${escapeHtml(post.id)}">Xem thêm ▾</button>
      </div>
      <div class="fpost-comments" id="fcomments-${escapeHtml(post.id)}" hidden>
        <div class="fcomment-list" id="clist-${escapeHtml(post.id)}">
          ${isApproved || isAdmin() ? renderComments(post) : ''}
        </div>
        ${isApproved || isAdmin() ? `
        <div class="fcomment-form">
          <label class="sr-only" for="fcinput-${escapeHtml(post.id)}">Viết bình luận</label>
          <textarea class="fcomment-input" id="fcinput-${escapeHtml(post.id)}" placeholder="Viết bình luận của bạn..." rows="2" aria-label="Nội dung bình luận"></textarea>
          <div class="fcomment-form-row">
            <input class="fcomment-name-input" type="text" placeholder="Tên của bạn (tuỳ chọn)" maxlength="60" aria-label="Tên người bình luận">
            <button type="button" class="fcomment-submit" data-id="${escapeHtml(post.id)}">Gửi</button>
          </div>
        </div>` : '<p class="fcomment-empty">Bình luận khả dụng sau khi bài được duyệt.</p>'}
      </div>
    </div>`;
  }

  /* ──────────────────────────────────────
     TRẠNG THÁI CHÍNH
  ────────────────────────────────────── */
  let allPosts       = [];
  let activeTab      = 'all';     // 'all' | 'question' | 'experience'
  let activeBrand    = 'all';     // 'all' | 'dell' | 'hp' | ...
  let sortOrder      = 'newest';  // 'newest' | 'likes' | 'comments'
  let searchQuery    = '';
  let isOnline       = true;

  const $ = id => document.getElementById(id);

  /* ──────────────────────────────────────
     LỌC & SẮP XẾP
  ────────────────────────────────────── */
  function getFilteredPosts() {
    let posts = allPosts.filter(p => {
      // Chỉ show approved (hoặc tất cả nếu admin)
      if (!isAdmin() && p.status !== 'approved') return false;

      // Lọc theo tab (loại bài)
      if (activeTab !== 'all' && p.type !== activeTab) return false;

      // Lọc theo hãng
      if (activeBrand !== 'all' && p.brand !== activeBrand) return false;

      // Tìm kiếm
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const inTitle   = (p.title   || '').toLowerCase().includes(q);
        const inContent = (p.content || '').toLowerCase().includes(q);
        const inAuthor  = (p.author  || '').toLowerCase().includes(q);
        if (!inTitle && !inContent && !inAuthor) return false;
      }

      return true;
    });

    // Sắp xếp
    if (sortOrder === 'likes') {
      posts = [...posts].sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (sortOrder === 'comments') {
      posts = [...posts].sort((a, b) => (b.commentCount || 0) - (a.commentCount || 0));
    } else {
      posts = [...posts].sort((a, b) => b.timestamp - a.timestamp);
    }

    return posts;
  }

  /* ──────────────────────────────────────
     RENDER DANH SÁCH
  ────────────────────────────────────── */
  function renderPostsList() {
    const list     = $('forum-posts-list');
    const countEl  = $('forum-posts-count');
    if (!list) return;

    const filtered = getFilteredPosts();
    countEl.textContent = `${filtered.length} bài viết`;

    if (!filtered.length) {
      list.innerHTML = `
        <div class="forum-empty">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" style="margin:0 auto 12px;display:block;opacity:.35"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          ${searchQuery || activeBrand !== 'all' || activeTab !== 'all'
            ? 'Không tìm thấy bài viết phù hợp. Thử thay đổi bộ lọc?'
            : 'Chưa có bài viết nào. Hãy là người đầu tiên chia sẻ!'}
        </div>`;
      return;
    }

    list.innerHTML = filtered.map(renderPost).join('');
    bindPostEvents(list);
  }

  /* ──────────────────────────────────────
     SỰ KIỆN BÀI VIẾT
  ────────────────────────────────────── */
  function bindPostEvents(container) {
    // Like
    container.querySelectorAll('.like-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const liked = getLikedSet();
        const posts = isOnline ? allPosts : loadLocalPosts();
        const post = posts.find(p => p.id === id);
        if (!post) return;
        if (liked.has(id)) {
          liked.delete(id);
          post.likes = Math.max(0, (post.likes || 0) - 1);
          btn.classList.remove('liked');
          btn.querySelector('svg').setAttribute('fill', 'none');
        } else {
          liked.add(id);
          post.likes = (post.likes || 0) + 1;
          btn.classList.add('liked');
          btn.querySelector('svg').setAttribute('fill', 'currentColor');
        }
        btn.querySelector('.like-count').textContent = post.likes;
        saveLikedSet(liked);
        if (!isOnline || post.source === 'local') saveLocalPosts(posts);
        allPosts = posts;
      });
    });

    // Comment toggle
    container.querySelectorAll('.comment-toggle-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const box = $(`fcomments-${id}`);
        if (!box) return;
        const isOpen = !box.hidden;
        box.hidden = isOpen;
        btn.setAttribute('aria-expanded', String(!isOpen));

        // Load GitHub comments on first open
        if (!isOpen) {
          const post = allPosts.find(p => p.id === id);
          if (post && post.source === 'github' && post.ghNumber && !post.commentsLoaded) {
            const clist = $(`clist-${id}`);
            if (clist) clist.innerHTML = '<p class="fcomment-empty" style="text-align:center">Đang tải bình luận…</p>';
            const comments = await fetchGitHubComments(post.ghNumber);
            post.comments = comments;
            post.commentsLoaded = true;
            if (clist) clist.innerHTML = renderComments(post);
          }
          $(`fcinput-${id}`)?.focus();
        }
      });
    });

    // Read more
    container.querySelectorAll('.fpost-read-more').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const contentEl = $(`fcontent-${id}`);
        if (!contentEl) return;
        contentEl.classList.toggle('expanded');
        const exp = contentEl.classList.contains('expanded');
        btn.textContent = exp ? 'Thu gọn ▴' : 'Xem thêm ▾';
      });
    });

    // Comment submit
    container.querySelectorAll('.fcomment-submit').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const textarea = $(`fcinput-${id}`);
        const nameInput = btn.closest('.fcomment-form')?.querySelector('.fcomment-name-input');
        if (!textarea) return;

        const text = textarea.value.trim();
        const authorName = nameInput?.value.trim() || 'Ẩn danh';

        if (!text) { textarea.focus(); return; }
        if (text.length < 5) { alert('Bình luận quá ngắn (tối thiểu 5 ký tự).'); return; }

        const check = aiFilter('bình luận', text);
        if (!check.ok) { alert('Bình luận bị từ chối: ' + check.reason); return; }

        const posts = loadLocalPosts();
        const post = allPosts.find(p => p.id === id);
        const localPost = posts.find(p => p.id === id);

        const comment = {
          id: 'c-' + genId(),
          author: authorName,
          content: text,
          timestamp: Date.now(),
        };

        if (post) {
          if (!post.comments) post.comments = [];
          post.comments.push(comment);
          post.commentCount = (post.commentCount || 0) + 1;
        }
        if (localPost) {
          if (!localPost.comments) localPost.comments = [];
          localPost.comments.push(comment);
          localPost.commentCount = (localPost.commentCount || 0) + 1;
          saveLocalPosts(posts);
        } else {
          // Add to local if only in memory
          posts.push({ ...post, comments: post?.comments || [comment] });
          saveLocalPosts(posts);
        }

        const clist = $(`clist-${id}`);
        if (clist && post) clist.innerHTML = renderComments(post);

        // Update comment count
        const toggleBtn = container.querySelector(`.comment-toggle-btn[data-id="${id}"] .comment-count`);
        if (toggleBtn && post) toggleBtn.textContent = post.commentCount || '';

        textarea.value = '';
        if (nameInput) nameInput.value = '';
      });
    });
  }

  /* ──────────────────────────────────────
     ADMIN PANEL
  ────────────────────────────────────── */
  function renderAdminPanel() {
    const panel = $('forum-admin-panel');
    const list  = $('admin-pending-list');
    if (!panel || !list) return;

    if (!isAdmin()) { panel.classList.remove('visible'); return; }
    panel.classList.add('visible');

    const pending = allPosts.filter(p => p.status === 'pending');
    if (!pending.length) {
      list.innerHTML = '<p style="font-size:.85rem;color:var(--text-muted)">Không có bài nào chờ duyệt.</p>';
      return;
    }

    list.innerHTML = pending.map(p => `
      <div class="admin-item" id="admin-item-${escapeHtml(p.id)}">
        <div class="admin-item-title">${escapeHtml(p.title)}</div>
        <div class="admin-item-meta">
          ${p.type === 'question' ? '❓ Hỏi đáp' : '💡 Kinh nghiệm'} ·
          ${escapeHtml(p.author)} · ${formatTime(p.timestamp)}
          ${p.brand ? ` · ${escapeHtml(BRAND_NAMES[p.brand] || p.brand)}` : ''}
        </div>
        <div class="admin-item-content">${escapeHtml(p.content)}</div>
        <div class="admin-actions">
          <button type="button" class="admin-approve-btn" data-id="${escapeHtml(p.id)}">✔ Duyệt</button>
          <button type="button" class="admin-reject-btn"  data-id="${escapeHtml(p.id)}">✗ Từ chối</button>
        </div>
      </div>
    `).join('');

    list.querySelectorAll('.admin-approve-btn').forEach(btn =>
      btn.addEventListener('click', () => updatePostStatus(btn.dataset.id, 'approved')));
    list.querySelectorAll('.admin-reject-btn').forEach(btn =>
      btn.addEventListener('click', () => updatePostStatus(btn.dataset.id, 'rejected')));
  }

  function updatePostStatus(id, status) {
    const posts = loadLocalPosts();
    const local = posts.find(p => p.id === id);
    if (local) { local.status = status; saveLocalPosts(posts); }
    const mem = allPosts.find(p => p.id === id);
    if (mem) mem.status = status;
    renderAdminPanel();
    renderPostsList();
  }

  /* ──────────────────────────────────────
     FORM SUBMIT
  ────────────────────────────────────── */
  function showMsg(id, type, text) {
    const el = $(id);
    if (!el) return;
    el.className = `forum-msg ${type} visible`;
    el.textContent = text;
  }
  function hideMsg(id) {
    const el = $(id);
    if (el) { el.className = 'forum-msg'; el.textContent = ''; }
  }

  function isDuplicate(title) {
    const norm = title.trim().toLowerCase();
    return allPosts.slice(0, 30).some(p => p.title.trim().toLowerCase() === norm);
  }

  function initForm() {
    const form = $('forum-post-form');
    if (!form) return;

    const submitBtn = $('forum-submit-btn');
    const aiStatus  = $('forum-ai-status');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideMsg('forum-form-msg');

      const title   = form.elements['f-title'].value.trim();
      const content = form.elements['f-content'].value.trim();
      const type    = form.elements['f-type'].value;
      const brand   = form.elements['f-brand'].value;
      const author  = form.elements['f-author'].value.trim() || 'Ẩn danh';

      const rate = checkRateLimit();
      if (!rate.ok) { showMsg('forum-form-msg', 'warn', rate.reason); return; }

      if (isDuplicate(title)) {
        showMsg('forum-form-msg', 'warn', 'Tiêu đề này đã tồn tại. Vui lòng đổi tiêu đề khác.');
        return;
      }

      submitBtn.disabled = true;
      aiStatus.classList.add('visible');
      await new Promise(r => setTimeout(r, 450));
      aiStatus.classList.remove('visible');

      const filter = aiFilter(title, content);
      if (!filter.ok) {
        submitBtn.disabled = false;
        showMsg('forum-form-msg', 'error', '🤖 AI lọc nội dung: ' + filter.reason);
        return;
      }

      // Thử tạo bài qua GitHub nếu có token
      let ghResult = null;
      if (GH_CONFIG.token) {
        aiStatus.classList.add('visible');
        aiStatus.querySelector('span') && (aiStatus.querySelector('span').textContent = 'Đang gửi lên GitHub…');
        ghResult = await createGitHubPost({ title, content, type, brand, author });
        aiStatus.classList.remove('visible');
      }

      const post = ghResult ? issueToPost(ghResult) : {
        id: genId(),
        type, title, content, author, brand,
        timestamp: Date.now(),
        status: 'pending',
        likes: 0, comments: [], commentCount: 0,
        source: 'local',
      };

      // Lưu local
      const posts = loadLocalPosts();
      posts.unshift(post);
      saveLocalPosts(posts);
      allPosts = [post, ...allPosts];
      recordPost();

      submitBtn.disabled = false;
      const msg = ghResult
        ? '✅ Bài đã được gửi lên GitHub! Sẽ hiển thị sau khi admin duyệt. Cảm ơn bạn!'
        : '✅ Bài đã được gửi và đang chờ duyệt. Cảm ơn bạn đã chia sẻ!';
      showMsg('forum-form-msg', 'success', msg);
      form.reset();
      renderPostsList();
      renderAdminPanel();

      setTimeout(() => {
        $('forum-posts-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 300);
    });
  }

  /* ──────────────────────────────────────
     ADMIN KEY FORM
  ────────────────────────────────────── */
  function initAdminKeyForm() {
    const keyForm   = $('admin-key-form');
    const keyInput  = $('admin-key-input');
    const keySubmit = $('admin-key-submit');
    const keyError  = $('admin-key-error');
    if (!keyForm || !keyInput) return;

    function checkHash() {
      if (window.location.hash === '#admin-forum') {
        if (!isAdmin()) keyForm.classList.add('visible');
        else renderAdminPanel();
      }
    }
    window.addEventListener('hashchange', checkHash);
    checkHash();

    if (keySubmit) {
      keySubmit.addEventListener('click', () => {
        if (keyInput.value === ADMIN_KEY) {
          setAdmin();
          keyForm.classList.remove('visible');
          renderAdminPanel();
          renderPostsList();
          if (keyError) keyError.classList.remove('visible');
        } else {
          if (keyError) { keyError.textContent = 'Mã admin không đúng.'; keyError.classList.add('visible'); }
          keyInput.value = '';
          keyInput.focus();
        }
      });
      keyInput.addEventListener('keydown', e => { if (e.key === 'Enter') keySubmit.click(); });
    }
  }

  /* ──────────────────────────────────────
     TABS, BỘ LỌC HÃNG & SẮP XẾP
  ────────────────────────────────────── */
  function initTabs() {
    document.querySelectorAll('.forum-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.forum-tab-btn').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        activeTab = btn.dataset.tab;
        renderPostsList();
      });
    });
  }

  function initBrandFilter() {
    document.querySelectorAll('.forum-brand-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.forum-brand-btn').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        activeBrand = btn.dataset.brand;
        renderPostsList();
      });
    });
  }

  function initSort() {
    const sel = $('forum-sort');
    if (!sel) return;
    sel.addEventListener('change', () => {
      sortOrder = sel.value;
      renderPostsList();
    });
  }

  function initSearch() {
    const input = $('forum-search');
    if (!input) return;
    let debounceTimer;
    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        searchQuery = input.value.trim();
        renderPostsList();
      }, 250);
    });
    const clearBtn = $('forum-search-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        searchQuery = '';
        renderPostsList();
        input.focus();
      });
    }
  }

  /* ──────────────────────────────────────
     TRẠNG THÁI ONLINE / OFFLINE
  ────────────────────────────────────── */
  function updateOnlineStatus() {
    const badge = $('forum-online-badge');
    if (!badge) return;
    isOnline = navigator.onLine;
    if (isOnline) {
      badge.className = 'forum-status-badge online';
      badge.textContent = '🟢 Online — Dữ liệu từ GitHub';
    } else {
      badge.className = 'forum-status-badge offline';
      badge.textContent = '🔴 Offline — Dữ liệu cục bộ';
    }
  }

  /* ──────────────────────────────────────
     INIT
  ────────────────────────────────────── */
  async function init() {
    if (!$('forum-posts-list')) return;

    // Hiển thị loading
    const list = $('forum-posts-list');
    list.innerHTML = '<div class="forum-loading"><div class="forum-loading-spinner"></div><span>Đang tải bài viết…</span></div>';

    // Luôn load local trước (nhanh)
    const localPosts = initLocalPosts();

    // Thử lấy từ GitHub
    let ghPosts = null;
    if (navigator.onLine) {
      ghPosts = await fetchGitHubPosts();
    }

    if (ghPosts && ghPosts.length > 0) {
      // Merge: GitHub posts + local-only posts (source === 'local')
      const localOnly = localPosts.filter(p => p.source === 'local' || !p.source);
      allPosts = [...ghPosts, ...localOnly].sort((a, b) => b.timestamp - a.timestamp);
      isOnline = true;
    } else {
      allPosts = localPosts;
      isOnline = !ghPosts; // null means failed, [] means no posts
    }

    updateOnlineStatus();
    window.addEventListener('online',  () => { updateOnlineStatus(); init(); });
    window.addEventListener('offline', () => { updateOnlineStatus(); });

    initTabs();
    initBrandFilter();
    initSort();
    initSearch();
    initForm();
    initAdminKeyForm();
    renderPostsList();
    renderAdminPanel();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
