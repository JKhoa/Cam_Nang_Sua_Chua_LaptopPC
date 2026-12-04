# Cẩm Nang Sửa Chữa Laptop & PC 🔧

> **Website:** [https://jkhoa.github.io/Cam_Nang_Sua_Chua_LaptopPC](https://jkhoa.github.io/Cam_Nang_Sua_Chua_LaptopPC)

Cẩm nang chẩn đoán và sửa chữa laptop, PC theo hãng và triệu chứng — tích hợp **Diễn Đàn Cộng Đồng** chạy hoàn toàn tĩnh (GitHub Pages).

---

## ✨ Tính năng

- 📋 **Bài viết kỹ thuật** theo hãng (Dell, HP, ASUS, Lenovo, Acer, Apple, MSI, PC Desktop)
- 🔍 **Bộ lọc** theo hãng, vấn đề, mức độ — tìm kiếm real-time
- 🗂 **Quy trình chẩn đoán** step-by-step
- 🛠 **Công cụ kiểm tra** tích hợp (kiểm tra RAM, ổ cứng, nhiệt độ, pin...)
- 💬 **Diễn đàn cộng đồng** — đặt câu hỏi, chia sẻ kinh nghiệm

---

## 💬 Diễn Đàn Cộng Đồng

Diễn đàn hoạt động **không cần server** — dùng **GitHub Issues** làm backend:

| Tính năng | Mô tả |
|-----------|-------|
| ✅ Đăng bài | Tạo bài qua form → lưu vào GitHub Issues |
| ✅ Bộ lọc | Lọc theo hãng (Dell/HP/ASUS/...), loại bài (hỏi đáp/kinh nghiệm) |
| ✅ Tìm kiếm | Tìm trong tiêu đề, nội dung, tên tác giả |
| ✅ Sắp xếp | Mới nhất / Nhiều thích / Nhiều bình luận |
| ✅ Thích/Bình luận | Like + comment real-time |
| ✅ AI Filter | Lọc nội dung không phù hợp tự động |
| ✅ Rate limit | Chống spam (tối đa 5 bài/ngày, chờ 3 phút giữa các bài) |
| ✅ Offline | Vẫn hiển thị bài mẫu khi không có mạng |
| ✅ Admin panel | Duyệt/từ chối bài qua `#admin-forum` |

---

## 🚀 Cài đặt & Chạy Online (GitHub Pages)

### 1. Fork hoặc clone repo

```bash
git clone https://github.com/JKhoa/Cam_Nang_Sua_Chua_LaptopPC.git
cd Cam_Nang_Sua_Chua_LaptopPC
```

### 2. Bật GitHub Pages

1. Vào **Settings** của repo → **Pages**
2. Chọn **Source**: `GitHub Actions`
3. Push code lên `main` branch → tự động deploy

### 3. (Tùy chọn) Kết nối diễn đàn với GitHub Issues

Để bài đăng từ người dùng được lưu lên GitHub Issues (chia sẻ với cộng đồng):

1. **Tạo label** `forum-post` trong Issues của repo
2. **Tạo GitHub Personal Access Token** (PAT):
   - Vào [github.com/settings/tokens](https://github.com/settings/tokens)
   - New token → chọn scope: `public_repo`
   - Copy token
3. **Mở** `forum.js`, tìm phần `GH_CONFIG` và điền:

```javascript
const GH_CONFIG = {
  owner: 'JKhoa',                          // ← GitHub username của bạn
  repo:  'Cam_Nang_Sua_Chua_LaptopPC',    // ← Tên repo
  forumLabel: 'forum-post',
  token: 'ghp_xxxxxxxxxxxxxxxxxxxx',       // ← PAT của bạn (read+write)
};
```

> ⚠️ **Lưu ý bảo mật**: PAT trong file JS là public — chỉ dùng token có quyền `public_repo` (không phải `repo` full). Nếu repo là public thì đây là chấp nhận được vì data cũng public. Hoặc bỏ trống token để chỉ đọc (không tạo bài mới qua API).

### 4. Tạo Label cho Issues

```bash
# Dùng GitHub CLI (tùy chọn)
gh label create "forum-post" --color "#0075ca" --description "Bài đăng từ diễn đàn"
gh label create "approved" --color "#0e8a16" --description "Bài đã được duyệt"
```

Hoặc tạo thủ công tại: `github.com/JKhoa/Cam_Nang_Sua_Chua_LaptopPC/labels`

---

## 🔐 Đăng nhập & Quản trị Admin

Nhấn nút **Admin** trên thanh điều hướng (hoặc truy cập `#admin-forum`) để mở hộp thoại đăng nhập:

- Tài khoản mặc định: `admin` / `CamNang@2024!` *(băm SHA-256 trong `forum.js` — có thể đổi trực tiếp trong tab **Chống Spam & Lọc từ** sau khi đăng nhập)*.
- **Kiểm duyệt 6 lớp tự động**: kiểm tra độ dài + honeypot chống bot, lọc ngôn từ xúc phạm/tục tĩu, phát hiện spam/link/cờ bạc/CAPSLOCK, kiểm tra trùng lặp, giới hạn tần suất, và **Admin luôn là người duyệt cuối cùng** trước khi bài viết hoặc bình luận hiển thị công khai.
- **Công cụ Admin**:
  - **Viết Blog Admin (`#blog` & tab `✍ Viết Blog`)**: soạn thảo bài Blog Markdown nhẹ có Live Preview, lưu bản nháp hoặc xuất bản công khai, đọc bài đầy đủ trong modal, và tùy chọn đồng bộ thẻ tóm tắt lên mục Bài viết (`#posts`).
  - **Diễn đàn (`#dien-dan`)**: duyệt / từ chối / thu hồi / xóa bài viết và bình luận, thêm/xóa từ cấm tùy chỉnh, cấu hình giới hạn link & cooldown, sandbox kiểm tra văn bản và nhật ký spam bị chặn.
  - **Bài viết Cẩm Nang (`#posts`)**: tạo mới, chỉnh sửa, xóa và xuất HTML `<article>` cho bài viết kỹ thuật, đồng bộ trực tiếp với bộ lọc Hãng/Vấn đề/Mức xử lý và thanh tìm kiếm.

---

## 📁 Cấu trúc file

```
Cam_Nang_Sua_Chua_LaptopPC/
├── index.html          # Trang chính (all-in-one)
├── styles.css          # CSS chính
├── script.js           # JS chính (bài viết, bộ lọc, công cụ)
├── forum.css           # CSS riêng cho diễn đàn
├── forum.js            # JS diễn đàn (GitHub Issues API)
├── data/               # Dữ liệu bài viết (JSON)
├── images/             # Hình ảnh
└── .github/
    └── workflows/
        └── deploy.yml  # GitHub Actions — tự động deploy Pages
```

---

## 🛠 Phát triển cục bộ

```bash
# Dùng Live Server (VS Code extension)
# hoặc
python -m http.server 8080
# truy cập http://localhost:8080
```

---

## 📄 Giấy phép

MIT License — Sử dụng tự do cho mục đích học tập và phi lợi nhuận.
