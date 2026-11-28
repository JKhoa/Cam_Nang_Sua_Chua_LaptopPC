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

## 🔐 Admin Panel

Truy cập trang web và thêm `#admin-forum` vào URL:

```
https://jkhoa.github.io/Cam_Nang_Sua_Chua_LaptopPC/#admin-forum
```

Nhập mã admin để duyệt bài. *(Mã mặc định: đổi trong `forum.js` → `ADMIN_KEY`)*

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
