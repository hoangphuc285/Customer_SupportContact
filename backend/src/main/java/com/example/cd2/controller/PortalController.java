package com.example.cd2.controller;

import com.example.cd2.dto.*;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.exception.ApiException;
import com.example.cd2.security.AccountPrincipal;
import com.example.cd2.service.CsatAutoCloseService;
import com.example.cd2.service.PortalService;
import org.springframework.http.HttpStatus;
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

    private boolean isStaff(AccountPrincipal p) {
        return p != null && p.getRole() != null && p.getRole() != AccountRole.CUSTOMER;
    }

    private Long requireCustomerId(AccountPrincipal p, Long requestedId) {
        if (p == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        }
        if (isStaff(p)) {
            return requestedId != null ? requestedId : p.getCustomerId();
        }
        if (p.getCustomerId() == null) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Tài khoản chưa liên kết hồ sơ khách hàng");
        }
        return p.getCustomerId();
    }

    // ---- Khach hang & Cong Help Center ho tro tra cuu tu SQL ----
    @GetMapping("/portal/policies")
    public Map<String, Object> publicPolicies() {
        return portal.getPublicPolicies();
    }

    @GetMapping("/portal/orders")
    public List<OrderDto> myOrders(@AuthenticationPrincipal AccountPrincipal p,
                                   @RequestParam(required = false) Long customerId) {
        return portal.myOrders(requireCustomerId(p, customerId));
    }

    @GetMapping("/portal/orders/{code}")
    public OrderDto getOrderByCode(@AuthenticationPrincipal AccountPrincipal p, @PathVariable String code) {
        return portal.getOrderByCode(code, p);
    }

    @GetMapping("/portal/warranties")
    public List<WarrantyDto> myWarranties(@AuthenticationPrincipal AccountPrincipal p,
                                          @RequestParam(required = false) Long customerId) {
        if (isStaff(p) && customerId == null) {
            return portal.allWarranties();
        }
        return portal.myWarranties(requireCustomerId(p, customerId));
    }

    @GetMapping("/portal/warranties/claims")
    public List<WarrantyCaseDto> myWarrantyClaims(@AuthenticationPrincipal AccountPrincipal p,
                                                  @RequestParam(required = false) Long customerId) {
        return portal.myWarrantyClaims(requireCustomerId(p, customerId));
    }

    @PostMapping("/portal/warranties/claims")
    public Map<String, Object> createWarrantyClaim(@AuthenticationPrincipal AccountPrincipal p,
                                                   @RequestBody Map<String, Object> req) {
        Long requestedCustomerId = null;
        if (isStaff(p) && req.get("customerId") != null) {
            requestedCustomerId = Long.valueOf(req.get("customerId").toString());
        }
        Long customerId = isStaff(p) ? requestedCustomerId : requireCustomerId(p, null);
        return portal.createWarrantyClaim(req, customerId, p);
    }

    @PostMapping("/portal/warranties/claims/{caseCode}/cancel")
    public Map<String, Object> cancelMyWarrantyClaim(@AuthenticationPrincipal AccountPrincipal p,
                                                     @PathVariable String caseCode,
                                                     @RequestBody(required = false) Map<String, Object> body) {
        return portal.cancelMyWarrantyClaim(caseCode, body != null ? body : Map.of(), p);
    }

    @GetMapping("/portal/refunds")
    public List<RefundDto> myRefunds(@AuthenticationPrincipal AccountPrincipal p,
                                     @RequestParam(required = false) Long customerId) {
        return portal.myRefunds(requireCustomerId(p, customerId));
    }

    @GetMapping("/portal/refunds/{code}")
    public Map<String, Object> getRefundDetail(@AuthenticationPrincipal AccountPrincipal p, @PathVariable String code) {
        return portal.getRefundDetail(code, p);
    }

    @PostMapping("/portal/refunds/{code}/provide-order")
    public Map<String, Object> provideRefundOrderCode(@AuthenticationPrincipal AccountPrincipal p,
                                                      @PathVariable String code,
                                                      @RequestBody Map<String, Object> body) {
        return portal.provideRefundOrderCode(code, body, p);
    }

    @PostMapping("/portal/refunds/{code}/provide-evidence")
    public Map<String, Object> provideRefundEvidence(@AuthenticationPrincipal AccountPrincipal p,
                                                     @PathVariable String code,
                                                     @RequestBody Map<String, Object> body) {
        return portal.provideRefundEvidence(code, body, p);
    }

    @PostMapping("/portal/refunds")
    public RefundDto createRefund(@AuthenticationPrincipal AccountPrincipal p,
                                  @RequestBody Map<String, Object> req) {
        Long customerId = requireCustomerId(p, null);
        return portal.createRefund(req, customerId);
    }

    @PostMapping("/portal/refunds/{code}/cancel")
    public Map<String, Object> cancelMyRefund(@AuthenticationPrincipal AccountPrincipal p,
                                              @PathVariable String code,
                                              @RequestBody(required = false) Map<String, Object> body) {
        return portal.cancelMyRefund(code, body != null ? body : Map.of(), p);
    }

    @PostMapping("/portal/refunds/{code}/ship-return")
    public Map<String, Object> submitReturnShipment(@AuthenticationPrincipal AccountPrincipal p,
                                                    @PathVariable String code,
                                                    @RequestBody Map<String, Object> body) {
        return portal.submitReturnShipment(code, body, p);
    }

    @GetMapping("/portal/complaints")
    public List<ComplaintDto> myComplaints(@AuthenticationPrincipal AccountPrincipal p,
                                           @RequestParam(required = false) Long customerId) {
        return portal.myComplaints(requireCustomerId(p, customerId));
    }

    @PostMapping("/portal/complaints")
    public ComplaintDto createComplaint(@AuthenticationPrincipal AccountPrincipal p,
                                        @RequestBody Map<String, Object> req) {
        Long customerId = requireCustomerId(p, null);
        return portal.createComplaint(req, customerId);
    }

    @PostMapping("/portal/complaints/{code}/cancel")
    public Map<String, Object> cancelMyComplaint(@AuthenticationPrincipal AccountPrincipal p,
                                                 @PathVariable String code,
                                                 @RequestBody(required = false) Map<String, Object> body) {
        return portal.cancelMyComplaint(code, body != null ? body : Map.of(), p);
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
        Long cId = requireCustomerId(p, customerId);
        String userEmail = isStaff(p) ? email : (p != null ? p.getUsername() : null);
        String searchTerm = (code != null && !code.isBlank()) ? code : q;
        if (searchTerm != null && !searchTerm.isBlank()) {
            return portal.searchTickets(cId, userEmail, searchTerm, p);
        }
        return portal.myTickets(cId, userEmail);
    }

    @PostMapping("/portal/tickets")
    public TicketDto createTicket(@AuthenticationPrincipal AccountPrincipal p,
                                  @RequestBody Map<String, Object> req) {
        Long customerId = requireCustomerId(p, null);
        return portal.createTicket(req, customerId);
    }

    @PostMapping("/portal/tickets/{id}/reply")
    public Map<String, Object> replyTicket(@AuthenticationPrincipal AccountPrincipal p,
                                           @PathVariable Long id,
                                           @RequestBody Map<String, Object> req) {
        String msg = req != null && req.get("message") != null ? req.get("message").toString() : "";
        return portal.replyTicket(id, msg, p);
    }

    @GetMapping("/portal/tickets/{id}/messages")
    public List<MessageDto> myTicketMessages(@AuthenticationPrincipal AccountPrincipal p, @PathVariable Long id) {
        return portal.myTicketMessages(p, id);
    }

    @PostMapping("/tickets/{id}/customer-feedback")
    public Map<String, Object> customerFeedback(@AuthenticationPrincipal AccountPrincipal p,
                                                @PathVariable String id,
                                                @RequestBody Map<String, Object> req) {
        return portal.submitCustomerFeedback(id, req, p);
    }

    // ---- Nhan vien (Agent Dashboard) ----
    @GetMapping("/staff/tickets/open")
    public List<TicketDto> openTickets(@AuthenticationPrincipal AccountPrincipal p) {
        return portal.openTickets(p);
    }

    @GetMapping("/staff/tickets/mine")
    public List<TicketDto> myAssigned(@AuthenticationPrincipal AccountPrincipal p) {
        if (p == null || p.getStaffId() == null) {
            return List.of();
        }
        return portal.assignedTo(p.getStaffId());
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
    public Map<String, Object> staffTicketDetail(@AuthenticationPrincipal AccountPrincipal p, @PathVariable Long id) {
        return portal.getStaffTicketDetail(id, p);
    }

    @PatchMapping("/staff/tickets/{id}/toggle-ai")
    public TicketDto toggleAi(@AuthenticationPrincipal AccountPrincipal p, @PathVariable Long id) {
        return portal.toggleAiLock(id, p);
    }

    @PostMapping("/staff/tickets/{id}/reply")
    public MessageDto staffReply(@AuthenticationPrincipal AccountPrincipal p,
                                 @PathVariable Long id,
                                 @RequestBody Map<String, Object> req) {
        return portal.staffReplyTicket(id, req, p);
    }

    @GetMapping("/staff/approvals")
    public Map<String, Object> staffApprovals(@AuthenticationPrincipal AccountPrincipal p) {
        return portal.getPendingApprovals(p);
    }

    @PostMapping("/staff/refunds/{id}/approve")
    public Map<String, Object> approveRefund(@AuthenticationPrincipal AccountPrincipal p,
                                             @PathVariable Long id,
                                             @RequestBody(required = false) Map<String, Object> body) {
        return portal.approveRefund(id, body != null ? body : Map.of(), p);
    }

    @PostMapping("/staff/refunds/{id}/approve-return")
    public Map<String, Object> approveReturn(@AuthenticationPrincipal AccountPrincipal p,
                                             @PathVariable Long id,
                                             @RequestBody(required = false) Map<String, Object> body) {
        return portal.approveReturn(id, body != null ? body : Map.of(), p);
    }

    @PostMapping("/staff/refunds/{id}/warehouse-inspect")
    public Map<String, Object> warehouseInspectReturn(@AuthenticationPrincipal AccountPrincipal p,
                                                      @PathVariable Long id,
                                                      @RequestBody Map<String, Object> body) {
        return portal.warehouseInspectReturn(id, body != null ? body : Map.of(), p);
    }

    @PostMapping("/staff/refunds/{id}/reject")
    public Map<String, Object> rejectRefund(@AuthenticationPrincipal AccountPrincipal p,
                                            @PathVariable Long id,
                                            @RequestBody(required = false) Map<String, Object> body) {
        return portal.rejectRefund(id, body != null ? body : Map.of(), p);
    }

    // GIẢI PHÁP 3: Xử lý giải quyết khiếu nại và đánh thức L08
    @PostMapping("/staff/complaints/{code}/resolve")
    public Map<String, Object> resolveComplaint(@AuthenticationPrincipal AccountPrincipal p,
                                                @PathVariable String code,
                                                @RequestBody Map<String, Object> body) {
        return portal.resolveComplaint(code, body, p);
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
        return portal.updateWarrantyStatus(caseCode, body, p);
    }

    @PostMapping("/staff/approvals/ai-draft/{ticketId}/action")
    public Map<String, Object> actionAiDraft(@AuthenticationPrincipal AccountPrincipal p,
                                             @PathVariable Long ticketId,
                                             @RequestBody Map<String, Object> req) {
        return portal.actionAiDraft(ticketId, req, p);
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
    public Map<String, Object> submitPortalCsat(@AuthenticationPrincipal AccountPrincipal p,
                                                @PathVariable Long id,
                                                @RequestBody Map<String, Object> req) {
        portal.assertCustomerOwnsTicket(p, id);
        Map<String, Object> payload = new java.util.HashMap<>(req != null ? req : Map.of());
        payload.putIfAbsent("source", "WEB");
        payload.put("authenticatedOwnerVerified", p != null);
        return csatService.submitCsat(id, payload);
    }
}
