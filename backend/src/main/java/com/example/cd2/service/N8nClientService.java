package com.example.cd2.service;

import tools.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/**
 * Service ket noi backend voi cac webhook cua n8n workflows (L01 -> L11).
 */
@Service
public class N8nClientService {

    private static final Logger log = LoggerFactory.getLogger(N8nClientService.class);

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    @Value("${n8n.base-url:http://localhost:5678}")
    private String n8nBaseUrl;

    public N8nClientService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public void triggerIntakeOmnichannel(Map<String, Object> payload) {
        sendAsync("/webhook/intake-omnichannel", payload, "L01_Intake");
    }

    public void triggerAutoReply(Map<String, Object> payload) {
        sendAsync("/webhook/auto-reply-ticket", payload, "L05_AutoReply");
    }

    public void triggerEscalation(Map<String, Object> payload) {
        sendAsync("/webhook/escalation-check", payload, "L06_Escalation");
    }

    public void triggerComplaint(Map<String, Object> payload) {
        sendAsync("/webhook/complaint-intake", payload, "L08_Complaint");
    }

    public void triggerRefund(Map<String, Object> payload) {
        sendAsync("/webhook/refund-intake", payload, "L09_Refund");
    }

    public void triggerWarranty(Map<String, Object> payload) {
        sendAsync("/webhook/warranty-intake", payload, "L10_Warranty");
    }

    public void triggerKbIngest(Map<String, Object> payload) {
        sendAsync("/webhook/kb-ingest-trigger", payload, "L04_KBIngestion");
    }

    public void triggerSlaMonitor(Map<String, Object> payload) {
        sendAsync("/webhook/sla-monitor", payload != null ? payload : Map.of(), "L07_SLA_Monitor");
    }

    public boolean triggerSlaMonitorSync(Map<String, Object> payload) {
        return sendSync("/webhook/sla-monitor", payload != null ? payload : Map.of(), "L07_SLA_Monitor");
    }

    public void triggerSupportQa(Map<String, Object> payload) {
        sendAsync("/webhook/support-qa", payload != null ? payload : Map.of(), "L11_Support_QA");
    }

    public boolean triggerSupportQaSync(Map<String, Object> payload) {
        return sendSync("/webhook/support-qa", payload != null ? payload : Map.of(), "L11_Support_QA");
    }

    public void triggerReporting(Map<String, Object> payload) {
        sendAsync("/webhook/reporting", payload != null ? payload : Map.of(), "L12_Reporting");
    }

    public boolean triggerReportingSync(Map<String, Object> payload) {
        return sendSync("/webhook/reporting", payload != null ? payload : Map.of(), "L12_Reporting");
    }

    public void triggerImprovementTask(Map<String, Object> payload) {
        sendAsync("/webhook/improvement-task", payload != null ? payload : Map.of(), "L12_ImprovementTask");
    }

    public void triggerStaffResponse(Map<String, Object> payload) {
        log.warn("Bo qua webhook cu /webhook/staff-response (khong ton tai trong bo n8n L00-L21). Chuyen sang L15_Outbound_Dispatcher.");
    }

    public boolean triggerStaffResponseSync(Map<String, Object> payload) {
        log.warn("Bo qua webhook cu /webhook/staff-response (khong ton tai trong bo n8n L00-L21).");
        return false;
    }

    /**
     * Kích hoạt luồng L13_Order_Status để xử lý intent ORDER_STATUS.
     * Payload cần: ticket_id, message, customer_id (tùy chọn), intent = ORDER_STATUS
     */
    public void triggerOrderStatus(Map<String, Object> payload) {
        sendAsync("/webhook/order-status-check", payload != null ? payload : Map.of(), "L13_Order_Status");
    }

    public boolean triggerOrderStatusSync(Map<String, Object> payload) {
        return sendSync("/webhook/order-status-check", payload != null ? payload : Map.of(), "L13_Order_Status");
    }

    public void triggerDepartmentRouting(Map<String, Object> payload) {
        sendAsync("/webhook/department-assign", payload != null ? payload : Map.of(), "L14_Department_Routing");
    }

    public boolean triggerDepartmentRoutingSync(Map<String, Object> payload) {
        return sendSync("/webhook/department-assign", payload != null ? payload : Map.of(), "L14_Department_Routing");
    }

    public void triggerProactiveNotification(Map<String, Object> payload) {
        sendAsync("/webhook/notify-event", payload != null ? payload : Map.of(), "L21_Proactive_Notification");
    }

    public boolean triggerProactiveNotificationSync(Map<String, Object> payload) {
        return sendSync("/webhook/notify-event", payload != null ? payload : Map.of(), "L21_Proactive_Notification");
    }

    public void triggerOutboundDispatch(Map<String, Object> payload) {
        sendAsync("/webhook/outbound-reply", payload != null ? payload : Map.of(), "L15_Outbound_Dispatcher");
    }

    public void triggerFaqReviewAction(Map<String, Object> payload) {
        sendAsync("/webhook/faq-review-action", payload != null ? payload : Map.of(), "L18_Knowledge_Gap_to_FAQ");
    }

    public void resumeWaitingWebhook(String webhookIdOrUrl, Map<String, Object> payload) {
        if (webhookIdOrUrl != null && webhookIdOrUrl.startsWith("http")) {
            sendFullUrlAsync(webhookIdOrUrl, payload, "Resume_Wait_Webhook_Direct");
            return;
        }
        log.warn("Khong the danh thuc n8n Wait node vi thieu resume_url hop le (nhan duoc: {}). Hay su dung N8nWaitSessionService.", webhookIdOrUrl);
    }

    private boolean isAllowedN8nUrl(String fullUrl) {
        if (fullUrl == null || fullUrl.isBlank()) return false;
        try {
            URI baseUri = URI.create(n8nBaseUrl.replaceAll("/+$", ""));
            URI targetUri = URI.create(fullUrl.trim());
            String s = targetUri.getScheme();
            if (s == null || (!s.equalsIgnoreCase("http") && !s.equalsIgnoreCase("https"))) return false;
            int basePort = baseUri.getPort() != -1 ? baseUri.getPort() : ("https".equalsIgnoreCase(baseUri.getScheme()) ? 443 : 80);
            int targetPort = targetUri.getPort() != -1 ? targetUri.getPort() : ("https".equalsIgnoreCase(s) ? 443 : 80);
            return baseUri.getHost() != null && targetUri.getHost() != null
                    && baseUri.getScheme().equalsIgnoreCase(s)
                    && baseUri.getHost().equalsIgnoreCase(targetUri.getHost())
                    && basePort == targetPort;
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    public int sendFullUrlSync(String fullUrl, Object payload, String workflowName) {
        if (!isAllowedN8nUrl(fullUrl)) {
            log.warn("Tu choi goi URL ngoai origin n8n [{}]: {}", workflowName, fullUrl);
            return -1;
        }
        try {
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(fullUrl))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(5))
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                log.info("Da danh thuc n8n [{}] thanh cong: HTTP {}", workflowName, res.statusCode());
            } else {
                log.warn("Danh thuc n8n [{}] that bai HTTP {}: {}", workflowName, res.statusCode(), res.body());
            }
            return res.statusCode();
        } catch (Exception e) {
            log.warn("Loi ket noi khi danh thuc n8n [{}] ({}): {}", workflowName, fullUrl, e.getMessage());
            return -1;
        }
    }

    public void sendFullUrlAsync(String fullUrl, Object payload, String workflowName) {
        if (!isAllowedN8nUrl(fullUrl)) {
            log.warn("Tu choi goi async URL ngoai origin n8n [{}]: {}", workflowName, fullUrl);
            return;
        }
        try {
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(fullUrl))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(5))
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            httpClient.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                    .thenAccept(res -> {
                        if (res.statusCode() >= 200 && res.statusCode() < 300) {
                            log.info("Da danh thuc n8n [{}] thanh cong: {}", workflowName, res.statusCode());
                        } else {
                            log.warn("Danh thuc n8n [{}] that bai {}: {}", workflowName, res.statusCode(), res.body());
                        }
                    })
                    .exceptionally(ex -> {
                        log.warn("Loi ket noi den n8n url ({}): {}", fullUrl, ex.getMessage());
                        return null;
                    });
        } catch (Exception e) {
            log.error("Loi payload: {}", e.getMessage());
        }
    }

    private boolean sendSync(String webhookPath, Object payload, String workflowName) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            String url = n8nBaseUrl + webhookPath;

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(5))
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                log.info("Da kich hoat webhook n8n [{}] thanh cong: {}", workflowName, res.statusCode());
                return true;
            }
            log.warn("Webhook n8n [{}] tra ve ma loi {}: {}", workflowName, res.statusCode(), res.body());
            return false;
        } catch (Exception e) {
            log.warn("Khong the ket noi webhook n8n [{}] ({}): {}", workflowName, n8nBaseUrl + webhookPath, e.getMessage());
            return false;
        }
    }

    private void sendAsync(String webhookPath, Object payload, String workflowName) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            String url = n8nBaseUrl + webhookPath;

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(5))
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            httpClient.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                    .thenAccept(res -> {
                        if (res.statusCode() >= 200 && res.statusCode() < 300) {
                            log.info("Da kich hoat webhook n8n [{}] thanh cong: {}", workflowName, res.statusCode());
                        } else {
                            log.warn("Webhook n8n [{}] tra ve ma loi {}: {}", workflowName, res.statusCode(), res.body());
                        }
                    })
                    .exceptionally(ex -> {
                        log.warn("Khong the gui webhook den n8n [{}] ({}): {}", workflowName, url, ex.getMessage());
                        return null;
                    });
        } catch (Exception e) {
            log.error("Loi serialization payload gui n8n [{}]: {}", workflowName, e.getMessage());
        }
    }
}
