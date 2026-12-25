# Hướng dẫn Đóng góp & Quy chuẩn Phát triển — LotusCare

Cảm ơn bạn đã đóng góp vào dự án **LotusCare**. Vui lòng tuân thủ các quy chuẩn kỹ thuật dưới đây để giữ kho mã sạch, ổn định và dễ bảo trì.

---

## 1. Quy trình Git & Branching

- Nhánh **`main`** được bảo vệ — **không push trực tiếp** vào `main`. Mọi thay đổi đều đi qua Pull Request (PR) và phải vượt qua toàn bộ CI checks.
- Luôn tạo nhánh mới từ `origin/main` mới nhất theo quy ước đặt tên:
  - `feat/<mo-ta-ngan>` — Tính năng mới (ví dụ: `feat/register-email-otp-verification`)
  - `fix/<mo-ta-ngan>` — Sửa lỗi (ví dụ: `fix/l08-complaint-routing`)
  - `chore/<mo-ta-ngan>` — Cấu hình hạ tầng, CI/CD, dọn dẹp
  - `docs/<mo-ta-ngan>` — Cập nhật tài liệu
  - `refactor/<mo-ta-ngan>` — Tái cấu trúc mã nguồn không đổi hành vi

---

## 2. Quy ước Commit (Conventional Commits)

Sử dụng định dạng `<type>(<scope>): <mô tả ngắn gọn>`:

- `feat(auth): add 6-digit Gmail SMTP OTP verification for customer registration`
- `fix(refund): prevent duplicate refund requests for refunded orders`
- `chore(cd): deploy backend and frontend images via Docker Hub`
- `docs(readme): rewrite enterprise documentation and architecture guides`

---

## 3. Kiểm tra Bắt buộc trước khi tạo Pull Request

### Backend (Java 21 + Spring Boot)
```bash
cd backend
./gradlew test --no-daemon
./gradlew bootJar -x test --no-daemon
```

### Frontend (Node 20 + Next.js 14)
```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

### Docker Compose
```bash
docker compose config --services
```

---

## 4. Quy chuẩn đối với n8n Workflows (`n8n_workflows/`)

1. Giữ đúng quy ước đặt tên tệp ASCII `.json`: `L00_<Ten>.json` → `L21_<Ten>.json` (không dùng dấu hai chấm `:` hoặc khoảng trắng để tương thích Windows/macOS/Linux).
2. Mọi biểu thức JavaScript và Code node cần kiểm tra cú pháp hợp lệ trước khi commit.
3. Không cứng hóa mật khẩu, API Key hoặc token thật trong file JSON workflow — luôn dùng **n8n Credentials** hoặc biến môi trường (`$env.*`).
4. Khi sửa workflow có giao tiếp với Backend, đồng bộ kiểm thử đầu-cuối cả kênh Web Chat và Telegram.

---

## 5. Những tệp không được phép commit
- File chứa bí mật: `.env`, `.env.local`, `docker-compose.vps-*.yml`
- Tệp sinh ra khi build/chạy: `frontend/tsconfig.tsbuildinfo`, `.next/`, `backend/build/`, `__pycache__/`, `*.pyc`, `backend/uploads/`
- Script vá dữ liệu tạm một lần không mang tính vận hành lâu dài.
