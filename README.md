<div align="center">

# LotusCare — Enterprise Omnichannel Customer Support & AI Automation Platform

**Nền tảng Chăm sóc Khách hàng Đa kênh tích hợp AI RAG, 22 Luồng Tự động hóa n8n (`L00`–`L21`) và Quy trình Hậu mãi Chuẩn Doanh nghiệp**

[![Java](https://img.shields.io/badge/Java-21-007396?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.1.1-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Next.js](https://img.shields.io/badge/Next.js-14.2-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![MySQL](https://img.shields.io/badge/MySQL-8.4-4479A1?style=flat-square&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Qdrant](https://img.shields.io/badge/Qdrant-Vector%20RAG-DC244C?style=flat-square)](https://qdrant.tech/)
[![n8n](https://img.shields.io/badge/n8n-22%20Workflows-EA4B71?style=flat-square&logo=n8n&logoColor=white)](https://n8n.io/)
[![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions%20%2B%20Docker%20Hub-2088FF?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)

[Kiến trúc hệ thống](docs/ARCHITECTURE.md) · [22 Luồng n8n](docs/N8N_WORKFLOWS.md) · [Tài liệu API & RBAC](docs/API_REFERENCE.md) · [Triển khai Production](docs/DEPLOYMENT.md) · [Bảo mật](SECURITY.md)

</div>

---

## 1. Tổng quan Nền tảng

**LotusCare** là hệ thống chăm sóc khách hàng và vận hành hậu mãi đa kênh theo mô hình doanh nghiệp, kết nối đồng nhất giữa **Cổng Khách hàng tự phục vụ**, **Không gian làm việc Nhân viên phân quyền theo phòng ban**, **Bảng điều khiển Quản trị** và **22 luồng tự động hóa AI/n8n**.

### Năng lực cốt lõi (Key Capabilities)

| Trụ cột | Tính năng chính |
|---|---|
| **Tiếp nhận Đa kênh (Omnichannel)** | Hợp nhất **Web Portal**, **Live Chat AI 24/7**, **Telegram Bot 2 chiều** (văn bản, ảnh/tệp đính kèm, nút bấm CSAT 1–5 sao) và **Gmail** vào một vòng đời Ticket thống nhất (`L01`–`L15`). |
| **AI Agent & RAG Tri thức** | Phân loại ý định/cảm xúc (`L02`), dịch đa ngôn ngữ 2 chiều (`L03`), trả lời FAQ tự động từ **Qdrant Vector DB** (`L04`, `L05`), tóm tắt hội thoại trợ lý nhân viên (`L19`), tự học FAQ mới từ lỗ hổng tri thức (`L18`) và **Gemini Multi-Key Failover Proxy**. |
| **Nghiệp vụ Hậu mãi Khép kín** | Tra cứu đơn hàng (`L13`), hoàn tiền & **quy trình trả hàng RMA 4 bước** (`L09`), bảo hành điện tử theo Serial (`L10`), khiếu nại tự động phân loại mức độ & phòng ban (`L08`), chống gian lận (`L20`), khách tự hủy phiếu và tự động đánh thức `Wait` session (`N8nWaitSession`). |
| **Quản trị Vận hành & SLA** | Định tuyến tự động theo tải nhân viên (`L14`), giám sát SLA chống gửi trùng (`L07`), đánh giá chất lượng QA (`L11`), báo cáo điều hành (`L12`), khảo sát CSAT & tự đóng ticket (`L16`), thông báo chủ động (`L21`) và **Chính sách động (`SystemPolicy`)** cấu hình ngay trên `/admin`. |
| **Bảo mật Cấp Doanh nghiệp** | **Xác thực Email OTP 6 chữ số** qua Gmail SMTP khi đăng ký, JWT Access + Refresh Token Rotation, RBAC 7 phòng ban, chống IDOR, URL bằng chứng ký **HMAC-SHA256**, chống SSRF trên `resumeUrl`, Fail-fast kiểm tra mật khẩu/khóa yếu ở môi trường `prod`. |

---

## 2. Kiến trúc Tổng thể

```mermaid
flowchart LR
    U["Khách hàng & Nhân viên\n(Web / Live Chat / Telegram / Gmail)"] --> CADDY["Caddy HTTPS\n/api/* · /webhook/* · /*"]
    CADDY --> FE["Frontend\nNext.js 14 (:3000)"]
    CADDY --> BE["Backend Core\nSpring Boot 4.1 / Java 21 (:8080)"]
    CADDY --> N8N["n8n Engine\n22 Workflows L00–L21 (:5678)"]

    FE <-->|"JWT Bearer"| BE
    BE <-->|"X-API-Key & Webhooks"| N8N
    BE --> MYSQL[("MySQL 8.4\n30 Tables")]
    N8N --> MYSQL
    N8N --> QDRANT[("Qdrant Vector DB\nvku_knowledge")]
    BE -->|"Round-Robin Failover"| GEMINI["Google Gemini API Pool"]
    BE -->|"OTP Email"| SMTP["Gmail SMTP"]
    N8N <-->|"Bot API / SMTP"| EXT["Telegram & Gmail"]
```

> Xem chi tiết sơ đồ tuần tự, mô hình trạng thái RMA 4 bước và cấu trúc 30 bảng dữ liệu tại **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## 3. Cấu trúc Kho mã (Repository Structure)

```text
CD2/
├── .github/
│   ├── pull_request_template.md    # Mẫu Pull Request tiêu chuẩn
│   └── workflows/
│       ├── ci.yml                  # CI: Gradle test/bootJar (MySQL 8.4) + Next.js tsc/build
│       ├── cd.yml                  # CD: Docker Hub push + SSH rolling deploy lên VPS
│       └── ai-pr-description.yml   # Tự động tóm tắt mô tả PR
├── backend/                        # Spring Boot 4.1.1 (Java 21) — 24 Controllers, 24 Services, 31 Entities, 66 Tests
├── frontend/                       # Next.js 14.2 (TypeScript + Tailwind) — 33 trang (/user, /staff, /admin)
├── n8n_workflows/                  # 22 luồng tự động hóa chuẩn hóa tên ASCII (L00_*.json → L21_*.json)
├── database/
│   ├── schema.sql                  # Schema khởi tạo MySQL 8.4 (UTF-8mb4)
│   └── customer_support_clean.sql  # Dữ liệu mẫu sạch đầy đủ đơn hàng, bảo hành, KB, nhân sự
├── docs/
│   ├── ARCHITECTURE.md             # Kiến trúc hệ thống, luồng dữ liệu & mô hình DB
│   ├── N8N_WORKFLOWS.md            # Danh mục 22 workflow, Credentials & Telegram HTTPS
│   ├── API_REFERENCE.md            # Danh mục REST API & Ma trận phân quyền RBAC
│   └── DEPLOYMENT.md               # Triển khai VPS, Caddy HTTPS, CI/CD & Backup/Restore
├── design-system/                  # Đặc tả hệ thống giao diện (User / Staff / Admin)
├── scripts/
│   └── backup-vps.sh               # Kịch bản sao lưu tự động MySQL + n8n SQLite + Qdrant + Uploads
├── docker-compose.yml              # Ngăn xếp dịch vụ phát triển cục bộ (6 containers)
├── docker-compose.prod.yml         # Ghi đè Production (pull pre-built Docker Hub images)
├── .env.example                    # Mẫu biến môi trường đầy đủ
├── SECURITY.md                     # Chính sách & cơ chế bảo mật hệ thống
└── CONTRIBUTING.md                 # Quy chuẩn Git, Commit, Kiểm thử & Đóng góp
```

---

## 4. Khởi chạy Nhanh (Local Quick Start)

### Yêu cầu môi trường
- **Docker Engine** & **Docker Compose v2**
- *(Tùy chọn nếu chạy ngoài Docker)*: **Java 21 (JDK 21)** và **Node.js 20+**

### Bước 1 — Clone kho mã & tạo tệp cấu hình `.env`
```bash
git clone https://github.com/hoangphuc285/Customer_SupportContact.git
cd Customer_SupportContact
cp .env.example .env
```
Mở `.env` và điền các biến cần dùng (`GEMINI_API_KEYS`, và nếu muốn gửi email OTP thật ở local thì điền `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM`).

### Bước 2 — Khởi chạy toàn bộ ngăn xếp dịch vụ
```bash
docker compose up -d --build
docker compose ps
```

| Dịch vụ | Container | Cổng / URL | Mô tả |
|---|---|---|---|
| **Frontend** | `support-frontend` | http://localhost:3000 | Cổng Khách hàng `/user`, Nhân viên `/staff`, Quản trị `/admin` |
| **Backend API** | `support-backend` | http://localhost:8080 | REST API, JWT Auth, Email OTP, Gemini Failover Proxy |
| **MySQL 8.4** | `support-mysql` | `localhost:3306` | Cơ sở dữ liệu `customer_support` |
| **phpMyAdmin** | `support-phpmyadmin` | http://localhost:8081 | Quản trị MySQL trực quan |
| **Qdrant** | `support-qdrant` | http://localhost:6333 | Vector DB cho kho tri thức RAG (`vku_knowledge`) |
| **n8n** | `support-n8n` | http://localhost:5678 | 22 workflow tự động hóa `L00`–`L21` |

> **Lưu ý:** Dùng `docker compose down` để tắt hệ thống mà **giữ nguyên dữ liệu**; chỉ dùng `docker compose down -v` khi muốn xóa sạch toàn bộ volume DB.

### Bước 3 — Nạp dữ liệu mẫu MySQL (Chọn 1 trong 3 cách)
- **Cách 1 (CLI — khuyến nghị, chạy khi `support-mysql` đã `healthy`):**
  ```bash
  # Linux / macOS / Git Bash
  docker exec -i support-mysql mysql --default-character-set=utf8mb4 -uroot -proot123 customer_support < database/customer_support_clean.sql
  ```
  ```powershell
  # Windows PowerShell
  Get-Content -Encoding UTF8 database/customer_support_clean.sql | docker exec -i support-mysql mysql --default-character-set=utf8mb4 -uroot -proot123 customer_support
  ```
- **Cách 2 (phpMyAdmin):** Mở http://localhost:8081 → đăng nhập `root` / `root123` → chọn DB `customer_support` → tab **Import** → chọn `database/customer_support_clean.sql`.
- **Cách 3 (Tự khởi tạo):** Giữ `SEED_ENABLED=true` trong `.env` — `DataInitializer` sẽ tự tạo 7 phòng ban, 29 tài khoản nhân sự và khách hàng/đơn hàng mẫu.

### Bước 4 — Import 22 Workflow n8n
1. Mở http://localhost:5678, import toàn bộ 22 tệp trong `n8n_workflows/` (`L00_Error_Handler_Health.json` → `L21_Proactive_Notification.json`).
2. Cấu hình Credentials theo bảng trong **[docs/N8N_WORKFLOWS.md](docs/N8N_WORKFLOWS.md)** (dùng hostname nội bộ `mysql`, `backend:8080`, `qdrant:6333`).
3. Bật (**Publish / Active**) các workflow cần dùng *(ở local HTTP `http://localhost:5678`, giữ tắt node `Telegram Trigger` trong `L01` vì Telegram chỉ nhận HTTPS Webhook)*.

---

## 5. Tài khoản Dùng thử & Phân quyền (Demo Accounts)

> **Mật khẩu mặc định (môi trường dev/test):** `ChangeMe@123`

### Quản trị & Điều hành — `/staff/login`
| Email | Họ tên | Vai trò | Phạm vi truy cập |
|---|---|---|---|
| `admin@support.local` | Quản trị hệ thống | `ADMIN` | Toàn bộ 12 nghiệp vụ + `/admin` (Nhân sự, SLA, Chính sách động, Gemini Pool) |
| `manager@support.local` | Quản lý CSKH | `MANAGER` | Toàn bộ 12 nghiệp vụ & mọi phòng ban |

### Nhân sự 7 Phòng ban — `/staff/login`
| Phòng ban | Tài khoản chính | Nhân viên mẫu | Nghiệp vụ phụ trách |
|---|---|---|---|
| **SUPPORT** | `teamlead@support.local` (`TEAM_LEAD`), `agent@support.local` (`AGENT`) | `support.nv1`..`nv3@support.local` | Inbox Ticket, Live Chat, Hàng chờ duyệt, Khiếu nại |
| **ACCOUNTING** | `accounting@support.local` (`AGENT`) | `accounting.nv1`..`nv3@support.local` | Hoàn tiền (`L09`), Duyệt chi trả, Đối soát thanh toán |
| **TECH** | `tech@support.local` (`TECHNICIAN`) | `tech.nv1`..`nv3@support.local` | Bảo hành (`L10`), Kiểm định lỗi kỹ thuật |
| **LEGAL** | `legal@support.local` (`LEGAL`) | `legal.nv1`..`nv3@support.local` | Khiếu nại pháp lý & tranh chấp (`L08`) |
| **WAREHOUSE** | — | `warehouse.nv1`..`nv3@support.local` | Kho nhận & kiểm định hàng hoàn RMA 4 bước |
| **DELIVERY** | `delivery@support.local` (`AGENT`) | `delivery.nv1`..`nv3@support.local` | Khiếu nại giao nhận & vận chuyển |
| **SALES** | — | `sales.nv1`..`nv3@support.local` | Tư vấn bán hàng, Ticket & Live Chat |

### Khách hàng mẫu (kèm Đơn hàng & Serial Bảo hành) — `/login`
| Email | Họ tên | Đơn hàng mẫu (`DH-*`) | Serial bảo hành (`SN-*`) |
|---|---|---|---|
| `customer@example.com` | Khách hàng mẫu | `DH-1001`, `DH-1006`..`DH-1026` | Xem trong `/user/orders?tab=warranties` |
| `lan.nguyen@example.com` | Nguyễn Thị Lan | `DH-2101`, `DH-2102` (Đã giao), `DH-2103` (Đang giao) | `SN-LAN-2026-01`..`03` |
| `minh.tran@example.com` | Trần Quang Minh | `DH-2201`, `DH-2202` (Đã giao), `DH-2203` (Đã TT) | `SN-MINH-2026-01`..`03` |
| `huong.pham@example.com` | Phạm Thu Hương | `DH-2301`, `DH-2303` (Đã giao), `DH-2302` (Đã hoàn tiền) | `SN-HUONG-2026-01`, `02` (`VOID`), `03` |

---

## 6. Kiểm thử, Phát triển Local & CI/CD

### Chạy phát triển ngoài Docker
```bash
# 1. Hạ tầng DB / Vector / n8n
docker compose up -d mysql phpmyadmin qdrant n8n

# 2. Backend (Java 21)
cd backend && ./gradlew bootRun

# 3. Frontend (Node 20+)
cd frontend && npm ci && npm run dev
```

### Bộ kiểm thử tự động
```bash
# Backend: 66 unit & integration tests + đóng gói JAR
cd backend && ./gradlew test --no-daemon && ./gradlew bootJar -x test --no-daemon

# Frontend: kiểm tra kiểu TypeScript, ESLint và build production (35 routes)
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

### Pipeline CI/CD
- **CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)): Chạy tự động trên mọi PR/push vào `main` (MySQL 8.4 + Gradle Test/JAR + Next.js Typecheck/Build).
- **CD** ([`.github/workflows/cd.yml`](.github/workflows/cd.yml)): Build & push image lên **Docker Hub** → tự động SSH deploy `backend` & `frontend` (`--no-deps`) lên VPS mà không làm gián đoạn MySQL, Qdrant hay n8n.

---

## 7. Bản đồ Tài liệu Kỹ thuật (Documentation Hub)

| Tài liệu | Nội dung |
|---|---|
| **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** | Kiến trúc tổng thể, sơ đồ luồng đa kênh, RMA 4 bước, Email OTP, Gemini Pool và 30 bảng DB |
| **[docs/N8N_WORKFLOWS.md](docs/N8N_WORKFLOWS.md)** | Bảng chi tiết 22 workflow `L00`–`L21`, thiết lập Credentials & cấu hình Telegram 2 chiều |
| **[docs/API_REFERENCE.md](docs/API_REFERENCE.md)** | Danh mục REST API đầy đủ theo phân hệ & Ma trận phân quyền RBAC |
| **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** | Hướng dẫn triển khai VPS, Caddy HTTPS, GitHub Actions CD, Sao lưu tự động (`backup-vps.sh`) & Xử lý sự cố |
| **[SECURITY.md](SECURITY.md)** | Cơ chế bảo mật (BCrypt, JWT Rotation, HMAC Uploads, SSRF/IDOR Guard, Secrets Hygiene) |
| **[CONTRIBUTING.md](CONTRIBUTING.md)** | Quy trình nhánh Git, Conventional Commits, quy chuẩn kiểm thử & workflow n8n |
