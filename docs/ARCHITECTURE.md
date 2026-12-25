# Kiến trúc Hệ thống — LotusCare Omnichannel CSKH

Tài liệu này mô tả kiến trúc tổng thể, thành phần dịch vụ, các luồng xử lý cốt lõi và mô hình dữ liệu của nền tảng **LotusCare**.

---

## 1. Kiến trúc tổng thể (High-Level Architecture)

```mermaid
flowchart TB
    subgraph Channels["Kênh tương tác khách hàng & Nội bộ"]
        WEB["Web Portal\n(/user, /staff, /admin)"]
        CHAT["Live Chat AI 24/7\n(/user/chat)"]
        TG["Telegram Bot\n(2 chiều: Khách & Nội bộ)"]
        GMAIL["Email / Gmail\n(Inbound & OTP SMTP)"]
    end

    subgraph Edge["Reverse Proxy & TLS"]
        CADDY["Caddy HTTPS\n(/api/*, /webhook/*, /*)"]
    end

    subgraph App["Tầng ứng dụng (Docker Network)"]
        FE["Frontend\nNext.js 14 (React 18 + Tailwind)"]
        BE["Backend Core\nSpring Boot 4.1.1 (Java 21)"]
        N8N["Automation Engine\nn8n (22 Workflows L00–L21)"]
    end

    subgraph Data["Tầng dữ liệu & AI"]
        MYSQL[("MySQL 8.4\ncustomer_support")]
        QDRANT[("Qdrant Vector DB\nvku_knowledge")]
        UPLOADS[("Uploads Volume\n(HMAC Signed URLs)")]
        GEMINI["Google Gemini API\n(Multi-Key Failover Pool)"]
    end

    WEB & CHAT --> CADDY
    TG -->|"HTTPS Webhook /webhook/*"| CADDY
    CADDY -->|"/*"| FE
    CADDY -->|"/api/*"| BE
    CADDY -->|"/webhook/*"| N8N

    FE -->|"REST API + JWT Bearer"| BE
    BE <-->|"REST (X-API-Key) & Webhooks"| N8N
    GMAIL <-->|"OAuth2 Trigger / SMTP"| N8N
    BE -->|"Gmail SMTP (OTP)"| GMAIL
    N8N -->|"Telegram Bot API"| TG

    BE --> MYSQL
    BE --> UPLOADS
    N8N --> MYSQL
    N8N --> QDRANT
    BE -->|"Round-Robin / Failover"| GEMINI
    N8N -->|"/api/gemini-proxy/**"| BE
```

---

## 2. Thành phần dịch vụ (Service Topology)

| Dịch vụ | Công nghệ | Container | Vai trò chính |
|---|---|---|---|
| **Frontend** | Next.js 14.2, React 18, TypeScript 5, Tailwind CSS 3 | `support-frontend` | Giao diện Cổng Khách hàng (`/user/*`), Không gian Nhân viên (`/staff/*`), Bảng điều khiển Quản trị (`/admin/*`). Tự động làm mới JWT access token qua interceptor. |
| **Backend Core** | Java 21, Spring Boot 4.1.1, Spring Security 7, Spring Data JPA | `support-backend` | REST API trung tâm (24 Controller, 24 Service, 31 Entity), xác thực JWT + Email OTP, RBAC đa phòng ban, kiểm soát gian lận/chính sách hoàn tiền & RMA, quản lý `N8nWaitSession`, Gemini Key Pool Proxy, ký URL tệp bằng chứng HMAC. |
| **Automation Engine** | n8n (`n8nio/n8n:latest`) | `support-n8n` | Điều phối 22 luồng nghiệp vụ tự động (`L00`–`L21`): tiếp nhận đa kênh, phân loại AI, RAG FAQ, khiếu nại, hoàn tiền, bảo hành, định tuyến phòng ban, gửi tin đa kênh, CSAT, QA, giám sát SLA và báo cáo. |
| **Relational DB** | MySQL 8.4 (`utf8mb4_unicode_ci`) | `support-mysql` | Lưu trữ toàn bộ dữ liệu giao dịch, tài khoản, đơn hàng, bảo hành, hoàn tiền, khiếu nại, ticket, hội thoại, chính sách và audit logs. |
| **Vector DB** | Qdrant (`qdrant/qdrant:latest`) | `support-qdrant` | Lưu embedding kho tri thức doanh nghiệp (`vku_knowledge`) phục vụ tìm kiếm ngữ nghĩa RAG cho luồng `L04`/`L05`. |
| **DB Admin** | phpMyAdmin | `support-phpmyadmin` | Giao diện quản trị và kiểm tra MySQL nội bộ (cổng `8081`). |

---

## 3. Các luồng nghiệp vụ trọng tâm

### 3.1. Luồng Tiếp nhận Đa kênh & Đánh thức `Wait` (`L01` → `L02` → Nghiệp vụ → `L15`)

```mermaid
sequenceDiagram
    actor KH as Khách hàng (Web / Telegram / Email)
    participant L01 as n8n L01 Intake
    participant BE as Backend (/api/n8n/tickets)
    participant L02 as n8n L02 Intent & Sentiment
    participant BIZ as L05/L08/L09/L10/L13
    participant L15 as n8n L15 Outbound

    KH->>L01: Gửi tin nhắn / Ảnh đính kèm
    alt Tệp đính kèm từ Telegram
        L01->>L01: Telegram getFile -> Upload Google Drive
    end
    L01->>BE: POST /api/n8n/tickets (channel, senderId, message, attachments)
    BE->>BE: Chống trùng externalMessageId, tạo/gộp Ticket
    BE->>BE: Kiểm tra N8nWaitSession đang WAITING (mã đơn / Serial / bằng chứng)
    alt Có Wait session đang chờ
        BE-->>BIZ: POST $execution.resumeUrl (đánh thức luồng L09/L10)
        BE-->>L01: { waitResumed: true }
    else Không có Wait session
        BE-->>L01: { ticketId, ticketCode, newTicket, waitResumed: false }
        L01->>L02: Phân loại Intent, Sentiment, Urgency (+ L03 dịch nếu cần)
        L02->>BIZ: Điều phối đúng luồng chuyên trách
        BIZ->>L15: Gửi phản hồi qua kênh gốc của khách
        L15-->>KH: Trả lời qua Web / Telegram / Email
    end
```

### 3.2. Quy trình Trả hàng & Hoàn tiền RMA 4 bước (`L09` + Backend Guard)

```mermaid
stateDiagram-v2
    [*] --> PENDING_APPROVAL: Khách tạo yêu cầu hoàn tiền
    PENDING_APPROVAL --> APPROVED: Không cần trả hàng / Duyệt thẳng
    PENDING_APPROVAL --> RETURN_APPROVED: Nhân viên duyệt nhận hàng hoàn (RMA)
    PENDING_APPROVAL --> REJECTED: Từ chối thẩm định
    PENDING_APPROVAL --> CANCELLED: Khách tự hủy yêu cầu

    RETURN_APPROVED --> ITEM_SHIPPED: Khách gửi vận đơn trả hàng
    RETURN_APPROVED --> CANCELLED: Khách tự hủy
    ITEM_SHIPPED --> ITEM_RECEIVED: Kho xác nhận đã nhận hàng hoàn
    ITEM_RECEIVED --> APPROVED: Kiểm định ĐẠT -> Chi trả
    ITEM_RECEIVED --> REJECTED: Kiểm định KHÔNG ĐẠT -> Đóng yêu cầu

    APPROVED --> PAID: Cổng thanh toán chi trả hoàn tất
    PAID --> [*]: Khóa hoàn tiền lặp & khóa bảo hành đơn đã hoàn
```

- **Chính sách động (`SystemPolicy`):** Ngưỡng tự động duyệt (`refundAutoMaxAmount`), ngưỡng Team Lead (`refundTeamLeadMaxAmount`), số ngày đổi trả (`returnWindowDays`), bật/tắt RMA (`rmaEnabled`) và SLA khiếu nại đều cấu hình trực tiếp tại `/admin` mà không cần sửa code.
- **Bảo vệ chống gian lận & trùng lặp:** Backend chặn hoàn tiền lặp cho đơn đã `REFUNDED`/`RETURNED` hoặc đã có phiếu đang mở, chặn đăng ký bảo hành trên đơn đã hoàn tiền/trả hàng, và chỉ tự động mở phiếu đối soát `PAYMENT` nếu khách phản hồi *"tiền chưa về"* sau khi đã `APPROVED`/`PAID`.

### 3.3. Xác thực Email OTP khi Đăng ký Tài khoản

```mermaid
sequenceDiagram
    actor U as Khách hàng (/register)
    participant BE as AuthService + EmailVerificationService
    participant DB as MySQL (email_verification_tokens)
    participant SMTP as Gmail SMTP

    U->>BE: POST /api/auth/register (fullName, email, phone, password)
    BE->>DB: Kiểm tra email chưa tồn tại + cooldown 60s + tối đa 5 lần/giờ
    BE->>DB: Lưu mật khẩu (BCrypt) & OTP 6 số (BCrypt), TTL 10 phút
    BE->>SMTP: Gửi email HTML mã OTP 6 chữ số
    BE-->>U: { verificationRequired: true, expiresInSeconds: 600 }
    U->>BE: POST /api/auth/register/verify (email, otp)
    BE->>DB: Đối chiếu BCrypt OTP (khóa sau 5 lần nhập sai)
    BE->>DB: Tạo/liên kết Customer + Tạo UserAccount + Xóa token tạm
    BE-->>U: 201 Created + JWT Access & Refresh Token (tự đăng nhập)
```

### 3.4. Gemini Multi-Key Failover Proxy (`/api/gemini-proxy/**`)

- Cho phép cấu hình danh sách nhiều API Key (`GEMINI_API_KEYS=key1,key2,...`) từ nhiều dự án Google Cloud khác nhau.
- Sử dụng chiến lược **Round-Robin** kết hợp tự động xoay vòng (failover) và tạm đưa key vào trạng thái **cooldown** khi gặp `429 Too Many Requests` / `403` / `503`.
- Quản trị viên theo dõi sức khỏe từng key và reset pool trực tiếp tại `/admin` (`GET /api/admin/gemini-pool`, `POST /api/admin/gemini-pool/reset`).

---

## 4. Mô hình Cơ sở Dữ liệu (MySQL 8.4)

Hệ thống gồm **30 bảng vật lý** (27 bảng khởi tạo trong [database/schema.sql](../database/schema.sql) + các bảng quản trị chính sách/OTP/đồng bộ tự động cập nhật bởi Hibernate JPA), chia thành 5 phân hệ:

| Phân hệ | Các bảng chính |
|---|---|
| **Định danh & Bảo mật** | `user_accounts`, `refresh_tokens`, `email_verification_tokens`, `customers`, `staff`, `departments` |
| **Hội thoại & Ticket Đa kênh** | `tickets`, `messages`, `attachments`, `notifications`, `n8n_wait_sessions`, `ticket_ai_notes` |
| **Thương mại & Hậu mãi** | `orders`, `order_items`, `external_orders`, `warranties`, `warranty_cases`, `refunds`, `complaints`, `sync_state` |
| **Tri thức & AI / RAG** | `kb_documents`, `knowledge_gaps`, `faq_drafts` |
| **Vận hành, SLA, QA & Kiểm soát** | `sla_rules`, `system_policies`, `escalation_events`, `qa_scores`, `fraud_signals`, `health_checks`, `audit_logs` |

---

## 5. Mô hình An toàn & Kiểm soát Truy cập (RBAC)

- **Phân tách vai trò:** `CUSTOMER`, `AGENT`, `TECHNICIAN`, `LEGAL`, `TEAM_LEAD`, `MANAGER`, `ADMIN`, và vai trò kỹ thuật `N8N` (xác thực qua `X-API-Key`).
- **Bảo vệ IDOR:** Mọi endpoint `/api/portal/**` xác minh quyền sở hữu tài nguyên theo `customerId` của `AccountPrincipal` trong JWT.
- **Bảo vệ tệp tải lên:** Chỉ chấp nhận ảnh/PDF hợp lệ (kiểm tra magic bytes + giới hạn dung lượng), tên file UUID chống path traversal, và cấp phát link tải có chữ ký **HMAC-SHA256 kèm thời hạn** (`/api/uploads/{filename}?exp=...&sig=...`).
- **Chống SSRF trên Wait Resume:** `N8nWaitSessionService` chuẩn hóa mọi `resume_url` về origin nội bộ `n8n.base-url` (`http://n8n:5678`) và chỉ chấp nhận đường dẫn `/webhook-waiting/` hoặc `/webhook-test-waiting/`.
