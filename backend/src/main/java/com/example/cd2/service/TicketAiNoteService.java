package com.example.cd2.service;

import com.example.cd2.entity.AuditLog;
import com.example.cd2.entity.Ticket;
import com.example.cd2.entity.TicketAiNote;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.AuditLogRepository;
import com.example.cd2.repository.MessageRepository;
import com.example.cd2.repository.TicketAiNoteRepository;
import com.example.cd2.repository.TicketRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;

/**
 * Nghiep vu Luong 19: L19_Summary_Agent_Assist — Luu va truy xuat ghi chu AI cho ticket.
 */
@Service
public class TicketAiNoteService {

    private static final Logger log = LoggerFactory.getLogger(TicketAiNoteService.class);

    private final TicketAiNoteRepository aiNoteRepo;
    private final TicketRepository ticketRepo;
    private final MessageRepository messageRepo;
    private final AuditLogRepository auditLogRepo;
    private final HttpClient httpClient;

    @Value("${n8n.base-url:http://localhost:5678}")
    private String n8nBaseUrl;

    public TicketAiNoteService(
            TicketAiNoteRepository aiNoteRepo,
            TicketRepository ticketRepo,
            MessageRepository messageRepo,
            AuditLogRepository auditLogRepo) {
        this.aiNoteRepo = aiNoteRepo;
        this.ticketRepo = ticketRepo;
        this.messageRepo = messageRepo;
        this.auditLogRepo = auditLogRepo;
        this.httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    @Transactional
    public Map<String, Object> saveAiNote(Long ticketId, Map<String, Object> body) {
        if (ticketId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thieu ticketId");
        }
        if (body == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thieu noi dung ghi chu AI");
        }

        Ticket ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay ticket id=" + ticketId));

        String summary = firstString(body, "summary");
        if (summary.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thieu summary");
        }

        String sentimentTrend = firstString(body, "sentimentTrend", "sentiment_trend");
        List<Object> nextActions = asList(firstNonNull(body, "nextActions", "next_actions"));
        List<Object> drafts = asList(firstNonNull(body, "drafts"));
        List<Object> risks = asList(firstNonNull(body, "risks"));
        List<Object> policyRefs = asList(firstNonNull(body, "policyRefs", "policy_refs"));

        int messageCount = parseIntOrFallback(
                firstNonNull(body, "messageCount", "message_count"),
                messageRepo.findByTicketIdOrderByCreatedAtAsc(ticketId).size());
        String reason = firstString(body, "reason");
        boolean manualCheckRequired = parseBoolean(firstNonNull(body, "manualCheckRequired", "manual_check_required"));

        TicketAiNote note = new TicketAiNote();
        note.setTicket(ticket);
        note.setSummary(summary);
        note.setSentimentTrend(!sentimentTrend.isEmpty() ? sentimentTrend : null);
        note.setNextActions(nextActions);
        note.setDrafts(drafts);
        note.setRisks(risks);
        note.setPolicyRefs(policyRefs);
        note.setMessageCount(messageCount);
        note.setReason(!reason.isEmpty() ? reason : null);
        note.setManualCheckRequired(manualCheckRequired);

        TicketAiNote saved = aiNoteRepo.save(note);

        AuditLog audit = new AuditLog();
        audit.setWorkflow("L19_Summary_Agent_Assist");
        audit.setEntityType("ticket");
        audit.setEntityId(ticketId);
        audit.setAction("AI_NOTE_GENERATED");
        audit.setActor("AI_L19");
        audit.setDetail(Map.of(
                "noteId", saved.getId(),
                "messageCount", saved.getMessageCount(),
                "manualCheckRequired", saved.isManualCheckRequired(),
                "reason", saved.getReason() != null ? saved.getReason() : ""
        ));
        auditLogRepo.save(audit);

        Map<String, Object> res = toDto(saved, ticket);
        res.put("success", true);
        res.put("exists", true);
        return res;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getLatestAiNote(Long ticketId) {
        Ticket ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay ticket id=" + ticketId));

        Optional<TicketAiNote> latestOpt = aiNoteRepo.findFirstByTicketIdOrderByCreatedAtDescIdDesc(ticketId);
        if (latestOpt.isEmpty()) {
            Map<String, Object> empty = new LinkedHashMap<>();
            empty.put("exists", false);
            empty.put("ticketId", ticketId);
            empty.put("ticketCode", ticket.getTicketCode());
            empty.put("messageCount", messageRepo.findByTicketIdOrderByCreatedAtAsc(ticketId).size());
            empty.put("summary", null);
            empty.put("nextActions", List.of());
            empty.put("drafts", List.of());
            empty.put("risks", List.of());
            empty.put("policyRefs", List.of());
            return empty;
        }

        Map<String, Object> dto = toDto(latestOpt.get(), ticket);
        dto.put("exists", true);
        return dto;
    }

    /**
     * Kich hoat luong L19 tu giao dien quan tri (nut Tom tat).
     */
    public Map<String, Object> triggerAiAssistWebhook(Long ticketId, Map<String, Object> body) {
        Ticket ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay ticket id=" + ticketId));

        String reason = body != null && body.get("reason") != null
                ? String.valueOf(body.get("reason"))
                : "MANUAL_ASSIST";
        String focus = body != null && body.get("focus") != null
                ? String.valueOf(body.get("focus"))
                : "";
        boolean forceRefresh = body != null && parseBoolean(body.get("forceRefresh"));

        String jsonPayload = String.format(
                "{\"ticket_id\":%d,\"reason\":%s,\"focus\":%s,\"force_refresh\":%s}",
                ticket.getId(),
                quoteJson(reason),
                quoteJson(focus),
                forceRefresh);

        String url = (n8nBaseUrl.endsWith("/") ? n8nBaseUrl.substring(0, n8nBaseUrl.length() - 1) : n8nBaseUrl)
                + "/webhook/ai-assist";
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(5))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            boolean ok = resp.statusCode() >= 200 && resp.statusCode() < 300;
            return Map.of(
                    "success", ok,
                    "triggered", ok,
                    "ticketId", ticketId,
                    "statusCode", resp.statusCode(),
                    "message", ok ? "Đã kích hoạt trợ lý AI tóm tắt cho ticket #" + ticket.getTicketCode() : "Không thể kích hoạt L19"
            );
        } catch (Exception ex) {
            log.warn("[L19] Loi goi webhook ai-assist: {}", ex.getMessage());
            return Map.of(
                    "success", false,
                    "triggered", false,
                    "ticketId", ticketId,
                    "message", "Lỗi kết nối n8n webhook ai-assist: " + ex.getMessage()
            );
        }
    }

    private Map<String, Object> toDto(TicketAiNote n, Ticket t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", n.getId());
        m.put("ticketId", t.getId());
        m.put("ticketCode", t.getTicketCode());
        m.put("summary", n.getSummary());
        m.put("sentimentTrend", n.getSentimentTrend());
        m.put("nextActions", n.getNextActions() != null ? n.getNextActions() : List.of());
        m.put("drafts", n.getDrafts() != null ? n.getDrafts() : List.of());
        m.put("risks", n.getRisks() != null ? n.getRisks() : List.of());
        m.put("policyRefs", n.getPolicyRefs() != null ? n.getPolicyRefs() : List.of());
        m.put("messageCount", n.getMessageCount());
        m.put("reason", n.getReason());
        m.put("manualCheckRequired", n.isManualCheckRequired());
        m.put("createdAt", n.getCreatedAt() != null ? n.getCreatedAt().toString() : null);
        m.put("updatedAt", n.getUpdatedAt() != null ? n.getUpdatedAt().toString() : null);
        return m;
    }

    private Object firstNonNull(Map<String, Object> map, String... keys) {
        if (map == null) return null;
        for (String k : keys) {
            if (map.get(k) != null) return map.get(k);
        }
        return null;
    }

    private String firstString(Map<String, Object> map, String... keys) {
        Object val = firstNonNull(map, keys);
        return val == null ? "" : String.valueOf(val).trim();
    }

    @SuppressWarnings("unchecked")
    private List<Object> asList(Object val) {
        if (val instanceof List<?> l) {
            return new ArrayList<>(l);
        }
        return new ArrayList<>();
    }

    private int parseIntOrFallback(Object val, int fallback) {
        if (val == null) return fallback;
        try {
            return Integer.parseInt(String.valueOf(val).trim());
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    private boolean parseBoolean(Object val) {
        if (val == null) return false;
        if (val instanceof Boolean b) return b;
        String s = String.valueOf(val).trim();
        return "true".equalsIgnoreCase(s) || "1".equals(s);
    }

    private String quoteJson(String text) {
        if (text == null) return "\"\"";
        return "\"" + text.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }
}
