# Hướng dẫn Triển khai Production, CI/CD & Sao lưu (VPS Runbook)

Tài liệu vận hành dành cho quản trị viên triển khai **LotusCare** lên VPS Linux sử dụng **Docker Compose + Caddy HTTPS + GitHub Actions CD + Docker Hub**.

---

## 1. Yêu cầu hạ tầng khuyến nghị

| Hạng mục | Tối thiểu (Demo / Thử nghiệm) | Khuyến nghị (Production ổn định) |
|---|---|---|
| **CPU** | 1 vCPU | 2–4 vCPU |
| **RAM** | 2 GB RAM + **3 GB Swap** | 4–8 GB RAM |
| **Ổ cứng** | 25 GB SSD | ≥ 40 GB SSD |
| **Hệ điều hành** | Ubuntu 22.04 / 24.04 LTS | Ubuntu 24.04 LTS |
| **Phần mềm** | Docker Engine + Docker Compose v2 + Caddy v2 | Docker Engine + Docker Compose v2 + Caddy v2 |

> **Lưu ý về Swap cho VPS 2 GB RAM:** Nên tạo sẵn file Swap 3 GB để tránh OOM khi MySQL, Spring Boot, Qdrant và n8n chạy song song.

---

## 2. Cấu hình Biến môi trường Production (`/opt/cd2/.env`)

Sao chép từ `.env.example` và điền đầy đủ giá trị bảo mật thực tế (**tuyệt đối không dùng giá trị mặc định trong môi trường `prod` — Backend sẽ chủ động từ chối khởi động nếu `JWT_SECRET` hoặc `N8N_API_KEY` yếu**):

```env
# Docker Hub (CI/CD pull image pre-built)
DOCKERHUB_USERNAME=<tai-khoan-dockerhub>
IMAGE_TAG=latest

# Cơ sở dữ liệu MySQL
MYSQL_ROOT_PASSWORD=<mat-khau-root-manh>
DB_USER=root
DB_PASSWORD=<mat-khau-root-manh>

# Bảo mật Backend (bắt buộc đổi mạnh >= 32 ký tự cho JWT_SECRET)
JWT_SECRET=<chuoi-ngau-nhien-toi-thieu-32-ky-tu>
N8N_API_KEY=<chuoi-api-key-ngau-nhien-manh>
SEED_ENABLED=false

# Tên miền & CORS (khớp chính xác domain HTTPS)
NEXT_PUBLIC_API_URL=https://lotuscaree.ddns.net
CORS_ALLOWED_ORIGINS=https://lotuscaree.ddns.net

# n8n kết nối nội bộ & Webhook HTTPS công khai (cho Telegram 2 chiều)
N8N_BASE_URL=http://n8n:5678
N8N_CHAT_WEBHOOK_URL=http://n8n:5678/webhook/chat
N8N_WEBHOOK_URL=https://lotuscaree.ddns.net/
N8N_SECURE_COOKIE=false

# Google Gemini Key Pool (nhiều key dự phòng cách nhau bởi dấu phẩy)
GEMINI_API_KEYS=<key-1>,<key-2>

# Gmail SMTP cho xác thực OTP đăng ký tài khoản (App Password 16 ký tự viết liền)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=<email-gui-thu@gmail.com>
MAIL_PASSWORD=<app-password-16-ky-tu>
MAIL_FROM=<email-gui-thu@gmail.com>
```

Tạo nhanh chuỗi bí mật ngẫu nhiên trên Linux:
```bash
openssl rand -base64 48 | tr -d '\n/+=' | head -c 48; echo ""
```

---

## 3. Cấu hình Reverse Proxy HTTPS bằng Caddy (`/etc/caddy/Caddyfile`)

Caddy tự động cấp và gia hạn chứng chỉ SSL Let's Encrypt cho domain:

```caddyfile
lotuscaree.ddns.net {
    handle /api/* {
        reverse_proxy 127.0.0.1:8080
    }
    handle /webhook/* {
        reverse_proxy 127.0.0.1:5678
    }
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
```

Kiểm tra cấu hình và nạp lại Caddy:
```bash
caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
```

Kiểm tra nhanh các đường dẫn HTTPS:
```bash
curl -s https://lotuscaree.ddns.net/api/portal/policies; echo ""
curl -s https://lotuscaree.ddns.net/webhook/test-ping; echo ""
```

---

## 4. Quy trình CI/CD (GitHub Actions → Docker Hub → VPS)

Hệ thống sử dụng kiến trúc **Build trên GitHub Actions, Deploy image nhẹ trên VPS** (không tốn CPU/RAM biên dịch Java/Next.js trên VPS):

1. **CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):** Chạy trên mọi `push` và `pull_request` vào `main`:
   - Backend: Java 21 + MySQL 8.4 service → `./gradlew test --no-daemon` + `./gradlew bootJar -x test`.
   - Frontend: Node 20 → `npm ci` + `npx tsc --noEmit` + `npm run build`.
2. **CD ([`.github/workflows/cd.yml`](../.github/workflows/cd.yml)):** Tự động chạy sau khi CI trên `main` xanh:
   - Build & push 2 image `<DOCKERHUB_USERNAME>/cd2-backend` và `cd2-frontend` (gắn tag `latest` và `<git-sha>`).
   - SSH vào VPS (`/opt/cd2`), chạy `git pull origin main`, `docker compose pull backend frontend` và `docker compose up -d --no-deps backend frontend` (~12–15 giây, **không khởi động lại** MySQL/n8n/Qdrant/phpMyAdmin).

### Cấu hình GitHub Repository Secrets & Variables
Vào **Settings → Secrets and variables → Actions**:
- **Secrets:** `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `SERVER_HOST`, `SERVER_USER`, `SSH_PRIVATE_KEY`, `DEPLOY_PATH` (`/opt/cd2`), `SERVER_PORT` (`22`).
- **Variables (hoặc Secret):** `NEXT_PUBLIC_API_URL` (ví dụ `https://lotuscaree.ddns.net` — giá trị này được bake vào bundle Frontend lúc build).

### Lệnh cập nhật riêng dịch vụ trên VPS khi đổi `.env`
```bash
cd /opt/cd2
# Khi đổi MAIL_*, JWT_SECRET, GEMINI_API_KEYS...
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps --force-recreate backend

# Khi đổi N8N_WEBHOOK_URL, N8N_SECURE_COOKIE...
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps --force-recreate n8n
```

---

## 5. Sao lưu tự động & Khôi phục sự cố (Backup & Disaster Recovery)

Dự án đã tích hợp sẵn kịch bản sao lưu an toàn tại [`scripts/backup-vps.sh`](../scripts/backup-vps.sh):
- Dump **MySQL** (`--single-transaction --routines --triggers --hex-blob`, nén `.sql.gz`).
- Sao lưu **n8n SQLite** bằng Online Backup API của Python (`sqlite3.backup` + `PRAGMA integrity_check`, không gây hỏng file WAL).
- Đóng gói **Qdrant vector storage** và **Uploads volume** + tạo `SHA256SUMS`.
- Tự động xoay vòng giữ lại **7 bản gần nhất** tại `/var/backups/lotuscare/`.

### Cài đặt Cron chạy hằng đêm lúc 02:30 trên VPS
```bash
chmod +x /opt/cd2/scripts/backup-vps.sh
(crontab -l 2>/dev/null; echo "30 2 * * * set -a && . /opt/cd2/.env && set +a && /opt/cd2/scripts/backup-vps.sh >> /var/log/lotuscare-backup.log 2>&1") | crontab -
```

### Khôi phục nhanh từ bản sao lưu gần nhất
```bash
# Khôi phục MySQL
gunzip -c /var/backups/lotuscare/latest/mysql_customer_support.sql.gz \
  | docker exec -i support-mysql mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" customer_support
```

---

## 6. Xử lý sự cố thường gặp (Troubleshooting)

| Triệu chứng | Nguyên nhân | Cách khắc phục |
|---|---|---|
| Backend không khởi động với lỗi `Refusing to start in prod profile with default/weak N8N_API_KEY or JWT_SECRET` | Chưa đổi `JWT_SECRET` (≥32 ký tự) hoặc `N8N_API_KEY` trong `/opt/cd2/.env` | Sinh key mạnh mới, cập nhật `.env` và recreate `backend`. |
| Mở UI n8n qua `http://<VPS_IP>:5678` báo `secure cookie` | `N8N_SECURE_COOKIE` đang là `true` khi truy cập qua IP HTTP | Đặt `N8N_SECURE_COOKIE=false` trong `.env` (hoặc dùng SSH tunnel `ssh -N -L 5679:127.0.0.1:5678 root@<VPS_IP>` → `http://localhost:5679`). |
| Gửi email báo `550-5.4.5 Daily user sending limit exceeded` | Tài khoản Gmail SMTP vượt hạn mức 500 thư/ngày | Đổi sang tài khoản Gmail phụ (App Password mới) trong Credential `SMTP account` của n8n / `.env` Backend. |
| Khách nhắn Telegram không phản hồi | `Telegram Trigger` chưa bật hoặc `WEBHOOK_URL` chưa phải HTTPS | Kiểm tra `N8N_WEBHOOK_URL=https://<domain>/`, Caddy `/webhook/*`, tắt → bật lại `L01` trên UI n8n. |
