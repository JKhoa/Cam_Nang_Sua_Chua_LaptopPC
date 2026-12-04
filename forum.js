/* =====================================================
   DIỄN ĐÀN CỘNG ĐỒNG — forum.js v4
   - Admin login (SHA-256 + pure-JS fallback, lockout, sessionStorage)
   - 6-lớp lọc spam, ngôn từ xúc phạm & chống bot (honeypot)
   - Công cụ quản trị chống spam, từ cấm tùy chỉnh & nhật ký chặn
   - Admin là người duyệt cuối cùng cho bài viết & bình luận
   - GitHub Issues API backend (optional) + localStorage fallback
   ===================================================== */
(function () {
  'use strict';

  /* ═══════════════════════════════════════════════
     CẤU HÌNH GITHUB
  ═══════════════════════════════════════════════ */
  const GH_CONFIG = {
    owner: 'JKhoa',
    repo:  'Cam_Nang_Sua_Chua_LaptopPC',
    forumLabel: 'forum-post',
    token: '', // Điền PAT nếu muốn tạo bài qua GitHub API
  };

  /* ═══════════════════════════════════════════════
     STORAGE KEYS
  ═══════════════════════════════════════════════ */
  const STORAGE_KEY       = 'forum_posts_v3';
  const META_KEY          = 'forum_meta_v3';
  const LIKED_KEY         = 'forum_liked_v3';
  const MOD_SETTINGS_KEY  = 'forum_mod_settings_v4';
  const BLOCKED_LOG_KEY   = 'forum_blocked_log_v4';
  const ADMIN_SESSION_KEY = 'forum_admin_v4';
  const ADMIN_AUTH_KEY    = 'forum_admin_auth_v4';
  const LOGIN_ATTEMPT_KEY = 'forum_admin_attempts_v4';

  /* ═══════════════════════════════════════════════
     ADMIN AUTH — SHA-256 (Web Crypto + JS Fallback)
     Mặc định: admin / CamNang@2024!
  ═══════════════════════════════════════════════ */
  const DEFAULT_ADMIN_USER      = 'admin';
  const DEFAULT_ADMIN_PASS_HASH = 'c241e559b687f75a852d879a68770ade9d0452fd69c5fb525c9e363e341b78af';
  const MAX_LOGIN_ATTEMPTS      = 5;
  const LOCKOUT_DURATION_MS     = 30 * 1000;

  function sha256Fallback(ascii) {
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    const utf8 = unescape(encodeURIComponent(ascii));
    const asciiBitLength = utf8.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;

    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    let str = utf8 + '\x80';
    while (str.length % 64 - 56) str += '\x00';
    for (let i = 0; i < str.length; i++) {
      const j = str.charCodeAt(i);
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16);
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 = hash[7]
          + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + k[i]
          + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  async function sha256(message) {
    if (window.crypto?.subtle && window.TextEncoder) {
      try {
        const msgBuffer  = new TextEncoder().encode(message);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        const hashArray  = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      } catch {
        return sha256Fallback(message);
      }
    }
    return sha256Fallback(message);
  }

  function getAdminCredentials() {
    try {
      const saved = JSON.parse(localStorage.getItem(ADMIN_AUTH_KEY) || 'null');
      if (saved && saved.username && saved.passHash) return saved;
    } catch { /* ignore */ }
    return { username: DEFAULT_ADMIN_USER, passHash: DEFAULT_ADMIN_PASS_HASH, isCustom: false };
  }

  function isAdmin() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  }

  function setAdminSession() {
    sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    window.dispatchEvent(new CustomEvent('camnang:admin-change', { detail: { isAdmin: true } }));
  }

  function clearAdminSession() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    window.dispatchEvent(new CustomEvent('camnang:admin-change', { detail: { isAdmin: false } }));
  }

  function getLoginAttemptState() {
    try {
      return JSON.parse(sessionStorage.getItem(LOGIN_ATTEMPT_KEY) || '{"count":0,"lockedUntil":0}');
    } catch {
      return { count: 0, lockedUntil: 0 };
    }
  }

  function saveLoginAttemptState(state) {
    sessionStorage.setItem(LOGIN_ATTEMPT_KEY, JSON.stringify(state));
  }

  /* ═══════════════════════════════════════════════
     CẤU HÌNH CHỐNG SPAM & KIỂM DUYỆT
  ═══════════════════════════════════════════════ */
  const DEFAULT_MOD_SETTINGS = {
    requirePostApproval: true,     // Luôn bật: Admin duyệt cuối cùng cho bài viết
    requireCommentApproval: true,  // Admin duyệt cuối cùng cho bình luận
    autoBlockHarmful: true,        // Chặn ngay spam/tục tĩu; tắt = đánh dấu cảnh báo & chuyển Admin
    maxUrls: 1,                    // Số URL tối đa cho phép
    maxPostsPerDay: 5,             // Số bài tối đa mỗi ngày
    postCooldownMin: 3,            // Khoảng chờ giữa 2 bài (phút)
    commentCooldownSec: 15,        // Khoảng chờ giữa 2 bình luận (giây)
    customBlacklist: [],           // Danh sách từ/cụm từ cấm tùy chỉnh của Admin
  };

  function getModSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(MOD_SETTINGS_KEY) || '{}');
      return {
        ...DEFAULT_MOD_SETTINGS,
        ...saved,
        requirePostApproval: true, // Đảm bảo người cuối cùng duyệt bài luôn là Admin
        customBlacklist: Array.isArray(saved.customBlacklist) ? saved.customBlacklist : [],
      };
    } catch {
      return { ...DEFAULT_MOD_SETTINGS };
    }
  }

  function saveModSettings(settings) {
    const clean = {
      ...DEFAULT_MOD_SETTINGS,
      ...settings,
      requirePostApproval: true,
    };
    localStorage.setItem(MOD_SETTINGS_KEY, JSON.stringify(clean));
    return clean;
  }

  function getBlockedLogs() {
    try { return JSON.parse(localStorage.getItem(BLOCKED_LOG_KEY) || '[]'); } catch { return []; }
  }

  function addBlockedLog(entry) {
    const logs = getBlockedLogs();
    logs.unshift({
      id: 'blk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      timestamp: Date.now(),
      ...entry,
    });
    localStorage.setItem(BLOCKED_LOG_KEY, JSON.stringify(logs.slice(0, 100)));
  }

  function clearBlockedLogs() {
    localStorage.removeItem(BLOCKED_LOG_KEY);
  }

  /* ═══════════════════════════════════════════════
     CHUẨN HÓA VĂN BẢN & BỘ LỌC 6 LỚP
  ═══════════════════════════════════════════════ */
  function normalizeVisible(str) {
    return String(str || '')
      .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripDiacritics(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  }

  function deobfuscate(str) {
    const cleaned = normalizeVisible(str).toLowerCase()
      .replace(/0/g, 'o')
      .replace(/1/g, 'i')
      .replace(/3/g, 'e')
      .replace(/4/g, 'a')
      .replace(/5/g, 's')
      .replace(/@/g, 'a')
      .replace(/\$/g, 's');
    // Gộp các ký tự bị chèn dấu chấm/gạch/sao giữa các chữ cái (vd: d.m -> dm, f*ck -> fck)
    return cleaned.replace(/(?<=[a-zà-ỹ])[*._\-~]+(?=[a-zà-ỹ])/gi, '');
  }

  /* Từ ngữ tục tĩu / xúc phạm / thù ghét (tránh bắt nhầm từ kỹ thuật như: các, chọn, phần mềm, chết nguồn) */
  const PROFANITY_PATTERNS = [
    // Tục tĩu tiếng Việt có dấu rõ ràng
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(địt|địtt|đụ|đéo|cặc|lồn|buồi|vú\s*lồn|mặt\s*lồn|mặt\s*cặc|ăn\s*cứt|như\s*cứt)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'tục tĩu' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(con\s*đĩ|thằng\s*đĩ|đồ\s*đĩ|làm\s*đĩ|con\s*phò|đồ\s*phò)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'xúc phạm' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(đ[.\s*_-]*m[.\s*_-]*m|đ[.\s*_-]*k[.\s*_-]*m|d[.\s*_-]*k[.\s*_-]*m|đ[.\s*_-]*c[.\s*_-]*m|d[.\s*_-]*c[.\s*_-]*m|v[.\s*_-]*c[.\s*_-]*l|v[.\s*_-]*k[.\s*_-]*l|c[.\s*_-]*l[.\s*_-]*g[.\s*_-]*t|c[.\s*_-]*m[.\s*_-]*m|c[.\s*_-]*l[.\s*_-]*m)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'viết tắt tục tĩu' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(đ[.\s*_-]+m|đ[.\s*_-]+t|d[.\s*_-]+m)(?=\s|$|[,.!?])(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'viết tắt tục tĩu' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])vãi\s*(lồn|cặc|đái|cứt|l|c|đ)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'tục tĩu' },
    // Xúc phạm, chửi bới, công kích cá nhân
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(óc\s*chó|não\s*chó|chó\s*chết|đồ\s*chó|thằng\s*chó|con\s*chó|lũ\s*chó|súc\s*vật|súc\s*sinh)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'xúc phạm' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(thằng\s*ngu|con\s*ngu|đồ\s*ngu|ngu\s*si|ngu\s*dốt|ngu\s*ngốc|ngu\s*học|ngu\s*như\s*(bò|chó|lợn|heo)|ngu\s*vãi)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'xúc phạm' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(mất\s*dạy|vô\s*học|khốn\s*nạn|đồ\s*khốn|thứ\s*rác|đồ\s*rác\s*rưởi|cặn\s*bã|bố\s*láo|láo\s*toét)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'xúc phạm' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(mẹ\s*mày|má\s*mày|bố\s*mày|cha\s*mày|con\s*mẹ\s*mày|tổ\s*sư|cút\s*(mẹ|xéo|ngay|đi)|biến\s*mẹ|chết\s*(mẹ|tiệt|cha|bà)|đi\s*chết\s*đi|tự\s*tử)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'xúc phạm/đe dọa' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(đồ\s*điên|thằng\s*điên|con\s*điên|bệnh\s*hoạn|biến\s*thái)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'xúc phạm' },
    // Tục tĩu & xúc phạm tiếng Anh (kể cả che dấu *)
    { re: /(?<![a-zA-Z0-9_])(f+[u*@#]+c*k+(?:ing|er|ed|s)?|sh+[i*@#]+t+(?:ty)?|b+[i*@#]+t+c+h+(?:es)?|a+s+s+h+o+l+e+|b+a+s+t+a+r+d+|c+u+n+t+|d+i+c+k+h+e+a+d+|d+u+m+b+a+s+s+|j+a+c+k+a+s+s+|m+o+t+h+e+r+f+u+c+k+e*r*|w+h+o+r+e+|s+l+u+t+|r+e+t+a+r+d+)(?![a-zA-Z0-9_])/i, tag: 'ngôn từ thô tục' },
  ];

  /* Lách luật không dấu / ký tự che */
  const OBFUSCATED_PATTERNS = [
    { re: /(?<![a-z0-9_])(dmm|dkm|dcm|vcl|vkl|clgt|ccmm|ditme|ditconme|dume|occho|sucvat|matday|khonnan|thangngu|conngu|dongu)(?![a-z0-9_])/i, tag: 'lách luật thô tục' },
    { re: /(?<![a-z0-9_])(fuck|shit|bitch|asshole|motherfucker|dickhead|dumbass|cunt)(?![a-z0-9_])/i, tag: 'lách luật tiếng Anh' },
  ];

  /* Quảng cáo, cờ bạc, lừa đảo, 18+, dữ liệu nhạy cảm */
  const SPAM_KEYWORD_PATTERNS = [
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(cá\s*cược|cờ\s*bạc|cá\s*độ|lô\s*đề|tài\s*xỉu|nổ\s*hũ|xóc\s*đĩa|nhà\s*cái|kèo\s*bóng|casino|poker|slot\s*game|kubet|jun88|hi88|789bet|fb88|w88|m88|sunwin|go88)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'cờ bạc / cá độ' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(cho\s*vay\s*nóng|tín\s*dụng\s*đen|bốc\s*bát\s*họ|vay\s*không\s*thế\s*chấp|vay\s*tiền\s*nhanh|việc\s*nhẹ\s*lương\s*cao|kiếm\s*tiền\s*tại\s*nhà|kéo\s*1-1|bán\s*tool\s*hack)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'tín dụng đen / lừa đảo' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(click\s+here|free\s+money|(?:earn|make)\s+\$[\d,]+|viagra|sponsored\s+post|pr\s+trả\s+phí|phim\s*sex|web\s*đen|clip\s*nóng|gái\s*gọi)(?![a-zA-ZÀ-ỹ0-9_])/iu, tag: 'spam / nội dung 18+' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(mật\s*khẩu|password|passwd)\s*(là|:|=)\s*\S+/iu, tag: 'rò rỉ mật khẩu' },
    { re: /(?<![a-zA-ZÀ-ỹ0-9_])(số\s*(?:cmnd|cccd))\s*:\s*\d{9,12}/iu, tag: 'rò rỉ CCCD/CMND' },
  ];

  /* — LỚP 1: Độ dài, định dạng & honeypot — */
  function filterLength(title, content, author = '', honeypot = '', mode = 'post') {
    if (honeypot && honeypot.trim().length > 0) {
      return { ok: false, severity: 'high', reason: 'Phát hiện hành vi gửi tự động (bot).' };
    }
    const a = normalizeVisible(author);
    if (a.length > 60) {
      return { ok: false, severity: 'low', reason: 'Tên hiển thị quá dài (tối đa 60 ký tự).' };
    }
    const c = normalizeVisible(content);
    if (mode === 'comment') {
      if (!c) return { ok: false, severity: 'low', reason: 'Vui lòng nhập nội dung bình luận.' };
      if (c.length < 5) return { ok: false, severity: 'low', reason: 'Bình luận quá ngắn (tối thiểu 5 ký tự).' };
      if (c.length > 1500) return { ok: false, severity: 'low', reason: 'Bình luận quá dài (tối đa 1500 ký tự).' };
      return { ok: true };
    }
    const t = normalizeVisible(title);
    if (!t) return { ok: false, severity: 'low', reason: 'Vui lòng nhập tiêu đề.' };
    if (t.length < 10) return { ok: false, severity: 'low', reason: 'Tiêu đề quá ngắn (tối thiểu 10 ký tự).' };
    if (t.length > 200) return { ok: false, severity: 'low', reason: 'Tiêu đề quá dài (tối đa 200 ký tự).' };
    if (!c) return { ok: false, severity: 'low', reason: 'Vui lòng nhập nội dung.' };
    if (c.length < 20) return { ok: false, severity: 'low', reason: 'Nội dung quá ngắn (tối thiểu 20 ký tự).' };
    if (c.length > 3000) return { ok: false, severity: 'low', reason: 'Nội dung quá dài (tối đa 3000 ký tự).' };
    return { ok: true };
  }

  /* — LỚP 2: Lọc ngôn từ xúc phạm & từ cấm tùy chỉnh — */
  function filterContent(title, content, author = '', settings = getModSettings()) {
    const raw = normalizeVisible(`${title} ${content} ${author}`);
    const lowered = raw.toLowerCase();
    const collapsed = deobfuscate(raw);
    const collapsedNoAccent = stripDiacritics(collapsed);
    const matched = [];

    for (const item of PROFANITY_PATTERNS) {
      const m = lowered.match(item.re);
      if (m) matched.push(`${m[0]} (${item.tag})`);
    }
    for (const item of OBFUSCATED_PATTERNS) {
      const m = collapsedNoAccent.match(item.re);
      if (m) matched.push(`${m[0]} (${item.tag})`);
    }

    // Kiểm tra danh sách từ cấm tùy chỉnh do Admin thêm
    const customList = settings.customBlacklist || [];
    for (const word of customList) {
      const w = normalizeVisible(word).toLowerCase();
      if (!w) continue;
      const wNoAccent = stripDiacritics(w);
      const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedNoAccent = wNoAccent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const reExact = new RegExp(`(?<![a-zA-ZÀ-ỹ0-9_])${escaped}(?![a-zA-ZÀ-ỹ0-9_])`, 'iu');
      const reLoose = new RegExp(`(?<![a-z0-9_])${escapedNoAccent}(?![a-z0-9_])`, 'i');
      if (reExact.test(lowered) || (wNoAccent.length >= 3 && reLoose.test(collapsedNoAccent))) {
        matched.push(`${word} (từ cấm Admin)`);
      }
    }

    if (matched.length > 0) {
      return {
        ok: false,
        severity: 'high',
        matched,
        reason: 'Nội dung chứa ngôn từ xúc phạm, tục tĩu hoặc từ khóa bị cấm.',
      };
    }
    return { ok: true, matched: [] };
  }

  /* — LỚP 3: Phát hiện spam, link & quảng cáo — */
  function filterSpam(title, content, author = '', settings = getModSettings()) {
    const combined = normalizeVisible(`${title} ${content} ${author}`);
    const lowered  = combined.toLowerCase();
    const matched  = [];

    // 1. Từ khóa spam / cờ bạc / lừa đảo / dữ liệu nhạy cảm
    for (const item of SPAM_KEYWORD_PATTERNS) {
      const m = lowered.match(item.re);
      if (m) matched.push(`${m[0]} (${item.tag})`);
    }
    if (matched.length > 0) {
      return {
        ok: false,
        severity: 'high',
        matched,
        reason: `Phát hiện dấu hiệu spam/quảng cáo (${matched[0]}).`,
      };
    }

    // 2. Liên kết (URL / domain rút gọn)
    const maxUrls = Number.isFinite(Number(settings.maxUrls)) ? Number(settings.maxUrls) : 1;
    const urls = combined.match(/(?:https?:\/\/|www\.)\S+/gi) || [];
    const shortLinks = combined.match(/\b(?:bit\.ly|tinyurl\.com|t\.me|zalo\.me|goo\.gl|rebrand\.ly)\/\S*/gi) || [];
    if (shortLinks.length > 0) {
      return { ok: false, severity: 'high', matched: shortLinks, reason: 'Không cho phép liên kết rút gọn hoặc link mời nhóm chat.' };
    }
    if (urls.length > maxUrls) {
      return {
        ok: false,
        severity: 'medium',
        matched: urls,
        reason: maxUrls === 0
          ? 'Diễn đàn đang tắt quyền chèn liên kết (URL).'
          : `Nội dung chứa quá nhiều liên kết (tối đa ${maxUrls} link).`,
      };
    }

    // 3. Ký tự lặp bất thường (aaaaaa...)
    if (/(.)\1{5,}/u.test(combined)) {
      return { ok: false, severity: 'medium', reason: 'Nội dung có ký tự lặp bất thường — có thể là spam.' };
    }

    // 4. Lặp cùng 1 từ liên tiếp >= 5 lần
    if (/\b(\S{2,})\b(?:\s+\1){4,}/iu.test(lowered)) {
      return { ok: false, severity: 'medium', reason: 'Phát hiện lặp từ liên tiếp bất thường (spam).' };
    }

    // 5. Quá nhiều chữ HOA (CAPSLOCK SPAM)
    const letters = combined.replace(/[^a-zA-ZÀ-ỹ]/g, '');
    if (letters.length > 20) {
      const upper = letters.replace(/[^A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐƠƯ]/g, '').length;
      if (upper / letters.length > 0.72) {
        return { ok: false, severity: 'medium', reason: 'Vui lòng không viết toàn chữ HOA.' };
      }
    }

    // 6. Spam số điện thoại
    const phones = combined.match(/(?<!\d)(?:0[3-9]\d{8}|84[3-9]\d{8}|\+84[3-9]\d{8})(?!\d)/g) || [];
    if (phones.length > 1) {
      return { ok: false, severity: 'medium', reason: 'Nội dung chứa nhiều số điện thoại — không phù hợp quy định.' };
    }
    if (phones.length === 1 && /\b(liên\s*hệ|zalo|mua\s*bán|giá\s*rẻ|nhận\s*làm|dịch\s*vụ|ib|inbox)\b/iu.test(lowered)) {
      return { ok: false, severity: 'medium', reason: 'Phát hiện quảng cáo kèm số điện thoại.' };
    }

    // 7. Chuỗi ký tự vô nghĩa (keyboard smash), bỏ qua URL và mã lỗi có _ hoặc -
    const words = combined.replace(/https?:\/\/\S+/gi, '').split(/\s+/);
    const gibberish = words.find(w => w.length >= 22 && !/[_\-/.:]/.test(w) && !/[aeiouyàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(w));
    if (gibberish) {
      return { ok: false, severity: 'medium', reason: 'Nội dung chứa chuỗi ký tự bất thường không rõ nghĩa.' };
    }

    return { ok: true, matched: [] };
  }

  /* — LỚP 4: Phát hiện trùng lặp (Levenshtein similarity) — */
  function similarity(a, b) {
    const la = a.length, lb = b.length;
    if (!la || !lb) return 0;
    if (a === b) return 1;
    if (Math.abs(la - lb) / Math.max(la, lb) > 0.5) return 0;

    const aS = a.slice(0, 80), bS = b.slice(0, 80);
    const lA = aS.length, lB = bS.length;
    const dp = Array.from({ length: lA + 1 }, (_, i) => Array.from({ length: lB + 1 }, (_, j) => i + j));
    for (let i = 1; i <= lA; i++) {
      for (let j = 1; j <= lB; j++) {
        dp[i][j] = aS[i - 1] === bS[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    const dist = dp[lA][lB];
    return 1 - dist / Math.max(lA, lB);
  }

  function filterDuplicate(title, content = '') {
    const normTitle   = normalizeVisible(title).toLowerCase();
    const normContent = normalizeVisible(content).toLowerCase();
    const pool = (typeof allPosts !== 'undefined' && allPosts.length ? allPosts : loadLocalPosts()).slice(0, 50);

    for (const p of pool) {
      if (p.status === 'rejected') continue;
      const simTitle = similarity(normTitle, normalizeVisible(p.title || '').toLowerCase());
      if (simTitle > 0.8) {
        return { ok: false, severity: 'medium', reason: 'Tiêu đề này rất giống một bài đã tồn tại. Vui lòng kiểm tra lại.' };
      }
      if (normContent.length >= 30) {
        const simBody = similarity(normContent, normalizeVisible(p.content || '').toLowerCase());
        if (simBody > 0.85) {
          return { ok: false, severity: 'medium', reason: 'Nội dung bị trùng lặp với một bài đã đăng trước đó.' };
        }
      }
    }
    return { ok: true };
  }

  function filterDuplicateComment(post, text) {
    if (!post || !Array.isArray(post.comments)) return { ok: true };
    const norm = normalizeVisible(text).toLowerCase();
    for (const c of post.comments.slice(-20)) {
      if (similarity(norm, normalizeVisible(c.content || '').toLowerCase()) > 0.85) {
        return { ok: false, severity: 'medium', reason: 'Bình luận bị trùng lặp với bình luận vừa gửi.' };
      }
    }
    return { ok: true };
  }

  /* — LỚP 5: Giới hạn tần suất (Rate limiting) — */
  function getMeta() {
    try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch { return {}; }
  }
  function saveMeta(m) { localStorage.setItem(META_KEY, JSON.stringify(m)); }

  function filterRateLimit(settings = getModSettings(), mode = 'post') {
    if (isAdmin()) return { ok: true }; // Admin không bị kẹt rate limit khi test/đăng hộ
    const meta  = getMeta();
    const now   = Date.now();
    const today = new Date().toDateString();

    if (mode === 'comment') {
      const cooldownMs = (Number(settings.commentCooldownSec) || 15) * 1000;
      if (meta.commentDay !== today) { meta.commentDay = today; meta.commentCount = 0; }
      if ((meta.commentCount || 0) >= 25) {
        return { ok: false, severity: 'medium', reason: 'Bạn đã gửi quá nhiều bình luận hôm nay (tối đa 25).' };
      }
      if (meta.lastCommentTime && (now - meta.lastCommentTime) < cooldownMs) {
        const remain = Math.ceil((cooldownMs - (now - meta.lastCommentTime)) / 1000);
        return { ok: false, severity: 'low', reason: `Vui lòng đợi ${remain} giây trước khi bình luận tiếp.` };
      }
      return { ok: true };
    }

    const maxPerDay  = Number(settings.maxPostsPerDay) || 5;
    const cooldownMs = (Number(settings.postCooldownMin) || 3) * 60 * 1000;
    if (meta.day !== today) { meta.day = today; meta.count = 0; }
    if ((meta.count || 0) >= maxPerDay) {
      return { ok: false, severity: 'medium', reason: `Bạn đã đăng ${maxPerDay} bài hôm nay. Quay lại ngày mai nhé!` };
    }
    if (meta.lastPostTime && (now - meta.lastPostTime) < cooldownMs) {
      const remain = Math.ceil((cooldownMs - (now - meta.lastPostTime)) / 60000);
      return { ok: false, severity: 'low', reason: `Vui lòng đợi thêm ${remain} phút trước khi đăng bài mới.` };
    }
    return { ok: true };
  }

  function recordPost() {
    const meta  = getMeta();
    const today = new Date().toDateString();
    if (meta.day !== today) { meta.day = today; meta.count = 0; }
    meta.count = (meta.count || 0) + 1;
    meta.lastPostTime = Date.now();
    saveMeta(meta);
  }

  function recordComment() {
    const meta  = getMeta();
    const today = new Date().toDateString();
    if (meta.commentDay !== today) { meta.commentDay = today; meta.commentCount = 0; }
    meta.commentCount = (meta.commentCount || 0) + 1;
    meta.lastCommentTime = Date.now();
    saveMeta(meta);
  }

  /* Đánh giá tổng hợp cho Sandbox Admin & kiểm tra nhanh */
  function analyzeTextForAdmin(text) {
    const settings = getModSettings();
    const rContent = filterContent('', text, '', settings);
    const rSpam    = filterSpam('', text, '', settings);
    const issues   = [];
    if (!rContent.ok) issues.push({ layer: 'Ngôn từ xúc phạm / từ cấm', reason: rContent.reason, matched: rContent.matched || [] });
    if (!rSpam.ok)    issues.push({ layer: 'Chống Spam / Quảng cáo', reason: rSpam.reason, matched: rSpam.matched || [] });
    return {
      clean: issues.length === 0,
      issues,
    };
  }

  /* — Chạy 6 lớp lọc cho Form đăng bài (có animation) — */
  async function runAllFilters(title, content, author, honeypot) {
    const settings = getModSettings();
    const steps = [
      { id: 'fstep-1', label: 'Độ dài & định dạng',       fn: () => filterLength(title, content, author, honeypot, 'post') },
      { id: 'fstep-2', label: 'Lọc ngôn từ xúc phạm',     fn: () => filterContent(title, content, author, settings) },
      { id: 'fstep-3', label: 'Phát hiện spam & link',    fn: () => filterSpam(title, content, author, settings) },
      { id: 'fstep-4', label: 'Kiểm tra trùng lặp',       fn: () => filterDuplicate(title, content) },
      { id: 'fstep-5', label: 'Giới hạn tần suất',        fn: () => filterRateLimit(settings, 'post') },
      { id: 'fstep-6', label: 'Chờ Admin duyệt cuối',     fn: () => ({ ok: true, pendingAdmin: true }) },
    ];

    const progressEl = $('filter-progress');
    if (progressEl) progressEl.hidden = false;

    const results  = [];
    const warnings = [];
    let hardBlock  = null;

    for (const step of steps) {
      const el = $(step.id);
      if (el) el.className = 'filter-step checking';
      await new Promise(r => setTimeout(r, 170));
      const result = step.fn();
      const isSoftFlag = !result.ok && !settings.autoBlockHarmful && (step.id === 'fstep-2' || step.id === 'fstep-3');

      if (isSoftFlag) {
        results.push({ ok: false, warn: true, reason: result.reason, label: step.label });
        warnings.push(`${step.label}: ${result.reason}`);
        if (el) el.className = 'filter-step warn';
        continue;
      }

      results.push({ ...result, label: step.label });
      if (el) el.className = result.ok ? 'filter-step pass' : 'filter-step fail';

      if (!result.ok) {
        hardBlock = result;
        const idx = steps.indexOf(step);
        for (let i = idx + 1; i < steps.length; i++) {
          const rem = $(steps[i].id);
          if (rem) rem.className = 'filter-step';
        }
        break;
      }
    }

    await new Promise(r => setTimeout(r, 320));
    if (progressEl) progressEl.hidden = true;
    steps.forEach(s => { const el = $(s.id); if (el) el.className = 'filter-step'; });

    if (hardBlock) {
      addBlockedLog({
        kind: 'post',
        author: normalizeVisible(author) || 'Ẩn danh',
        snippet: normalizeVisible(title || content).slice(0, 120),
        reason: hardBlock.reason,
      });
      renderAdminPanel();
      return { ok: false, reason: hardBlock.reason, results, warnings };
    }
    return { ok: true, results, warnings };
  }

  /* ═══════════════════════════════════════════════
     GITHUB ISSUES API
  ═══════════════════════════════════════════════ */
  const GH_BASE = `https://api.github.com/repos/${GH_CONFIG.owner}/${GH_CONFIG.repo}`;

  function ghHeaders() {
    const h = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (GH_CONFIG.token) h['Authorization'] = `Bearer ${GH_CONFIG.token}`;
    return h;
  }

  function issueToPost(issue) {
    let type = 'question', brand = '', author = 'Ẩn danh', content = '';
    const body = issue.body || '';
    const metaMatch = body.match(/^\[META\]([\s\S]*?)\[\/META\]\n?([\s\S]*)$/);
    if (metaMatch) {
      const metaStr = metaMatch[1];
      content = metaMatch[2].trim();
      const typeM   = metaStr.match(/TYPE:(\w+)/);
      const brandM  = metaStr.match(/BRAND:(\w+)/);
      const authorM = metaStr.match(/AUTHOR:([^\n]+)/);
      if (typeM)   type   = typeM[1];
      if (brandM)  brand  = brandM[1];
      if (authorM) author = authorM[1].trim();
    } else { content = body.trim(); }

    const labels = (issue.labels || []).map(l => l.name);
    let status = 'pending';
    if (issue.state === 'closed') status = 'rejected';
    else if (labels.includes('approved')) status = 'approved';

    return {
      id: `gh-${issue.number}`, ghNumber: issue.number,
      type, title: issue.title, content, author, brand,
      timestamp: new Date(issue.created_at).getTime(),
      status, likes: issue.reactions?.['+1'] || 0,
      comments: [], commentCount: issue.comments || 0,
      ghUrl: issue.html_url, source: 'github',
    };
  }

  async function fetchGitHubPosts() {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
    try {
      const url = `${GH_BASE}/issues?labels=${encodeURIComponent(GH_CONFIG.forumLabel)}&state=all&per_page=50&sort=created&direction=desc`;
      const res = await fetch(url, { headers: ghHeaders(), signal: ctrl?.signal });
      if (!res.ok) throw new Error(`${res.status}`);
      return (await res.json()).map(issueToPost);
    } catch (err) {
      console.warn('GitHub API fallback:', err.message);
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchGitHubComments(ghNumber) {
    try {
      const res = await fetch(`${GH_BASE}/issues/${ghNumber}/comments?per_page=50`, { headers: ghHeaders() });
      if (!res.ok) return [];
      return (await res.json()).map(c => ({
        id: `ghc-${c.id}`, author: c.user?.login || 'Ẩn danh',
        content: c.body, timestamp: new Date(c.created_at).getTime(),
        status: 'approved',
      }));
    } catch { return []; }
  }

  async function createGitHubPost(postData) {
    if (!GH_CONFIG.token) return null;
    const body = `[META]TYPE:${postData.type}\nBRAND:${postData.brand}\nAUTHOR:${postData.author}[/META]\n${postData.content}`;
    try {
      const res = await fetch(`${GH_BASE}/issues`, {
        method: 'POST',
        headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: postData.title, body, labels: [GH_CONFIG.forumLabel] }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  }

  /* ═══════════════════════════════════════════════
     LOCAL STORAGE & DỮ LIỆU MẪU
  ═══════════════════════════════════════════════ */
  const SEED_POSTS = [
    {
      id: 'seed-1', type: 'experience', brand: 'asus',
      title: 'Cách tôi sửa lỗi BSOD MEMORY_MANAGEMENT trên Asus TUF',
      content: 'Máy mình bị BSOD liên tục khi chơi game. Sau khi chạy MemTest86 phát hiện 1 trong 2 thanh RAM lỗi. Rút cái hỏng ra, chạy với 1 thanh thì hết lỗi hoàn toàn.\n\nTip: nên chạy MemTest ít nhất 2 pass để chắc chắn.',
      author: 'Hoàng TUF Gaming', timestamp: Date.now() - 7 * 86400000,
      status: 'approved', likes: 14, comments: [
        { id: 'c1', author: 'Minh Laptop', content: 'Cảm ơn! Mình cũng bị vấn đề tương tự, sẽ thử MemTest86.', timestamp: Date.now() - 6 * 86400000, status: 'approved' },
      ], commentCount: 1, source: 'local',
      filterResults: ['✓ Độ dài & định dạng', '✓ Ngôn từ sạch', '✓ Không spam', '✓ Không trùng lặp', '✓ Tần suất hợp lệ', '✓ Admin đã duyệt'],
    },
    {
      id: 'seed-2', type: 'question', brand: 'dell',
      title: 'Dell XPS 15 bị thermal throttling nặng khi dùng Premiere, có ai gặp không?',
      content: 'Máy mình Dell XPS 15 9500, khi render video thì CPU bị throttle xuống còn 800MHz. Nhiệt độ lên tới 97°C. Đã thổi khí nén sạch bụi rồi mà vẫn vậy. Có bạn nào biết cách fix không?',
      author: 'Nguyễn Editor', timestamp: Date.now() - 3 * 86400000,
      status: 'approved', likes: 8, comments: [
        { id: 'c2', author: 'KTV Tuấn', content: 'Thử thay keo tản nhiệt. XPS 15 hay bị khô keo. Dùng Thermal Grizzly Kryonaut.', timestamp: Date.now() - 2 * 86400000, status: 'approved' },
        { id: 'c3', author: 'Duy Dell', content: 'Dùng Dell Power Manager chọn chế độ "Cool" thay vì "Ultra Performance" nhé.', timestamp: Date.now() - 1 * 86400000, status: 'approved' },
      ], commentCount: 2, source: 'local',
      filterResults: ['✓ Độ dài & định dạng', '✓ Ngôn từ sạch', '✓ Không spam', '✓ Không trùng lặp', '✓ Tần suất hợp lệ', '✓ Admin đã duyệt'],
    },
    {
      id: 'seed-3', type: 'experience', brand: 'lenovo',
      title: 'Hồi sinh Lenovo IdeaPad bị "Plugged in, not charging" — không tốn tiền',
      content: 'Máy Lenovo IdeaPad 5 bị "Plugged in, not charging" dù cắm sạc.\n\nFix nhanh:\n1. Tắt máy\n2. Giữ nút nguồn 30 giây (xả tĩnh điện)\n3. Bật lại → pin sạc bình thường\n\nNếu không được: vào Lenovo Vantage → tắt "Conservation Mode".',
      author: 'Phúc IdeaPad', timestamp: Date.now() - 5 * 86400000,
      status: 'approved', likes: 22, comments: [], commentCount: 0, source: 'local',
      filterResults: ['✓ Độ dài & định dạng', '✓ Ngôn từ sạch', '✓ Không spam', '✓ Không trùng lặp', '✓ Tần suất hợp lệ', '✓ Admin đã duyệt'],
    },
    {
      id: 'seed-4', type: 'question', brand: 'hp',
      title: 'HP Pavilion WiFi mất sau khi wake from sleep, phải restart driver thủ công',
      content: 'HP Pavilion 15, cứ sau khi ngủ (sleep) thì WiFi mất kết nối. Phải vào Device Manager tắt rồi bật lại card WiFi mới được. Rất phiền. Ai có cách fix tự động không?',
      author: 'Thu HP', timestamp: Date.now() - 1 * 86400000,
      status: 'approved', likes: 5, comments: [
        { id: 'c4', author: 'Admin', content: 'Device Manager → Network Adapters → WiFi → Properties → Power Management → Bỏ tick "Allow the computer to turn off this device to save power".', timestamp: Date.now() - 12 * 3600000, status: 'approved' },
      ], commentCount: 1, source: 'local',
      filterResults: ['✓ Độ dài & định dạng', '✓ Ngôn từ sạch', '✓ Không spam', '✓ Không trùng lặp', '✓ Tần suất hợp lệ', '✓ Admin đã duyệt'],
    },
    {
      id: 'seed-5', type: 'experience', brand: 'asus',
      title: 'Fix màn hình ASUS flickering khi dùng pin — tắt Adaptive Sync',
      content: 'Màn hình ASUS Vivobook 15 nhấp nháy khi chạy bằng pin. Cắm sạc thì hết ngay.\n\nFix: Settings → System → Display → Graphics → Bật "Hardware-accelerated GPU scheduling". Hoặc cập nhật driver màn hình từ ASUS Support.\n\nNguyên nhân: Adaptive Sync xung đột với power saving mode khi dùng pin.',
      author: 'Lan ASUS', timestamp: Date.now() - 10 * 86400000,
      status: 'approved', likes: 11, comments: [], commentCount: 0, source: 'local',
      filterResults: ['✓ Độ dài & định dạng', '✓ Ngôn từ sạch', '✓ Không spam', '✓ Không trùng lặp', '✓ Tần suất hợp lệ', '✓ Admin đã duyệt'],
    },
    {
      id: 'seed-6', type: 'question', brand: 'acer',
      title: 'Acer Aspire "No bootable device" sau cập nhật Windows 11, cần giúp đỡ',
      content: 'Acer Aspire 5 sau khi cập nhật Windows 11 xong tự restart và bị lỗi "No bootable device". Vào BIOS thấy ổ SSD vẫn được nhận, nhưng không boot được. Có ai gặp rồi fix được không?',
      author: 'Hùng Acer', timestamp: Date.now() - 2 * 86400000,
      status: 'approved', likes: 3, comments: [
        { id: 'c5', author: 'KTV Minh', content: 'Vào BIOS → Boot Order: đảm bảo SSD ưu tiên. Nếu rồi thì Secure Boot → Disable, boot lại. Không được thì dùng USB boot Windows để repair.', timestamp: Date.now() - 1 * 86400000, status: 'approved' },
      ], commentCount: 1, source: 'local',
      filterResults: ['✓ Độ dài & định dạng', '✓ Ngôn từ sạch', '✓ Không spam', '✓ Không trùng lặp', '✓ Tần suất hợp lệ', '✓ Admin đã duyệt'],
    },
  ];

  function normalizeComment(c) {
    return { ...c, status: c.status || 'approved' };
  }

  function loadLocalPosts() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(arr)
        ? arr.map(p => ({ ...p, comments: (p.comments || []).map(normalizeComment) }))
        : [];
    } catch {
      return [];
    }
  }

  function saveLocalPosts(posts) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
  }

  function initLocalPosts() {
    const stored = loadLocalPosts();
    const ids    = new Set(stored.map(p => p.id));
    const toAdd  = SEED_POSTS.filter(p => !ids.has(p.id));
    if (toAdd.length) {
      const merged = [...toAdd, ...stored].sort((a, b) => b.timestamp - a.timestamp);
      saveLocalPosts(merged);
      return merged;
    }
    return stored;
  }

  /* ═══════════════════════════════════════════════
     LIKED SET & HELPERS
  ═══════════════════════════════════════════════ */
  function getLikedSet() {
    try { return new Set(JSON.parse(localStorage.getItem(LIKED_KEY) || '[]')); } catch { return new Set(); }
  }
  function saveLikedSet(set) { localStorage.setItem(LIKED_KEY, JSON.stringify([...set])); }

  function formatTime(ts) {
    const diff = Date.now() - ts, m = Math.floor(diff / 60000);
    if (m < 1)  return 'Vừa xong';
    if (m < 60) return `${m} phút trước`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} giờ trước`;
    const d = Math.floor(h / 24);
    if (d < 30) return `${d} ngày trước`;
    return new Date(ts).toLocaleDateString('vi-VN');
  }

  function getInitial(name) { return (name || 'Ẩ').trim().charAt(0).toUpperCase(); }
  function genId() { return 'p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7); }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const BRAND_NAMES = {
    dell: 'Dell', hp: 'HP', asus: 'ASUS', lenovo: 'Lenovo',
    acer: 'Acer', apple: 'Apple / MacBook', msi: 'MSI', pc: 'PC Desktop', other: 'Khác',
  };

  const $ = id => document.getElementById(id);

  function getVisibleComments(post) {
    const list = (post.comments || []).map(normalizeComment);
    return isAdmin() ? list : list.filter(c => c.status === 'approved');
  }

  function getApprovedCommentCount(post) {
    if (post.source === 'github' && !post.commentsLoaded) return post.commentCount || 0;
    return (post.comments || []).filter(c => (c.status || 'approved') === 'approved').length;
  }

  /* ═══════════════════════════════════════════════
     RENDER HELPERS
  ═══════════════════════════════════════════════ */
  function renderTypeBadge(type) {
    return type === 'question'
      ? '<span class="fpost-type-badge question">❓ Hỏi đáp</span>'
      : '<span class="fpost-type-badge experience">💡 Kinh nghiệm</span>';
  }

  function renderStatusBadge(status) {
    const map = { pending: ['pending', '⏳ Chờ duyệt'], approved: ['approved', '✔ Đã duyệt'], rejected: ['rejected', '✗ Từ chối'] };
    const [cls, label] = map[status] || ['pending', 'Chờ duyệt'];
    return `<span class="fpost-status ${cls}">${label}</span>`;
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
    const visibleComments = getVisibleComments(post);
    if (!visibleComments.length) {
      const hasMore = post.commentCount > 0 && post.source === 'github';
      return `<p class="fcomment-empty">${hasMore
        ? `💬 ${post.commentCount} bình luận — <a href="${escapeHtml(post.ghUrl || '#')}" target="_blank" rel="noopener">Xem trên GitHub</a>`
        : 'Chưa có bình luận được duyệt.'}</p>`;
    }
    return visibleComments.map(c => `
      <div class="fcomment-item ${c.status !== 'approved' ? 'fcomment-' + escapeHtml(c.status) : ''}" data-comment-id="${escapeHtml(c.id)}">
        <div class="fcomment-avatar">${escapeHtml(getInitial(c.author))}</div>
        <div class="fcomment-right">
          <div class="fcomment-body">${escapeHtml(c.content)}</div>
          <div class="fcomment-meta">
            <strong>${escapeHtml(c.author)}</strong>
            ${c.author === 'Admin' ? '<span class="fcomment-admin-tag">Quản trị viên</span>' : ''}
            · ${formatTime(c.timestamp)}
            ${isAdmin() && c.status !== 'approved' ? renderStatusBadge(c.status) : ''}
          </div>
          ${isAdmin() ? `
          <div class="fcomment-admin-actions">
            ${c.status !== 'approved' ? `<button type="button" class="fc-admin-btn approve" data-post-id="${escapeHtml(post.id)}" data-cid="${escapeHtml(c.id)}">✔ Duyệt</button>` : ''}
            ${c.status === 'pending' ? `<button type="button" class="fc-admin-btn reject" data-post-id="${escapeHtml(post.id)}" data-cid="${escapeHtml(c.id)}">✗ Từ chối</button>` : ''}
            <button type="button" class="fc-admin-btn delete" data-post-id="${escapeHtml(post.id)}" data-cid="${escapeHtml(c.id)}">🗑 Xóa</button>
          </div>` : ''}
        </div>
      </div>`).join('');
  }

  function renderPost(post) {
    if (!isAdmin() && post.status !== 'approved') return '';

    const brandLabel   = BRAND_NAMES[post.brand] || '';
    const visibleCmt   = getVisibleComments(post);
    const commentCount = isAdmin()
      ? (post.source === 'github' && !post.commentsLoaded ? (post.commentCount || 0) : visibleCmt.length)
      : getApprovedCommentCount(post);
    const likeCount    = post.likes || 0;
    const liked        = getLikedSet().has(post.id);
    const isApproved   = post.status === 'approved';

    return `
    <div class="fpost-card ${post.status !== 'approved' ? 'fpost-card-' + escapeHtml(post.status) : ''}" data-post-id="${escapeHtml(post.id)}" data-type="${escapeHtml(post.type)}" data-brand="${escapeHtml(post.brand || '')}">
      <div class="fpost-header">
        ${renderTypeBadge(post.type)}
        ${isAdmin() ? renderStatusBadge(post.status) : ''}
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
      ${post.rejectReason && isAdmin() ? `<div class="fpost-reject-note">Lý do từ chối: ${escapeHtml(post.rejectReason)}</div>` : ''}
      ${isAdmin() ? `
      <div class="fpost-admin-bar">
        <span class="fpost-admin-bar-label">Quyền Admin:</span>
        ${post.status !== 'approved' ? `<button type="button" class="fpost-admin-act approve" data-id="${escapeHtml(post.id)}">✔ Duyệt công khai</button>` : ''}
        ${post.status === 'pending'  ? `<button type="button" class="fpost-admin-act reject"  data-id="${escapeHtml(post.id)}">✗ Từ chối</button>` : ''}
        ${post.status === 'approved' ? `<button type="button" class="fpost-admin-act revoke"  data-id="${escapeHtml(post.id)}">↩ Thu hồi</button>` : ''}
        ${post.source !== 'github'   ? `<button type="button" class="fpost-admin-act delete"  data-id="${escapeHtml(post.id)}">🗑 Xóa</button>` : ''}
      </div>` : ''}
      <div class="fpost-actions">
        <button type="button" class="fpost-action-btn like-btn ${liked ? 'liked' : ''}" data-id="${escapeHtml(post.id)}" aria-label="Thích">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="${liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          <span class="like-count">${likeCount}</span> Thích
        </button>
        <button type="button" class="fpost-action-btn comment-toggle-btn" data-id="${escapeHtml(post.id)}" aria-expanded="false">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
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
          <textarea class="fcomment-input" id="fcinput-${escapeHtml(post.id)}" rows="2" maxlength="1500" placeholder="Viết bình luận của bạn (sẽ được lọc spam & chờ Admin duyệt)..." aria-label="Nội dung bình luận"></textarea>
          <div class="fcomment-form-row">
            <input class="fcomment-name-input" type="text" placeholder="${isAdmin() ? 'Admin (đang đăng nhập)' : 'Tên của bạn (tuỳ chọn)'}" maxlength="60" aria-label="Tên người bình luận">
            <button type="button" class="fcomment-submit" data-id="${escapeHtml(post.id)}">Gửi</button>
          </div>
          <div class="fcomment-msg" id="fcmsg-${escapeHtml(post.id)}" role="alert" aria-live="polite"></div>
        </div>` : '<p class="fcomment-empty">Bình luận khả dụng sau khi bài được duyệt.</p>'}
      </div>
    </div>`;
  }

  /* ═══════════════════════════════════════════════
     ADMIN PANEL
  ═══════════════════════════════════════════════ */
  let activeAdminTab = 'pending';

  function getAllCommentsFlat() {
    const out = [];
    for (const post of allPosts) {
      for (const rawC of (post.comments || [])) {
        const c = normalizeComment(rawC);
        out.push({ post, comment: c });
      }
    }
    const order = { pending: 0, rejected: 1, approved: 2 };
    return out.sort((a, b) => {
      const diff = (order[a.comment.status] ?? 9) - (order[b.comment.status] ?? 9);
      return diff !== 0 ? diff : b.comment.timestamp - a.comment.timestamp;
    });
  }

  function renderAdminPanel() {
    const panel = $('forum-admin-panel');
    if (!panel) return;

    if (!isAdmin()) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;

    const pending  = allPosts.filter(p => p.status === 'pending');
    const approved = allPosts.filter(p => p.status === 'approved');
    const rejected = allPosts.filter(p => p.status === 'rejected');
    const flatCmts = getAllCommentsFlat();
    const pendingCmts = flatCmts.filter(x => x.comment.status === 'pending');
    const blockedLogs = getBlockedLogs();
    const kbCount = window.CamNangKB?.getCount?.() || 0;
    const blogCount = window.CamNangBlog?.getCount?.() || 0;

    const setBadge = (id, count) => {
      const el = $(id);
      if (el) el.textContent = count > 0 ? String(count) : '';
    };
    setBadge('admin-pending-count',  pending.length);
    setBadge('admin-approved-count', approved.length);
    setBadge('admin-rejected-count', rejected.length);
    setBadge('admin-comments-count', pendingCmts.length);
    setBadge('admin-blocked-count',  blockedLogs.length);
    setBadge('admin-blog-count',     blogCount);
    setBadge('admin-kb-count',       kbCount);

    const statsBar = $('admin-stats-bar');
    if (statsBar) {
      statsBar.innerHTML = `
        <div class="admin-stat-chip"><span>Bài diễn đàn:</span><strong>${allPosts.length}</strong></div>
        <div class="admin-stat-chip warn"><span>Chờ duyệt:</span><strong>${pending.length}</strong></div>
        <div class="admin-stat-chip ok"><span>Đã duyệt:</span><strong>${approved.length}</strong></div>
        <div class="admin-stat-chip"><span>BL chờ duyệt:</span><strong>${pendingCmts.length}</strong></div>
        <div class="admin-stat-chip danger"><span>Đã chặn spam/xúc phạm:</span><strong>${blockedLogs.length}</strong></div>
        <div class="admin-stat-chip"><span>Blog Admin:</span><strong>${blogCount}</strong></div>
        <div class="admin-stat-chip"><span>Cẩm nang thêm:</span><strong>${kbCount}</strong></div>
      `;
    }

    renderAdminList('admin-pending-list',  pending,  'pending');
    renderAdminList('admin-approved-list', approved, 'approved');
    renderAdminList('admin-rejected-list', rejected, 'rejected');
    renderAdminCommentsTab(flatCmts);
    renderAdminModerationTools(blockedLogs);
    window.CamNangBlog?.renderAdminTab?.();
    window.CamNangKB?.renderAdminTab?.();
  }

  function renderAdminList(listId, posts, tabType) {
    const listEl = $(listId);
    if (!listEl) return;

    if (!posts.length) {
      const labels = { pending: 'bài chờ duyệt', approved: 'bài đã duyệt', rejected: 'bài bị từ chối' };
      listEl.innerHTML = `<p class="admin-empty-msg">Không có ${labels[tabType] || 'bài'} nào.</p>`;
      return;
    }

    listEl.innerHTML = posts.map(p => `
      <div class="admin-item" id="admin-item-${escapeHtml(p.id)}">
        <div class="admin-item-title">${escapeHtml(p.title)}</div>
        <div class="admin-item-meta">
          ${renderTypeBadge(p.type)}
          <span>${escapeHtml(p.author)}</span> ·
          <span>${formatTime(p.timestamp)}</span>
          ${p.brand ? ` · <strong>${escapeHtml(BRAND_NAMES[p.brand] || p.brand)}</strong>` : ''}
        </div>
        ${p.filterResults ? `
        <div class="admin-filter-results">
          ${p.filterResults.map(r => `<span class="admin-filter-badge ${r.startsWith('✓') ? 'pass' : 'warn'}">${escapeHtml(r)}</span>`).join('')}
        </div>` : ''}
        ${p.filterWarnings && p.filterWarnings.length ? `
        <div class="admin-filter-warning">⚠ Cảnh báo tự động: ${escapeHtml(p.filterWarnings.join(' | '))}</div>` : ''}
        ${p.rejectReason ? `<div class="admin-filter-warning">Lý do từ chối: ${escapeHtml(p.rejectReason)}</div>` : ''}
        <div class="admin-item-content">${escapeHtml(p.content)}</div>
        <div class="admin-actions">
          ${tabType === 'pending'  ? `
            <button type="button" class="admin-approve-btn" data-id="${escapeHtml(p.id)}">✔ Duyệt công khai</button>
            <button type="button" class="admin-reject-btn"  data-id="${escapeHtml(p.id)}">✗ Từ chối</button>` : ''}
          ${tabType === 'approved' ? `
            <button type="button" class="admin-revoke-btn"  data-id="${escapeHtml(p.id)}">↩ Thu hồi về chờ duyệt</button>
            <button type="button" class="admin-reject-btn"  data-id="${escapeHtml(p.id)}">✗ Từ chối</button>` : ''}
          ${tabType === 'rejected' ? `
            <button type="button" class="admin-restore-btn" data-id="${escapeHtml(p.id)}">↺ Khôi phục &amp; Duyệt</button>` : ''}
          ${p.source !== 'github' ? `<button type="button" class="admin-delete-btn" data-id="${escapeHtml(p.id)}">🗑 Xóa</button>` : ''}
        </div>
      </div>`).join('');

    listEl.querySelectorAll('.admin-approve-btn').forEach(btn =>
      btn.addEventListener('click', () => updatePostStatus(btn.dataset.id, 'approved')));
    listEl.querySelectorAll('.admin-reject-btn').forEach(btn =>
      btn.addEventListener('click', () => rejectPostWithReason(btn.dataset.id)));
    listEl.querySelectorAll('.admin-revoke-btn').forEach(btn =>
      btn.addEventListener('click', () => updatePostStatus(btn.dataset.id, 'pending')));
    listEl.querySelectorAll('.admin-restore-btn').forEach(btn =>
      btn.addEventListener('click', () => updatePostStatus(btn.dataset.id, 'approved')));
    listEl.querySelectorAll('.admin-delete-btn').forEach(btn =>
      btn.addEventListener('click', () => deletePost(btn.dataset.id)));
  }

  function renderAdminCommentsTab(flatCmts) {
    const container = $('admin-comments-list');
    if (!container) return;

    if (!flatCmts.length) {
      container.innerHTML = '<p class="admin-empty-msg">Chưa có bình luận nào trên diễn đàn.</p>';
      return;
    }

    container.innerHTML = flatCmts.map(({ post, comment }) => `
      <div class="admin-item">
        <div class="admin-item-meta">
          ${renderStatusBadge(comment.status)}
          <strong>${escapeHtml(comment.author)}</strong> · ${formatTime(comment.timestamp)}
          · trong bài: <em>${escapeHtml(post.title)}</em>
        </div>
        <div class="admin-item-content">${escapeHtml(comment.content)}</div>
        <div class="admin-actions">
          ${comment.status !== 'approved' ? `<button type="button" class="admin-approve-btn acmt-approve" data-pid="${escapeHtml(post.id)}" data-cid="${escapeHtml(comment.id)}">✔ Duyệt bình luận</button>` : ''}
          ${comment.status === 'pending'  ? `<button type="button" class="admin-reject-btn acmt-reject"   data-pid="${escapeHtml(post.id)}" data-cid="${escapeHtml(comment.id)}">✗ Từ chối</button>` : ''}
          ${comment.status === 'approved' ? `<button type="button" class="admin-revoke-btn acmt-revoke"   data-pid="${escapeHtml(post.id)}" data-cid="${escapeHtml(comment.id)}">↩ Thu hồi</button>` : ''}
          <button type="button" class="admin-delete-btn acmt-delete" data-pid="${escapeHtml(post.id)}" data-cid="${escapeHtml(comment.id)}">🗑 Xóa</button>
        </div>
      </div>`).join('');

    container.querySelectorAll('.acmt-approve').forEach(b =>
      b.addEventListener('click', () => updateCommentStatus(b.dataset.pid, b.dataset.cid, 'approved')));
    container.querySelectorAll('.acmt-reject').forEach(b =>
      b.addEventListener('click', () => updateCommentStatus(b.dataset.pid, b.dataset.cid, 'rejected')));
    container.querySelectorAll('.acmt-revoke').forEach(b =>
      b.addEventListener('click', () => updateCommentStatus(b.dataset.pid, b.dataset.cid, 'pending')));
    container.querySelectorAll('.acmt-delete').forEach(b =>
      b.addEventListener('click', () => deleteComment(b.dataset.pid, b.dataset.cid)));
  }

  function renderAdminModerationTools(blockedLogs) {
    const container = $('admin-moderation-tools');
    if (!container) return;

    const settings = getModSettings();
    const blacklistHtml = settings.customBlacklist.length
      ? settings.customBlacklist.map((w, idx) => `
        <span class="mod-word-chip">
          <span>${escapeHtml(w)}</span>
          <button type="button" class="mod-word-remove" data-idx="${idx}" aria-label="Xóa từ cấm ${escapeHtml(w)}">×</button>
        </span>`).join('')
      : '<span class="mod-empty-chip">Chưa có từ cấm tùy chỉnh nào (bộ lọc mặc định vẫn đang hoạt động).</span>';

    const logsHtml = blockedLogs.length
      ? blockedLogs.slice(0, 20).map(l => `
        <div class="mod-log-item">
          <div class="mod-log-head">
            <span class="mod-log-kind">${l.kind === 'comment' ? '💬 Bình luận' : '📝 Bài viết'}</span>
            <strong>${escapeHtml(l.author || 'Ẩn danh')}</strong>
            <span>· ${formatTime(l.timestamp)}</span>
          </div>
          <div class="mod-log-reason">🛡 ${escapeHtml(l.reason)}</div>
          <div class="mod-log-snippet">“${escapeHtml(l.snippet || '')}”</div>
        </div>`).join('')
      : '<p class="admin-empty-msg">Chưa ghi nhận nội dung spam hoặc xúc phạm nào bị chặn.</p>';

    container.innerHTML = `
      <div class="mod-grid">
        <div class="mod-card">
          <h4>⚙ Quy tắc kiểm duyệt &amp; chống Spam</h4>
          <div class="mod-lock-policy">🔒 <strong>Người duyệt cuối cùng là Admin:</strong> Mọi bài viết mới luôn ở trạng thái <em>Chờ duyệt</em> cho tới khi Admin phê duyệt.</div>
          <label class="mod-switch-row">
            <input type="checkbox" id="modRequireCmt" ${settings.requireCommentApproval ? 'checked' : ''}>
            <span>Bắt buộc Admin duyệt bình luận trước khi hiển thị công khai</span>
          </label>
          <label class="mod-switch-row">
            <input type="checkbox" id="modAutoBlock" ${settings.autoBlockHarmful ? 'checked' : ''}>
            <span>Chặn ngay nếu phát hiện từ xúc phạm / spam (tắt = giữ lại chờ Admin xem xét)</span>
          </label>
          <div class="mod-inputs-row">
            <label>
              <span>Link tối đa / bài</span>
              <select id="modMaxUrls">
                <option value="0" ${settings.maxUrls === 0 ? 'selected' : ''}>0 (Cấm link)</option>
                <option value="1" ${settings.maxUrls === 1 ? 'selected' : ''}>1 link</option>
                <option value="2" ${settings.maxUrls === 2 ? 'selected' : ''}>2 link</option>
              </select>
            </label>
            <label>
              <span>Tối đa bài / ngày</span>
              <input type="number" id="modMaxPosts" min="1" max="30" value="${Number(settings.maxPostsPerDay) || 5}">
            </label>
            <label>
              <span>Chờ giữa 2 bài (phút)</span>
              <input type="number" id="modCooldownMin" min="0" max="60" value="${Number(settings.postCooldownMin) ?? 3}">
            </label>
          </div>
          <div class="mod-save-row">
            <button type="button" class="admin-approve-btn" id="modSaveSettingsBtn">💾 Lưu cấu hình</button>
            <span class="mod-inline-status" id="modSaveStatus" aria-live="polite"></span>
          </div>
        </div>

        <div class="mod-card">
          <h4>🚫 Danh sách từ cấm / xúc phạm tùy chỉnh</h4>
          <p class="mod-desc">Thêm từ khóa, biệt danh xấu hoặc tên miền spam riêng của diễn đàn.</p>
          <div class="mod-add-row">
            <input type="text" id="modNewWordInput" maxlength="60" placeholder="Nhập từ hoặc cụm từ cần chặn...">
            <button type="button" class="admin-restore-btn" id="modAddWordBtn">+ Thêm</button>
          </div>
          <div class="mod-word-list">${blacklistHtml}</div>
        </div>

        <div class="mod-card">
          <h4>🧪 Kiểm tra nhanh bộ lọc (Sandbox)</h4>
          <p class="mod-desc">Nhập thử nội dung bất kỳ để kiểm tra phản ứng của bộ lọc ngôn từ &amp; spam.</p>
          <textarea id="modTestInput" rows="3" placeholder="Dán văn bản cần test vào đây..."></textarea>
          <div class="mod-save-row">
            <button type="button" class="admin-restore-btn" id="modRunTestBtn">Kiểm tra ngay</button>
          </div>
          <div class="mod-test-result" id="modTestResult" hidden></div>
        </div>

        <div class="mod-card">
          <div class="mod-card-head-row">
            <h4>📜 Nhật ký spam / ngôn từ bị chặn</h4>
            ${blockedLogs.length ? '<button type="button" class="admin-revoke-btn" id="modClearLogsBtn">Xóa nhật ký</button>' : ''}
          </div>
          <div class="mod-log-list">${logsHtml}</div>
        </div>
      </div>

      <div class="mod-card mod-auth-card">
        <h4>🔑 Đổi mật khẩu Admin (trên trình duyệt này)</h4>
        <div class="mod-pwd-grid">
          <input type="password" id="modNewPass" placeholder="Mật khẩu mới (tối thiểu 8 ký tự)" autocomplete="new-password">
          <input type="password" id="modNewPassConfirm" placeholder="Nhập lại mật khẩu mới" autocomplete="new-password">
          <button type="button" class="admin-approve-btn" id="modChangePassBtn">Cập nhật mật khẩu</button>
          <button type="button" class="admin-revoke-btn" id="modResetPassBtn">Khôi phục mặc định</button>
        </div>
        <div class="mod-inline-status" id="modPassStatus" aria-live="polite"></div>
      </div>
    `;

    $('modSaveSettingsBtn')?.addEventListener('click', () => {
      const current = getModSettings();
      saveModSettings({
        ...current,
        requireCommentApproval: Boolean($('modRequireCmt')?.checked),
        autoBlockHarmful: Boolean($('modAutoBlock')?.checked),
        maxUrls: Number($('modMaxUrls')?.value ?? 1),
        maxPostsPerDay: Math.max(1, Math.min(30, Number($('modMaxPosts')?.value || 5))),
        postCooldownMin: Math.max(0, Math.min(60, Number($('modCooldownMin')?.value ?? 3))),
      });
      const st = $('modSaveStatus');
      if (st) { st.textContent = '✔ Đã lưu cấu hình!'; st.className = 'mod-inline-status ok'; }
    });

    const addCustomWord = () => {
      const inp = $('modNewWordInput');
      const val = normalizeVisible(inp?.value || '');
      if (!val || val.length < 2) return;
      const current = getModSettings();
      if (!current.customBlacklist.some(w => w.toLowerCase() === val.toLowerCase())) {
        current.customBlacklist.push(val);
        saveModSettings(current);
      }
      renderAdminPanel();
    };
    $('modAddWordBtn')?.addEventListener('click', addCustomWord);
    $('modNewWordInput')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); addCustomWord(); }
    });

    container.querySelectorAll('.mod-word-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const current = getModSettings();
        current.customBlacklist.splice(idx, 1);
        saveModSettings(current);
        renderAdminPanel();
      });
    });

    $('modRunTestBtn')?.addEventListener('click', () => {
      const text = $('modTestInput')?.value || '';
      const out  = $('modTestResult');
      if (!out) return;
      out.hidden = false;
      if (!text.trim()) {
        out.className = 'mod-test-result warn';
        out.textContent = 'Vui lòng nhập nội dung để kiểm tra.';
        return;
      }
      const res = analyzeTextForAdmin(text);
      if (res.clean) {
        out.className = 'mod-test-result ok';
        out.textContent = '✔ Nội dung sạch — không phát hiện từ xúc phạm hoặc spam.';
      } else {
        out.className = 'mod-test-result danger';
        out.innerHTML = res.issues.map(i =>
          `<div><strong>✗ ${escapeHtml(i.layer)}:</strong> ${escapeHtml(i.reason)}${i.matched.length ? ` <code>[${escapeHtml(i.matched.join(', '))}]</code>` : ''}</div>`
        ).join('');
      }
    });

    $('modClearLogsBtn')?.addEventListener('click', () => {
      clearBlockedLogs();
      renderAdminPanel();
    });

    $('modChangePassBtn')?.addEventListener('click', async () => {
      const p1 = $('modNewPass')?.value || '';
      const p2 = $('modNewPassConfirm')?.value || '';
      const st = $('modPassStatus');
      if (p1.length < 8) {
        if (st) { st.textContent = 'Mật khẩu mới cần tối thiểu 8 ký tự.'; st.className = 'mod-inline-status err'; }
        return;
      }
      if (p1 !== p2) {
        if (st) { st.textContent = 'Mật khẩu nhập lại không khớp.'; st.className = 'mod-inline-status err'; }
        return;
      }
      const passHash = await sha256(p1);
      localStorage.setItem(ADMIN_AUTH_KEY, JSON.stringify({
        username: getAdminCredentials().username,
        passHash,
        isCustom: true,
      }));
      if ($('modNewPass')) $('modNewPass').value = '';
      if ($('modNewPassConfirm')) $('modNewPassConfirm').value = '';
      if (st) { st.textContent = '✔ Đã cập nhật mật khẩu Admin mới!'; st.className = 'mod-inline-status ok'; }
    });

    $('modResetPassBtn')?.addEventListener('click', () => {
      localStorage.removeItem(ADMIN_AUTH_KEY);
      const st = $('modPassStatus');
      if (st) { st.textContent = '↺ Đã khôi phục mật khẩu mặc định.'; st.className = 'mod-inline-status ok'; }
    });
  }

  function updatePostStatus(id, status, rejectReason = '') {
    if (!isAdmin()) return;
    const posts = loadLocalPosts();
    const local = posts.find(p => p.id === id);
    if (local) {
      local.status = status;
      if (status === 'rejected' && rejectReason) local.rejectReason = rejectReason;
      else if (status !== 'rejected') delete local.rejectReason;
      saveLocalPosts(posts);
    }
    const mem = allPosts.find(p => p.id === id);
    if (mem) {
      mem.status = status;
      if (status === 'rejected' && rejectReason) mem.rejectReason = rejectReason;
      else if (status !== 'rejected') delete mem.rejectReason;
    }
    renderAdminPanel();
    renderPostsList();
  }

  function rejectPostWithReason(id) {
    if (!isAdmin()) return;
    const reason = window.prompt('Lý do từ chối (tùy chọn, nhấn OK để xác nhận):', 'Vi phạm quy định diễn đàn / spam');
    if (reason === null) return; // Người dùng bấm Cancel
    updatePostStatus(id, 'rejected', reason.trim());
  }

  function deletePost(id) {
    if (!isAdmin()) return;
    if (!window.confirm('Bạn có chắc muốn xóa vĩnh viễn bài viết này không?')) return;
    const posts = loadLocalPosts().filter(p => p.id !== id);
    saveLocalPosts(posts);
    allPosts = allPosts.filter(p => p.id !== id);
    renderAdminPanel();
    renderPostsList();
  }

  function updateCommentStatus(postId, commentId, status) {
    if (!isAdmin()) return;
    const posts = loadLocalPosts();
    const applyOn = (postObj) => {
      if (!postObj || !Array.isArray(postObj.comments)) return;
      const c = postObj.comments.find(x => x.id === commentId);
      if (c) c.status = status;
      postObj.commentCount = postObj.comments.filter(x => (x.status || 'approved') === 'approved').length;
    };
    const local = posts.find(p => p.id === postId);
    const mem   = allPosts.find(p => p.id === postId);
    if (local) { applyOn(local); saveLocalPosts(posts); }
    else if (mem) {
      applyOn(mem);
      posts.push({ ...mem });
      saveLocalPosts(posts);
    }
    if (mem && local) applyOn(mem);
    renderAdminPanel();
    renderPostsList();
  }

  function deleteComment(postId, commentId) {
    if (!isAdmin()) return;
    if (!window.confirm('Xóa bình luận này?')) return;
    const posts = loadLocalPosts();
    const removeOn = (postObj) => {
      if (!postObj || !Array.isArray(postObj.comments)) return;
      postObj.comments = postObj.comments.filter(x => x.id !== commentId);
      postObj.commentCount = postObj.comments.filter(x => (x.status || 'approved') === 'approved').length;
    };
    const local = posts.find(p => p.id === postId);
    const mem   = allPosts.find(p => p.id === postId);
    if (local) { removeOn(local); saveLocalPosts(posts); }
    if (mem) removeOn(mem);
    renderAdminPanel();
    renderPostsList();
  }

  /* Admin panel tabs */
  function initAdminTabs() {
    document.querySelectorAll('.admin-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.atab;
        document.querySelectorAll('.admin-tab-btn').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        document.querySelectorAll('.admin-tab-content').forEach(c => { c.hidden = true; });
        const content = $(`admin-tab-${tab}`);
        if (content) content.hidden = false;
        activeAdminTab = tab;
      });
    });
  }

  /* ═══════════════════════════════════════════════
     HEADER ADMIN BUTTON
  ═══════════════════════════════════════════════ */
  function renderHeaderAdminBtn() {
    const wrap = $('header-admin-wrap');
    if (!wrap) return;

    if (isAdmin()) {
      wrap.innerHTML = `
        <div class="header-admin-info">
          <button type="button" class="header-admin-badge" id="headerAdminJumpBtn" title="Đi tới bảng điều khiển Admin">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <span>Admin</span>
          </button>
          <button type="button" class="header-logout-btn" id="headerLogoutBtn">Đăng xuất</button>
        </div>`;
      $('headerAdminJumpBtn')?.addEventListener('click', () => {
        $('forum-admin-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      $('headerLogoutBtn')?.addEventListener('click', handleLogout);
    } else {
      wrap.innerHTML = `
        <button type="button" class="header-admin-btn" id="headerAdminBtn" aria-haspopup="dialog">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span>Admin</span>
        </button>`;
      $('headerAdminBtn')?.addEventListener('click', openAdminModal);
    }
  }

  /* ═══════════════════════════════════════════════
     ADMIN LOGIN MODAL
  ═══════════════════════════════════════════════ */
  let lastModalFocus = null;

  function openAdminModal() {
    if (isAdmin()) {
      $('forum-admin-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const modal    = $('adminModal');
    const backdrop = $('adminModalBackdrop');
    if (!modal || !backdrop) return;
    lastModalFocus = document.activeElement;
    modal.hidden    = false;
    backdrop.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('adminUsername')?.focus(), 40);
  }

  function closeAdminModal() {
    const modal    = $('adminModal');
    const backdrop = $('adminModalBackdrop');
    if (!modal || !backdrop) return;
    modal.hidden    = true;
    backdrop.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    const form = $('adminLoginForm');
    if (form) form.reset();
    const pwd = $('adminPassword');
    if (pwd) pwd.type = 'password';
    const errEl = $('adminLoginError');
    if (errEl) errEl.hidden = true;
    if (lastModalFocus && typeof lastModalFocus.focus === 'function') lastModalFocus.focus();
  }

  function handleLogout() {
    clearAdminSession();
    renderHeaderAdminBtn();
    renderAdminPanel();
    renderPostsList();
  }

  function checkAdminHash() {
    if (window.location.hash === '#admin-forum') {
      if (isAdmin()) {
        $('forum-admin-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        openAdminModal();
      }
    }
  }

  function initAdminModal() {
    $('adminModalBackdrop')?.addEventListener('click', closeAdminModal);
    $('adminModalClose')?.addEventListener('click', closeAdminModal);
    $('adminPanelLogoutBtn')?.addEventListener('click', handleLogout);

    document.addEventListener('keydown', e => {
      const modal = $('adminModal');
      if (!modal || modal.hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAdminModal();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = Array.from(modal.querySelectorAll('input, button, [tabindex]:not([tabindex="-1"])')).filter(el => !el.disabled);
        if (!focusables.length) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    $('adminPwdToggle')?.addEventListener('click', () => {
      const inp = $('adminPassword');
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      $('adminPwdToggle')?.setAttribute('aria-pressed', String(show));
    });

    $('adminLoginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = ($('adminUsername')?.value || '').trim();
      const password = $('adminPassword')?.value || '';
      const btn      = $('adminLoginBtn');
      const errEl    = $('adminLoginError');
      const spinner  = btn?.querySelector('.admin-login-spinner');
      const btnText  = btn?.querySelector('.admin-login-btn-text');

      const attempts = getLoginAttemptState();
      if (attempts.lockedUntil && Date.now() < attempts.lockedUntil) {
        const sec = Math.ceil((attempts.lockedUntil - Date.now()) / 1000);
        if (errEl) { errEl.textContent = `⏳ Nhập sai quá nhiều lần. Vui lòng thử lại sau ${sec} giây.`; errEl.hidden = false; }
        return;
      }

      if (!username || !password) {
        if (errEl) { errEl.textContent = 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.'; errEl.hidden = false; }
        return;
      }

      if (btn) btn.disabled = true;
      if (spinner) spinner.hidden = false;
      if (btnText) btnText.textContent = 'Đang xác thực…';
      if (errEl)   errEl.hidden = true;

      await new Promise(r => setTimeout(r, 350));

      const creds    = getAdminCredentials();
      const passHash = await sha256(password);
      const valid    = username === creds.username && passHash === creds.passHash;

      if (valid) {
        saveLoginAttemptState({ count: 0, lockedUntil: 0 });
        setAdminSession();
        closeAdminModal();
        renderHeaderAdminBtn();
        renderAdminPanel();
        renderPostsList();
        setTimeout(() => {
          $('forum-admin-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 250);
      } else {
        const nextCount = (attempts.count || 0) + 1;
        if (nextCount >= MAX_LOGIN_ATTEMPTS) {
          saveLoginAttemptState({ count: 0, lockedUntil: Date.now() + LOCKOUT_DURATION_MS });
          if (errEl) { errEl.textContent = '🔒 Sai quá 5 lần. Tài khoản tạm khóa 30 giây.'; errEl.hidden = false; }
        } else {
          saveLoginAttemptState({ count: nextCount, lockedUntil: 0 });
          if (errEl) { errEl.textContent = `❌ Tên đăng nhập hoặc mật khẩu không đúng (còn ${MAX_LOGIN_ATTEMPTS - nextCount} lần thử).`; errEl.hidden = false; }
        }
        if ($('adminPassword')) $('adminPassword').value = '';
        $('adminPassword')?.focus();
      }

      if (btn) btn.disabled = false;
      if (spinner) spinner.hidden = true;
      if (btnText) btnText.textContent = 'Đăng nhập';
    });

    window.addEventListener('hashchange', checkAdminHash);
  }

  /* ═══════════════════════════════════════════════
     TRẠNG THÁI CHÍNH & BỘ LỌC HIỂN THỊ
  ═══════════════════════════════════════════════ */
  let allPosts    = [];
  let activeTab   = 'all';
  let activeBrand = 'all';
  let sortOrder   = 'newest';
  let searchQuery = '';
  let isOnline    = true;

  function getFilteredPosts() {
    let posts = allPosts.filter(p => {
      if (!isAdmin() && p.status !== 'approved') return false;
      if (activeTab   !== 'all' && p.type  !== activeTab)   return false;
      if (activeBrand !== 'all' && p.brand !== activeBrand) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!(p.title   || '').toLowerCase().includes(q) &&
            !(p.content || '').toLowerCase().includes(q) &&
            !(p.author  || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
    if (sortOrder === 'likes')         posts = [...posts].sort((a, b) => (b.likes || 0) - (a.likes || 0));
    else if (sortOrder === 'comments') posts = [...posts].sort((a, b) => getApprovedCommentCount(b) - getApprovedCommentCount(a));
    else                               posts = [...posts].sort((a, b) => b.timestamp - a.timestamp);
    return posts;
  }

  /* ═══════════════════════════════════════════════
     RENDER POSTS LIST
  ═══════════════════════════════════════════════ */
  function renderPostsList() {
    const list    = $('forum-posts-list');
    const countEl = $('forum-posts-count');
    if (!list) return;

    const filtered = getFilteredPosts();
    if (countEl) countEl.textContent = `${filtered.length} bài viết`;

    if (!filtered.length) {
      list.innerHTML = `
        <div class="forum-empty">
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin:0 auto 12px;display:block;opacity:.3"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          ${searchQuery || activeBrand !== 'all' || activeTab !== 'all'
            ? 'Không tìm thấy bài viết phù hợp. Thử thay đổi bộ lọc?'
            : 'Chưa có bài viết đã duyệt nào. Hãy gửi bài đầu tiên!'}
        </div>`;
      return;
    }

    list.innerHTML = filtered.map(renderPost).join('');
    bindPostEvents(list);
  }

  /* ═══════════════════════════════════════════════
     SỰ KIỆN BÀI VIẾT & BÌNH LUẬN
  ═══════════════════════════════════════════════ */
  function showCommentMsg(postId, type, text) {
    const el = $(`fcmsg-${postId}`);
    if (!el) return;
    el.className = `fcomment-msg ${type} visible`;
    el.textContent = text;
  }

  function bindPostEvents(container) {
    // Like
    container.querySelectorAll('.like-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id    = btn.dataset.id;
        const liked = getLikedSet();
        const posts = loadLocalPosts();
        const post  = allPosts.find(p => p.id === id);
        const local = posts.find(p => p.id === id);
        if (!post) return;

        if (liked.has(id)) {
          liked.delete(id);
          post.likes = Math.max(0, (post.likes || 0) - 1);
          btn.classList.remove('liked');
          btn.querySelector('svg')?.setAttribute('fill', 'none');
        } else {
          liked.add(id);
          post.likes = (post.likes || 0) + 1;
          btn.classList.add('liked');
          btn.querySelector('svg')?.setAttribute('fill', 'currentColor');
        }
        const lc = btn.querySelector('.like-count');
        if (lc) lc.textContent = post.likes;
        saveLikedSet(liked);
        if (local) { local.likes = post.likes; saveLocalPosts(posts); }
      });
    });

    // Quick Admin actions on post card
    container.querySelectorAll('.fpost-admin-act').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.classList.contains('approve')) updatePostStatus(id, 'approved');
        else if (btn.classList.contains('reject')) rejectPostWithReason(id);
        else if (btn.classList.contains('revoke')) updatePostStatus(id, 'pending');
        else if (btn.classList.contains('delete')) deletePost(id);
      });
    });

    // Comment toggle
    container.querySelectorAll('.comment-toggle-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id  = btn.dataset.id;
        const box = $(`fcomments-${id}`);
        if (!box) return;
        const isOpen = !box.hidden;
        box.hidden = isOpen;
        btn.setAttribute('aria-expanded', String(!isOpen));

        if (!isOpen) {
          const post = allPosts.find(p => p.id === id);
          if (post?.source === 'github' && post.ghNumber && !post.commentsLoaded) {
            const clist = $(`clist-${id}`);
            if (clist) clist.innerHTML = '<p class="fcomment-empty" style="text-align:center">Đang tải bình luận…</p>';
            post.comments = await fetchGitHubComments(post.ghNumber);
            post.commentsLoaded = true;
            if (clist) {
              clist.innerHTML = renderComments(post);
              bindCommentAdminButtons(clist);
            }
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
        btn.textContent = contentEl.classList.contains('expanded') ? 'Thu gọn ▴' : 'Xem thêm ▾';
      });
    });

    // Comment submit
    container.querySelectorAll('.fcomment-submit').forEach(btn => {
      btn.addEventListener('click', () => {
        const id        = btn.dataset.id;
        const textarea  = $(`fcinput-${id}`);
        const nameInput = btn.closest('.fcomment-form')?.querySelector('.fcomment-name-input');
        if (!textarea) return;

        const settings   = getModSettings();
        const text       = normalizeVisible(textarea.value);
        const authorName = normalizeVisible(nameInput?.value || '') || (isAdmin() ? 'Admin' : 'Ẩn danh');
        const post       = allPosts.find(p => p.id === id);

        const lenCheck = filterLength('', text, authorName, '', 'comment');
        if (!lenCheck.ok) {
          showCommentMsg(id, 'error', '🛡 ' + lenCheck.reason);
          textarea.focus();
          return;
        }

        const rateCheck = filterRateLimit(settings, 'comment');
        if (!rateCheck.ok) {
          showCommentMsg(id, 'error', '⏱ ' + rateCheck.reason);
          return;
        }

        const dupCheck = filterDuplicateComment(post, text);
        if (!dupCheck.ok) {
          showCommentMsg(id, 'error', '🔄 ' + dupCheck.reason);
          return;
        }

        const contentCheck = filterContent('', text, authorName, settings);
        if (!contentCheck.ok && settings.autoBlockHarmful) {
          addBlockedLog({ kind: 'comment', author: authorName, snippet: text.slice(0, 120), reason: contentCheck.reason });
          renderAdminPanel();
          showCommentMsg(id, 'error', '🚫 Bình luận bị chặn: ' + contentCheck.reason);
          return;
        }

        const spamCheck = filterSpam('', text, authorName, settings);
        if (!spamCheck.ok && settings.autoBlockHarmful) {
          addBlockedLog({ kind: 'comment', author: authorName, snippet: text.slice(0, 120), reason: spamCheck.reason });
          renderAdminPanel();
          showCommentMsg(id, 'error', '🛡 Bình luận bị chặn: ' + spamCheck.reason);
          return;
        }

        const needsApproval = !isAdmin() && (settings.requireCommentApproval || !contentCheck.ok || !spamCheck.ok);
        const cStatus       = needsApproval ? 'pending' : 'approved';

        const posts   = loadLocalPosts();
        const local   = posts.find(p => p.id === id);
        const comment = {
          id: 'c-' + genId(),
          author: authorName,
          content: text,
          timestamp: Date.now(),
          status: cStatus,
        };

        if (post) {
          if (!post.comments) post.comments = [];
          post.comments.push(comment);
          post.commentCount = getApprovedCommentCount(post);
        }
        if (local) {
          if (!local.comments) local.comments = [];
          local.comments.push(comment);
          local.commentCount = getApprovedCommentCount(local);
          saveLocalPosts(posts);
        } else if (post) {
          posts.push({ ...post });
          saveLocalPosts(posts);
        }

        recordComment();

        const clist = $(`clist-${id}`);
        if (clist && post) {
          clist.innerHTML = renderComments(post);
          bindCommentAdminButtons(clist);
        }
        const toggleCount = container.querySelector(`.comment-toggle-btn[data-id="${id}"] .comment-count`);
        if (toggleCount && post) {
          toggleCount.textContent = isAdmin() ? getVisibleComments(post).length : getApprovedCommentCount(post);
        }
        textarea.value = '';
        if (nameInput) nameInput.value = '';

        if (needsApproval) {
          showCommentMsg(id, 'success', '⏳ Bình luận đã qua lọc tự động và đang chờ Admin duyệt.');
        } else {
          showCommentMsg(id, 'success', '✔ Đã đăng bình luận.');
        }
        renderAdminPanel();
      });
    });

    bindCommentAdminButtons(container);
  }

  function bindCommentAdminButtons(root) {
    if (!isAdmin() || !root) return;
    root.querySelectorAll('.fc-admin-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.postId;
        const cid = btn.dataset.cid;
        if (btn.classList.contains('approve')) updateCommentStatus(pid, cid, 'approved');
        else if (btn.classList.contains('reject')) updateCommentStatus(pid, cid, 'rejected');
        else if (btn.classList.contains('delete')) deleteComment(pid, cid);
      });
    });
  }

  /* ═══════════════════════════════════════════════
     FORM ĐĂNG BÀI
  ═══════════════════════════════════════════════ */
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

  function updateCharCounters() {
    const titleEl   = $('f-title');
    const contentEl = $('f-content');
    const tCount    = $('f-title-count');
    const cCount    = $('f-content-count');
    if (tCount && titleEl)   tCount.textContent = `${titleEl.value.length}/200`;
    if (cCount && contentEl) cCount.textContent = `${contentEl.value.length}/3000`;
  }

  function initForm() {
    const form = $('forum-post-form');
    if (!form) return;

    const submitBtn = $('forum-submit-btn');
    const aiStatus  = $('forum-ai-status');
    const aiText    = $('forum-ai-status-text');

    $('f-title')?.addEventListener('input', updateCharCounters);
    $('f-content')?.addEventListener('input', updateCharCounters);
    updateCharCounters();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideMsg('forum-form-msg');

      const title    = (form.elements['f-title']?.value   || '').trim();
      const content  = (form.elements['f-content']?.value || '').trim();
      const type     = form.elements['f-type']?.value     || 'question';
      const brand    = form.elements['f-brand']?.value    || '';
      const author   = (form.elements['f-author']?.value  || '').trim() || 'Ẩn danh';
      const honeypot = form.elements['f-hp']?.value       || '';

      if (submitBtn) submitBtn.disabled = true;
      if (aiStatus)  aiStatus.classList.add('visible');
      if (aiText)    aiText.textContent = 'Đang kiểm tra nội dung qua 6 lớp chống spam & xúc phạm…';

      const result = await runAllFilters(title, content, author, honeypot);

      if (aiStatus) aiStatus.classList.remove('visible');

      if (!result.ok) {
        if (submitBtn) submitBtn.disabled = false;
        showMsg('forum-form-msg', 'error', '🛡 ' + result.reason);
        return;
      }

      let ghResult = null;
      if (GH_CONFIG.token) {
        if (aiStatus)  aiStatus.classList.add('visible');
        if (aiText)    aiText.textContent = 'Đang gửi lên GitHub…';
        ghResult = await createGitHubPost({ title, content, type, brand, author });
        if (aiStatus) aiStatus.classList.remove('visible');
      }

      const filterResults = (result.results || []).map(r => {
        if (r.warn) return '⚠ ' + r.label;
        return (r.ok ? '✓ ' : '✗ ') + r.label;
      });

      const post = ghResult ? issueToPost(ghResult) : {
        id: genId(),
        type,
        title: normalizeVisible(title),
        content: normalizeVisible(content),
        author: normalizeVisible(author) || 'Ẩn danh',
        brand,
        timestamp: Date.now(),
        status: 'pending', // Người cuối cùng duyệt luôn là Admin
        likes: 0,
        comments: [],
        commentCount: 0,
        source: 'local',
        filterResults,
        filterWarnings: result.warnings || [],
      };

      const posts = loadLocalPosts();
      posts.unshift(post);
      saveLocalPosts(posts);
      allPosts = [post, ...allPosts];
      recordPost();

      if (submitBtn) submitBtn.disabled = false;
      showMsg('forum-form-msg', 'success',
        '⏳ Bài viết đã qua kiểm tra tự động và đang chờ Admin duyệt cuối cùng trước khi hiển thị công khai!');
      form.reset();
      updateCharCounters();
      renderPostsList();
      renderAdminPanel();

      if (isAdmin()) {
        setTimeout(() => $('forum-admin-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
      }
    });
  }

  /* ═══════════════════════════════════════════════
     TABS, BỘ LỌC HÃNG, SẮP XẾP, TÌM KIẾM
  ═══════════════════════════════════════════════ */
  function initTabs() {
    document.querySelectorAll('.forum-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.forum-tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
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
        document.querySelectorAll('.forum-brand-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        activeBrand = btn.dataset.brand;
        renderPostsList();
      });
    });
  }

  function initSort() {
    const sel = $('forum-sort');
    if (sel) sel.addEventListener('change', () => { sortOrder = sel.value; renderPostsList(); });
  }

  function initSearch() {
    const input    = $('forum-search');
    const clearBtn = $('forum-search-clear');
    if (!input) return;
    let debounce;
    input.addEventListener('input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => { searchQuery = input.value.trim(); renderPostsList(); }, 250);
    });
    clearBtn?.addEventListener('click', () => {
      input.value = '';
      searchQuery = '';
      renderPostsList();
      input.focus();
    });
  }

  /* ═══════════════════════════════════════════════
     ONLINE / OFFLINE BADGE
  ═══════════════════════════════════════════════ */
  function updateOnlineStatus(apiOk = true) {
    const badge = $('forum-online-badge');
    if (!badge) return;
    isOnline = navigator.onLine && apiOk;
    badge.className = `forum-status-badge ${isOnline ? 'online' : 'offline'}`;
    badge.textContent = isOnline ? '🟢 Online' : '🔴 Offline';
  }

  /* ═══════════════════════════════════════════════
     INIT
  ═══════════════════════════════════════════════ */
  async function init() {
    if (!$('forum-posts-list')) return;

    const localPosts = initLocalPosts();
    allPosts = localPosts;

    updateOnlineStatus(navigator.onLine);
    window.addEventListener('online',  () => updateOnlineStatus(true));
    window.addEventListener('offline', () => updateOnlineStatus(false));

    renderHeaderAdminBtn();
    initAdminModal();
    initAdminTabs();
    initTabs();
    initBrandFilter();
    initSort();
    initSearch();
    initForm();

    renderPostsList();
    renderAdminPanel();
    checkAdminHash();
    window.addEventListener('camnang:kb-change', () => {
      if (isAdmin()) renderAdminPanel();
    });
    window.addEventListener('camnang:blog-change', () => {
      if (!isAdmin()) return;
      const bEl = $('admin-blog-count');
      if (bEl && window.CamNangBlog?.getCount) bEl.textContent = String(window.CamNangBlog.getCount());
    });

    if (navigator.onLine) {
      const ghPosts = await fetchGitHubPosts();
      const apiOk = Array.isArray(ghPosts);
      updateOnlineStatus(apiOk || navigator.onLine);
      if (apiOk && ghPosts.length > 0) {
        const currentLocal = loadLocalPosts().filter(p => p.source === 'local' || !p.source);
        allPosts = [...ghPosts, ...currentLocal].sort((a, b) => b.timestamp - a.timestamp);
        renderPostsList();
        renderAdminPanel();
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
