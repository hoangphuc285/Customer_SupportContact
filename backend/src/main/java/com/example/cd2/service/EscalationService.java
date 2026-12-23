package com.example.cd2.service;

import com.example.cd2.entity.*;
import com.example.cd2.enums.*;
import com.example.cd2.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class EscalationService {

    private static final Logger log = LoggerFactory.getLogger(EscalationService.class);
    // Khớp từ "kiện" theo nghĩa pháp lý, tránh false-positive với "phụ kiện", "linh kiện", "kiện hàng", "điều kiện"
    private static final Pattern LEGAL_SUIT_PATTERN = Pattern.compile(
            "(?iu)(?<!phụ\\s)(?<!linh\\s)(?<!điều\\s)(?<!diện\\s)\\bkiện\\b(?!\\s*hàng)");

    @Autowired
    private TicketRepository ticketRepository;

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private EscalationEventRepository escalationEventRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private StaffRepository staffRepository;

    @Transactional
    public String evaluateAndProcessEscalation(Long ticketId, String newContent) {
        // 1 & 2. Lấy thông tin Ticket và lịch sử hội thoại
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Ticket với ID: " + ticketId));

        List<Message> historyMessages = messageRepository.findByTicketIdOrderByCreatedAtAsc(ticketId);
        Customer customer = ticket.getCustomer();

        // 3. Quét từ khóa nguy hiểm
        int keywordScore = scanDangerousKeywords(newContent);
        boolean hasLegalRisk = isLegalRisk(newContent);

        // 4. Sentiment Analysis
        int sentimentScore = analyzeSentiment(newContent);

        // 5. Đếm số lần lặp nội dung tương tự trong lịch sử
        int repetitionCount = countRepetitions(historyMessages, newContent);

        // 6. Kiểm tra VIP
        boolean isVip = (customer != null && customer.isVip());
        int vipBonus = isVip ? 20 : 0;

        // 7. Che dữ liệu nhạy cảm
        String maskedContent = maskSensitiveData(newContent);

        // 8 & 9. Tính risk_score (không hạ thấp điểm rủi ro lịch sử cao hơn)
        int computedScore = Math.min(100, keywordScore + sentimentScore + (repetitionCount * 5) + vipBonus);
        int previousScore = ticket.getRiskScore() != null ? ticket.getRiskScore() : 0;
        int riskScore = Math.max(previousScore, computedScore);
        ticket.setRiskScore(riskScore);

        // 10. Switch mức độ rủi ro
        String riskLevelStr;
        if (riskScore >= 70) {
            riskLevelStr = "HIGH";
            ticket.setStatus(TicketStatus.ESCALATED);
            ticket.setNeedHumanReview(true);
            ticket.setAiLocked(true);

            Staff recipient = selectEscalationRecipient(hasLegalRisk);
            String aiSummary = generateAiSummary(ticket, maskedContent);

            sendStaffNotification(recipient, ticket, aiSummary, riskScore);
            sendCustomerReassurance(customer);

            EscalationEvent event = new EscalationEvent();
            event.setTicket(ticket);
            event.setRiskScore(riskScore);
            event.setRiskLevel(RiskLevel.HIGH);
            event.setTriggerType(hasLegalRisk ? "LEGAL_RISK" : "RISK");
            event.setReason("Phát hiện rủi ro cao (Score: " + riskScore + ")");
            event.setAiSummary(aiSummary);
            if (recipient != null) {
                event.setNotifiedStaff(recipient);
            }
            event.setAcknowledged(false);
            escalationEventRepository.save(event);

        } else if (riskScore >= 40) {
            riskLevelStr = "MEDIUM";
            ticket.setNeedHumanReview(true);
        } else {
            riskLevelStr = "LOW";
        }

        ticketRepository.save(ticket);

        // 16. Ghi audit log
        AuditLog auditLog = new AuditLog();
        auditLog.setWorkflow("L06_Escalation");
        auditLog.setEntityType("ticket");
        auditLog.setEntityId(ticket.getId());
        auditLog.setAction("ESCALATE_TICKET");
        auditLog.setActor("SYSTEM");
        auditLog.setDetail(Map.of(
                "riskScore", riskScore,
                "computedScore", computedScore,
                "riskLevel", riskLevelStr,
                "legalRisk", hasLegalRisk
        ));
        auditLogRepository.save(auditLog);

        return "Đã xử lý luồng Escalation thành công. Mức độ rủi ro: " + riskLevelStr + " (Điểm: " + riskScore + ")";
    }

    private boolean isLegalRisk(String content) {
        if (content == null || content.isBlank()) return false;
        String lower = content.toLowerCase();
        return LEGAL_SUIT_PATTERN.matcher(lower).find()
                || lower.contains("khởi kiện")
                || lower.contains("luật sư")
                || lower.contains("công an")
                || lower.contains("tố cáo")
                || lower.contains("báo chí");
    }

    private int scanDangerousKeywords(String content) {
        if (content == null || content.isBlank()) return 0;
        String lower = content.toLowerCase();
        int score = 0;
        if (LEGAL_SUIT_PATTERN.matcher(lower).find() || lower.contains("khởi kiện") || lower.contains("luật sư")) score += 30;
        if (lower.contains("báo chí")) score += 35;
        if (lower.contains("công an")) score += 40;
        if (lower.contains("lừa đảo")) score += 35;
        if (lower.contains("tố cáo")) score += 40;
        return score;
    }

    private int analyzeSentiment(String content) {
        if (content == null) return 0;
        String lower = content.toLowerCase();
        if (lower.contains("tồi tệ") || lower.contains("khốn") || lower.contains("đồ ngu") || lower.contains("lừa đảo")) return 25;
        if (lower.contains("bực mình") || lower.contains("quá đáng")) return 15;
        return 5;
    }

    private int countRepetitions(List<Message> history, String newContent) {
        if (history == null || history.isEmpty() || newContent == null || newContent.isBlank()) return 0;
        String target = newContent.trim().toLowerCase().replaceAll("\\s+", " ");
        int matches = 0;
        for (Message m : history) {
            if (m.getSenderType() != SenderType.CUSTOMER || m.getContentOriginal() == null) continue;
            String prev = m.getContentOriginal().trim().toLowerCase().replaceAll("\\s+", " ");
            if (prev.equals(target) || (target.length() >= 15 && prev.contains(target))) {
                matches++;
            }
        }
        return matches;
    }

    private String maskSensitiveData(String content) {
        if (content == null) return "";
        String masked = content.replaceAll("(?<!\\d)\\d{12}(?!\\d)", "[REDACTED_CCCD]");
        masked = masked.replaceAll("(?<!\\d)\\d{9}(?!\\d)", "[REDACTED_CMND]");
        masked = masked.replaceAll("\\b\\d{4}[-\\s]?\\d{4}[-\\s]?\\d{4}[-\\s]?\\d{4}\\b", "[REDACTED_CARD]");
        masked = masked.replaceAll("(?<!\\d)(0|\\+84)\\d{9,10}(?!\\d)", "[REDACTED_PHONE]");
        masked = masked.replaceAll("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}", "[REDACTED_EMAIL]");
        return masked;
    }

    private Staff selectEscalationRecipient(boolean hasLegalRisk) {
        if (hasLegalRisk) {
            List<Staff> legalStaff = staffRepository.findByRoleAndActiveTrueOrderByCurrentLoadAsc(StaffRole.LEGAL);
            if (!legalStaff.isEmpty()) return legalStaff.get(0);
        }
        List<Staff> teamLeads = staffRepository.findByRoleAndActiveTrueOrderByCurrentLoadAsc(StaffRole.TEAM_LEAD);
        if (!teamLeads.isEmpty()) return teamLeads.get(0);

        List<Staff> agents = staffRepository.findByRoleAndActiveTrueOrderByCurrentLoadAsc(StaffRole.AGENT);
        if (!agents.isEmpty()) return agents.get(0);

        return staffRepository.findFirstByActiveTrueOrderByCurrentLoadAsc().orElse(null);
    }

    private String generateAiSummary(Ticket ticket, String latestMsg) {
        return "Tóm tắt AI:\n- Ticket ID: " + ticket.getId() + "\n- Nội dung: " + latestMsg;
    }

    private void sendStaffNotification(Staff staff, Ticket ticket, String summary, int riskScore) {
        log.info("[L06] Cảnh báo rủi ro cao (score={}) ticket={} tới nhân viên={}",
                riskScore, ticket.getTicketCode(), staff != null ? staff.getEmail() : "N/A");
    }

    private void sendCustomerReassurance(Customer customer) {
        log.info("[L06] Đánh dấu gửi trấn an tới khách hàng={}", customer != null ? customer.getId() : "N/A");
    }
}
