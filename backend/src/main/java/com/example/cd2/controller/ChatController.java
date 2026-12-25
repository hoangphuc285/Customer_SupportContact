package com.example.cd2.controller;

import com.example.cd2.dto.MessageDto;
import com.example.cd2.entity.*;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.Channel;
import com.example.cd2.enums.Priority;
import com.example.cd2.enums.SenderType;
import com.example.cd2.enums.TicketStatus;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.*;
import com.example.cd2.security.AccountPrincipal;
import com.example.cd2.service.EscalationService;
import com.example.cd2.service.N8nClientService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final TicketRepository ticketRepo;
    private final MessageRepository messageRepo;
    private final CustomerRepository customerRepo;
    private final CustomerOrderRepository orderRepo;
    private final WarrantyRepository warrantyRepo;
    private final N8nClientService n8nService;
    private final EscalationService escalationService;
    private final String chatTokenSecret;

    public ChatController(TicketRepository ticketRepo,
                          MessageRepository messageRepo,
                          CustomerRepository customerRepo,
                          CustomerOrderRepository orderRepo,
                          WarrantyRepository warrantyRepo,
                          N8nClientService n8nService,
                          EscalationService escalationService,
                          @Value("${app.chat.token-secret:${app.jwt.secret}}") String chatTokenSecret) {
        this.ticketRepo = ticketRepo;
        this.messageRepo = messageRepo;
        this.customerRepo = customerRepo;
        this.orderRepo = orderRepo;
        this.warrantyRepo = warrantyRepo;
        this.n8nService = n8nService;
        this.escalationService = escalationService;
        this.chatTokenSecret = chatTokenSecret;
    }

    private boolean isStaff(AccountPrincipal p) {
        return p != null && p.getRole() != null && p.getRole() != AccountRole.CUSTOMER;
    }

    private boolean isUnrestrictedStaff(AccountPrincipal p) {
        return p != null && (p.getRole() == AccountRole.ADMIN || p.getRole() == AccountRole.MANAGER);
    }

    private String signChatToken(String ticketCode) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(chatTokenSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(("livechat:" + ticketCode).getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Không thể ký chat token", ex);
        }
    }

    private boolean hasValidGuestToken(Ticket t, String providedToken) {
        if (providedToken == null || providedToken.isBlank() || t.getTicketCode() == null) return false;
        boolean isLivechatTicket = t.getChannel() == Channel.LIVECHAT
                || t.getTicketCode().startsWith("CHAT-")
                || t.getTicketCode().startsWith("WIDGET-");
        if (!isLivechatTicket) return false;
        byte[] expected = signChatToken(t.getTicketCode()).getBytes(StandardCharsets.UTF_8);
        byte[] actual = providedToken.trim().getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(expected, actual);
    }

    private void assertCanAccessTicket(Ticket t, AccountPrincipal p, String chatToken) {
        if (isUnrestrictedStaff(p)) return;
        if (isStaff(p)) {
            if (t.getAssignee() != null) {
                if (p.getStaffId() != null && t.getAssignee().getId().equals(p.getStaffId())) return;
            } else if (p.getDepartmentId() != null && t.getDepartment() != null
                    && t.getDepartment().getId().equals(p.getDepartmentId())) {
                return;
            } else {
                String dept = p.getDepartmentCode() != null ? p.getDepartmentCode().toUpperCase() : "";
                if ("SUPPORT".equals(dept) || "SALES".equals(dept)) return;
            }
            throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập hội thoại này");
        }
        if (p != null && p.getCustomerId() != null) {
            if (t.getCustomer() != null && p.getCustomerId().equals(t.getCustomer().getId())) return;
            throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập hội thoại của khách hàng khác");
        }
        if (hasValidGuestToken(t, chatToken)) return;
        throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập hoặc chat token hợp lệ");
    }

    private Customer resolveCustomerForNewTicket(AccountPrincipal p) {
        if (p != null && p.getCustomerId() != null) {
            return customerRepo.findById(p.getCustomerId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy hồ sơ khách hàng"));
        }
        return customerRepo.findFirstByEmailOrderByIdAsc("guest@livechat.local").orElseGet(() -> {
            Customer c = new Customer();
            c.setFullName("Khách vãng lai");
            c.setEmail("guest@livechat.local");
            return customerRepo.save(c);
        });
    }

    private String sanitizeConvId(Object raw) {
        if (raw == null || raw.toString().isBlank()) {
            return "CHAT-" + System.currentTimeMillis();
        }
        String convId = raw.toString().trim();
        if (convId.length() > 30) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Mã hội thoại quá dài");
        }
        return convId;
    }

    private String extractChatToken(String headerToken, String queryToken, Map<String, Object> body) {
        if (headerToken != null && !headerToken.isBlank()) return headerToken.trim();
        if (queryToken != null && !queryToken.isBlank()) return queryToken.trim();
        if (body != null && body.get("chatToken") != null && !body.get("chatToken").toString().isBlank()) {
            return body.get("chatToken").toString().trim();
        }
        return null;
    }

    private String buildChatSubject(String userText) {
        if (userText == null || userText.isBlank()) {
            return "Hội thoại hỗ trợ trực tuyến";
        }
        String clean = userText.replaceAll("\\s+", " ").trim();
        if (clean.length() > 80) {
            return clean.substring(0, 77).trim() + "...";
        }
        return clean;
    }

    private boolean isPlaceholderChatSubject(String subject) {
        if (subject == null || subject.isBlank()) return true;
        String s = subject.trim();
        return s.startsWith("Phiên Live Chat") || s.equals("Hội thoại hỗ trợ trực tuyến");
    }

    @PostMapping("/start")
    public ResponseEntity<Map<String, Object>> startSession(
            @AuthenticationPrincipal AccountPrincipal p,
            @RequestHeader(value = "X-Chat-Token", required = false) String headerToken,
            @RequestBody(required = false) Map<String, Object> body) {
        Map<String, Object> req = body != null ? body : Map.of();
        String convId = sanitizeConvId(req.get("conversationId"));
        String providedToken = extractChatToken(headerToken, null, req);

        Optional<Ticket> existing = ticketRepo.findByTicketCode(convId);
        if (existing.isPresent()) {
            Ticket ticket = existing.get();
            assertCanAccessTicket(ticket, p, providedToken);
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("conversationId", ticket.getTicketCode());
            resp.put("ticketId", ticket.getId());
            resp.put("status", "CONNECTED");
            resp.put("chatToken", signChatToken(ticket.getTicketCode()));
            return ResponseEntity.ok(resp);
        }

        if (p == null && !convId.startsWith("CHAT-") && !convId.startsWith("WIDGET-")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Mã phiên chat khách vãng lai phải bắt đầu bằng CHAT- hoặc WIDGET-");
        }

        // Lazy ticket creation: không tạo bản ghi ticket rỗng cho tới khi khách thực sự gửi tin nhắn đầu tiên
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("conversationId", convId);
        resp.put("ticketId", null);
        resp.put("status", "DRAFT");
        resp.put("chatToken", signChatToken(convId));
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/sessions")
    public List<Map<String, Object>> getSessions(
            @AuthenticationPrincipal AccountPrincipal p,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) String email) {
        if (p == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        }
        List<Ticket> list;
        if (isStaff(p)) {
            if (customerId != null) {
                list = ticketRepo.findByCustomerIdOrderByIdDesc(customerId);
            } else if (email != null && !email.isBlank()) {
                list = ticketRepo.findAllByOrderByIdDesc().stream()
                        .filter(t -> t.getCustomer() != null && email.equalsIgnoreCase(t.getCustomer().getEmail()))
                        .toList();
            } else {
                list = ticketRepo.findAllByOrderByIdDesc();
            }
        } else {
            if (p.getCustomerId() == null) return List.of();
            list = ticketRepo.findByCustomerIdOrderByCreatedAtDesc(p.getCustomerId());
        }

        return list.stream()
                .filter(t -> t.getChannel() == Channel.LIVECHAT || (t.getTicketCode() != null && t.getTicketCode().startsWith("CHAT-")))
                .map(t -> {
                    Map<String, Object> map = new LinkedHashMap<>();
                    map.put("conversationId", t.getTicketCode());
                    map.put("ticketId", t.getId());
                    map.put("ticketCode", t.getTicketCode());
                    map.put("subject", t.getSubject());
                    map.put("status", t.getStatus() != null ? t.getStatus().name() : "OPEN");
                    map.put("channel", t.getChannel() != null ? t.getChannel().name() : "LIVECHAT");
                    map.put("createdAt", t.getCreatedAt() != null ? t.getCreatedAt().toString() : "");
                    return map;
                }).toList();
    }

    @GetMapping("/history/{convId}")
    public List<Map<String, Object>> getHistory(
            @PathVariable String convId,
            @RequestParam(required = false) Long afterId,
            @RequestParam(required = false) String chatToken,
            @RequestHeader(value = "X-Chat-Token", required = false) String headerToken,
            @AuthenticationPrincipal AccountPrincipal p) {
        if (convId == null || convId.isBlank()) return List.of();

        // 1. Tìm theo ticketCode (dành cho User Chat: CHAT-..., WIDGET-..., TK-...)
        Optional<Ticket> ticketOpt = ticketRepo.findByTicketCode(convId.trim());

        // 2. Chỉ cho phép Staff tra theo CONV-<id> hoặc numeric id
        if (ticketOpt.isEmpty() && isStaff(p)) {
            String clean = convId.trim();
            if (clean.startsWith("CONV-")) {
                clean = clean.substring(5);
            }
            try {
                Long id = Long.parseLong(clean);
                ticketOpt = ticketRepo.findById(id);
            } catch (NumberFormatException ignored) {}
        }

        if (ticketOpt.isEmpty()) return List.of();

        Ticket ticket = ticketOpt.get();
        assertCanAccessTicket(ticket, p, extractChatToken(headerToken, chatToken, null));

        List<Message> msgs = messageRepo.findByTicketIdOrderByIdAsc(ticket.getId());
        if (afterId != null && afterId > 0) {
            msgs = msgs.stream().filter(m -> m.getId() != null && m.getId() > afterId).toList();
        }

        return msgs.stream().map(m -> {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("id", m.getId());
            map.put("senderType", m.getSenderType() != null ? m.getSenderType().name() : "CUSTOMER");
            map.put("contentOriginal", m.getContentOriginal());
            map.put("content", m.getContentOriginal());
            map.put("message", m.getContentOriginal());
            map.put("createdAt", m.getCreatedAt() != null ? m.getCreatedAt().toString() : Instant.now().toString());
            return map;
        }).toList();
    }

    @PostMapping("/send")
    @Transactional
    public ResponseEntity<Map<String, Object>> sendMessage(
            @AuthenticationPrincipal AccountPrincipal p,
            @RequestHeader(value = "X-Chat-Token", required = false) String headerToken,
            @RequestBody Map<String, Object> body) {
        String convId = sanitizeConvId(body.get("conversationId"));
        String userText = body.get("message") != null ? body.get("message").toString().trim() : "";
        if (userText.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Nội dung tin nhắn không được để trống");
        }
        String providedToken = extractChatToken(headerToken, null, body);
        String language = body.get("language") != null ? body.get("language").toString().trim() : "vi";

        Optional<Ticket> existing = ticketRepo.findByTicketCode(convId);
        Ticket ticket;
        Customer customer;
        if (existing.isPresent()) {
            ticket = existing.get();
            assertCanAccessTicket(ticket, p, providedToken);
            customer = ticket.getCustomer();
            boolean changed = false;
            if (ticket.getStatus() == TicketStatus.RESOLVED || ticket.getStatus() == TicketStatus.PENDING_CUSTOMER) {
                ticket.setStatus(TicketStatus.OPEN);
                changed = true;
            }
            if (isPlaceholderChatSubject(ticket.getSubject())) {
                ticket.setSubject(buildChatSubject(userText));
                changed = true;
            }
            if (changed) {
                ticket = ticketRepo.save(ticket);
            }
        } else {
            if (p == null && !convId.startsWith("CHAT-") && !convId.startsWith("WIDGET-")) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Mã phiên chat khách vãng lai phải bắt đầu bằng CHAT- hoặc WIDGET-");
            }
            customer = resolveCustomerForNewTicket(p);
            Ticket t = new Ticket();
            t.setTicketCode(convId);
            t.setSubject(buildChatSubject(userText));
            t.setCustomer(customer);
            t.setStatus(TicketStatus.OPEN);
            t.setPriority(Priority.P3);
            t.setChannel(Channel.LIVECHAT);
            t.setLanguage(language);
            ticket = ticketRepo.save(t);
        }

        // 1. Lưu tin nhắn của khách hàng vào CSDL
        Message custMsg = new Message();
        custMsg.setTicket(ticket);
        custMsg.setSenderType(SenderType.CUSTOMER);
        custMsg.setContentOriginal(userText);
        custMsg.setContentTranslated(userText);
        custMsg.setLanguage(language);
        custMsg.setChannel(Channel.LIVECHAT);
        custMsg = messageRepo.save(custMsg);

        // 2. Kích hoạt webhook n8n L01_Intake (duy nhất luồng tiếp nhận L01)
        Map<String, Object> intakePayload = new HashMap<>();
        intakePayload.put("channel", "WEB");
        Map<String, Object> senderMap = new HashMap<>();
        senderMap.put("id", customer != null && customer.getId() != null ? customer.getId().toString() : "guest");
        senderMap.put("name", customer != null && customer.getFullName() != null ? customer.getFullName() : "Khách hàng");
        intakePayload.put("sender", senderMap);
        intakePayload.put("email", customer != null && customer.getEmail() != null ? customer.getEmail() : "guest@livechat.local");
        intakePayload.put("phone", customer != null && customer.getPhone() != null ? customer.getPhone() : "");
        intakePayload.put("language", language);
        intakePayload.put("message", userText);
        intakePayload.put("text", userText);
        intakePayload.put("ticket_id", ticket.getId());
        intakePayload.put("ticket_code", ticket.getTicketCode());
        intakePayload.put("message_id", custMsg.getId());
        n8nService.triggerIntakeOmnichannel(intakePayload);

        // 3. Trả về kết quả tiếp nhận hàng đợi + chatToken để client poll lịch sử an toàn
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "QUEUED");
        res.put("conversationId", ticket.getTicketCode());
        res.put("ticketId", ticket.getId());
        res.put("ticketCode", ticket.getTicketCode());
        res.put("customerMessageId", custMsg.getId());
        res.put("chatToken", signChatToken(ticket.getTicketCode()));
        res.put("message", "Đã tiếp nhận tin nhắn, hệ thống AI đang xử lý.");
        return ResponseEntity.ok(res);
    }

    @PostMapping("/escalate")
    @Transactional
    public ResponseEntity<Map<String, Object>> escalate(
            @AuthenticationPrincipal AccountPrincipal p,
            @RequestHeader(value = "X-Chat-Token", required = false) String headerToken,
            @RequestBody Map<String, Object> body) {
        String convId = sanitizeConvId(body.get("conversationId"));
        String reason = body.get("reason") != null ? body.get("reason").toString() : "Khách hàng chủ động yêu cầu gặp nhân viên";

        Optional<Ticket> existingOpt = ticketRepo.findByTicketCode(convId);
        Ticket t;
        if (existingOpt.isPresent()) {
            t = existingOpt.get();
            assertCanAccessTicket(t, p, extractChatToken(headerToken, null, body));
        } else {
            if (p == null && !convId.startsWith("CHAT-") && !convId.startsWith("WIDGET-")) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Mã phiên chat khách vãng lai phải bắt đầu bằng CHAT- hoặc WIDGET-");
            }
            Customer customer = resolveCustomerForNewTicket(p);
            t = new Ticket();
            t.setTicketCode(convId);
            t.setSubject(buildChatSubject(reason));
            t.setCustomer(customer);
            t.setPriority(Priority.P2);
            t.setChannel(Channel.LIVECHAT);
            t.setLanguage("vi");
        }

        t.setStatus(TicketStatus.ESCALATED);
        t.setNeedHumanReview(true);
        t.setAiLocked(true);
        t = ticketRepo.save(t);

        escalationService.evaluateAndProcessEscalation(t.getId(), reason);

        Map<String, Object> escPayload = new HashMap<>();
        escPayload.put("ticket_id", t.getId());
        escPayload.put("message_content", reason);
        n8nService.triggerEscalation(escPayload);

        return ResponseEntity.ok(Map.of(
                "status", "ESCALATED",
                "message", "Đã kích hoạt luồng L06_Escalation và chuyển tới chuyên viên trực ca."
        ));
    }
}
