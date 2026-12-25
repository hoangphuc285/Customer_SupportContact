# Danh mục & Tài liệu 22 Luồng Tự động hóa n8n (`L00`–`L21`)

Toàn bộ 22 workflow trong thư mục [`n8n_workflows/`](../n8n_workflows/) được chuẩn hóa tên tệp ASCII `.json` (tương thích hoàn toàn Linux/macOS/Windows) và phân màu trực quan theo 6 nhóm giai đoạn:

- 🟦 **Xanh dương:** Tiếp nhận / Trigger
- 🟪 **Tím:** Tra cứu DB, xử lý nghiệp vụ & điều kiện
- 🟩 **Xanh lá:** AI / Gemini / Qdrant RAG
- 🟧 **Cam:** Chờ duyệt / Chờ khách / Điều phối nhân viên (`Wait`, `L14`)
- 🟨 **Vàng:** Gửi thông báo, hoàn tất & báo cáo
- 🟥 **Đỏ:** Lỗi hệ thống, từ chối, gian lận & leo thang (`L00`, `L06`, `L20`)

---

## 1. Bảng tổng hợp 22 Workflow

| Mã | Tệp JSON | Trigger chính | Nhiệm vụ cốt lõi |
|---|---|---|---|
| **L00** | `L00_Error_Handler_Health.json` | Error Trigger + Schedule | Bắt lỗi toàn cục mọi workflow, kiểm tra sức khỏe Backend/MySQL/Qdrant/LLM/Telegram, cảnh báo Admin & báo cáo lỗi hằng ngày. |
| **L01** | `L01_Omnichannel_Intake.json` | Webhook (`intake-omnichannel`) + Gmail Trigger + Telegram Trigger | Tiếp nhận tin nhắn đa kênh, tải ảnh Telegram qua `getFile` → Google Drive, gọi Backend tạo/gộp Ticket & đánh thức `Wait` session, chuyển `L02` hoặc callback CSAT sang `L16`. |
| **L02** | `L02_Intent_Sentiment.json` | Sub-workflow (từ `L01`) | Phân loại Ý định (`FAQ`, `ORDER_STATUS`, `REFUND`, `WARRANTY`, `COMPLAINT`, `PRODUCT_INFO`, `OTHER`), Cảm xúc, Độ khẩn cấp; kích hoạt `L03`, `L06` và điều phối nhánh nghiệp vụ. |
| **L03** | `L03_Multilingual.json` | Sub-workflow (từ `L02`, `L05`, `L15`) | Nhận diện ngôn ngữ, dịch chiều vào (`in`) sang tiếng Việt để xử lý nội bộ và dịch chiều ra (`out`) về ngôn ngữ gốc của khách hàng. |
| **L04** | `L04_KB_Ingestion.json` | Webhook / Manual / Drive | Đọc tài liệu tri thức, chunking, tạo embedding và nạp/cập nhật vào Qdrant (`vku_knowledge`) & bảng `kb_documents`. |
| **L05** | `L05_FAQ_RAG_AutoReply.json` | Sub-workflow (từ `L02`) | Truy vấn Qdrant RAG + Gemini để tự động trả lời FAQ; nếu độ tin cậy thấp sẽ ghi nhận lỗ hổng tri thức (`knowledge_gaps`), báo khách qua `L15` và chuyển nhân viên (`L14` + `L19`). |
| **L06** | `L06_Escalation_Risk_Detection.json` | Sub-workflow (từ `L01`, `L02`) | Phát hiện từ khóa rủi ro cao (pháp lý, truyền thông, giận dữ cực độ), nâng ưu tiên lên `P1`, ghi `escalation_events` và cảnh báo khẩn cấp. |
| **L07** | `L07_SLA_Monitor.json` | Schedule Trigger | Quét các ticket sắp quá hạn (≥80%) và đã vi phạm SLA (>100% / >150%), chống gửi trùng qua cờ `should_alert`, nhắc nhân viên phụ trách & báo quản lý. |
| **L08** | `L08_Complaint_Management.json` | Sub-workflow (`L02`) + Webhook Portal | Tiếp nhận & phân loại khiếu nại theo mức độ (`CRITICAL`/`MAJOR`/`MINOR`), tra cứu đơn/hoàn tiền liên quan, gửi phòng ban, báo mã khiếu nại cho khách qua `L15` và chờ xử lý. |
| **L09** | `L09_Refund.json` | Sub-workflow (`L02`) + Webhook Portal | Kiểm tra điều kiện đổi trả, xác minh đơn (`L13`), đồng bộ dữ liệu (`L17`), kiểm tra gian lận (`L20`), thu thập mã đơn/ảnh bằng chứng qua `Wait`, phân cấp duyệt (`AUTO`/`TEAM_LEAD`/`MANAGER`), chi trả & báo khách qua `L15`/`L21`. |
| **L10** | `L10_Warranty.json` | Sub-workflow (`L02`) + Webhook Portal | Xác minh Serial/mã đơn (có `Wait` nếu thiếu), kiểm tra hạn bảo hành & trạng thái đơn (chặn đơn đã hoàn tiền), tạo phiếu bảo hành (`warranty_cases`), theo dõi tiến độ sửa chữa và báo khách qua `L15`/`L21`. |
| **L11** | `L11_Support_QA.json` | Schedule Trigger | Đánh giá chất lượng hội thoại của AI & nhân viên (điểm `qa_scores`), cảnh báo Supervisor khi phát hiện điểm vi phạm nghiêm trọng. |
| **L12** | `L12_Reporting.json` | Schedule Trigger | Tổng hợp KPI vận hành (số lượng ticket, tỷ lệ tự động hóa, SLA, CSAT, lỗ hổng tri thức), gửi báo cáo điều hành qua Email & Telegram. |
| **L13** | `L13_Order_Status.json` | Sub-workflow (`L02`) | Trích xuất mã đơn, xác minh quyền sở hữu qua `/api/n8n/orders/verify` (hoặc gợi ý 3 đơn gần nhất), soạn phản hồi trạng thái vận chuyển và gửi qua `L15`. |
| **L14** | `L14_Department_Routing.json` | Sub-workflow (`L05`, `L08`, `L15`, ...) | Chọn phòng ban & nhân viên đang trực (`on_duty = 1`) có `current_load` thấp nhất, gán ticket qua `/api/n8n/tickets/{id}/assign` và thông báo Telegram cho người phụ trách. |
| **L15** | `L15_Outbound_Dispatcher.json` | Sub-workflow + Webhook (`outbound-reply`) + Schedule (retry 1m) | Cổng giao tin tập trung ra Telegram (hỗ trợ cả bàn phím Inline 1–5 sao CSAT), Email SMTP, Web/LiveChat; tự động retry tối đa 3 lần và báo `L14` nếu gửi lỗi vĩnh viễn. |
| **L16** | `L16_CSAT_AutoClose.json` | Schedule + Sub-workflow (callback `csat:` từ `L01`) | Gửi khảo sát CSAT sau khi giải quyết ticket, nhắc lại nếu chưa phản hồi, nhận điểm đánh giá 1–5 sao, hỏi lý do nếu điểm thấp và tự động đóng ticket quá hạn. |
| **L17** | `L17_Shop_Data_Sync.json` | Schedule + Sub-workflow (on-demand từ `L09`/`L10`) | Đồng bộ đơn hàng và dữ liệu bảo hành từ kho/shop ngoài vào `orders` & `warranties` qua `/api/n8n/shop/*`. |
| **L18** | `L18_Knowledge_Gap_to_FAQ.json` | Schedule Trigger | Gom cụm các câu hỏi AI chưa trả lời được (`knowledge_gaps`), nhờ AI soạn bản nháp FAQ (`faq_drafts`), gửi quản lý duyệt và tự động nạp vào RAG (`L04`) khi được duyệt. |
| **L19** | `L19_Summary_Agent_Assist.json` | Sub-workflow (`L05`, `L09`, ...) + Webhook Portal | Tóm tắt toàn bộ ngữ cảnh hội thoại + đề xuất hướng xử lý cho nhân viên, lưu vào `ticket_ai_notes` và gửi tóm tắt Telegram cho người phụ trách. |
| **L20** | `L20_Fraud_Abuse_Detection.json` | Schedule + Sub-workflow (từ `L09`/`L10`) | Phân tích hành vi bất thường (tần suất hoàn tiền/bảo hành cao, trùng lặp thiết bị/đơn hàng), lưu `fraud_signals` và cảnh báo bộ phận kiểm soát. |
| **L21** | `L21_Proactive_Notification.json` | Sub-workflow (`L09`, `L10`, ...) + Webhook | Phát thông báo chủ động đa kênh (In-app Portal + Email) theo tùy chọn nhận tin (`notify_opt_in`) của từng khách hàng. |

---

## 2. Cấu hình Credentials trong n8n

Sau khi import 22 file JSON vào n8n, tạo và gắn các Credentials tương ứng:

| Tên Credential | Loại | Cấu hình chuẩn (Docker Network) |
|---|---|---|
| `MySQL account` | MySQL | Host: `mysql`, Port: `3306`, Database: `customer_support`, User/Pass theo `.env` |
| `Header Auth account` | HTTP Header Auth | Name: `X-API-Key`, Value: khớp với `N8N_API_KEY` trong `.env` |
| `Google Gemini(PaLM) Api account` | Google Gemini (PaLM) | API Key từ Google AI Studio (hoặc trỏ qua `/api/gemini-proxy/v1beta` nếu dùng pool key) |
| `Telegram account` | Telegram API | Bot Token tạo từ `@BotFather` |
| `SMTP account` | SMTP | Host: `smtp.gmail.com`, Port: `465` (SSL/TLS) hoặc `587`, User: Gmail, Pass: App Password 16 ký tự |
| `Gmail account` | Gmail OAuth2 | OAuth2 Client ID/Secret từ Google Cloud Console (dùng cho `Gmail Trigger` ở `L01`) |
| `Google Drive account` | Google Drive OAuth2 | Dùng để lưu tệp đính kèm từ `L01` |
| `QdrantApi account` | Qdrant API | URL: `http://qdrant:6333` |

---

## 3. Lưu ý triển khai Telegram 2 chiều (Local vs Production VPS)

- **Yêu cầu HTTPS của Telegram:** Node `Telegram Trigger` trong `L01` sử dụng cơ chế **Webhook (`setWebhook`)**, bắt buộc `WEBHOOK_URL` phải là **domain HTTPS công khai** (ví dụ `https://lotuscaree.ddns.net/`).
- **Quy tắc 1 Bot — 1 Webhook:** Telegram chỉ cho phép mỗi Bot Token đăng ký **1 URL Webhook duy nhất**.
  - **Trên VPS (Production):** Cấu hình `N8N_WEBHOOK_URL=https://<domain-https>/` trong `/opt/cd2/.env`, reverse proxy `/webhook/*` → `127.0.0.1:5678`, bật node `Telegram Trigger` và Publish `L01`.
  - **Trên máy Local (`http://localhost:5678`):** Giữ node `Telegram Trigger` ở trạng thái `Disabled` (nếu không dùng HTTPS tunnel) để tránh xung đột webhook với VPS và đảm bảo Web Chat / Gmail Trigger trong `L01` vẫn hoạt động bình thường.
- **Khuyến nghị chịu lỗi cho node Email ở `L08`:** Đặt `Settings → On Error = Continue` trên node `Gmail / Email - Gửi phòng ban` để lỗi giới hạn quota SMTP tạm thời không chặn luồng gửi mã khiếu nại qua `L15`.
