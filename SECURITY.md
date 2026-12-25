# Chính sách Bảo mật — LotusCare

Tài liệu này tổng hợp các cơ chế bảo mật đang được thực thi trong hệ thống **LotusCare** và quy trình báo cáo lỗ hổng bảo mật.

---

## 1. Các lớp bảo mật đã triển khai

### 1.1. Xác thực & Quản lý phiên
- **Mật khẩu & OTP:** Băm một chiều bằng **BCrypt** (`BCryptPasswordEncoder`). Mã OTP xác thực email 6 chữ số được sinh bằng `SecureRandom`, lưu dưới dạng hash BCrypt với thời hạn 10 phút, chống dò mã (khóa sau 5 lần nhập sai) và chống spam gửi thư (cooldown 60 giây, tối đa 5 lần/giờ).
- **JWT & Refresh Token Rotation:** Access Token có thời hạn ngắn (15 phút); Refresh Token xoay vòng mỗi lần làm mới (token cũ bị thu hồi ngay lập tức).
- **Chống Brute-Force đăng nhập:** Tự động khóa tạm tài khoản 15 phút sau 5 lần đăng nhập sai mật khẩu liên tiếp.

### 1.2. Bảo mật Cấu hình Production (Fail-Fast Guard)
- Trong profile `prod`, `SecurityConfig` từ chối khởi động ứng dụng nếu `JWT_SECRET` ngắn hơn 32 ký tự, trùng giá trị mặc định, hoặc `N8N_API_KEY` đang là khóa mặc định.
- `EmailVerificationService` từ chối bỏ qua xác thực OTP (`503 Service Unavailable`) nếu thiếu cấu hình SMTP trong môi trường `prod`.

### 1.3. Kiểm soát Truy cập (RBAC & Chống IDOR)
- Mọi endpoint khách hàng (`/api/portal/**`) ràng buộc quyền truy cập dữ liệu theo `customerId` lấy từ JWT đã xác thực (`AccountPrincipal`), không tin tưởng `customerId` tùy ý từ client.
- Các endpoint vận hành nội bộ (`/api/staff/**`, `/api/admin/**`, `/api/n8n/**`) tách biệt vai trò nghiêm ngặt (`ADMIN`, `MANAGER`, `TEAM_LEAD`, `AGENT`, `TECHNICIAN`, `LEGAL`, `N8N`).
- Danh sách nguồn CORS (`CORS_ALLOWED_ORIGINS`) được cấu hình rõ ràng theo môi trường.

### 1.4. Bảo mật Tệp tải lên & Chống SSRF
- **Uploads (`/api/portal/uploads`, `/api/uploads/{filename}`):** Kiểm tra định dạng MIME + magic bytes (chỉ cho phép ảnh JPEG/PNG/WEBP và PDF), giới hạn dung lượng 5 MB, đổi tên file bằng UUID chống path traversal, và yêu cầu chữ ký **HMAC-SHA256 kèm hạn dùng** khi truy cập tệp.
- **Chống SSRF trên n8n Wait Resume:** `N8nWaitSessionService` chỉ chấp nhận đường dẫn `/webhook-waiting/` hoặc `/webhook-test-waiting/` và luôn chuẩn hóa host đích về `n8n.base-url` nội bộ.

---

## 2. Nguyên tắc quản lý bí mật (Secrets Hygiene)
- **Không bao giờ commit** `.env`, `.env.local`, khóa SSH, mật khẩu DB, Telegram Bot Token, Gmail App Password hay Gemini API Key vào Git.
- Luôn giữ `.env.example` chỉ chứa giá trị mẫu/rỗng để hướng dẫn cấu hình.
- Nếu phát hiện khóa bị lộ trong lịch sử commit hoặc log, lập tức thu hồi (revoke) và cấp lại khóa mới tại nhà cung cấp (Google Cloud, Gmail App Passwords, BotFather, Docker Hub).

---

## 3. Báo cáo Lỗ hổng Bảo mật
Nếu bạn phát hiện vấn đề bảo mật trong dự án, vui lòng **không mở Issue công khai** mà liên hệ trực tiếp quản trị viên dự án để xử lý và vá lỗi trước khi công bố.
