# LotusCare — Hệ thống CSKH Đa kênh & Tự động hóa n8n (CD2)

Hệ thống chăm sóc khách hàng đa kênh gồm **Cổng Khách hàng** (`/user/*`), **Không gian làm việc Nhân viên theo phòng ban** (`/staff/*`), **Quản trị** (`/admin/*`), **Backend Spring Boot**, **MySQL**, **Qdrant (RAG)** và **22 luồng tự động hóa n8n (`L00`–`L21`)**.

---

## 1. Kiến trúc & Cổng dịch vụ (Docker Compose)

| Dịch vụ | Container | Cổng / URL | Ghi chú |
|---|---|---|---|
| **Frontend (Next.js 14)** | `support-frontend` | http://localhost:3000 | Cổng User `/user`, Staff `/staff`, Admin `/admin` |
| **Backend (Spring Boot)** | `support-backend` | http://localhost:8080 | REST API, JWT Auth, X-API-Key cho n8n |
| **MySQL 8.4** | `support-mysql` | `localhost:3306` | DB: `customer_support` (`root` / `root123`) |
| **phpMyAdmin** | `support-phpmyadmin` | http://localhost:8081 | Quản lý DB trực quan |
| **Qdrant (Vector DB)** | `support-qdrant` | http://localhost:6333 | Collection tri thức RAG (`vku_knowledge`) |
| **n8n** | `support-n8n` | http://localhost:5678 | 22 workflow tự động hóa `L00`–`L21` |

---

## 2. Hướng dẫn chạy nhanh cho thành viên trong nhóm

### Bước 1: Clone repo & tạo file `.env`
```bash
git clone <repo-url>
cd CD2
cp .env.example .env
```
Mở `.env` và điền `GEMINI_API_KEY` (nếu dùng AI Voice / tích hợp Gemini từ Backend). **Không commit file `.env` lên Git.**

### Bước 2: Khởi chạy toàn bộ hệ thống bằng Docker Compose
```bash
docker compose up -d --build
```
Kiểm tra các container đang chạy:
```bash
docker compose ps
```
> **Lưu ý:** Khi tắt máy dùng `docker compose down` để **giữ nguyên dữ liệu**. Chỉ dùng `docker compose down -v` khi muốn xóa sạch toàn bộ volume DB để làm lại từ đầu.

### Bước 3: Nạp dữ liệu mẫu DB (xem chi tiết mục 3 bên dưới)

### Bước 4: Import & bật workflow n8n
1. Mở http://localhost:5678 và tạo tài khoản admin n8n local (lần đầu).
2. Import toàn bộ 22 file trong thư mục `n8n_workflows/` (`L00_Error_Handler_Health.json` → `Luồng 21: L21_Proactive_Notification.json`).
3. Cấu hình lại Credentials trong n8n:
   - **MySQL account:** Host `mysql`, Port `3306`, Database `customer_support`, User `root`, Password `root123`.
   - **Header Auth account:** Name `X-API-Key`, Value khớp với `N8N_API_KEY` trong `.env` (mặc định `n8n-super-secret-key-2026`).
   - **Google Gemini API:** API key của bạn (hoặc của nhóm).
   - **Qdrant API (nếu dùng RAG):** URL `http://qdrant:6333`.
4. Bật (**Publish / Activate**) các workflow cần test.

> Lưu ý mạng Docker: n8n và Backend gọi nhau qua tên service (`http://backend:8080`, `http://n8n:5678`), không dùng `localhost` bên trong container.

---

## 3. Cách thành viên nhóm lấy & nạp dữ liệu MySQL của dự án

Trong repo đã xuất sẵn bản dump sạch (UTF-8, đã xóa toàn bộ khách hàng rỗng, ticket test, `faq_drafts` rác và log tạm) tại:

```text
database/customer_support_clean.sql
```

### Cách 1 (Khuyên dùng — 1 lệnh duy nhất sau khi chạy `docker compose up -d`)
> Chạy sau khi container `support-mysql` ở trạng thái `healthy`.

- **Linux / macOS / Git Bash:**
  ```bash
  docker exec -i support-mysql mysql --default-character-set=utf8mb4 -uroot -proot123 customer_support < database/customer_support_clean.sql
  ```
- **Windows PowerShell:**
  ```powershell
  Get-Content -Encoding UTF8 database/customer_support_clean.sql | docker exec -i support-mysql mysql --default-character-set=utf8mb4 -uroot -proot123 customer_support
  ```

### Cách 2 (Dùng giao diện phpMyAdmin — dễ nhất nếu không muốn gõ lệnh)
1. Mở http://localhost:8081
2. Đăng nhập: Server `mysql`, Username `root`, Password `root123`
3. Chọn database **`customer_support`** ở cột bên trái
4. Chọn tab **Import** → **Choose File** → chọn `database/customer_support_clean.sql` → bấm **Import / Go**

### Cách 3 (Không cần import file SQL — để Backend tự tạo tài khoản & đơn mẫu)
Chỉ cần chạy `docker compose up -d --build` với `SEED_ENABLED=true` (mặc định trong `.env.example`). Lớp `DataInitializer` sẽ tự tạo:
- 7 phòng ban + 29 tài khoản nhân viên (`on_duty = 1`, `max_load = 20`, `skills = 'vi'`)
- Các tài khoản khách hàng mẫu kèm **9 đơn hàng & 9 mã bảo hành**

*(Khác biệt: `customer_support_clean.sql` có đầy đủ thêm dữ liệu mẫu `orders`, `warranties`, `kb_documents`, `tickets`, `refunds`, `complaints`, `sla_rules` đã dọn rác để nhóm test ngay lập tức.)*

### Cách xuất lại bản SQL mới (khi bạn muốn cập nhật dữ liệu cho nhóm)
```bash
docker exec support-mysql sh -c 'mysqldump --default-character-set=utf8mb4 --single-transaction --routines --triggers --no-tablespaces -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' > database/customer_support_clean.sql
git add database/customer_support_clean.sql
git commit -m "chore(db): update clean SQL dump"
git push
```
Sau đó các thành viên chỉ cần `git pull` rồi chạy lại Cách 1 hoặc Cách 2.

---

## 4. Danh sách tài khoản Test

> **Mật khẩu chung cho tất cả tài khoản mẫu:** `ChangeMe@123`
> *(Chỉ dùng cho môi trường dev/test nhóm — đổi mật khẩu nếu triển khai thật.)*

### 4.1. Tài khoản Quản trị & Quản lý (thấy TOÀN BỘ 12 menu nghiệp vụ & dữ liệu)
Đăng nhập tại: http://localhost:3000/staff/login (hoặc `/login`)

| Email | Họ tên | Vai trò | Phòng ban | Quyền hiển thị |
|---|---|---|---|---|
| `admin@support.local` | Quản trị hệ thống | `ADMIN` | `SUPPORT` | Toàn bộ 12 menu + `/admin` |
| `manager@support.local` | Quản lý CSKH | `MANAGER` | `SUPPORT` | Toàn bộ 12 menu & mọi phòng ban |

### 4.2. Tài khoản Nhân viên theo từng phòng ban (chỉ thấy công việc của mình / phòng mình)
Đăng nhập tại: http://localhost:3000/staff/login

| Phòng ban | Tài khoản cốt lõi | 3 Tài khoản nhân viên mẫu | Menu được phép truy cập |
|---|---|---|---|
| **SUPPORT** (Chăm sóc KH) | `teamlead@support.local` (`TEAM_LEAD`) | — | Dashboard, Inbox Ticket, Live Chat, Khiếu nại, Hàng chờ duyệt |
| **SUPPORT** (Chăm sóc KH) | `agent@support.local` (`AGENT`) | `support.nv1@support.local` (Nguyễn Minh Anh)<br>`support.nv2@support.local` (Lê Hoàng Nam)<br>`support.nv3@support.local` (Võ Thị Mai) | Dashboard, Inbox Ticket, Live Chat |
| **WAREHOUSE** (Kho vận) | — | `warehouse.nv1@support.local` (Trần Đức Hùng)<br>`warehouse.nv2@support.local` (Phạm Quốc Bảo)<br>`warehouse.nv3@support.local` (Đặng Thị Hoa) | Dashboard, Inbox Ticket, Khiếu nại |
| **DELIVERY** (Giao hàng) | `delivery@support.local` (`AGENT`) | `delivery.nv1@support.local` (Bùi Văn Tuấn)<br>`delivery.nv2@support.local` (Hoàng Văn Dũng)<br>`delivery.nv3@support.local` (Đỗ Minh Khoa) | Dashboard, Inbox Ticket, Khiếu nại |
| **TECH** (Kỹ thuật) | `tech@support.local` (`TECHNICIAN`) | `tech.nv1@support.local` (Ngô Thành Đạt)<br>`tech.nv2@support.local` (Phan Văn Kiệt)<br>`tech.nv3@support.local` (Trịnh Hải Long) | Dashboard, Inbox Ticket, Bảo hành (`L10`) |
| **ACCOUNTING** (Kế toán) | `accounting@support.local` (`AGENT`) | `accounting.nv1@support.local` (Lý Thu Trang)<br>`accounting.nv2@support.local` (Vũ Ngọc Hân)<br>`accounting.nv3@support.local` (Mai Thị Yến) | Dashboard, Inbox Ticket, Hoàn tiền (`L09`), Hàng chờ duyệt (`L09`) |
| **SALES** (Kinh doanh) | — | `sales.nv1@support.local` (Dương Gia Huy)<br>`sales.nv2@support.local` (Lâm Bảo Ngọc)<br>`sales.nv3@support.local` (Hồ Anh Thư) | Dashboard, Inbox Ticket, Live Chat |
| **LEGAL** (Pháp chế) | `legal@support.local` (`LEGAL`) | `legal.nv1@support.local` (Nguyễn Pháp Quân)<br>`legal.nv2@support.local` (Trần Thị Thanh)<br>`legal.nv3@support.local` (Phạm Đức Việt) | Dashboard, Inbox Ticket, Khiếu nại (`L08`) |

> Ghi chú định tuyến: tất cả 29 nhân viên đều có `on_duty = 1`, `max_load = 20`, `skills = 'vi'`. Khi khách gửi khiếu nại nhân viên (`STAFF`), hệ thống định tuyến về phòng **`SUPPORT`**; `L14` tự động chọn nhân viên đang trực có `current_load` thấp nhất.

### 4.3. Tài khoản Khách hàng mẫu (kèm đơn hàng & bảo hành để test ngay)
Đăng nhập tại: http://localhost:3000/login

| Email | Họ tên | SĐT | Đơn hàng mẫu (`DH-*`) | Serial bảo hành (`SN-*`) |
|---|---|---|---|---|
| `customer@example.com` | Khách hàng mẫu | `0901234567` | 12 đơn mẫu (`DH-1001`, `DH-1006`..`DH-1026`) | Có sẵn trong `/user/orders?tab=warranties` |
| `lan.nguyen@example.com` | Nguyễn Thị Lan | `0905111222` | `DH-2101` (Đã giao, 2.490.000đ)<br>`DH-2102` (Đã giao, 1.450.000đ)<br>`DH-2103` (Đang giao, 890.000đ) | `SN-LAN-2026-01`<br>`SN-LAN-2026-02`<br>`SN-LAN-2026-03` |
| `minh.tran@example.com` | Trần Quang Minh | `0905333444` | `DH-2201` (Đã giao, 5.290.000đ)<br>`DH-2202` (Đã giao, 1.190.000đ)<br>`DH-2203` (Đã thanh toán, 650.000đ) | `SN-MINH-2026-01`<br>`SN-MINH-2026-02`<br>`SN-MINH-2026-03` |
| `huong.pham@example.com` | Phạm Thu Hương | `0905555666` | `DH-2301` (Đã giao, 3.290.000đ)<br>`DH-2302` (Đã hoàn tiền, 490.000đ)<br>`DH-2303` (Đã giao, 1.850.000đ) | `SN-HUONG-2026-01`<br>`SN-HUONG-2026-02` (`VOID`)<br>`SN-HUONG-2026-03` |

*(Trong `customer_support_clean.sql` có thể còn tài khoản tự đăng ký cũ của thành viên khác nếu chưa đổi mật khẩu; khuyến nghị dùng 4 tài khoản trên để test ổn định.)*

---

## 5. Các trang chính trong hệ thống

### Cổng Khách hàng (`/user/*`)
- `/user` — Trang chủ hỗ trợ, tìm kiếm FAQ, xem nhanh đơn hàng gần đây
- `/user/orders` — Trung tâm lịch sử (**Đơn hàng / Hoàn tiền / Bảo hành / Khiếu nại / Vé hỗ trợ**)
- `/user/refund` — Gửi yêu cầu hoàn tiền (chọn trực tiếp từ đơn hàng của bạn)
- `/user/warranty` — Đăng ký bảo hành (chọn trực tiếp từ thiết bị / số Serial của bạn)
- `/user/complaint` — Gửi khiếu nại (chọn từ đơn hàng hoặc vé hỗ trợ)
- `/user/new` — Gửi phiếu yêu cầu hỗ trợ tổng hợp
- `/user/chat` — Live Chat & AI Voice 24/7
- `/user/tickets` — Theo dõi tiến trình vé hỗ trợ
- `/user/notifications` — Thông báo chủ động & bật/tắt nhận tin
- `/user/faq` — Thư viện chính sách & hỏi đáp
- `/user/feedback` — Đánh giá mức độ hài lòng (CSAT)

### Cổng Nhân viên & Quản trị
- `/staff/login` — Đăng nhập nội bộ
- `/staff/dashboard`, `/staff/tickets`, `/staff/chat`, `/staff/complaints`, `/staff/refunds`, `/staff/warranty`, `/staff/approvals`, `/staff/outbound`, `/staff/knowledge`, `/staff/qa`, `/staff/reports`, `/staff/notifications` *(lọc theo vai trò & phòng ban)*
- `/admin`, `/admin/staff` — Quản trị hệ thống & nhân sự

---

## 6. Chạy Local (không Docker cho Backend/Frontend)

1. Chạy hạ tầng:
   ```bash
   docker compose up -d mysql phpmyadmin qdrant n8n
   ```
2. Chạy Backend (Java 21):
   ```bash
   cd backend
   ./gradlew bootRun
   ```
3. Chạy Frontend (Node 20+):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Kiểm tra chất lượng code trước khi push:
   ```bash
   cd frontend
   npx tsc --noEmit && npm run lint && npm run build
   ```

---

## 7. CI/CD (GitHub Actions + Docker Hub + VPS)

1. **CI (`.github/workflows/ci.yml`):** Tự động chạy khi `push` hoặc tạo `pull_request` vào `main` (build & test Backend Gradle + MySQL service, typecheck & build Frontend Next.js).
2. **CD (`.github/workflows/cd.yml`):** Tự động chạy sau khi CI thành công trên `main`, build & push Docker images lên Docker Hub và deploy qua SSH (`git pull` + `docker compose pull` + `docker compose up -d`).

### GitHub Secrets cần cấu hình (`Settings → Secrets and variables → Actions`)
- `DOCKERHUB_USERNAME`: Tên tài khoản Docker Hub
- `DOCKERHUB_TOKEN`: Access Token của Docker Hub
- *(Tùy chọn khi auto deploy lên VPS):* `SERVER_HOST`, `SERVER_USER`, `SSH_PRIVATE_KEY`, `DEPLOY_PATH`, `SERVER_PORT` (mặc định `22`)
