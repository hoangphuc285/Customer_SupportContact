# Tài liệu REST API & Phân quyền RBAC — LotusCare Backend

Base URL mặc định:
- **Local:** `http://localhost:8080`
- **Production:** `https://<domain-cua-ban>` (reverse proxy `/api/*` → Backend `:8080`)

---

## 1. Cơ chế Xác thực (Authentication)

| Cơ chế | Header / Tham số | Đối tượng sử dụng |
|---|---|---|
| **JWT Bearer Token** | `Authorization: Bearer <accessToken>` | Frontend Web (`/user`, `/staff`, `/admin`). Access Token có hiệu lực 15 phút; Refresh Token xoay vòng (rotation) 7 ngày qua `/api/auth/refresh`. |
| **Service API Key** | `X-API-Key: <N8N_API_KEY>` | Các workflow n8n (`ROLE_N8N`). |
| **HMAC Signed URL** | `?exp=<unix_sec>&sig=<hmac_sha256>` | Tải/xem tệp bằng chứng tại `GET /api/uploads/{filename}`. |

---

## 2. Danh mục API theo Phân hệ

### 2.1. Xác thực & Tài khoản (`/api/auth`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Bước 1 đăng ký khách hàng: kiểm tra trùng email, giới hạn cooldown 60s (tối đa 5 lần/giờ), gửi mã OTP 6 chữ số qua Gmail SMTP. |
| `POST` | `/api/auth/register/verify` | Public | Bước 2 đăng ký: xác thực OTP 6 số (khóa sau 5 lần sai), tạo/liên kết `Customer` + `UserAccount`, cấp JWT tự đăng nhập. |
| `POST` | `/api/auth/register/resend` | Public | Cấp lại mã OTP mới (cooldown 60s) và reset số lần thử sai. |
| `POST` | `/api/auth/login` | Public | Đăng nhập chung cho Khách hàng, Nhân viên và Quản trị (khóa tạm 15 phút sau 5 lần sai mật khẩu). |
| `POST` | `/api/auth/refresh` | Public | Xoay vòng Refresh Token và cấp Access Token mới. |
| `POST` | `/api/auth/logout` | Authenticated | Thu hồi Refresh Token hiện tại. |
| `GET` | `/api/auth/me` | Authenticated | Lấy thông tin tài khoản, vai trò, phòng ban đang đăng nhập. |

### 2.2. Cổng Khách hàng (`/api/portal`, `/api/chat`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/portal/policies` | Public | Tra cứu chính sách hiện hành (hạn đổi trả, RMA, thời hạn SLA khiếu nại). |
| `GET` | `/api/portal/kb-documents` | Public | Tra cứu kho tri thức & FAQ công khai. |
| `GET` | `/api/portal/stats` | Public | Thống kê tổng quan trang chủ hỗ trợ. |
| `GET` | `/api/portal/orders`, `/orders/{code}` | `CUSTOMER` / Staff | Danh sách & chi tiết đơn hàng thuộc quyền sở hữu của khách. |
| `GET` / `POST` | `/api/portal/refunds` | `CUSTOMER` / Staff | Danh sách & tạo yêu cầu hoàn tiền (có kiểm tra cửa sổ đổi trả, chống trùng hoàn tiền). |
| `POST` | `/api/portal/refunds/{code}/provide-order` | `CUSTOMER` | Bổ sung mã đơn hàng và đánh thức `Wait` `REFUND_ORDER_CODE`. |
| `POST` | `/api/portal/refunds/{code}/provide-evidence` | `CUSTOMER` | Bổ sung bằng chứng và đánh thức `Wait` `REFUND_EVIDENCE`. |
| `POST` | `/api/portal/refunds/{code}/ship-return` | `CUSTOMER` | Cập nhật mã vận đơn khi khách gửi trả hàng hoàn (RMA bước 2). |
| `POST` | `/api/portal/refunds/{code}/cancel` | `CUSTOMER` | Khách tự hủy yêu cầu hoàn tiền khi chưa duyệt chi trả. |
| `GET` / `POST` | `/api/portal/warranties`, `/warranties/claims` | `CUSTOMER` / Staff | Tra cứu thiết bị bảo hành & tạo phiếu bảo hành (chặn đơn đã hoàn tiền/trả hàng). |
| `POST` | `/api/portal/warranties/claims/{caseCode}/cancel` | `CUSTOMER` | Khách tự hủy phiếu bảo hành khi còn ở trạng thái `CREATED`. |
| `GET` / `POST` | `/api/portal/complaints` | `CUSTOMER` / Staff | Xem lịch sử & tạo khiếu nại (Backend tự động phân loại `severity` & `department` và kích hoạt `L08`). |
| `POST` | `/api/portal/complaints/{code}/cancel` | `CUSTOMER` | Khách tự hủy khiếu nại khi chưa hoàn tất. |
| `POST` | `/api/portal/uploads` | Authenticated | Tải lên ảnh/PDF bằng chứng (tối đa 5 MB), trả về URL có chữ ký HMAC. |
| `POST` | `/api/chat/start`, `/send`, `/escalate` | Public / Customer | Khởi tạo phiên Live Chat (lazy ticket creation), gửi tin nhắn AI, yêu cầu chuyển nhân viên. |
| `GET` | `/api/chat/history/{convId}`, `/sessions` | Public / Customer | Xem lịch sử tin nhắn và danh sách phiên trò chuyện. |

### 2.3. Không gian Nhân viên & Điều hành (`/api/staff`, `/api/agent`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/staff/dashboard/stats` | Staff Roles | Thống kê KPI theo vai trò & phòng ban. |
| `GET` | `/api/agent/tickets`, `/agent/tickets/{id}` | Staff Roles | Danh sách (lọc AI vs Staff) & chi tiết ticket kèm hội thoại, logs. |
| `POST` | `/api/agent/tickets/{id}/generate-ai-draft`, `/send-resolution` | Staff Roles | Sinh bản nháp AI và gửi phản hồi giải quyết cho khách. |
| `POST` | `/api/staff/tickets/{id}/resolve`, `/close` | Staff Roles | Đánh dấu đã giải quyết hoặc đóng thủ công ticket (tự đồng bộ đóng khiếu nại liên kết & giảm tải nhân viên). |
| `POST` | `/api/staff/refunds/{id}/approve`, `/reject`, `/approve-return`, `/confirm-return-received`, `/inspect-return` | `ACCOUNTING`, `WAREHOUSE`, `TEAM_LEAD`, `MANAGER`, `ADMIN` | Phê duyệt hoàn tiền trực tiếp hoặc xử lý quy trình RMA 4 bước. |
| `POST` | `/api/staff/complaints/{code}/resolve` | `LEGAL`, `MANAGER`, `ADMIN`, Dept Staff | Hoàn tất xử lý khiếu nại & đánh thức `Wait` `L08`. |
| `GET` / `POST` | `/api/staff/warranty-cases`, `/warranty-cases/{id}/complete` | `TECH`, `MANAGER`, `ADMIN` | Quản lý và hoàn tất phiếu bảo hành `L10`. |
| `GET` / `POST` | `/api/staff/faq-drafts`, `/{id}/approve`, `/{id}/reject` | `MANAGER`, `ADMIN`, `TEAM_LEAD` | Duyệt bản nháp FAQ từ `L18` và nạp vào Qdrant. |
| `GET` / `PATCH` | `/api/staff/fraud-signals`, `/{id}` | Staff Roles | Theo dõi & xử lý tín hiệu gian lận từ `L20`. |
| `GET` / `POST` | `/api/staff/messages/outbound-status`, `/{id}/retry` | Staff Roles | Giám sát trạng thái giao tin đa kênh (`L15`) và gửi lại tin thất bại. |
| `GET` / `PATCH` | `/api/staff/me/duty` | Staff Roles | Bật/tắt trạng thái trực ca (`on_duty`) cho định tuyến tự động `L14`. |
| `GET` | `/api/staff/qa/overview`, `/api/reports/dashboard`, `/api/staff/health-checks` | Staff Roles | Bảng điều khiển QA (`L11`), báo cáo (`L12`), sức khỏe hệ thống (`L00`). |

### 2.4. Quản trị Hệ thống (`/api/admin`)

> Tất cả endpoint `/api/admin/**` yêu cầu vai trò `ADMIN`.

| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/admin/stats`, `/departments` | Tổng quan hệ thống & danh mục phòng ban. |
| `GET` / `POST` / `PUT` | `/api/admin/staff`, `/staff/{id}`, `/staff/{id}/role` | Quản lý danh sách nhân viên, tạo mới, cập nhật thông tin & vai trò. |
| `POST` / `PATCH` | `/api/admin/staff/{id}/toggle-status`, `/staff/{id}/capacity` | Khóa/mở tài khoản & điều chỉnh `max_load` nhân viên. |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/sla-rules` | Quản lý quy tắc thời hạn SLA theo độ ưu tiên & danh mục. |
| `GET` / `PUT` | `/api/admin/policies` | Đọc và cập nhật chính sách hệ thống (`SystemPolicy`: hạn đổi trả, ngưỡng duyệt hoàn tiền, RMA, SLA khiếu nại). |
| `GET` / `POST` | `/api/admin/gemini-pool`, `/gemini-pool/reset` | Giám sát trạng thái từng Gemini API Key (cooldown/hits/errors) và reset pool. |

### 2.5. Tích hợp n8n & Internal Services (`/api/n8n`, `/api/payments`, `/api/gemini-proxy`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/n8n/ping` | `N8N` | Kiểm tra kết nối & xác thực `X-API-Key`. |
| `POST` | `/api/n8n/tickets` | `N8N` | Tiếp nhận đa kênh (`L01`): chống trùng `externalMessageId`, tự đánh thức `Wait` session và trả `waitResumed`. |
| `GET` / `POST` | `/api/n8n/messages/pending`, `/messages/{id}/delivery` | `N8N` | Hàng đợi giao tin & callback cập nhật trạng thái `SENT`/`FAILED` (`L15`). |
| `POST` / `GET` | `/api/n8n/orders/verify`, `/orders/recent` | `N8N` | Xác minh đơn hàng & gợi ý đơn gần nhất (`L13`/`L09`/`L10`). |
| `POST` / `GET` | `/api/n8n/wait-sessions`, `/wait-sessions/recent` | `N8N` | Đăng ký `$execution.resumeUrl` cho các node `Wait` (`L08`/`L09`/`L10`). |
| `GET` / `POST` | `/api/n8n/staff/available`, `/tickets/{id}/assign` | `N8N` | Lấy danh sách nhân viên trực & gán phụ trách (`L14`). |
| `POST` | `/api/n8n/sla/events`, `/fraud-signals`, `/tickets/{id}/ai-notes` | `N8N` | Ghi nhận sự kiện SLA (`L07`), gian lận (`L20`), ghi chú AI (`L19`). |
| `PUT` / `GET` / `POST` | `/api/n8n/shop/orders/bulk`, `/external-orders` | `N8N` | Đồng bộ dữ liệu đơn hàng & bảo hành (`L17`). |
| `ANY` | `/api/gemini-proxy/**` | API Key / `N8N` | Proxy xoay vòng & failover tự động nhiều Gemini API Key. |

---

## 3. Ma trận Phân quyền (RBAC Matrix)

| Vai trò | `/user/*` | `/staff/tickets` & `/chat` | Hoàn tiền (`L09`) | Bảo hành (`L10`) | Khiếu nại (`L08`) | Báo cáo / QA / KB | `/admin/*` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `CUSTOMER` | ✅ | ❌ | Tự tạo / Tự hủy / RMA gửi trả | Tự tạo / Tự hủy | Tự tạo / Tự hủy | FAQ công khai | ❌ |
| `AGENT` (`SUPPORT`/`SALES`/`DELIVERY`/`WAREHOUSE`) | — | ✅ (Theo phòng) | Xem / Kho RMA (`WAREHOUSE`) | ❌ | Theo phòng | ❌ | ❌ |
| `AGENT` (`ACCOUNTING`) | — | ✅ (Phòng Kế toán) | ✅ Duyệt & đối soát | ❌ | Khiếu nại thanh toán | ❌ | ❌ |
| `TECHNICIAN` (`TECH`) | — | ✅ (Phòng Kỹ thuật) | ❌ | ✅ Tiếp nhận & hoàn tất | Khiếu nại sản phẩm | ❌ | ❌ |
| `LEGAL` (`LEGAL`) | — | ✅ (Ban Pháp chế) | ❌ | ❌ | ✅ Xử lý khiếu nại | ❌ | ❌ |
| `TEAM_LEAD` | — | ✅ | ✅ Duyệt cấp Team Lead | ✅ | ✅ | Duyệt FAQ | ❌ |
| `MANAGER` | — | ✅ Toàn bộ | ✅ Duyệt mọi cấp | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Toàn bộ | ❌ |
| `ADMIN` | ✅ | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Toàn bộ |
