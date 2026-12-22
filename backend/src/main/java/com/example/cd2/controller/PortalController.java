package com.example.cd2.controller;

import com.example.cd2.dto.*;
import com.example.cd2.security.AccountPrincipal;
import com.example.cd2.service.CsatAutoCloseService;
import com.example.cd2.service.PortalService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Cong khach hang (ROLE_CUSTOMER) va cong nhan vien (ROLE_ADMIN/MANAGER/TEAM_LEAD/AGENT...). */
@RestController
@RequestMapping("/api")
public class PortalController {

    private final PortalService portal;
    private final CsatAutoCloseService csatService;

    public PortalController(PortalService portal, CsatAutoCloseService csatService) {
        this.portal = portal;
        this.csatService = csatService;
    }

    // ---- Khach hang & Cong Help Center ho tro tra cuu tu SQL ----
    @GetMapping("/portal/orders")
    public List<OrderDto> myOrders(@AuthenticationPrincipal AccountPrincipal p,
                                   @RequestParam(required = false) Long customerId) {
        Long actualCustomerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() : customerId;
        return portal.myOrders(actualCustomerId);
    }

    @GetMapping("/portal/orders/{code}")
    public OrderDto getOrderByCode(@PathVariable String code) {
        return portal.getOrderByCode(code);
    }

    @GetMapping("/portal/warranties")
    public List<WarrantyDto> myWarranties(@AuthenticationPrincipal AccountPrincipal p,
                                          @RequestParam(required = false) Long customerId) {
        Long actualCustomerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() : customerId;
        return portal.myWarranties(actualCustomerId);
    }

    @GetMapping("/portal/warranties/claims")
    public List<WarrantyCaseDto> myWarrantyClaims(@AuthenticationPrincipal AccountPrincipal p,
                                                  @RequestParam(required = false) Long customerId) {
        Long actualCustomerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() : customerId;
        return portal.myWarrantyClaims(actualCustomerId);
    }

    @PostMapping("/portal/warranties/claims")
    public Map<String, Object> createWarrantyClaim(@AuthenticationPrincipal AccountPrincipal p,
                                                   @RequestBody Map<String, Object> req) {
        Long customerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() :
                (req.get("customerId") != null ? Long.valueOf(req.get("customerId").toString()) : 2L);
        return portal.createWarrantyClaim(req, customerId);
    }

    @GetMapping("/portal/refunds")
    public List<RefundDto> myRefunds(@AuthenticationPrincipal AccountPrincipal p,
                                     @RequestParam(required = false) Long customerId) {
        Long actualCustomerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() : customerId;
        return portal.myRefunds(actualCustomerId);
    }

    @GetMapping("/portal/refunds/{code}")
    public Map<String, Object> getRefundDetail(@PathVariable String code) {
        return portal.getRefundDetail(code);
    }

    @PostMapping("/portal/refunds/{code}/provide-order")
    public Map<String, Object> provideRefundOrderCode(@PathVariable String code, @RequestBody Map<String, Object> body) {
        return portal.provideRefundOrderCode(code, body);
    }

    @PostMapping("/portal/refunds/{code}/provide-evidence")
    public Map<String, Object> provideRefundEvidence(@PathVariable String code, @RequestBody Map<String, Object> body) {
        return portal.provideRefundEvidence(code, body);
    }

    @PostMapping("/portal/refunds")
    public RefundDto createRefund(@AuthenticationPrincipal AccountPrincipal p,
                                  @RequestBody Map<String, Object> req) {
        Long customerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() :
                (req.get("customerId") != null ? Long.valueOf(req.get("customerId").toString()) : 2L);
        return portal.createRefund(req, customerId);
    }

    @GetMapping("/portal/complaints")
    public List<ComplaintDto> myComplaints(@AuthenticationPrincipal AccountPrincipal p,
                                           @RequestParam(required = false) Long customerId) {
        Long actualCustomerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() : customerId;
        return portal.myComplaints(actualCustomerId);
    }

    @PostMapping("/portal/complaints")
    public ComplaintDto createComplaint(@AuthenticationPrincipal AccountPrincipal p,
                                        @RequestBody Map<String, Object> req) {
        Long customerId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() :
                (req.get("customerId") != null ? Long.valueOf(req.get("customerId").toString()) : 2L);
        return portal.createComplaint(req, customerId);
    }

    @GetMapping("/portal/stats")
    public PortalStatsDto getStats() {
        return portal.getStats();
    }

    @GetMapping("/portal/tickets")
    public List<TicketDto> myTickets(@AuthenticationPrincipal AccountPrincipal p,
                                     @RequestParam(required = false) Long customerId,
                                     @RequestParam(required = false) String email,
                                     @RequestParam(required = false) String code,
                                     @RequestParam(required = false) String q) {
        Long cId = (p != null && p.getCustomerId() != null) ? p.getCustomerId() : customerId;
        String userEmail = (p != null && p.getUsername() != null) ? p.getUsername() : email;
        String searchTerm = (code != null && !code.isBlank()) ? code : q;
        if (searchTerm != null && !searchTerm.isBlank()) {
            return portal.searchTickets(cId, userEmail, searchTerm);
        }
        return portal.myTickets(cId, userEmail);
    }

    @PostMapping("/portal/tickets")
    public TicketDto createTicket(@AuthenticationPrincipal AccountPrincipal p,
                                  @RequestBody Map<String, Object> req) {
        Long customerId = (p != null) ? p.getCustomerId() : null;
        if (customerId == null && req.get("customerId") != null) {
            try {
                customerId = Long.valueOf(req.get("customerId").toString());
            } catch (Exception ignored) {}
        }
        if (customerId == null) {
            customerId = 2L;
        }
        return portal.createTicket(req, customerId);
    }

    @PostMapping("/portal/tickets/{id}/reply")
    public Map<String, Object> replyTicket(@PathVariable Long id, @RequestBody Map<String, Object> req) {
        String msg = (String) req.getOrDefault("message", "");
        return portal.replyTicket(id, msg);
    }

    @GetMapping("/portal/tickets/{id}/messages")
    public List<MessageDto> myTicketMessages(@AuthenticationPrincipal AccountPrincipal p, @PathVariable Long id) {
        Long customerId = (p != null) ? p.getCustomerId() : 1L;
        return portal.myTicketMessages(customerId, id);
    }

    @PostMapping("/tickets/{id}/customer-feedback")
    public Map<String, Object> customerFeedback(@PathVariable String id, @RequestBody Map<String, Object> req) {
        return portal.submitCustomerFeedback(id, req);
    }

    // ---- Nhan vien (Agent Dashboard) ----
    @GetMapping("/staff/tickets/open")
    public List<TicketDto> openTickets() {
        return portal.openTickets();
    }

    @GetMapping("/staff/tickets/mine")
    public List<TicketDto> myAssigned(@AuthenticationPrincipal AccountPrincipal p) {
        return portal.assignedTo(p != null ? p.getStaffId() : 1L);
    }

    @GetMapping({"/staff/tickets", "/portal/staff/tickets-legacy"})
    public List<TicketDto> staffTickets(
            @RequestParam(required = false) String channel,
            @RequestParam(required = false) String intent,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Boolean needHumanReview,
            @AuthenticationPrincipal AccountPrincipal p) {
        return portal.getAllStaffTickets(channel, intent, priority, needHumanReview, p);
    }

    @GetMapping({"/staff/tickets/{id:\\d+}", "/portal/staff/tickets-legacy/{id:\\d+}"})
    public Map<String, Object> staffTicketDetail(@PathVariable Long id) {
        return portal.getStaffTicketDetail(id);
    }

    @PatchMapping("/staff/tickets/{id}/toggle-ai")
    public TicketDto toggleAi(@PathVariable Long id) {
        return portal.toggleAiLock(id);
    }

    @PostMapping("/staff/tickets/{id}/reply")
    public MessageDto staffReply(@PathVariable Long id, @RequestBody Map<String, Object> req) {
        return portal.staffReplyTicket(id, req);
    }

    @GetMapping("/staff/approvals")
    public Map<String, Object> staffApprovals(@AuthenticationPrincipal AccountPrincipal p) {
        return portal.getPendingApprovals(p);
    }

    @PostMapping("/staff/refunds/{id}/approve")
    public Map<String, Object> approveRefund(@PathVariable Long id, @RequestBody(required = false) Map<String, Object> body) {
        return portal.approveRefund(id, body != null ? body : Map.of());
    }

    @PostMapping("/staff/refunds/{id}/reject")
    public Map<String, Object> rejectRefund(@PathVariable Long id, @RequestBody(required = false) Map<String, Object> body) {
        return portal.rejectRefund(id, body != null ? body : Map.of());
    }

    // GIẢI PHÁP 3: Xử lý giải quyết khiếu nại và đánh thức L08
    @PostMapping("/staff/complaints/{code}/resolve")
    public Map<String, Object> resolveComplaint(@PathVariable String code, @RequestBody Map<String, Object> body) {
        return portal.resolveComplaint(code, body);
    }

    @GetMapping("/staff/complaints")
    public List<Map<String, Object>> staffComplaints(@AuthenticationPrincipal AccountPrincipal p) {
        return portal.getAllStaffComplaints(p);
    }

    @GetMapping("/staff/refunds")
    public List<RefundDto> staffRefunds(@AuthenticationPrincipal AccountPrincipal p) {
        return portal.getAllStaffRefunds(p);
    }

    @GetMapping("/staff/warranties")
    public List<Map<String, Object>> staffWarranties(@AuthenticationPrincipal AccountPrincipal p) {
        return portal.getAllStaffWarranties(p);
    }

    @PostMapping("/staff/warranties/{caseCode}/status")
    public Map<String, Object> updateWarrantyStatus(@PathVariable String caseCode,
                                                    @AuthenticationPrincipal AccountPrincipal p,
                                                    @RequestBody Map<String, Object> body) {
        Long staffId = (p != null) ? p.getStaffId() : null;
        return portal.updateWarrantyStatus(caseCode, body, staffId);
    }

    @PostMapping("/staff/approvals/ai-draft/{ticketId}/action")
    public Map<String, Object> actionAiDraft(@PathVariable Long ticketId, @RequestBody Map<String, Object> req) {
        return portal.actionAiDraft(ticketId, req);
    }

    @GetMapping("/staff/kb/documents")
    public List<Map<String, Object>> staffKbDocuments() {
        return portal.getAllKbDocuments();
    }

    @PostMapping("/staff/kb/upload")
    public Map<String, Object> uploadKbDocument(@RequestBody Map<String, Object> req) {
        return portal.uploadKbDocument(req);
    }

    @PostMapping("/staff/kb/reload")
    public Map<String, Object> reloadKb() {
        return portal.reloadKb();
    }

    @PostMapping("/staff/kb/test-query")
    public Map<String, Object> testKbQuery(@RequestBody Map<String, String> req) {
        return portal.testKbQuery(req.getOrDefault("query", "chính sách"));
    }

    @GetMapping("/staff/qa")
    public List<Map<String, Object>> staffQa() {
        return portal.getAllQaScores();
    }

    @PostMapping({"/staff/qa/trigger", "/admin/qa/trigger", "/portal/qa/trigger", "/qa/trigger"})
    public Map<String, Object> triggerQa(@RequestBody(required = false) Map<String, Object> req) {
        return portal.triggerQaEvaluation(req);
    }

    @GetMapping("/staff/reports")
    public Map<String, Object> staffReports() {
        return portal.getStaffReports();
    }

    @PostMapping({"/staff/reports/trigger", "/admin/reports/trigger", "/portal/reports/trigger", "/reports/trigger"})
    public Map<String, Object> triggerReports(@RequestBody(required = false) Map<String, Object> req) {
        return portal.triggerReporting(req);
    }

    @PostMapping({"/staff/reports/tasks", "/portal/improvement-tasks", "/improvement-tasks"})
    public Map<String, Object> handleImprovementTask(@RequestBody Map<String, Object> req) {
        return portal.handleImprovementTask(req);
    }

    @PostMapping("/portal/tickets/{id}/csat")
    public Map<String, Object> submitPortalCsat(@PathVariable Long id, @RequestBody Map<String, Object> req) {
        Map<String, Object> payload = new java.util.HashMap<>(req != null ? req : Map.of());
        payload.putIfAbsent("source", "WEB");
        return csatService.submitCsat(id, payload);
    }
}
