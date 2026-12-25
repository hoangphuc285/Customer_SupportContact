package com.example.cd2.service;

import com.example.cd2.dto.*;
import com.example.cd2.entity.*;
import com.example.cd2.enums.*;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.*;
import com.example.cd2.security.AccountPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class PortalService {

    private static final Logger log = LoggerFactory.getLogger(PortalService.class);

    private final CustomerOrderRepository orders;
    private final OrderItemRepository orderItems;
    private final TicketRepository tickets;
    private final MessageRepository messages;
    private final WarrantyRepository warranties;
    private final WarrantyCaseRepository warrantyCases;
    private final RefundRepository refunds;
    private final ComplaintRepository complaints;
    private final CustomerRepository customers;
    private final DepartmentRepository departments;
    private final N8nClientService n8nService;
    private final KbDocumentRepository kbDocuments;
    private final QaService qaService;
    private final KnowledgeGapRepository knowledgeGaps;
    private final QaScoreRepository qaScores;
    private final ReportingService reportingService;
    private final AuditLogRepository auditLogs;
    private final StaffRepository staffRepo;
    private final N8nWaitSessionService waitSessions;
    private final TicketAiNoteRepository aiNotes;
    private final SystemPolicyService policyService;
    private final SlaRuleRepository slaRules;

    public PortalService(
            CustomerOrderRepository orders,
            OrderItemRepository orderItems,
            TicketRepository tickets,
            MessageRepository messages,
            WarrantyRepository warranties,
            WarrantyCaseRepository warrantyCases,
            RefundRepository refunds,
            ComplaintRepository complaints,
            CustomerRepository customers,
            DepartmentRepository departments,
            N8nClientService n8nService,
            KbDocumentRepository kbDocuments,
            QaService qaService,
            KnowledgeGapRepository knowledgeGaps,
            QaScoreRepository qaScores,
            ReportingService reportingService,
            AuditLogRepository auditLogs,
            StaffRepository staffRepo,
            N8nWaitSessionService waitSessions,
            TicketAiNoteRepository aiNotes,
            SystemPolicyService policyService,
            SlaRuleRepository slaRules) {
        this.orders = orders;
        this.orderItems = orderItems;
        this.tickets = tickets;
        this.messages = messages;
        this.warranties = warranties;
        this.warrantyCases = warrantyCases;
        this.refunds = refunds;
        this.complaints = complaints;
        this.customers = customers;
        this.departments = departments;
        this.n8nService = n8nService;
        this.kbDocuments = kbDocuments;
        this.qaService = qaService;
        this.knowledgeGaps = knowledgeGaps;
        this.qaScores = qaScores;
        this.reportingService = reportingService;
        this.auditLogs = auditLogs;
        this.staffRepo = staffRepo;
        this.waitSessions = waitSessions;
        this.aiNotes = aiNotes;
        this.policyService = policyService;
        this.slaRules = slaRules;
    }

    public Map<String, Object> getPublicPolicies() {
        return policyService.toMap(policyService.getPolicyReadOnly());
    }

    private SystemPolicy currentPolicy() {
        SystemPolicy p = policyService != null ? policyService.getPolicyReadOnly() : null;
        return p != null ? p : new SystemPolicy();
    }

    private long resolveComplaintSlaMinutes(Severity severity, Priority priority) {
        if (slaRules != null && priority != null) {
            Optional<SlaRule> rule = slaRules.findByPriorityAndCategory(priority, "COMPLAINT");
            if (rule.isPresent() && rule.get().getResolutionMinutes() > 0) {
                return rule.get().getResolutionMinutes();
            }
        }
        SystemPolicy policy = currentPolicy();
        int hours = switch (severity != null ? severity : Severity.MAJOR) {
            case CRITICAL -> policy.getComplaintCriticalHours();
            case MINOR -> policy.getComplaintMinorHours();
            case MAJOR -> policy.getComplaintMajorHours();
        };
        return Math.max(1, hours) * 60L;
    }

    private boolean isStaff(AccountPrincipal p) {
        return p != null && p.getRole() != null && p.getRole() != AccountRole.CUSTOMER;
    }

    private String sanitizeHttpUrlOrEmpty(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String trimmed = raw.trim();
        if (trimmed.matches("^/api/uploads/[a-zA-Z0-9._-]+(\\?exp=\\d+&sig=[a-fA-F0-9]{64})?$")) {
            return trimmed;
        }
        try {
            java.net.URI uri = java.net.URI.create(trimmed);
            String scheme = uri.getScheme();
            if (scheme != null && (scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))
                    && uri.getHost() != null && !uri.getHost().isBlank()) {
                return uri.toString();
            }
        } catch (IllegalArgumentException ignored) {}
        throw new ApiException(HttpStatus.BAD_REQUEST, "URL không hợp lệ (chỉ chấp nhận http/https hoặc tệp đã tải lên)");
    }

    public void assertCustomerOwnsTicket(AccountPrincipal p, Long ticketId) {
        Ticket t = tickets.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket #" + ticketId));
        assertCustomerOwnsTicket(p, t);
    }

    public void assertCustomerOwnsTicket(AccountPrincipal p, String ticketIdOrCode) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        if (isStaff(p)) return;
        Optional<Ticket> opt = tickets.findByTicketCode(ticketIdOrCode.trim());
        if (opt.isEmpty()) {
            try { opt = tickets.findById(Long.parseLong(ticketIdOrCode.trim())); } catch (NumberFormatException ignored) {}
        }
        Ticket t = opt.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket: " + ticketIdOrCode));
        assertCustomerOwnsTicket(p, t);
    }

    private void assertCustomerOwnsTicket(AccountPrincipal p, Ticket t) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        if (isStaff(p)) {
            assertCanViewTicket(t, p);
            return;
        }
        if (p.getCustomerId() == null || t.getCustomer() == null || !p.getCustomerId().equals(t.getCustomer().getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập ticket này");
        }
    }

    public void assertStaffCanViewTicket(AccountPrincipal p, Long ticketId) {
        Ticket t = tickets.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket #" + ticketId));
        assertCanViewTicket(t, p);
    }

    private void assertCanViewTicket(Ticket t, AccountPrincipal p) {
        if (!canViewTicket(t, p)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền thao tác trên ticket này");
        }
    }

    private Staff resolveRefundHandler(Refund r) {
        if (r.getStaff() != null) {
            return r.getStaff();
        }
        Staff ticketAssignee = r.getTicket() != null ? r.getTicket().getAssignee() : null;
        if (ticketAssignee == null) {
            return null;
        }
        String dept = ticketAssignee.getDepartment() != null && ticketAssignee.getDepartment().getCode() != null
                ? ticketAssignee.getDepartment().getCode()
                : "";
        StaffRole role = ticketAssignee.getRole();
        if ("ACCOUNTING".equalsIgnoreCase(dept)
                || role == StaffRole.TEAM_LEAD
                || role == StaffRole.MANAGER
                || role == StaffRole.ADMIN) {
            return ticketAssignee;
        }
        return null;
    }

    private boolean canStaffSeeRefund(Refund r, AccountPrincipal p) {
        if (p == null) return false;
        if (isUnrestricted(p)) return true;
        if ("WAREHOUSE".equalsIgnoreCase(p.getDepartmentCode())
                && (r.isReturnRequired()
                    || r.getStatus() == RefundStatus.RETURN_APPROVED
                    || r.getStatus() == RefundStatus.ITEM_SHIPPED
                    || r.getStatus() == RefundStatus.ITEM_RECEIVED)) {
            return true;
        }
        if (p.getRole() == AccountRole.TEAM_LEAD
                && r.getApprovalLevel() == ApprovalLevel.TEAM_LEAD
                && !r.isFraudFlag()) {
            return true;
        }
        Staff handler = resolveRefundHandler(r);
        if (handler != null) {
            return p.getStaffId() != null && handler.getId().equals(p.getStaffId());
        }
        return "ACCOUNTING".equalsIgnoreCase(p.getDepartmentCode());
    }

    private void assertCanAccessRefund(Refund r, AccountPrincipal p, boolean forCustomerAction) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        if (isStaff(p)) {
            if (!canStaffSeeRefund(r, p)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập yêu cầu hoàn tiền này");
            }
            return;
        }
        Long ownerId = r.getOrder() != null && r.getOrder().getCustomer() != null
                ? r.getOrder().getCustomer().getId()
                : (r.getTicket() != null && r.getTicket().getCustomer() != null ? r.getTicket().getCustomer().getId() : null);
        if (p.getCustomerId() == null || ownerId == null || !p.getCustomerId().equals(ownerId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập yêu cầu hoàn tiền này");
        }
    }

    private void assertCanAccessComplaint(Complaint c, AccountPrincipal p) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        if (isUnrestricted(p)) return;
        Staff s = c.getStaff() != null ? c.getStaff() : (c.getTicket() != null ? c.getTicket().getAssignee() : null);
        if (s != null && p.getStaffId() != null && s.getId().equals(p.getStaffId())) return;
        Department d = c.getDepartment() != null ? c.getDepartment() : (c.getTicket() != null ? c.getTicket().getDepartment() : null);
        if (s == null && p.getDepartmentId() != null && d != null && d.getId().equals(p.getDepartmentId())) return;
        throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền xử lý khiếu nại này");
    }

    private void assertCanAccessWarranty(WarrantyCase wc, AccountPrincipal p) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        if (isUnrestricted(p)) return;
        Staff s = wc.getStaff() != null ? wc.getStaff() : (wc.getTicket() != null ? wc.getTicket().getAssignee() : null);
        if (s != null && p.getStaffId() != null && s.getId().equals(p.getStaffId())) return;
        if (s == null && "TECH".equalsIgnoreCase(p.getDepartmentCode())) return;
        throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền cập nhật phiếu bảo hành này");
    }

    private boolean hasRefundApprovalPermission(Refund r, AccountPrincipal p) {
        if (p == null || !canStaffSeeRefund(r, p)) return false;
        AccountRole role = p.getRole();
        if (r.isFraudFlag() || r.getApprovalLevel() == ApprovalLevel.MANAGER) {
            return role == AccountRole.MANAGER || role == AccountRole.ADMIN;
        }
        if (r.getApprovalLevel() == ApprovalLevel.TEAM_LEAD) {
            return role == AccountRole.TEAM_LEAD || role == AccountRole.MANAGER || role == AccountRole.ADMIN;
        }
        return true;
    }

    private void assertRefundApprovalPermission(Refund r, AccountPrincipal p) {
        assertCanAccessRefund(r, p, false);
        AccountRole role = p.getRole();
        if (r.isFraudFlag() || r.getApprovalLevel() == ApprovalLevel.MANAGER) {
            if (role != AccountRole.MANAGER && role != AccountRole.ADMIN) {
                BigDecimal tlMax = currentPolicy().getRefundTeamLeadMaxAmount();
                throw new ApiException(HttpStatus.FORBIDDEN,
                        "Yêu cầu hoàn tiền trên " + String.format("%,.0f", tlMax.doubleValue()).replace(',', '.')
                                + "đ hoặc có cờ nghi gian lận cần MANAGER/ADMIN phê duyệt");
            }
        } else if (r.getApprovalLevel() == ApprovalLevel.TEAM_LEAD) {
            if (role != AccountRole.TEAM_LEAD && role != AccountRole.MANAGER && role != AccountRole.ADMIN) {
                throw new ApiException(HttpStatus.FORBIDDEN,
                        "Yêu cầu hoàn tiền mức TEAM_LEAD cần TEAM_LEAD/MANAGER/ADMIN phê duyệt");
            }
        }
    }

    // ---- Khach hang: du lieu thuc tu SQL ----
    public List<OrderDto> myOrders(Long customerId) {
        if (customerId == null) {
            return List.of();
        }
        return orders.findByCustomerId(customerId).stream().map(this::toOrderDto).toList();
    }

    public OrderDto getOrderByCode(String orderCode, AccountPrincipal p) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        if (orderCode == null || orderCode.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thiếu mã đơn hàng");
        }
        String clean = orderCode.trim().replace("#", "");
        CustomerOrder order = orders.findByOrderCode(clean)
                .or(() -> {
                    if (clean.matches("(?i)DH\\d+")) {
                        return orders.findByOrderCode(clean.replaceFirst("(?i)DH", "DH-"));
                    } else if (clean.matches("(?i)DH-\\d+")) {
                        return orders.findByOrderCode(clean.replaceFirst("(?i)DH-", "DH"));
                    }
                    return Optional.empty();
                })
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng " + clean));
        if (!isStaff(p)) {
            if (p.getCustomerId() == null || order.getCustomer() == null
                    || !p.getCustomerId().equals(order.getCustomer().getId())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền xem đơn hàng này");
            }
        }
        return toOrderDto(order);
    }

    public List<WarrantyDto> myWarranties(Long customerId) {
        if (customerId == null) {
            return List.of();
        }
        return warranties.findByCustomerId(customerId).stream().map(this::toWarrantyDto).toList();
    }

    public List<WarrantyDto> allWarranties() {
        return warranties.findAll(org.springframework.data.domain.Sort.by(
                org.springframework.data.domain.Sort.Direction.DESC, "id"))
                .stream()
                .map(this::toWarrantyDto)
                .toList();
    }

    private WarrantyDto toWarrantyDto(Warranty w) {
        return new WarrantyDto(
                w.getId(),
                w.getSerialNumber(),
                w.getOrderItem() != null ? w.getOrderItem().getProductName() : "Thiết bị điện tử",
                w.getStatus().name(),
                w.getStartDate(),
                w.getEndDate(),
                w.getCustomer() != null ? w.getCustomer().getFullName() : "Khách hàng"
        );
    }

    private RefundDto toRefundDto(Refund r, Staff s, String fallbackStaffName, String defaultApprovalLevel) {
        return new RefundDto(
                r.getId(),
                r.getRefundCode(),
                r.getOrder() != null ? r.getOrder().getOrderCode() : "ORD-N/A",
                r.getAmount(),
                r.getReason(),
                r.getStatus().name(),
                r.getApprovalLevel() != null ? r.getApprovalLevel().name() : defaultApprovalLevel,
                r.getEvidenceUrl(),
                r.getTicket() != null ? r.getTicket().getTicketCode() : null,
                r.getTicket() != null ? r.getTicket().getId() : null,
                r.getCreatedAt(),
                s != null ? s.getId() : null,
                s != null ? s.getFullName() : fallbackStaffName,
                s != null ? s.getEmail() : "",
                r.getPaymentRef(),
                r.getApprovedAt(),
                r.getPaidAt(),
                r.isReturnRequired(),
                r.getReturnTrackingCode(),
                r.getReturnCarrier(),
                r.getReturnShippedAt(),
                r.getReturnReceivedAt(),
                r.getInspectionStatus(),
                r.getInspectionNote(),
                r.getInspectedBy()
        );
    }

    public List<RefundDto> myRefunds(Long customerId) {
        if (customerId == null) {
            return List.of();
        }
        List<Refund> list = refunds.findByCustomerId(customerId);
        return list.stream().map(r -> {
            Staff s = r.getStaff() != null ? r.getStaff() : (r.getTicket() != null ? r.getTicket().getAssignee() : null);
            return toRefundDto(r, s, "Kế toán xử lý", "AUTO");
        }).toList();
    }

    public List<ComplaintDto> myComplaints(Long customerId) {
        if (customerId == null) {
            return List.of();
        }
        List<Complaint> list = complaints.findByCustomerId(customerId);
        return list.stream().map(c -> new ComplaintDto(
                c.getId(),
                c.getComplaintCode(),
                c.getDepartment() != null ? c.getDepartment().getName() : "Bộ phận Tiếp nhận",
                c.getType().name(),
                c.getSeverity().name(),
                c.getStatus().name(),
                c.getDescription(),
                c.getDueAt()
        )).toList();
    }

    public PortalStatsDto getStats() {
        long oCount = orders.count();
        long wCount = warranties.count();
        long tCount = tickets.count();
        BigDecimal refundedTotal = refunds.findAll().stream()
                .filter(r -> r.getStatus() == RefundStatus.PAID)
                .map(Refund::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new PortalStatsDto(oCount, wCount, tCount, refundedTotal, 4.9, "< 30s");
    }

    public List<TicketDto> myTickets(Long customerId) {
        return myTickets(customerId, null);
    }

    public List<TicketDto> searchTickets(Long customerId, String email, String searchCode, AccountPrincipal p) {
        if (searchCode != null && !searchCode.isBlank()) {
            String clean = searchCode.trim();
            boolean allowAll = isStaff(p);
            // 1. Tìm chính xác theo mã vé (lọc quyền sở hữu cho khách hàng)
            Optional<Ticket> exact = tickets.findByTicketCode(clean);
            if (exact.isEmpty() && !clean.startsWith("TK-") && !clean.startsWith("CHAT-")) {
                exact = tickets.findByTicketCode("TK-" + clean);
            }
            if (exact.isPresent()) {
                Ticket t = exact.get();
                if (allowAll ? canViewTicket(t, p)
                        : (customerId != null && t.getCustomer() != null && customerId.equals(t.getCustomer().getId()))) {
                    return List.of(toDto(t));
                }
                return List.of();
            }

            // 2. Tìm tương đối chỉ trong tập vé mà người dùng được phép xem
            String lower = clean.toLowerCase();
            List<Ticket> baseList = allowAll
                    ? tickets.findAllByOrderByCreatedAtDesc().stream().filter(t -> canViewTicket(t, p)).toList()
                    : (customerId != null ? tickets.findByCustomerIdOrderByCreatedAtDesc(customerId) : List.of());
            return baseList.stream()
                    .filter(t -> (t.getTicketCode() != null && t.getTicketCode().toLowerCase().contains(lower)) ||
                                 (t.getSubject() != null && t.getSubject().toLowerCase().contains(lower)))
                    .map(this::toDto)
                    .toList();
        }

        // Mặc định trả về vé của người dùng
        return myTickets(customerId, email);
    }

    public List<TicketDto> myTickets(Long customerId, String email) {
        if (customerId == null && email != null && !email.isBlank()) {
            customerId = customers.findFirstByEmailOrderByIdAsc(email.trim().toLowerCase())
                    .map(Customer::getId)
                    .orElse(null);
        }
        if (customerId == null) {
            return List.of();
        }
        List<Ticket> list = tickets.findByCustomerIdOrderByCreatedAtDesc(customerId);
        return list.stream().map(this::toDto).toList();
    }

    public List<MessageDto> myTicketMessages(AccountPrincipal p, Long ticketId) {
        Ticket t = tickets.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket"));
        assertCustomerOwnsTicket(p, t);
        return messages.findByTicketIdOrderByIdAsc(ticketId).stream()
                .filter(m -> m.getSenderType() != SenderType.SYSTEM)
                .map(m -> new MessageDto(m.getId(), m.getSenderType().name(), m.getContentOriginal(), m.getCreatedAt()))
                .toList();
    }

    // ---- KET NOI TAO MOI & DONG BO VOI N8N ----

    @Transactional
    public RefundDto createRefund(Map<String, Object> req, Long customerId) {
        if (customerId == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập để gửi yêu cầu hoàn tiền");
        }
        Customer customer = customers.findById(customerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy hồ sơ khách hàng"));

        String rawOrderCode = req.get("orderCode") != null ? req.get("orderCode").toString().trim() : "";
        if (rawOrderCode.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng cung cấp mã đơn hàng cần hoàn tiền");
        }

        CustomerOrder order = orders.findByOrderCode(rawOrderCode)
                .or(() -> orders.findByOrderCode(rawOrderCode.replaceFirst("(?i)^DH(?=\\d)", "DH-")))
                .or(() -> orders.findByOrderCode(rawOrderCode.replaceFirst("(?i)^DH-", "DH")))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng: " + rawOrderCode));

        if (order.getCustomer() == null || !customerId.equals(order.getCustomer().getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Đơn hàng này không thuộc tài khoản của bạn");
        }
        assertOrderEligibleForRefund(order, null);

        BigDecimal amount;
        if (req.get("amount") == null || req.get("amount").toString().isBlank()) {
            amount = order.getTotalAmount();
        } else {
            try {
                amount = new BigDecimal(req.get("amount").toString().trim());
            } catch (NumberFormatException ex) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Số tiền hoàn không hợp lệ");
            }
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Số tiền hoàn phải lớn hơn 0");
        }
        if (order.getTotalAmount() != null && amount.compareTo(order.getTotalAmount()) > 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Số tiền hoàn không được vượt quá tổng giá trị đơn hàng (" + order.getTotalAmount().toPlainString() + "đ)");
        }

        String reason = req.get("reason") != null && !req.get("reason").toString().isBlank()
                ? req.get("reason").toString().trim()
                : "Yêu cầu hoàn tiền";
        String evidenceUrl = sanitizeHttpUrlOrEmpty(req.get("evidenceUrl") != null ? req.get("evidenceUrl").toString() : "");

        // Tự động phân công nhân viên Kế toán / Tài chính có tải hiện tại thấp nhất (Luồng L09)
        Department refundDept = departments.findFirstByCodeOrderByIdAsc("ACCOUNTING")
                .or(() -> departments.findFirstByCodeOrderByIdAsc("KE_TOAN"))
                .or(() -> departments.findFirstByCodeOrderByIdAsc("FINANCE"))
                .or(() -> departments.findFirstByCodeOrderByIdAsc("SUPPORT"))
                .orElse(null);
        Staff assignedStaff = null;
        if (refundDept != null) {
            assignedStaff = staffRepo.findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(refundDept.getId()).orElse(null);
        }
        if (assignedStaff == null) {
            Department supportDept = departments.findFirstByCodeOrderByIdAsc("SUPPORT").orElse(null);
            if (supportDept != null) {
                assignedStaff = staffRepo.findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(supportDept.getId()).orElse(null);
            }
        }
        if (assignedStaff == null) {
            assignedStaff = staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc().orElse(null);
        }

        // Tạo Ticket thực tế để lưu trữ và liên kết với Refund
        Ticket ticket = new Ticket();
        ticket.setTicketCode("TK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        ticket.setCustomer(customer);
        ticket.setSubject("Yêu cầu hoàn tiền đơn hàng #" + order.getOrderCode());
        ticket.setIntent(Intent.REFUND);
        ticket.setChannel(Channel.WEB);
        ticket.setStatus(TicketStatus.OPEN);
        ticket.setPriority(Priority.P2);
        ticket.setNeedHumanReview(false);
        if (refundDept != null) {
            ticket.setDepartment(refundDept);
        }
        if (assignedStaff != null) {
            ticket.setAssignee(assignedStaff);
        }
        Ticket savedTicket = tickets.save(ticket);

        // Lưu tin nhắn yêu cầu của khách hàng
        Message msg = new Message();
        msg.setTicket(savedTicket);
        msg.setSenderType(SenderType.CUSTOMER);
        msg.setChannel(Channel.WEB);
        msg.setContentOriginal(reason + (!evidenceUrl.isBlank() ? " | Link bằng chứng: " + evidenceUrl : ""));
        msg.setContentTranslated(msg.getContentOriginal());
        msg.setLanguage("vi");
        msg.setApprovedByHuman(false);
        messages.save(msg);

        SystemPolicy policy = currentPolicy();
        BigDecimal autoMax = policy.getRefundAutoMaxAmount() != null ? policy.getRefundAutoMaxAmount() : BigDecimal.valueOf(500000);
        BigDecimal teamLeadMax = policy.getRefundTeamLeadMaxAmount() != null ? policy.getRefundTeamLeadMaxAmount() : BigDecimal.valueOf(5000000);
        ApprovalLevel level;
        if (amount.compareTo(autoMax) <= 0) {
            level = ApprovalLevel.AUTO;
        } else if (amount.compareTo(teamLeadMax) <= 0) {
            level = ApprovalLevel.TEAM_LEAD;
        } else {
            level = ApprovalLevel.MANAGER;
        }

        String dateStr = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE);
        String refundCode = "REF-" + dateStr + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        Refund r = new Refund();
        r.setRefundCode(refundCode);
        r.setOrder(order);
        r.setTicket(savedTicket);
        r.setAmount(amount);
        r.setReason(reason);
        r.setEvidenceUrl(evidenceUrl.isBlank() ? null : evidenceUrl);
        r.setStatus(RefundStatus.PENDING_APPROVAL);
        r.setApprovalLevel(level);
        if (assignedStaff != null) {
            r.setStaff(assignedStaff);
            staffRepo.incrementLoad(assignedStaff.getId());
        }
        Refund saved = refunds.save(r);

        Map<String, Object> n8nData = new HashMap<>();
        n8nData.put("refund_code", saved.getRefundCode());
        n8nData.put("ticket_id", savedTicket.getId());
        n8nData.put("id", savedTicket.getId());
        n8nData.put("ticket_code", savedTicket.getTicketCode());
        n8nData.put("order_code", order.getOrderCode());
        n8nData.put("customer_id", customer.getId());
        n8nData.put("customer_name", customer.getFullName() != null ? customer.getFullName() : "Khách hàng");
        n8nData.put("customer_email", customer.getEmail() != null ? customer.getEmail() : "");
        if (customer.getTelegramId() != null && !customer.getTelegramId().isBlank()) {
            try {
                n8nData.put("chat_id", Long.parseLong(customer.getTelegramId().trim()));
            } catch (NumberFormatException ignored) {}
        }
        n8nData.put("amount_requested", amount);
        n8nData.put("amount", amount);
        n8nData.put("evidence_url", evidenceUrl);
        n8nData.put("reason", reason);
        String promptContent = String.format("Tôi muốn yêu cầu hoàn tiền cho đơn hàng %s. Lý do: %s. Số tiền yêu cầu hoàn: %s VNĐ",
                order.getOrderCode(), reason, amount.toPlainString());
        n8nData.put("content_original", promptContent);
        n8nData.put("message", promptContent);
        n8nData.put("channel", "WEB");
        if (assignedStaff != null) {
            n8nData.put("assigned_staff_id", assignedStaff.getId());
            n8nData.put("assigned_staff_name", assignedStaff.getFullName());
            n8nData.put("assigned_staff_email", assignedStaff.getEmail());
            n8nData.put("staff_id", assignedStaff.getId());
        }
        n8nService.triggerRefund(n8nData);

        return toRefundDto(saved, assignedStaff, "Kế toán xử lý", "AUTO");
    }

    @Transactional
    public Map<String, Object> createWarrantyClaim(Map<String, Object> req, Long customerId, AccountPrincipal p) {
        String serialNumber = req.get("serialNumber") != null ? req.get("serialNumber").toString().trim() : "";
        if (serialNumber.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng cung cấp số Serial thiết bị");
        }
        String issueDesc = req.get("issueDescription") != null && !req.get("issueDescription").toString().isBlank()
                ? req.get("issueDescription").toString().trim()
                : "Lỗi thiết bị";
        String serviceType = req.get("serviceType") != null ? req.get("serviceType").toString().trim() : "SEND_IN";

        Warranty war = warranties.findBySerialNumber(serialNumber)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy thông tin bảo hành cho số Serial: " + serialNumber));

        if (!isStaff(p)) {
            if (customerId == null || war.getCustomer() == null || !customerId.equals(war.getCustomer().getId())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Số Serial này không thuộc tài khoản của bạn");
            }
        }
        CustomerOrder warrantyOrder = (war.getOrderItem() != null) ? war.getOrderItem().getOrder() : null;
        if (warrantyOrder != null) {
            if (warrantyOrder.getStatus() == OrderStatus.REFUNDED) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Đơn hàng " + warrantyOrder.getOrderCode() + " đã được trả hàng / hoàn tiền nên thiết bị không còn hiệu lực bảo hành");
            }
            if (warrantyOrder.getStatus() == OrderStatus.CANCELLED) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Đơn hàng " + warrantyOrder.getOrderCode() + " đã bị hủy nên không đủ điều kiện bảo hành");
            }
            if (warrantyOrder.getStatus() != OrderStatus.DELIVERED) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Chỉ sản phẩm thuộc đơn hàng đã giao thành công (DELIVERED) mới đủ điều kiện bảo hành (hiện tại: " + warrantyOrder.getStatus() + ")");
            }
            Optional<Refund> activeRefund = refunds.findFirstByOrderIdAndStatusInOrderByIdDesc(
                    warrantyOrder.getId(), BLOCKING_REFUND_STATUSES);
            if (activeRefund.isPresent()) {
                Refund ex = activeRefund.get();
                if (ex.getStatus() == RefundStatus.PAID || ex.getStatus() == RefundStatus.APPROVED) {
                    throw new ApiException(HttpStatus.CONFLICT,
                            "Đơn hàng " + warrantyOrder.getOrderCode() + " đã được duyệt hoàn tiền (#" + ex.getRefundCode()
                                    + ") nên thiết bị không còn hiệu lực bảo hành");
                }
                throw new ApiException(HttpStatus.CONFLICT,
                        "Đơn hàng " + warrantyOrder.getOrderCode() + " đang có yêu cầu hoàn tiền #" + ex.getRefundCode()
                                + " chờ xử lý nên tạm thời không thể đăng ký bảo hành");
            }
        }
        if (war.getStatus() == WarrantyStatus.VOID) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Thiết bị đã mất hiệu lực bảo hành (VOID — đơn hàng đã trả hàng hoặc hoàn tiền)");
        }
        if (war.getStatus() == WarrantyStatus.EXPIRED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thiết bị không còn hiệu lực bảo hành (trạng thái: EXPIRED)");
        }
        if (war.getEndDate() != null && war.getEndDate().isBefore(LocalDate.now(java.time.ZoneOffset.UTC))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thiết bị đã hết hạn bảo hành từ ngày " + war.getEndDate());
        }

        // Lỗi #4: Chặn tạo trùng phiếu bảo hành khi cùng Serial đang có ca mở chưa đóng
        Optional<WarrantyCase> activeCase = warrantyCases.findFirstByWarrantyIdAndStatusInOrderByIdDesc(
                war.getId(), ACTIVE_WARRANTY_CASE_STATUSES);
        if (activeCase.isPresent()) {
            WarrantyCase ex = activeCase.get();
            throw new ApiException(HttpStatus.CONFLICT,
                    "Thiết bị Serial " + serialNumber + " đang có phiếu bảo hành #" + ex.getCaseCode()
                            + " ở trạng thái " + ex.getStatus() + " chưa hoàn tất nên không thể tạo thêm phiếu mới");
        }

        Customer customer = war.getCustomer();
        if (customer == null && customerId != null) {
            customer = customers.findById(customerId).orElse(null);
        }
        if (customer == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không xác định được khách hàng sở hữu thiết bị");
        }

        // Tự động phân công kỹ thuật viên phòng TECH có tải thấp nhất (Luồng L10)
        Department techDept = departments.findFirstByCodeOrderByIdAsc("TECH")
                .or(() -> departments.findFirstByCodeOrderByIdAsc("TECHNICAL"))
                .or(() -> departments.findFirstByCodeOrderByIdAsc("KY_THUAT"))
                .or(() -> departments.findFirstByCodeOrderByIdAsc("SUPPORT"))
                .orElse(null);

        Staff assignedTech = null;
        if (techDept != null) {
            assignedTech = staffRepo.findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(techDept.getId()).orElse(null);
        }
        if (assignedTech == null) {
            Department supportDept = departments.findFirstByCodeOrderByIdAsc("SUPPORT").orElse(null);
            if (supportDept != null) {
                assignedTech = staffRepo.findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(supportDept.getId()).orElse(null);
            }
        }
        if (assignedTech == null) {
            assignedTech = staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc().orElse(null);
        }

        String prodName = (war.getOrderItem() != null) ? war.getOrderItem().getProductName() : "Thiết bị chính hãng";

        Ticket ticket = new Ticket();
        ticket.setTicketCode("TK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        ticket.setCustomer(customer);
        ticket.setSubject(truncateSubject("Yêu cầu bảo hành: " + prodName + " (" + serialNumber + ")"));
        ticket.setIntent(Intent.WARRANTY);
        ticket.setChannel(Channel.WEB);
        ticket.setStatus(TicketStatus.OPEN);
        ticket.setPriority(Priority.P2);
        ticket.setNeedHumanReview(false);
        if (techDept != null) {
            ticket.setDepartment(techDept);
        }
        if (assignedTech != null) {
            ticket.setAssignee(assignedTech);
        }
        Ticket savedTicket = tickets.save(ticket);

        Message msg = new Message();
        msg.setTicket(savedTicket);
        msg.setSenderType(SenderType.CUSTOMER);
        msg.setChannel(Channel.WEB);
        msg.setContentOriginal("Yêu cầu bảo hành số serial " + serialNumber + " (" + prodName + "). Hình thức bàn giao: " + serviceType + ". Chi tiết lỗi: " + issueDesc);
        msg.setContentTranslated(msg.getContentOriginal());
        msg.setLanguage("vi");
        msg.setApprovedByHuman(false);
        messages.save(msg);

        WarrantyCase wc = new WarrantyCase();
        wc.setCaseCode("WR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        wc.setWarranty(war);
        wc.setTicket(savedTicket);
        wc.setIssueDescription(issueDesc);
        wc.setStatus(WarrantyCaseStatus.CREATED);
        wc.setServiceCenter("Trung tâm bảo hành LotusCare");
        if (assignedTech != null) {
            wc.setStaff(assignedTech);
            staffRepo.incrementLoad(assignedTech.getId());
        }
        WarrantyCase saved = warrantyCases.save(wc);

        Map<String, Object> n8nData = new HashMap<>();
        n8nData.put("case_code", saved.getCaseCode());
        n8nData.put("ticket_id", savedTicket.getId());
        n8nData.put("ticket_code", savedTicket.getTicketCode());
        n8nData.put("serial_number", serialNumber);
        n8nData.put("order_code", war.getOrderItem() != null && war.getOrderItem().getOrder() != null
                ? war.getOrderItem().getOrder().getOrderCode() : req.get("orderCode"));
        n8nData.put("issue_desc", issueDesc);
        n8nData.put("service_type", serviceType);
        n8nData.put("customer_id", customer.getId());
        n8nData.put("customer_name", customer.getFullName() != null ? customer.getFullName() : "Khách hàng");
        n8nData.put("customer_email", customer.getEmail() != null ? customer.getEmail() : "");
        if (assignedTech != null) {
            n8nData.put("assigned_staff_id", assignedTech.getId());
            n8nData.put("assigned_staff_name", assignedTech.getFullName());
            n8nData.put("assigned_staff_email", assignedTech.getEmail());
            n8nData.put("staff_id", assignedTech.getId());
        }
        n8nService.triggerWarranty(n8nData);

        Map<String, Object> res = new HashMap<>();
        res.put("id", saved.getId());
        res.put("caseCode", saved.getCaseCode());
        res.put("serialNumber", serialNumber);
        res.put("status", saved.getStatus().name());
        res.put("serviceCenter", saved.getServiceCenter());
        res.put("ticketCode", savedTicket.getTicketCode());
        res.put("ticketId", savedTicket.getId());
        res.put("staffId", assignedTech != null ? assignedTech.getId() : null);
        res.put("staffName", assignedTech != null ? assignedTech.getFullName() : "Kỹ thuật viên LotusCare");
        return res;
    }

    @Transactional
    public ComplaintDto createComplaint(Map<String, Object> req, Long customerId) {
        String desc = (String) req.getOrDefault("description", 
                        req.getOrDefault("content", 
                        req.getOrDefault("message", 
                        req.getOrDefault("details", "Khiếu nại dịch vụ"))));
        String deptCode = req.get("departmentCode") != null ? req.get("departmentCode").toString().trim() : null;
        String sevStr = req.get("severity") != null ? req.get("severity").toString().trim() : null;
        String typeStr = req.get("type") != null ? req.get("type").toString().trim()
                : req.get("complaint_type") != null ? req.get("complaint_type").toString().trim() : null;
        String lowerDesc = desc != null ? desc.toLowerCase() : "";

        boolean isLegalComplaint = "LEGAL".equalsIgnoreCase(typeStr)
                || lowerDesc.contains("pháp lý") || lowerDesc.contains("tranh chấp")
                || lowerDesc.contains("kiện") || lowerDesc.contains("luật sư")
                || lowerDesc.contains("công an") || lowerDesc.contains("báo chí")
                || lowerDesc.contains("lừa đảo") || lowerDesc.contains("chiếm đoạt")
                || lowerDesc.contains("bảo vệ người tiêu dùng");

        // Phân loại ComplaintType
        ComplaintType complaintType = ComplaintType.OTHER;
        if (typeStr != null && !typeStr.isBlank()) {
            try {
                complaintType = ComplaintType.valueOf(typeStr.toUpperCase());
            } catch (Exception ignored) {}
        } else {
            if (lowerDesc.contains("nhân viên") || lowerDesc.contains("thái độ") || lowerDesc.contains("tư vấn") || lowerDesc.contains("phục vụ") || lowerDesc.contains("chăm sóc")) {
                complaintType = ComplaintType.STAFF;
            } else if (lowerDesc.contains("giao hàng") || lowerDesc.contains("shipper") || lowerDesc.contains("vận chuyển") || lowerDesc.contains("giao trễ") || lowerDesc.contains("chậm")) {
                complaintType = ComplaintType.DELIVERY;
            } else if (lowerDesc.contains("sản phẩm") || lowerDesc.contains("hàng") || lowerDesc.contains("hỏng") || lowerDesc.contains("lỗi") || lowerDesc.contains("vỡ")) {
                complaintType = ComplaintType.PRODUCT;
            } else if (lowerDesc.contains("tiền") || lowerDesc.contains("thanh toán") || lowerDesc.contains("trừ tiền") || lowerDesc.contains("chuyển khoản") || lowerDesc.contains("hoàn tiền")) {
                complaintType = ComplaintType.PAYMENT;
            }
        }

        // Tự động phân loại phòng ban nếu khách hàng không chỉ định phòng ban
        if (deptCode == null || deptCode.isBlank() || "AUTO".equalsIgnoreCase(deptCode)) {
            if (isLegalComplaint) {
                deptCode = "LEGAL";
            } else {
                switch (complaintType) {
                    case DELIVERY -> deptCode = "DELIVERY";
                    case PRODUCT -> deptCode = "TECH";
                    case PAYMENT -> deptCode = "ACCOUNTING";
                    case STAFF -> deptCode = "SUPPORT";
                    default -> {
                        if (lowerDesc.contains("nhân viên") || lowerDesc.contains("thái độ") || lowerDesc.contains("tư vấn") || lowerDesc.contains("phục vụ") || lowerDesc.contains("chăm sóc")) {
                            deptCode = "SUPPORT";
                        } else if (lowerDesc.contains("giao hàng") || lowerDesc.contains("shipper") || lowerDesc.contains("vận chuyển") || lowerDesc.contains("giao trễ") || lowerDesc.contains("chậm")) {
                            deptCode = "DELIVERY";
                        } else if (lowerDesc.contains("sản phẩm") || lowerDesc.contains("tai nghe") || lowerDesc.contains("bàn phím") || lowerDesc.contains("chuột") || lowerDesc.contains("hỏng") || lowerDesc.contains("lỗi") || lowerDesc.contains("vỡ")) {
                            deptCode = "TECH";
                        } else if (lowerDesc.contains("tiền") || lowerDesc.contains("thanh toán") || lowerDesc.contains("trừ tiền") || lowerDesc.contains("chuyển khoản") || lowerDesc.contains("hoàn tiền")) {
                            deptCode = "ACCOUNTING";
                        } else {
                            deptCode = "SUPPORT";
                        }
                    }
                }
            }
        }

        Customer c = customerId != null ? customers.findById(customerId).orElse(null) : null;
        if (c == null) {
            c = customers.findAll().get(0);
        }

        // Tự động xác định mức độ nghiêm trọng & Priority nếu khách không gửi thủ công
        Severity severity = null;
        if (sevStr != null && !sevStr.isBlank() && !"AUTO".equalsIgnoreCase(sevStr)) {
            try {
                severity = Severity.valueOf(sevStr.toUpperCase());
            } catch (Exception ignored) {}
        }
        if (severity == null) {
            if (isLegalComplaint
                    || lowerDesc.contains("khẩn cấp") || lowerDesc.contains("cháy nổ")
                    || lowerDesc.contains("nguy hiểm") || lowerDesc.contains("mất tiền")) {
                severity = Severity.CRITICAL;
            } else if (complaintType == ComplaintType.PAYMENT
                    || complaintType == ComplaintType.DELIVERY
                    || complaintType == ComplaintType.PRODUCT
                    || lowerDesc.contains("chưa về") || lowerDesc.contains("trừ tiền")
                    || lowerDesc.contains("hoàn tiền") || lowerDesc.contains("giao trễ")
                    || lowerDesc.contains("hỏng") || lowerDesc.contains("vỡ")
                    || lowerDesc.contains("sai hàng") || lowerDesc.contains("mất hàng")
                    || lowerDesc.contains("thái độ")) {
                severity = Severity.MAJOR;
            } else {
                severity = Severity.MINOR;
            }
        }

        Priority priority = (severity == Severity.CRITICAL) ? Priority.P1 :
                            (severity == Severity.MINOR) ? Priority.P3 : Priority.P2;

        Department targetDept = departments.findFirstByCodeOrderByIdAsc(deptCode).orElse(null);
        if (targetDept == null) {
            targetDept = departments.findFirstByCodeOrderByIdAsc("SUPPORT").orElse(null);
        }

        // ==============================================================
        // L08 THUẬT TOÁN TỰ ĐỘNG GÁN ĐÍCH DANH NHÂN VIÊN (STAFF ID)
        // Hệ thống tự động phân công nhân viên có currentLoad thấp nhất
        // ==============================================================
        Staff assignedStaff = null;
        if (targetDept != null) {
            assignedStaff = staffRepo.findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(targetDept.getId()).orElse(null);
        }
        if (assignedStaff == null) {
            Department supportDept = departments.findFirstByCodeOrderByIdAsc("SUPPORT").orElse(null);
            if (supportDept != null) {
                assignedStaff = staffRepo.findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(supportDept.getId()).orElse(null);
            }
        }
        if (assignedStaff == null) {
            assignedStaff = staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc().orElse(null);
        }

        Complaint cp = new Complaint();
        String cpCode = "CP-" + System.currentTimeMillis() % 1000000;
        cp.setComplaintCode(cpCode);
        cp.setDescription(desc);
        cp.setSeverity(severity);
        cp.setStatus(ComplaintStatus.OPEN);
        cp.setType(complaintType);

        // Hạn SLA đọc từ bảng sla_rules (COMPLAINT) hoặc chính sách hệ thống (SystemPolicy)
        long slaMinutes = resolveComplaintSlaMinutes(severity, priority);
        cp.setDueAt(Instant.now().plus(slaMinutes, ChronoUnit.MINUTES));

        Ticket t = new Ticket();
        t.setTicketCode("TK-CMP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        t.setSubject(truncateSubject("Khiếu nại [" + cpCode + "]: " + desc));
        t.setCustomer(c);
        t.setStatus(TicketStatus.OPEN);
        t.setPriority(priority);
        t.setChannel(Channel.WEB);
        t.setIntent(Intent.COMPLAINT);
        t.setDepartment(targetDept);
        t.setDueAt(cp.getDueAt());
        if (assignedStaff != null) {
            t.setAssignee(assignedStaff);
        }
        Ticket savedTicket = tickets.save(t);
        cp.setTicket(savedTicket);

        // Lưu tin nhắn khiếu nại ban đầu vào lịch sử hội thoại ticket
        Message cmpMsg = new Message();
        cmpMsg.setTicket(savedTicket);
        cmpMsg.setSenderType(SenderType.CUSTOMER);
        cmpMsg.setChannel(Channel.WEB);
        cmpMsg.setContentOriginal(desc);
        cmpMsg.setContentTranslated(desc);
        cmpMsg.setLanguage("vi");
        cmpMsg.setApprovedByHuman(false);
        messages.save(cmpMsg);

        if (targetDept != null) {
            cp.setDepartment(targetDept);
        }
        if (assignedStaff != null) {
            cp.setStaff(assignedStaff);
            assignedStaff.setCurrentLoad(assignedStaff.getCurrentLoad() + 1);
            staffRepo.save(assignedStaff);
        }
        Complaint saved = complaints.save(cp);

        // Ghi Audit Log phân công tự động L08
        if (assignedStaff != null) {
            AuditLog al = new AuditLog();
            al.setWorkflow("L08_Complaint");
            al.setEntityType("complaint");
            al.setEntityId(saved.getId());
            al.setAction("AUTO_ASSIGN_STAFF");
            al.setActor("AI_ROUTING_L08");
            Map<String, Object> auditDetail = new HashMap<>();
            auditDetail.put("staffId", assignedStaff.getId());
            auditDetail.put("staffName", assignedStaff.getFullName() != null ? assignedStaff.getFullName() : "");
            auditDetail.put("staffEmail", assignedStaff.getEmail() != null ? assignedStaff.getEmail() : "");
            auditDetail.put("department", deptCode != null ? deptCode : "SUPPORT");
            auditDetail.put("severity", severity.name());
            al.setDetail(auditDetail);
            auditLogs.save(al);
        }

        // Kích hoạt webhook n8n Luồng L08_Complaint (truyền đầy đủ Staff ID và thông tin cá nhân nhân viên)
        Map<String, Object> n8nData = new HashMap<>();
        n8nData.put("complaint_code", saved.getComplaintCode());
        n8nData.put("ticket_id", savedTicket.getId());
        n8nData.put("message", desc);
        n8nData.put("content_original", desc);
        n8nData.put("department", deptCode);
        n8nData.put("department_id", targetDept != null ? targetDept.getId() : 1);
        n8nData.put("department_name", targetDept != null ? targetDept.getName() : "Chăm sóc khách hàng");
        n8nData.put("severity", severity.name());
        n8nData.put("priority", priority.name());
        n8nData.put("customer_id", c.getId());
        if (assignedStaff != null) {
            n8nData.put("assigned_staff_id", assignedStaff.getId());
            n8nData.put("assigned_staff_name", assignedStaff.getFullName());
            n8nData.put("assigned_staff_email", assignedStaff.getEmail());
            n8nData.put("staff_id", assignedStaff.getId());
        }
        n8nService.triggerComplaint(n8nData);

        return new ComplaintDto(
                saved.getId(),
                saved.getComplaintCode(),
                saved.getDepartment() != null ? saved.getDepartment().getName() : deptCode,
                saved.getType().name(),
                saved.getSeverity().name(),
                saved.getStatus().name(),
                saved.getDescription(),
                saved.getDueAt(),
                assignedStaff != null ? assignedStaff.getId() : null,
                assignedStaff != null ? assignedStaff.getFullName() : "Chưa phân công",
                savedTicket.getTicketCode()
        );
    }

    @Transactional
    public TicketDto createTicket(Map<String, Object> req, Long customerId) {
        String subject = (String) req.getOrDefault("subject", "Yêu cầu hỗ trợ");
        String content = (String) req.getOrDefault("content", "Nội dung cần hỗ trợ");
        String customerName = (String) req.get("customerName");
        String customerEmail = (String) req.get("customerEmail");
        String phone = (String) req.get("phone");
        String attachmentUrl = (String) req.get("attachmentUrl");

        Customer c = (customerId != null) ? customers.findById(customerId).orElse(null) : null;
        if (c == null && customerEmail != null && !customerEmail.isBlank()) {
            c = customers.findFirstByEmailOrderByIdAsc(customerEmail.trim()).orElse(null);
            if (c == null) {
                c = new Customer();
                c.setFullName(customerName != null && !customerName.isBlank() ? customerName.trim() : "Khách hàng Web");
                c.setEmail(customerEmail.trim());
                c.setPhone(phone != null ? phone.trim() : "0901234567");
                c = customers.save(c);
            }
        }
        if (c == null) {
            List<Customer> all = customers.findAll();
            c = all.isEmpty() ? null : all.get(0);
        }

        Ticket t = new Ticket();
        t.setTicketCode("TK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        t.setSubject(truncateSubject(subject));
        t.setCustomer(c);
        t.setStatus(TicketStatus.OPEN);
        t.setPriority(Priority.P2);
        t.setChannel(Channel.WEB);
        Ticket saved = tickets.save(t);

        Message m = new Message();
        m.setTicket(saved);
        m.setSenderType(SenderType.CUSTOMER);
        m.setContentOriginal(content + (attachmentUrl != null && !attachmentUrl.isBlank() ? " | Link đính kèm: " + attachmentUrl : ""));
        m.setContentTranslated(m.getContentOriginal());
        m.setChannel(Channel.WEB);
        m.setApprovedByHuman(false);
        messages.save(m);

        // Kích hoạt webhook n8n Luồng L01_Intake theo đúng chuẩn L01 Webhook
        Map<String, Object> n8nData = new HashMap<>();
        n8nData.put("channel", "WEB");
        Map<String, Object> senderMap = new HashMap<>();
        senderMap.put("id", "cust_" + (c != null ? c.getId() : "web"));
        senderMap.put("name", c != null ? c.getFullName() : (customerName != null ? customerName : "Khách hàng Web"));
        n8nData.put("sender", senderMap);
        n8nData.put("email", c != null ? c.getEmail() : customerEmail);
        n8nData.put("phone", c != null && c.getPhone() != null ? c.getPhone() : (phone != null ? phone : "0901234567"));
        n8nData.put("message", Map.of("text", subject + ": " + content));
        n8nData.put("ticket_id", saved.getId());
        n8nData.put("ticket_code", saved.getTicketCode());
        if (attachmentUrl != null && !attachmentUrl.isBlank()) {
            n8nData.put("attachment_url", attachmentUrl);
            n8nData.put("has_attachment", true);
        }
        n8nService.triggerIntakeOmnichannel(n8nData);

        // Kích hoạt tự động luồng n8n Luồng L14_Department_Routing phân phòng ban và gán nhân viên
        try {
            Map<String, Object> l14Payload = new HashMap<>();
            l14Payload.put("ticket_id", saved.getId());
            l14Payload.put("content_original", subject + ": " + content);
            l14Payload.put("category", saved.getCategory() != null ? saved.getCategory() : "");
            l14Payload.put("priority", saved.getPriority() != null ? saved.getPriority().name() : "P2");
            n8nService.triggerDepartmentRouting(l14Payload);
        } catch (Exception ignored) {
        }

        return toDto(saved);
    }

    @Transactional
    public Map<String, Object> replyTicket(Long ticketId, String messageText, AccountPrincipal p) {
        Ticket t = tickets.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket: " + ticketId));
        assertCustomerOwnsTicket(p, t);
        if (t.getStatus() == TicketStatus.CLOSED) {
            throw new ApiException(HttpStatus.CONFLICT, "Ticket đã đóng, vui lòng tạo yêu cầu hỗ trợ mới");
        }

        if (messageText == null || messageText.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Nội dung phản hồi không được để trống");
        }

        // 1. Lưu tin nhắn của khách vào MySQL
        Message msg = new Message();
        msg.setTicket(t);
        msg.setSenderType(SenderType.CUSTOMER);
        msg.setContentOriginal(messageText.trim());
        msg.setContentTranslated(messageText.trim());
        msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
        msg.setApprovedByHuman(false);
        messages.save(msg);

        // 2. Chuyển trạng thái ticket về OPEN
        t.setStatus(TicketStatus.OPEN);
        tickets.save(t);

        // 3. Trích xuất mã đơn hàng hoặc số serial nếu có
        String orderCode = null;
        String serialNumber = null;
        java.util.regex.Matcher mOrder = java.util.regex.Pattern.compile("(?:ORD-|DH-?)\\d{3,6}", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(messageText);
        if (mOrder.find()) {
            orderCode = mOrder.group(0).toUpperCase();
        }
        java.util.regex.Matcher mSerial = java.util.regex.Pattern.compile("SN-[A-Z0-9-]+", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(messageText);
        if (mSerial.find()) {
            serialNumber = mSerial.group(0).toUpperCase();
        }

        // 4. Đánh thức n8n nếu có execution đang chờ (L09 Wait mã đơn hoặc L10 Wait serial)
        Map<String, Object> resumeData = new HashMap<>();
        resumeData.put("ticket_id", t.getId());
        resumeData.put("ticket_code", t.getTicketCode());
        resumeData.put("message", messageText);
        if (orderCode != null) resumeData.put("order_code", orderCode);
        if (serialNumber != null) resumeData.put("serial_number", serialNumber);

        boolean resumed = waitSessions.resumeByTicketAndSteps(
                t.getId(),
                List.of("REFUND_ORDER_CODE", "WARRANTY_SERIAL", "REFUND_EVIDENCE"),
                resumeData
        );

        String createdComplaintCode = null;
        if (!resumed) {
            Optional<Refund> linkedRefundOpt = refunds.findFirstByTicketIdOrderByIdDesc(t.getId());
            boolean isRefundPayoutFollowUp = linkedRefundOpt.isPresent()
                    && (linkedRefundOpt.get().getStatus() == RefundStatus.APPROVED
                        || linkedRefundOpt.get().getStatus() == RefundStatus.PAID)
                    && isPayoutNotReceivedMessage(messageText);

            if (isRefundPayoutFollowUp) {
                Refund ref = linkedRefundOpt.get();
                List<ComplaintStatus> openCmpStatuses = List.of(
                        ComplaintStatus.OPEN,
                        ComplaintStatus.WAITING_DEPARTMENT,
                        ComplaintStatus.IN_PROGRESS
                );
                Optional<Complaint> existingCmpOpt = complaints.findFirstByTicketIdAndTypeAndStatusInOrderByIdDesc(
                        t.getId(), ComplaintType.PAYMENT, openCmpStatuses);

                String orderCodeStr = ref.getOrder() != null ? ref.getOrder().getOrderCode() : (orderCode != null ? orderCode : "N/A");
                String amountStr = ref.getAmount() != null
                        ? String.format("%,.0f đ", ref.getAmount().doubleValue()).replace(',', '.')
                        : "";
                String statusVi = ref.getStatus() == RefundStatus.PAID
                        ? "Đã chi trả hoàn tiền"
                        : "Đã phê duyệt (đang chuyển khoản chi trả)";
                String payRef = (ref.getPaymentRef() != null && !ref.getPaymentRef().isBlank())
                        ? ref.getPaymentRef()
                        : "Đang đồng bộ từ cổng thanh toán";

                String aiReply;
                if (existingCmpOpt.isPresent()) {
                    Complaint existingCmp = existingCmpOpt.get();
                    createdComplaintCode = existingCmp.getComplaintCode();
                    String staffName = existingCmp.getStaff() != null
                            ? existingCmp.getStaff().getFullName()
                            : (t.getAssignee() != null ? t.getAssignee().getFullName() : "Phòng Kế toán");
                    t.setNeedHumanReview(true);
                    t.setStatus(TicketStatus.OPEN);
                    tickets.save(t);
                    aiReply = String.format(
                            "Ghi nhận phản hồi bổ sung của bạn. Phiếu đối soát giao dịch hoàn tiền #%s (cho yêu cầu hoàn #%s — đơn %s, mã GD: %s) hiện đang được %s xử lý. Thông tin bạn vừa nhắn đã được chuyển ngay tới chuyên viên phụ trách để đối soát và phản hồi sớm nhất.",
                            existingCmp.getComplaintCode(), ref.getRefundCode(), orderCodeStr, payRef, staffName
                    );
                } else {
                    Department accDept = departments.findFirstByCodeOrderByIdAsc("ACCOUNTING")
                            .or(() -> departments.findFirstByCodeOrderByIdAsc("KE_TOAN"))
                            .or(() -> departments.findFirstByCodeOrderByIdAsc("SUPPORT"))
                            .orElse(t.getDepartment());
                    Staff handler = (ref.getStaff() != null && ref.getStaff().isActive()) ? ref.getStaff() : t.getAssignee();
                    if (handler == null && accDept != null) {
                        handler = staffRepo.findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(accDept.getId()).orElse(null);
                    }
                    if (handler == null) {
                        handler = staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc().orElse(null);
                    }

                    String cpCode = "CP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                    Complaint cp = new Complaint();
                    cp.setComplaintCode(cpCode);
                    cp.setType(ComplaintType.PAYMENT);
                    cp.setSeverity(Severity.MAJOR);
                    cp.setStatus(ComplaintStatus.OPEN);
                    cp.setDepartment(accDept);
                    cp.setStaff(handler);
                    cp.setOrder(ref.getOrder());
                    cp.setTicket(t);
                    cp.setDueAt(Instant.now().plus(resolveComplaintSlaMinutes(Severity.MAJOR, Priority.P2), ChronoUnit.MINUTES));
                    cp.setDescription(String.format(
                            "[Đối soát hoàn tiền #%s | Đơn %s | %s | Trạng thái: %s | Mã GD: %s] %s",
                            ref.getRefundCode(), orderCodeStr, amountStr, statusVi, payRef, messageText.trim()
                    ));
                    Complaint savedCmp = complaints.save(cp);
                    createdComplaintCode = savedCmp.getComplaintCode();

                    if (handler != null) {
                        staffRepo.incrementLoad(handler.getId());
                        t.setAssignee(handler);
                    }
                    if (accDept != null) {
                        t.setDepartment(accDept);
                    }
                    t.setStatus(TicketStatus.OPEN);
                    t.setNeedHumanReview(true);
                    t.setPriority(Priority.P2);
                    t.setDueAt(savedCmp.getDueAt());
                    tickets.save(t);

                    AuditLog al = new AuditLog();
                    al.setWorkflow("L09_Payout_Reconciliation");
                    al.setEntityType("complaint");
                    al.setEntityId(savedCmp.getId());
                    al.setAction("AUTO_OPEN_RECONCILIATION");
                    al.setActor("SYSTEM");
                    Map<String, Object> detail = new HashMap<>();
                    detail.put("complaintCode", savedCmp.getComplaintCode());
                    detail.put("refundCode", ref.getRefundCode());
                    detail.put("orderCode", orderCodeStr);
                    detail.put("paymentRef", payRef);
                    detail.put("ticketId", t.getId());
                    al.setDetail(detail);
                    auditLogs.save(al);

                    String handlerName = handler != null ? handler.getFullName() : "Kế toán viên";
                    aiReply = String.format(
                            "Mình đã kiểm tra lại giao dịch hoàn tiền #%s (đơn hàng %s%s):\n"
                                    + "• Trạng thái: %s\n"
                                    + "• Mã giao dịch tham chiếu: %s\n\n"
                                    + "Vì khoản hoàn tiền này đã được phê duyệt trước đó nên hệ thống không mở lại bước duyệt hoàn lần 2 (tránh chuyển trùng). "
                                    + "Thay vào đó, hệ thống đã tự động mở phiếu đối soát mã %s và chuyển trực tiếp tới %s (Phòng Kế toán) để kiểm tra lệnh chuyển khoản ngân hàng và phản hồi lại bạn ngay trong phiếu này.",
                            ref.getRefundCode(),
                            orderCodeStr,
                            amountStr.isEmpty() ? "" : ", số tiền " + amountStr,
                            statusVi,
                            payRef,
                            savedCmp.getComplaintCode(),
                            handlerName
                    );
                }

                Message aiMsg = new Message();
                aiMsg.setTicket(t);
                aiMsg.setSenderType(SenderType.AI);
                aiMsg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
                aiMsg.setContentOriginal(aiReply);
                aiMsg.setContentTranslated(aiReply);
                aiMsg.setLanguage("vi");
                aiMsg.setApprovedByHuman(false);
                messages.save(aiMsg);
            } else {
                // Không có phiên Wait đang chờ -> đánh dấu cần nhân viên kiểm tra và gửi xác nhận ngay
                t.setNeedHumanReview(true);
                tickets.save(t);

                String handlerName = t.getAssignee() != null
                        ? t.getAssignee().getFullName()
                        : (t.getDepartment() != null ? t.getDepartment().getName() : "Chuyên viên hỗ trợ");
                Message ackMsg = new Message();
                ackMsg.setTicket(t);
                ackMsg.setSenderType(SenderType.AI);
                ackMsg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
                String ackText = "Đã ghi nhận phản hồi bổ sung của bạn và chuyển thông báo tới " + handlerName
                        + " để kiểm tra và phản hồi lại ngay trong phiếu này.";
                ackMsg.setContentOriginal(ackText);
                ackMsg.setContentTranslated(ackText);
                ackMsg.setLanguage("vi");
                ackMsg.setApprovedByHuman(false);
                messages.save(ackMsg);
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("status", "SUCCESS");
        result.put("message", createdComplaintCode != null
                ? "Đã mở phiếu đối soát " + createdComplaintCode + " và chuyển Phòng Kế toán xử lý"
                : "Đã gửi phản hồi bổ sung và thông báo xử lý tiếp");
        result.put("ticketId", t.getId());
        result.put("orderCode", orderCode != null ? orderCode : "");
        result.put("serialNumber", serialNumber != null ? serialNumber : "");
        if (createdComplaintCode != null) {
            result.put("complaintCode", createdComplaintCode);
        }
        return result;
    }

    private boolean isPayoutNotReceivedMessage(String raw) {
        if (raw == null || raw.isBlank()) return false;
        String norm = java.text.Normalizer.normalize(raw, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase();
        return norm.contains("chua nhan duoc tien")
                || norm.contains("tien chua ve")
                || norm.contains("chua thay tien")
                || norm.contains("chua co tien")
                || norm.contains("chua chuyen tien")
                || norm.contains("chua ve tai khoan")
                || norm.contains("chua duoc hoan tien")
                || norm.contains("doi soat")
                || norm.contains("cham hoan");
    }

    // ---- Nhan vien ----
    public List<TicketDto> openTickets(AccountPrincipal p) {
        return tickets.findByStatusInOrderByIdDesc(
                List.of(TicketStatus.NEW, TicketStatus.OPEN, TicketStatus.PENDING_CUSTOMER,
                        TicketStatus.PENDING_APPROVAL, TicketStatus.ESCALATED))
                .stream().filter(t -> canViewTicket(t, p)).map(this::toDto).toList();
    }

    public List<TicketDto> assignedTo(Long staffId) {
        return tickets.findByAssigneeIdOrderByIdDesc(staffId).stream().map(this::toDto).toList();
    }

    private OrderDto toOrderDto(CustomerOrder o) {
        List<OrderItemDto> itemDtos = orderItems.findByOrderId(o.getId()).stream()
                .map(it -> new OrderItemDto(
                        it.getId(),
                        it.getProductName(),
                        it.getSku(),
                        it.getSerialNumber(),
                        it.getQuantity(),
                        it.getUnitPrice(),
                        it.getWarrantyMonths()))
                .toList();
        return new OrderDto(
                o.getId(),
                o.getOrderCode(),
                o.getStatus().name(),
                o.getTotalAmount(),
                o.getOrderedAt(),
                o.getDeliveredAt(),
                o.getTrackingCode(),
                itemDtos
        );
    }

    private TicketDto toDto(Ticket t) {
        String aiSummary = aiNotes.findFirstByTicketIdOrderByCreatedAtDescIdDesc(t.getId())
                .map(TicketAiNote::getSummary)
                .filter(s -> s != null && !s.isBlank())
                .orElse(null);

        String previewMessage = extractTicketPreview(t.getId());

        return new TicketDto(
                t.getId(),
                t.getTicketCode(),
                t.getSubject(),
                t.getStatus().name(),
                t.getPriority().name(),
                t.getChannel().name(),
                t.getIntent() != null ? t.getIntent().name() : null,
                t.getAssignee() != null ? t.getAssignee().getFullName() : null,
                t.getCreatedAt(),
                t.getDueAt(),
                t.isNeedHumanReview(),
                t.isAiLocked(),
                t.getRiskScore() != null ? t.getRiskScore() : 0,
                t.getSentiment() != null ? t.getSentiment().name() : "NEUTRAL",
                t.getUrgency() != null ? t.getUrgency().name() : "MEDIUM",
                t.getCustomer() != null ? t.getCustomer().getFullName() : "Khách hàng",
                t.getCustomer() != null ? t.getCustomer().getEmail() : null,
                t.isSlaBreached(),
                t.getLastAlertLevel(),
                t.getDepartment() != null ? t.getDepartment().getCode() : null,
                t.getDepartment() != null ? t.getDepartment().getName() : null,
                previewMessage,
                aiSummary
        );
    }

    private String extractTicketPreview(Long ticketId) {
        if (ticketId == null) return null;
        List<Message> list = messages.findByTicketIdOrderByIdAsc(ticketId);
        if (list.isEmpty()) return null;

        // Ưu tiên tin nhắn của khách có nội dung mô tả thực sự (không chỉ là lời chào ngắn)
        List<Message> customerMsgs = list.stream()
                .filter(m -> m.getSenderType() == SenderType.CUSTOMER)
                .toList();
        Message picked = customerMsgs.stream()
                .filter(m -> {
                    String txt = bestMessageText(m);
                    return txt != null && txt.length() >= 18;
                })
                .findFirst()
                .orElse(customerMsgs.isEmpty() ? list.get(0) : customerMsgs.get(0));

        String raw = bestMessageText(picked);
        if (raw == null || raw.isBlank()) return null;
        String clean = raw.replaceAll("\\s+", " ").trim();
        return clean.length() > 160 ? clean.substring(0, 157) + "..." : clean;
    }

    private String bestMessageText(Message m) {
        if (m == null) return null;
        if (m.getContentTranslated() != null && !m.getContentTranslated().isBlank()) {
            return m.getContentTranslated();
        }
        return m.getContentOriginal();
    }

    // ==========================================
    // PHÂN HỆ NHÂN VIÊN (STAFF AGENT DASHBOARD)
    // ==========================================

    private String truncateSubject(String raw) {
        if (raw == null || raw.isBlank()) {
            return "Yêu cầu hỗ trợ";
        }
        String clean = raw.replaceAll("\\s+", " ").trim();
        if (clean.length() > 200) {
            return clean.substring(0, 197).trim() + "...";
        }
        return clean;
    }

    private static final List<RefundStatus> BLOCKING_REFUND_STATUSES = List.of(
            RefundStatus.PENDING_INFO,
            RefundStatus.PENDING_APPROVAL,
            RefundStatus.RETURN_APPROVED,
            RefundStatus.ITEM_SHIPPED,
            RefundStatus.ITEM_RECEIVED,
            RefundStatus.APPROVED,
            RefundStatus.PAID
    );

    private static final List<WarrantyCaseStatus> ACTIVE_WARRANTY_CASE_STATUSES = List.of(
            WarrantyCaseStatus.CREATED,
            WarrantyCaseStatus.RECEIVED,
            WarrantyCaseStatus.REPAIRING
    );

    private void assertOrderEligibleForRefund(CustomerOrder order, Long excludeRefundId) {
        if (order == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy thông tin đơn hàng");
        }
        if (order.getStatus() == OrderStatus.REFUNDED) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Đơn hàng " + order.getOrderCode() + " đã được hoàn tiền trước đó nên không thể gửi lại yêu cầu hoàn tiền");
        }
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Đơn hàng " + order.getOrderCode() + " đã bị hủy nên không đủ điều kiện gửi yêu cầu hoàn tiền");
        }
        if (order.getStatus() != OrderStatus.DELIVERED) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Chỉ đơn hàng đã giao thành công (DELIVERED) mới đủ điều kiện gửi yêu cầu hoàn tiền (hiện tại: " + order.getStatus() + ")");
        }
        // Lỗi #2: Giới hạn thời gian đổi trả theo chính sách hệ thống (mặc định 7 ngày từ deliveredAt)
        int returnWindowDays = Math.max(1, currentPolicy().getReturnWindowDays());
        if (order.getDeliveredAt() != null) {
            long daysSinceDelivery = ChronoUnit.DAYS.between(order.getDeliveredAt(), Instant.now());
            if (daysSinceDelivery > returnWindowDays) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Đơn hàng " + order.getOrderCode() + " đã giao được " + daysSinceDelivery
                                + " ngày, vượt quá thời hạn đổi trả " + returnWindowDays + " ngày theo chính sách");
            }
        }
        Optional<Refund> existing = excludeRefundId == null
                ? refunds.findFirstByOrderIdAndStatusInOrderByIdDesc(order.getId(), BLOCKING_REFUND_STATUSES)
                : refunds.findFirstByOrderIdAndIdNotAndStatusInOrderByIdDesc(order.getId(), excludeRefundId, BLOCKING_REFUND_STATUSES);
        if (existing.isPresent()) {
            Refund ex = existing.get();
            String statusVi = switch (ex.getStatus()) {
                case PAID -> "Đã hoàn tiền";
                case APPROVED -> "Đã phê duyệt (đang chi trả)";
                case PENDING_APPROVAL -> "Đang chờ phê duyệt";
                case PENDING_INFO -> "Đang chờ bổ sung thông tin";
                case RETURN_APPROVED -> "Đã duyệt trả hàng (chờ gửi hàng)";
                case ITEM_SHIPPED -> "Đang vận chuyển hàng hoàn về kho";
                case ITEM_RECEIVED -> "Kho đã nhận & kiểm tra hàng hoàn";
                default -> ex.getStatus().name();
            };
            throw new ApiException(HttpStatus.CONFLICT,
                    "Đơn hàng " + order.getOrderCode() + " đã có yêu cầu hoàn tiền #" + ex.getRefundCode()
                            + " (" + statusVi + ") nên không thể gửi thêm yêu cầu mới");
        }
    }

    private boolean isUnrestricted(AccountPrincipal p) {
        return p != null && (p.getRole() == AccountRole.ADMIN || p.getRole() == AccountRole.MANAGER);
    }

    private boolean canViewTicket(Ticket t, AccountPrincipal p) {
        if (p == null) return false;
        if (isUnrestricted(p)) return true;
        Long myStaffId = p.getStaffId();
        Long myDeptId = p.getDepartmentId();
        if (t.getAssignee() != null) {
            return myStaffId != null && t.getAssignee().getId().equals(myStaffId);
        }
        return myDeptId != null && t.getDepartment() != null && t.getDepartment().getId().equals(myDeptId);
    }

    public List<TicketDto> getAllStaffTickets(String channel, String intent, String priority, Boolean needHumanReview) {
        return getAllStaffTickets(channel, intent, priority, needHumanReview, null);
    }

    public List<TicketDto> getAllStaffTickets(String channel, String intent, String priority, Boolean needHumanReview, AccountPrincipal principal) {
        List<Ticket> list = tickets.findAllByOrderByIdDesc();
        return list.stream()
                .filter(t -> canViewTicket(t, principal))
                .filter(t -> {
            if (channel != null && !channel.isBlank() && !t.getChannel().name().equalsIgnoreCase(channel)) return false;
            if (intent != null && !intent.isBlank() && (t.getIntent() == null || !t.getIntent().name().equalsIgnoreCase(intent))) return false;
            if (priority != null && !priority.isBlank() && !t.getPriority().name().equalsIgnoreCase(priority)) return false;
            if (needHumanReview != null && t.isNeedHumanReview() != needHumanReview) return false;
            return true;
        }).map(this::toDto).toList();
    }

    public Map<String, Object> getStaffTicketDetail(Long id, AccountPrincipal p) {
        Ticket t = tickets.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket #" + id));
        assertCanViewTicket(t, p);
        List<Message> msgs = messages.findByTicketIdOrderByIdAsc(id);
        List<Map<String, Object>> msgList = msgs.stream().map(m -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", m.getId());
            map.put("senderType", m.getSenderType().name());
            map.put("contentOriginal", m.getContentOriginal());
            map.put("contentTranslated", m.getContentTranslated() != null ? m.getContentTranslated() : m.getContentOriginal());
            map.put("language", m.getLanguage() != null ? m.getLanguage() : "vi");
            map.put("channel", m.getChannel().name());
            map.put("createdAt", m.getCreatedAt() != null ? m.getCreatedAt().toString() : "");
            return map;
        }).toList();

        Map<String, Object> res = new HashMap<>();
        res.put("ticket", toDto(t));
        res.put("messages", msgList);
        aiNotes.findFirstByTicketIdOrderByCreatedAtDescIdDesc(id).ifPresent(note -> {
            Map<String, Object> noteMap = new HashMap<>();
            noteMap.put("summary", note.getSummary());
            noteMap.put("nextActions", note.getNextActions());
            noteMap.put("createdAt", note.getCreatedAt() != null ? note.getCreatedAt().toString() : null);
            res.put("aiNote", noteMap);
        });
        return res;
    }

    @Transactional
    public TicketDto toggleAiLock(Long id, AccountPrincipal p) {
        Ticket t = tickets.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket #" + id));
        assertCanViewTicket(t, p);
        t.setAiLocked(!t.isAiLocked());
        return toDto(tickets.save(t));
    }

    @Transactional
    public MessageDto staffReplyTicket(Long id, Map<String, Object> req, AccountPrincipal p) {
        Ticket t = tickets.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket #" + id));
        assertCanViewTicket(t, p);
        String text = req.get("message") != null ? req.get("message").toString().trim() : "";
        if (text.isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Nội dung trả lời không được trống");

        Message m = new Message();
        m.setTicket(t);
        m.setSenderType(SenderType.STAFF);
        if (p != null && p.getStaffId() != null) {
            staffRepo.findById(p.getStaffId()).ifPresent(m::setStaff);
        }
        m.setContentOriginal(text);
        m.setContentTranslated(text);
        m.setChannel(t.getChannel());
        m.setDeliveryStatus(DeliveryStatus.PENDING);
        Message saved = messages.save(m);

        t.setStatus(TicketStatus.OPEN);
        tickets.save(t);

        Map<String, Object> l15Payload = new HashMap<>();
        l15Payload.put("message_id", saved.getId());
        l15Payload.put("ticket_id", t.getId());
        l15Payload.put("ticket_code", t.getTicketCode());
        l15Payload.put("channel", saved.getChannel() != null ? saved.getChannel().name() : "WEB");
        l15Payload.put("content", saved.getContentOriginal());
        l15Payload.put("sender_type", "STAFF");
        n8nService.triggerOutboundDispatch(l15Payload);

        return new MessageDto(saved.getId(), saved.getSenderType().name(), saved.getContentOriginal(),
                saved.getContentTranslated(), saved.getLanguage(), saved.getCreatedAt());
    }

    // GIẢI PHÁP 3: Xử lý giải quyết khiếu nại (L08) & đánh thức n8n
    @Transactional
    public Map<String, Object> resolveComplaint(String code, Map<String, Object> body, AccountPrincipal p) {
        Optional<Complaint> compOpt = complaints.findByComplaintCode(code.trim());
        if (compOpt.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy khiếu nại: " + code);
        }
        Complaint c = compOpt.get();
        assertCanAccessComplaint(c, p);
        if (c.getStatus() == ComplaintStatus.RESOLVED || c.getStatus() == ComplaintStatus.CLOSED
                || c.getStatus() == ComplaintStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT, "Khiếu nại đã ở trạng thái " + c.getStatus());
        }

        String resolution = body.get("resolution") != null ? body.get("resolution").toString() : "Đã tiếp nhận và xử lý thỏa đáng";
        String rootCause = body.get("rootCause") != null ? body.get("rootCause").toString() : "";
        String compensation = body.get("compensation") != null ? body.get("compensation").toString() : "";

        c.setStatus(ComplaintStatus.RESOLVED);
        c.setResolution(resolution);
        c.setRootCause(rootCause);
        c.setResolvedAt(Instant.now());
        complaints.save(c);

        // Đóng đồng bộ các bản ghi khiếu nại trùng gắn cùng ticket_id (nếu có)
        if (c.getTicket() != null) {
            for (Complaint sibling : complaints.findByTicketId(c.getTicket().getId())) {
                if (!sibling.getId().equals(c.getId())
                        && sibling.getStatus() != ComplaintStatus.RESOLVED
                        && sibling.getStatus() != ComplaintStatus.CLOSED
                        && sibling.getStatus() != ComplaintStatus.CANCELLED) {
                    sibling.setStatus(ComplaintStatus.RESOLVED);
                    sibling.setResolution(resolution);
                    sibling.setRootCause(rootCause);
                    sibling.setResolvedAt(c.getResolvedAt());
                    complaints.save(sibling);
                }
            }
        }

        Staff assigned = c.getStaff() != null ? c.getStaff() : (c.getTicket() != null ? c.getTicket().getAssignee() : null);
        boolean wasUnresolved = c.getTicket() != null
                && c.getTicket().getStatus() != TicketStatus.RESOLVED
                && c.getTicket().getStatus() != TicketStatus.CLOSED;
        if (assigned != null && (c.getTicket() == null || wasUnresolved)) {
            staffRepo.decrementLoad(assigned.getId());
        }

        if (c.getTicket() != null) {
            Ticket t = c.getTicket();
            t.setStatus(TicketStatus.RESOLVED);
            t.setResolvedAt(Instant.now());
            tickets.save(t);

            Message m = new Message();
            m.setTicket(t);
            m.setSenderType(SenderType.STAFF);
            m.setStaff(assigned);
            m.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            m.setDeliveryStatus(DeliveryStatus.PENDING);
            m.setApprovedByHuman(true);

            StringBuilder sb = new StringBuilder();
            sb.append("Kính gửi Quý khách, khiếu nại của Quý khách (Mã: ").append(c.getComplaintCode()).append(") đã được xử lý:\n\n");
            sb.append("• Phương án giải quyết: ").append(resolution).append("\n");
            if (rootCause != null && !rootCause.isBlank()) {
                sb.append("• Nguyên nhân sự cố: ").append(rootCause).append("\n");
            }
            if (compensation != null && !compensation.isBlank()) {
                sb.append("• Hướng khắc phục / Bồi thường: ").append(compensation).append("\n");
            }
            sb.append("\nChúng tôi chân thành xin lỗi vì sự bất tiện này và trân trọng cảm ơn Quý khách đã phản hồi giúp LotusCare nâng cao chất lượng dịch vụ!");

            m.setContentOriginal(sb.toString());
            m.setContentTranslated(sb.toString());
            m.setLanguage("vi");
            messages.save(m);
        }

        try {
            Map<String, Object> resumePayload = new HashMap<>();
            resumePayload.put("complaint_code", c.getComplaintCode());
            resumePayload.put("resolution", resolution);
            resumePayload.put("root_cause", rootCause);
            resumePayload.put("compensation", compensation);
            Long tId = c.getTicket() != null ? c.getTicket().getId() : null;
            waitSessions.resumeByStep("COMPLAINT_DEPT_REPLY", c.getComplaintCode(), tId, resumePayload);
        } catch (Exception ex) {
            log.warn("Lỗi đánh thức n8n giải quyết khiếu nại L08: {}", ex.getMessage());
        }

        return Map.of(
                "status", "RESOLVED",
                "complaintCode", c.getComplaintCode(),
                "resolvedAt", c.getResolvedAt().toString(),
                "resolution", resolution
        );
    }

    // Phê duyệt hoàn tiền (L09) - Đánh thức n8n Wait Node và đồng bộ Ticket
    @Transactional
    public Map<String, Object> approveRefund(Long id, Map<String, Object> body, AccountPrincipal p) {
        Refund r = refunds.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hoàn tiền #" + id));
        assertRefundApprovalPermission(r, p);
        if (r.getStatus() != RefundStatus.PENDING_APPROVAL
                && r.getStatus() != RefundStatus.PENDING_INFO
                && r.getStatus() != RefundStatus.ITEM_RECEIVED) {
            throw new ApiException(HttpStatus.CONFLICT, "Không thể duyệt yêu cầu hoàn tiền đang ở trạng thái " + r.getStatus());
        }

        r.setStatus(RefundStatus.APPROVED);
        r.setApprovedAt(Instant.now());
        if (p != null && p.getStaffId() != null) {
            staffRepo.findById(p.getStaffId()).ifPresent(r::setApprovedBy);
        }
        if (r.getPaymentRef() == null || r.getPaymentRef().isBlank()) {
            r.setPaymentRef("PAY_REF_" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        }
        refunds.save(r);

        if (r.getOrder() != null) {
            CustomerOrder ord = r.getOrder();
            if (ord.getStatus() != OrderStatus.REFUNDED) {
                ord.setStatus(OrderStatus.REFUNDED);
                orders.save(ord);
            }
            // Hủy hiệu lực bảo hành (VOID) toàn bộ thiết bị thuộc đơn hàng đã hoàn tiền
            List<Warranty> orderWarranties = warranties.findByOrderItemOrderId(ord.getId());
            for (Warranty w : orderWarranties) {
                if (w.getStatus() != WarrantyStatus.VOID) {
                    w.setStatus(WarrantyStatus.VOID);
                    warranties.save(w);
                }
            }
        }

        Staff s = r.getStaff() != null ? r.getStaff() : (r.getTicket() != null ? r.getTicket().getAssignee() : null);
        boolean wasUnresolved = r.getTicket() != null
                && r.getTicket().getStatus() != TicketStatus.RESOLVED
                && r.getTicket().getStatus() != TicketStatus.CLOSED;
        if (s != null && (r.getTicket() == null || wasUnresolved)) {
            staffRepo.decrementLoad(s.getId());
        }

        if (r.getTicket() != null) {
            Ticket t = r.getTicket();
            t.setStatus(TicketStatus.RESOLVED);
            t.setResolvedAt(Instant.now());
            tickets.save(t);

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.STAFF);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setStaff(s);
            msg.setDeliveryStatus(DeliveryStatus.PENDING);
            msg.setContentOriginal("Yêu cầu hoàn tiền " + r.getRefundCode() + " đã được PHÊ DUYỆT. Số tiền " + (r.getAmount() != null ? r.getAmount().toPlainString() : "0") + " VNĐ đang được chuyển xử lý chi trả về tài khoản của quý khách.");
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(true);
            messages.save(msg);
        }

        try {
            Map<String, Object> resumePayload = new HashMap<>();
            resumePayload.put("refund_code", r.getRefundCode());
            resumePayload.put("status", "APPROVED");
            resumePayload.put("refund_id", id);
            resumePayload.put("evidence_url", r.getEvidenceUrl() != null ? r.getEvidenceUrl() : "");
            resumePayload.put("order_code", r.getOrder() != null ? r.getOrder().getOrderCode() : "");
            Long tId = r.getTicket() != null ? r.getTicket().getId() : null;
            if (!waitSessions.resumeByStep("REFUND_APPROVAL", r.getRefundCode(), tId, resumePayload)) {
                if (!waitSessions.resumeByStep("REFUND_EVIDENCE", r.getRefundCode(), tId, resumePayload)) {
                    waitSessions.resumeByStep("REFUND_ORDER_CODE", r.getRefundCode(), tId, resumePayload);
                }
            }
        } catch (Exception ex) {
            log.warn("Lỗi đánh thức n8n duyệt hoàn tiền L09: {}", ex.getMessage());
        }

        return Map.of("status", "APPROVED", "refundCode", r.getRefundCode(), "paymentRef", r.getPaymentRef());
    }

    // =========================================================================
    // QUY TRÌNH TRẢ HÀNG RMA 4 BƯỚC:
    //   1. approveReturn (Nhân viên duyệt trả -> RETURN_APPROVED)
    //   2. submitReturnShipment (Khách gửi mã vận đơn -> ITEM_SHIPPED)
    //   3. warehouseInspectReturn (Kho nhận & kiểm tra -> ITEM_RECEIVED / REJECTED)
    //   4. approveRefund (Duyệt chi tiền hoàn -> APPROVED -> /api/payments/refund -> PAID)
    // =========================================================================
    @Transactional
    public Map<String, Object> approveReturn(Long id, Map<String, Object> body, AccountPrincipal p) {
        Refund r = refunds.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hoàn tiền #" + id));
        assertRefundApprovalPermission(r, p);
        if (r.getStatus() != RefundStatus.PENDING_APPROVAL && r.getStatus() != RefundStatus.PENDING_INFO) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Chỉ có thể duyệt trả hàng khi yêu cầu đang ở trạng thái PENDING_APPROVAL/PENDING_INFO (hiện tại: " + r.getStatus() + ")");
        }

        r.setReturnRequired(true);
        r.setStatus(RefundStatus.RETURN_APPROVED);
        refunds.save(r);

        String address = body != null && body.get("returnAddress") != null && !body.get("returnAddress").toString().isBlank()
                ? body.get("returnAddress").toString().trim()
                : "Kho hoàn trả LotusCare — Tầng 1, Khu Công nghệ Cao, TP. Đà Nẵng (SĐT: 1900 6868)";
        String note = body != null && body.get("note") != null && !body.get("note").toString().isBlank()
                ? body.get("note").toString().trim()
                : "Vui lòng đóng gói nguyên kiện kèm phụ kiện và cập nhật mã vận đơn hoàn trả trên cổng khách hàng.";

        Staff actor = (p != null && p.getStaffId() != null)
                ? staffRepo.findById(p.getStaffId()).orElse(r.getStaff())
                : r.getStaff();
        if (r.getTicket() != null) {
            Ticket t = r.getTicket();
            t.setStatus(TicketStatus.PENDING_CUSTOMER);
            tickets.save(t);

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.STAFF);
            msg.setStaff(actor);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setDeliveryStatus(DeliveryStatus.PENDING);
            msg.setContentOriginal("Yêu cầu trả hàng / hoàn tiền #" + r.getRefundCode()
                    + " đã được DUYỆT TRẢ HÀNG (RMA).\n• Địa chỉ nhận hoàn: " + address
                    + "\n• Hướng dẫn: " + note
                    + "\nSau khi gửi hàng, Quý khách vui lòng nhập Mã vận đơn tại mục Đơn hàng → Hoàn tiền để Kho tiếp nhận & hoàn tất chi tiền.");
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(true);
            messages.save(msg);
        }

        AuditLog al = new AuditLog();
        al.setWorkflow("RMA_Return_Flow");
        al.setEntityType("refund");
        al.setEntityId(r.getId());
        al.setAction("RMA_APPROVE_RETURN");
        al.setActor(p != null && p.getUsername() != null ? p.getUsername() : "STAFF");
        al.setDetail(Map.of("refundCode", r.getRefundCode(), "returnAddress", address));
        auditLogs.save(al);

        return Map.of(
                "status", RefundStatus.RETURN_APPROVED.name(),
                "refundCode", r.getRefundCode(),
                "returnRequired", true,
                "message", "Đã duyệt trả hàng (RMA). Đang chờ khách gửi hàng hoàn về kho."
        );
    }

    @Transactional
    public Map<String, Object> submitReturnShipment(String refundCode, Map<String, Object> body, AccountPrincipal p) {
        Refund r = refunds.findByRefundCode(refundCode.trim())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu hoàn tiền: " + refundCode));
        assertCanAccessRefund(r, p, true);
        if (r.getStatus() != RefundStatus.RETURN_APPROVED) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Chỉ có thể gửi mã vận đơn trả hàng khi yêu cầu đang ở trạng thái RETURN_APPROVED (hiện tại: " + r.getStatus() + ")");
        }

        String trackingCode = body != null && body.get("returnTrackingCode") != null
                ? body.get("returnTrackingCode").toString().trim()
                : (body != null && body.get("trackingCode") != null ? body.get("trackingCode").toString().trim() : "");
        if (trackingCode.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng nhập mã vận đơn trả hàng");
        }
        String carrier = body != null && body.get("returnCarrier") != null && !body.get("returnCarrier").toString().isBlank()
                ? body.get("returnCarrier").toString().trim()
                : (body != null && body.get("carrier") != null && !body.get("carrier").toString().isBlank()
                    ? body.get("carrier").toString().trim()
                    : "Đơn vị vận chuyển");

        r.setReturnRequired(true);
        r.setReturnTrackingCode(trackingCode);
        r.setReturnCarrier(carrier);
        r.setReturnShippedAt(Instant.now());
        r.setStatus(RefundStatus.ITEM_SHIPPED);
        refunds.save(r);

        if (r.getTicket() != null) {
            Ticket t = r.getTicket();
            t.setStatus(TicketStatus.OPEN);
            t.setNeedHumanReview(true);
            tickets.save(t);

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.CUSTOMER);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setContentOriginal("Khách hàng đã gửi hàng hoàn trả cho yêu cầu #" + r.getRefundCode()
                    + " qua " + carrier + " — Mã vận đơn: " + trackingCode);
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(false);
            messages.save(msg);
        }

        AuditLog al = new AuditLog();
        al.setWorkflow("RMA_Return_Flow");
        al.setEntityType("refund");
        al.setEntityId(r.getId());
        al.setAction("RMA_CUSTOMER_SHIPPED");
        al.setActor(p != null && p.getUsername() != null ? p.getUsername() : "CUSTOMER");
        al.setDetail(Map.of("refundCode", r.getRefundCode(), "carrier", carrier, "trackingCode", trackingCode));
        auditLogs.save(al);

        return Map.of(
                "status", RefundStatus.ITEM_SHIPPED.name(),
                "refundCode", r.getRefundCode(),
                "returnCarrier", carrier,
                "returnTrackingCode", trackingCode,
                "returnShippedAt", r.getReturnShippedAt().toString(),
                "message", "Đã ghi nhận mã vận đơn trả hàng. Kho LotusCare sẽ kiểm tra ngay khi nhận được kiện hàng."
        );
    }

    @Transactional
    public Map<String, Object> warehouseInspectReturn(Long id, Map<String, Object> body, AccountPrincipal p) {
        if (p == null || !isStaff(p)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Chỉ nhân viên Kho / CSKH / Quản lý mới được kiểm tra hàng hoàn");
        }
        Refund r = refunds.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hoàn tiền #" + id));
        boolean isWarehouse = "WAREHOUSE".equalsIgnoreCase(p.getDepartmentCode());
        if (!isUnrestricted(p) && !isWarehouse && !canStaffSeeRefund(r, p)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền kiểm tra hàng hoàn cho yêu cầu này");
        }
        if (r.getStatus() != RefundStatus.ITEM_SHIPPED && r.getStatus() != RefundStatus.RETURN_APPROVED) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Chỉ kiểm tra hàng hoàn khi yêu cầu ở trạng thái ITEM_SHIPPED hoặc RETURN_APPROVED (hiện tại: " + r.getStatus() + ")");
        }

        boolean passed;
        if (body != null && body.get("passed") != null) {
            passed = Boolean.parseBoolean(body.get("passed").toString());
        } else if (body != null && body.get("inspectionStatus") != null) {
            passed = "PASSED".equalsIgnoreCase(body.get("inspectionStatus").toString().trim());
        } else {
            passed = true;
        }
        String note = body != null && body.get("inspectionNote") != null && !body.get("inspectionNote").toString().isBlank()
                ? body.get("inspectionNote").toString().trim()
                : (body != null && body.get("note") != null && !body.get("note").toString().isBlank()
                    ? body.get("note").toString().trim()
                    : (passed ? "Hàng hoàn đầy đủ phụ kiện, đúng tình trạng khai báo." : "Hàng hoàn không đạt điều kiện kiểm tra tại kho."));
        boolean autoApprovePayout = body != null && Boolean.parseBoolean(String.valueOf(body.getOrDefault("autoApprovePayout", "false")));

        Staff inspector = p.getStaffId() != null ? staffRepo.findById(p.getStaffId()).orElse(null) : null;
        String inspectorName = inspector != null ? inspector.getFullName() : (p.getUsername() != null ? p.getUsername() : "Nhân viên Kho");

        r.setReturnRequired(true);
        r.setReturnReceivedAt(Instant.now());
        r.setInspectionStatus(passed ? "PASSED" : "FAILED");
        r.setInspectionNote(note);
        r.setInspectedBy(inspectorName);

        if (!passed) {
            r.setStatus(RefundStatus.REJECTED);
            refunds.save(r);

            Staff s = r.getStaff() != null ? r.getStaff() : (r.getTicket() != null ? r.getTicket().getAssignee() : null);
            boolean wasUnresolved = r.getTicket() != null
                    && r.getTicket().getStatus() != TicketStatus.RESOLVED
                    && r.getTicket().getStatus() != TicketStatus.CLOSED;
            if (s != null && (r.getTicket() == null || wasUnresolved)) {
                staffRepo.decrementLoad(s.getId());
            }
            if (r.getTicket() != null) {
                Ticket t = r.getTicket();
                t.setStatus(TicketStatus.RESOLVED);
                t.setResolvedAt(Instant.now());
                tickets.save(t);

                Message msg = new Message();
                msg.setTicket(t);
                msg.setSenderType(SenderType.STAFF);
                msg.setStaff(inspector != null ? inspector : s);
                msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
                msg.setDeliveryStatus(DeliveryStatus.PENDING);
                msg.setContentOriginal("KHO KIỂM TRA HÀNG HOÀN KHÔNG ĐẠT [#" + r.getRefundCode() + "]: Yêu cầu hoàn tiền bị TỪ CHỐI. Ghi chú kiểm định (" + inspectorName + "): " + note);
                msg.setContentTranslated(msg.getContentOriginal());
                msg.setLanguage("vi");
                msg.setApprovedByHuman(true);
                messages.save(msg);
            }
            try {
                Map<String, Object> resumePayload = new HashMap<>();
                resumePayload.put("refund_code", r.getRefundCode());
                resumePayload.put("status", "REJECTED");
                resumePayload.put("refund_id", id);
                Long tId = r.getTicket() != null ? r.getTicket().getId() : null;
                waitSessions.resumeByStep("REFUND_APPROVAL", r.getRefundCode(), tId, resumePayload);
            } catch (Exception ex) {
                log.warn("Lỗi đánh thức n8n sau khi kho từ chối hàng hoàn L09: {}", ex.getMessage());
            }

            AuditLog al = new AuditLog();
            al.setWorkflow("RMA_Return_Flow");
            al.setEntityType("refund");
            al.setEntityId(r.getId());
            al.setAction("RMA_INSPECTION_FAILED");
            al.setActor(inspectorName);
            al.setDetail(Map.of("refundCode", r.getRefundCode(), "note", note));
            auditLogs.save(al);

            return Map.of(
                    "status", RefundStatus.REJECTED.name(),
                    "refundCode", r.getRefundCode(),
                    "inspectionStatus", "FAILED",
                    "inspectionNote", note,
                    "inspectedBy", inspectorName,
                    "message", "Đã ghi nhận kiểm tra KHÔNG ĐẠT và từ chối yêu cầu hoàn tiền."
            );
        }

        r.setStatus(RefundStatus.ITEM_RECEIVED);
        refunds.save(r);

        if (r.getTicket() != null) {
            Ticket t = r.getTicket();
            t.setStatus(TicketStatus.PENDING_APPROVAL);
            tickets.save(t);

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.STAFF);
            msg.setStaff(inspector);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setDeliveryStatus(DeliveryStatus.PENDING);
            msg.setContentOriginal("KHO ĐÃ NHẬN & KIỂM TRA ĐẠT [#" + r.getRefundCode() + "] (" + inspectorName + "): " + note
                    + " — Hồ sơ đã sẵn sàng duyệt chi tiền hoàn.");
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(true);
            messages.save(msg);
        }

        AuditLog al = new AuditLog();
        al.setWorkflow("RMA_Return_Flow");
        al.setEntityType("refund");
        al.setEntityId(r.getId());
        al.setAction("RMA_INSPECTION_PASSED");
        al.setActor(inspectorName);
        al.setDetail(Map.of("refundCode", r.getRefundCode(), "note", note, "autoApprovePayout", autoApprovePayout));
        auditLogs.save(al);

        if (autoApprovePayout && hasRefundApprovalPermission(r, p)) {
            Map<String, Object> approved = new HashMap<>(approveRefund(id, body, p));
            approved.put("inspectionStatus", "PASSED");
            approved.put("inspectedBy", inspectorName);
            approved.put("message", "Kho kiểm tra ĐẠT và đã phê duyệt chi tiền hoàn thành công.");
            return approved;
        }

        return Map.of(
                "status", RefundStatus.ITEM_RECEIVED.name(),
                "refundCode", r.getRefundCode(),
                "inspectionStatus", "PASSED",
                "inspectionNote", note,
                "inspectedBy", inspectorName,
                "message", "Kho đã nhận & kiểm tra ĐẠT. Chuyển Kế toán / Quản lý duyệt chi tiền hoàn."
        );
    }

    // =========================================================================
    // KHÁCH HÀNG TỰ HỦY YÊU CẦU (Refund / Warranty / Complaint)
    // =========================================================================
    @Transactional
    public Map<String, Object> cancelMyRefund(String refundCode, Map<String, Object> body, AccountPrincipal p) {
        Refund r = refunds.findByRefundCode(refundCode.trim())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu hoàn tiền: " + refundCode));
        assertCanAccessRefund(r, p, true);

        if (r.getStatus() != RefundStatus.PENDING_INFO
                && r.getStatus() != RefundStatus.PENDING_APPROVAL
                && r.getStatus() != RefundStatus.RETURN_APPROVED) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Chỉ có thể hủy yêu cầu hoàn tiền khi đang ở trạng thái PENDING_INFO, PENDING_APPROVAL hoặc RETURN_APPROVED (hiện tại: " + r.getStatus() + ")");
        }

        String reason = body != null && body.get("reason") != null && !body.get("reason").toString().isBlank()
                ? body.get("reason").toString().trim()
                : "Khách hàng chủ động hủy yêu cầu";

        r.setStatus(RefundStatus.CANCELLED);
        refunds.save(r);

        Staff s = r.getStaff() != null ? r.getStaff() : (r.getTicket() != null ? r.getTicket().getAssignee() : null);
        boolean wasUnresolved = r.getTicket() != null
                && r.getTicket().getStatus() != TicketStatus.RESOLVED
                && r.getTicket().getStatus() != TicketStatus.CLOSED;
        if (s != null && (r.getTicket() == null || wasUnresolved)) {
            staffRepo.decrementLoad(s.getId());
        }

        if (r.getTicket() != null) {
            Ticket t = r.getTicket();
            t.setStatus(TicketStatus.CLOSED);
            t.setResolvedAt(Instant.now());
            t.setNeedHumanReview(false);
            tickets.save(t);

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.CUSTOMER);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setContentOriginal("Khách hàng đã hủy yêu cầu hoàn tiền #" + r.getRefundCode() + ". Lý do: " + reason);
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(false);
            messages.save(msg);
        }

        AuditLog al = new AuditLog();
        al.setWorkflow("PORTAL_SELF_CANCEL");
        al.setEntityType("refund");
        al.setEntityId(r.getId());
        al.setAction("CUSTOMER_CANCEL_REFUND");
        al.setActor(p != null && p.getUsername() != null ? p.getUsername() : "CUSTOMER");
        al.setDetail(Map.of("refundCode", r.getRefundCode(), "reason", reason));
        auditLogs.save(al);

        try {
            Map<String, Object> resumePayload = new HashMap<>();
            resumePayload.put("refund_code", r.getRefundCode());
            resumePayload.put("status", "REJECTED");
            resumePayload.put("cancelled_by_customer", true);
            Long tId = r.getTicket() != null ? r.getTicket().getId() : null;
            waitSessions.resumeByStep("REFUND_APPROVAL", r.getRefundCode(), tId, resumePayload);
        } catch (Exception ex) {
            log.warn("Lỗi đóng phiên Wait khi khách hủy hoàn tiền: {}", ex.getMessage());
        }

        return Map.of("status", RefundStatus.CANCELLED.name(), "refundCode", r.getRefundCode(), "message", "Đã hủy yêu cầu hoàn tiền thành công");
    }

    @Transactional
    public Map<String, Object> cancelMyWarrantyClaim(String caseCode, Map<String, Object> body, AccountPrincipal p) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        WarrantyCase wc = warrantyCases.findByCaseCode(caseCode.trim())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu bảo hành: " + caseCode));
        if (!isStaff(p)) {
            Long ownerId = wc.getWarranty() != null && wc.getWarranty().getCustomer() != null
                    ? wc.getWarranty().getCustomer().getId()
                    : (wc.getTicket() != null && wc.getTicket().getCustomer() != null ? wc.getTicket().getCustomer().getId() : null);
            if (p.getCustomerId() == null || ownerId == null || !p.getCustomerId().equals(ownerId)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền hủy phiếu bảo hành này");
            }
        }
        if (wc.getStatus() != WarrantyCaseStatus.CREATED) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Chỉ có thể hủy phiếu bảo hành khi đang ở trạng thái CREATED (hiện tại: " + wc.getStatus() + ")");
        }

        String reason = body != null && body.get("reason") != null && !body.get("reason").toString().isBlank()
                ? body.get("reason").toString().trim()
                : "Khách hàng chủ động hủy phiếu bảo hành";

        wc.setStatus(WarrantyCaseStatus.CANCELLED);
        warrantyCases.save(wc);

        Staff s = wc.getStaff() != null ? wc.getStaff() : (wc.getTicket() != null ? wc.getTicket().getAssignee() : null);
        boolean wasUnresolved = wc.getTicket() != null
                && wc.getTicket().getStatus() != TicketStatus.RESOLVED
                && wc.getTicket().getStatus() != TicketStatus.CLOSED;
        if (s != null && (wc.getTicket() == null || wasUnresolved)) {
            staffRepo.decrementLoad(s.getId());
        }

        if (wc.getTicket() != null) {
            Ticket t = wc.getTicket();
            t.setStatus(TicketStatus.CLOSED);
            t.setResolvedAt(Instant.now());
            t.setNeedHumanReview(false);
            tickets.save(t);

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.CUSTOMER);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setContentOriginal("Khách hàng đã hủy phiếu bảo hành #" + wc.getCaseCode() + ". Lý do: " + reason);
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(false);
            messages.save(msg);
        }

        AuditLog al = new AuditLog();
        al.setWorkflow("PORTAL_SELF_CANCEL");
        al.setEntityType("warranty_case");
        al.setEntityId(wc.getId());
        al.setAction("CUSTOMER_CANCEL_WARRANTY");
        al.setActor(p.getUsername() != null ? p.getUsername() : "CUSTOMER");
        al.setDetail(Map.of("caseCode", wc.getCaseCode(), "reason", reason));
        auditLogs.save(al);

        return Map.of("status", WarrantyCaseStatus.CANCELLED.name(), "caseCode", wc.getCaseCode(), "message", "Đã hủy phiếu bảo hành thành công");
    }

    @Transactional
    public Map<String, Object> cancelMyComplaint(String code, Map<String, Object> body, AccountPrincipal p) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        Complaint c = complaints.findByComplaintCode(code.trim())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy khiếu nại: " + code));
        if (!isStaff(p)) {
            Long ownerId = c.getTicket() != null && c.getTicket().getCustomer() != null
                    ? c.getTicket().getCustomer().getId()
                    : (c.getOrder() != null && c.getOrder().getCustomer() != null ? c.getOrder().getCustomer().getId() : null);
            if (p.getCustomerId() == null || ownerId == null || !p.getCustomerId().equals(ownerId)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền hủy khiếu nại này");
            }
        }
        if (c.getStatus() != ComplaintStatus.OPEN && c.getStatus() != ComplaintStatus.WAITING_DEPARTMENT) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Chỉ có thể hủy khiếu nại khi đang ở trạng thái OPEN hoặc WAITING_DEPARTMENT (hiện tại: " + c.getStatus() + ")");
        }

        String reason = body != null && body.get("reason") != null && !body.get("reason").toString().isBlank()
                ? body.get("reason").toString().trim()
                : "Khách hàng chủ động rút lại khiếu nại";

        c.setStatus(ComplaintStatus.CANCELLED);
        c.setResolution("Khách hàng tự hủy: " + reason);
        c.setResolvedAt(Instant.now());
        complaints.save(c);

        Staff s = c.getStaff() != null ? c.getStaff() : (c.getTicket() != null ? c.getTicket().getAssignee() : null);
        boolean wasUnresolved = c.getTicket() != null
                && c.getTicket().getStatus() != TicketStatus.RESOLVED
                && c.getTicket().getStatus() != TicketStatus.CLOSED;
        if (s != null && (c.getTicket() == null || wasUnresolved)) {
            staffRepo.decrementLoad(s.getId());
        }

        if (c.getTicket() != null) {
            Ticket t = c.getTicket();
            t.setStatus(TicketStatus.CLOSED);
            t.setResolvedAt(Instant.now());
            t.setNeedHumanReview(false);
            tickets.save(t);

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.CUSTOMER);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setContentOriginal("Khách hàng đã hủy khiếu nại #" + c.getComplaintCode() + ". Lý do: " + reason);
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(false);
            messages.save(msg);
        }

        AuditLog al = new AuditLog();
        al.setWorkflow("PORTAL_SELF_CANCEL");
        al.setEntityType("complaint");
        al.setEntityId(c.getId());
        al.setAction("CUSTOMER_CANCEL_COMPLAINT");
        al.setActor(p.getUsername() != null ? p.getUsername() : "CUSTOMER");
        al.setDetail(Map.of("complaintCode", c.getComplaintCode(), "reason", reason));
        auditLogs.save(al);

        return Map.of("status", ComplaintStatus.CANCELLED.name(), "complaintCode", c.getComplaintCode(), "message", "Đã hủy khiếu nại thành công");
    }

    @Transactional
    public Map<String, Object> rejectRefund(Long id, Map<String, Object> body, AccountPrincipal p) {
        Refund r = refunds.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hoàn tiền #" + id));
        assertRefundApprovalPermission(r, p);
        if (r.getStatus() != RefundStatus.PENDING_APPROVAL
                && r.getStatus() != RefundStatus.PENDING_INFO
                && r.getStatus() != RefundStatus.RETURN_APPROVED
                && r.getStatus() != RefundStatus.ITEM_SHIPPED
                && r.getStatus() != RefundStatus.ITEM_RECEIVED) {
            throw new ApiException(HttpStatus.CONFLICT, "Không thể từ chối yêu cầu hoàn tiền đang ở trạng thái " + r.getStatus());
        }

        r.setStatus(RefundStatus.REJECTED);
        if (p != null && p.getStaffId() != null) {
            staffRepo.findById(p.getStaffId()).ifPresent(r::setApprovedBy);
        }
        refunds.save(r);

        Staff s = r.getStaff() != null ? r.getStaff() : (r.getTicket() != null ? r.getTicket().getAssignee() : null);
        boolean wasUnresolved = r.getTicket() != null
                && r.getTicket().getStatus() != TicketStatus.RESOLVED
                && r.getTicket().getStatus() != TicketStatus.CLOSED;
        if (s != null && (r.getTicket() == null || wasUnresolved)) {
            staffRepo.decrementLoad(s.getId());
        }

        if (r.getTicket() != null) {
            Ticket t = r.getTicket();
            t.setStatus(TicketStatus.RESOLVED);
            t.setResolvedAt(Instant.now());
            tickets.save(t);

            String reason = body != null && body.get("reason") != null && !body.get("reason").toString().isBlank()
                    ? body.get("reason").toString().trim()
                    : "Hồ sơ không đáp ứng đủ tiêu chuẩn và chính sách hoàn tiền";
            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.STAFF);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setStaff(s);
            msg.setDeliveryStatus(DeliveryStatus.PENDING);
            msg.setContentOriginal("Yêu cầu hoàn tiền " + r.getRefundCode() + " đã bị TỪ CHỐI. Lý do chi tiết: " + reason);
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(true);
            messages.save(msg);
        }

        try {
            Map<String, Object> resumePayload = new HashMap<>();
            resumePayload.put("refund_code", r.getRefundCode());
            resumePayload.put("status", "REJECTED");
            resumePayload.put("refund_id", id);
            Long tId = r.getTicket() != null ? r.getTicket().getId() : null;
            waitSessions.resumeByStep("REFUND_APPROVAL", r.getRefundCode(), tId, resumePayload);
        } catch (Exception ex) {
            log.warn("Lỗi đánh thức n8n từ chối hoàn tiền L09: {}", ex.getMessage());
        }

        return Map.of("status", "REJECTED", "refundCode", r.getRefundCode());
    }

    // Khách hàng bổ sung mã đơn hàng khi Luồng 9 rơi vào Wait Node (L09)
    @Transactional
    public Map<String, Object> provideRefundOrderCode(String refundCode, Map<String, Object> body, AccountPrincipal p) {
        String rawCode = body.get("orderCode") != null ? body.get("orderCode").toString() : "";
        if (rawCode.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng nhập mã đơn hàng hợp lệ");
        }
        final String orderCode = rawCode.trim().toUpperCase();

        Refund r = refunds.findByRefundCode(refundCode)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu hoàn tiền: " + refundCode));
        assertCanAccessRefund(r, p, true);

        CustomerOrder o = orders.findByOrderCode(orderCode)
                .or(() -> orders.findByOrderCode(orderCode.replace("-", "")))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng: " + orderCode));
        if (!isStaff(p) && (p.getCustomerId() == null || o.getCustomer() == null
                || !p.getCustomerId().equals(o.getCustomer().getId()))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Đơn hàng này không thuộc tài khoản của bạn");
        }
        assertOrderEligibleForRefund(o, r.getId());
        r.setOrder(o);
        refunds.save(r);

        try {
            Map<String, Object> resumePayload = new HashMap<>();
            resumePayload.put("order_code", orderCode);
            resumePayload.put("refund_code", refundCode);
            Long tId = r.getTicket() != null ? r.getTicket().getId() : null;
            waitSessions.resumeByStep("REFUND_ORDER_CODE", refundCode, tId, resumePayload);
        } catch (Exception ex) {
            log.warn("Lỗi đánh thức n8n Wait bổ sung mã đơn L09: {}", ex.getMessage());
        }

        return Map.of("status", "SUCCESS", "message", "Đã cập nhật mã đơn hàng và gửi tiếp tục xử lý", "orderCode", orderCode);
    }

    // Khách hàng tải lên ảnh/bằng chứng khi Luồng 9 rơi vào Wait Node (L09)
    @Transactional
    public Map<String, Object> provideRefundEvidence(String refundCode, Map<String, Object> body, AccountPrincipal p) {
        String rawUrl = body.get("evidenceUrl") != null ? body.get("evidenceUrl").toString() : "";
        if (rawUrl.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng cung cấp link hình ảnh/video bằng chứng");
        }
        String evidenceUrl = sanitizeHttpUrlOrEmpty(rawUrl);

        Refund r = refunds.findByRefundCode(refundCode)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu hoàn tiền: " + refundCode));
        assertCanAccessRefund(r, p, true);
        r.setEvidenceUrl(evidenceUrl);
        refunds.save(r);

        try {
            Map<String, Object> resumePayload = new HashMap<>();
            resumePayload.put("evidence_url", evidenceUrl);
            resumePayload.put("refund_code", refundCode);
            Long tId = r.getTicket() != null ? r.getTicket().getId() : null;
            waitSessions.resumeByStep("REFUND_EVIDENCE", refundCode, tId, resumePayload);
        } catch (Exception ex) {
            log.warn("Lỗi đánh thức n8n Wait bổ sung ảnh L09: {}", ex.getMessage());
        }

        return Map.of("status", "SUCCESS", "message", "Đã tiếp nhận bằng chứng ảnh và chuyển AI Vision thẩm định", "evidenceUrl", evidenceUrl);
    }

    // Xem chi tiết đơn hoàn tiền theo refundCode
    public Map<String, Object> getRefundDetail(String refundCode, AccountPrincipal p) {
        Refund r = refunds.findByRefundCode(refundCode)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu hoàn tiền #" + refundCode));
        assertCanAccessRefund(r, p, true);

        Map<String, Object> res = new HashMap<>();
        res.put("id", r.getId());
        res.put("refundCode", r.getRefundCode());
        res.put("orderCode", r.getOrder() != null ? r.getOrder().getOrderCode() : "N/A");
        res.put("amount", r.getAmount());
        res.put("reason", r.getReason());
        res.put("evidenceUrl", r.getEvidenceUrl());
        res.put("status", r.getStatus() != null ? r.getStatus().name() : "PENDING_INFO");
        res.put("approvalLevel", r.getApprovalLevel() != null ? r.getApprovalLevel().name() : "AUTO");
        res.put("fraudFlag", r.isFraudFlag());
        res.put("paymentRef", r.getPaymentRef());
        res.put("ticketCode", r.getTicket() != null ? r.getTicket().getTicketCode() : null);
        res.put("ticketId", r.getTicket() != null ? r.getTicket().getId() : null);
        res.put("ticketStatus", r.getTicket() != null ? r.getTicket().getStatus().name() : null);
        res.put("createdAt", r.getCreatedAt() != null ? r.getCreatedAt().toString() : "");
        res.put("returnRequired", r.isReturnRequired());
        res.put("returnTrackingCode", r.getReturnTrackingCode());
        res.put("returnCarrier", r.getReturnCarrier());
        res.put("returnShippedAt", r.getReturnShippedAt() != null ? r.getReturnShippedAt().toString() : null);
        res.put("returnReceivedAt", r.getReturnReceivedAt() != null ? r.getReturnReceivedAt().toString() : null);
        res.put("inspectionStatus", r.getInspectionStatus());
        res.put("inspectionNote", r.getInspectionNote());
        res.put("inspectedBy", r.getInspectedBy());
        return res;
    }

    // Danh sách chờ duyệt (L05, L09, L03 - Thay cho Telegram Send and Wait)
    public Map<String, Object> getPendingApprovals() {
        return getPendingApprovals(null);
    }

    public Map<String, Object> getPendingApprovals(AccountPrincipal principal) {
        List<Refund> pendingRefunds = refunds.findByStatusInOrderByIdDesc(
                List.of(RefundStatus.PENDING_APPROVAL, RefundStatus.PENDING_INFO, RefundStatus.ITEM_RECEIVED)
        ).stream().filter(r -> canStaffSeeRefund(r, principal)).toList();
        List<Ticket> pendingTickets = tickets.findByNeedHumanReviewTrueOrderByIdDesc().stream()
                .filter(t -> {
                    if (isUnrestricted(principal)) return true;
                    if (principal == null) return false;
                    if ("ACCOUNTING".equalsIgnoreCase(principal.getDepartmentCode())) return false;
                    return canViewTicket(t, principal);
                }).toList();

        List<RefundDto> refundDtos = pendingRefunds.stream().map(r -> {
            Staff handler = resolveRefundHandler(r);
            return toRefundDto(r, handler, "Chờ Kế toán / Quản lý duyệt", "TEAM_LEAD");
        }).toList();

        List<Map<String, Object>> draftItems = pendingTickets.stream().map(t -> {
            TicketDto dto = toDto(t);
            Map<String, Object> item = new java.util.LinkedHashMap<>();
            item.put("id", dto.id());
            item.put("ticketCode", dto.ticketCode());
            item.put("subject", dto.subject());
            item.put("status", dto.status());
            item.put("priority", dto.priority());
            item.put("channel", dto.channel());
            item.put("intent", dto.intent());
            item.put("assignee", dto.assignee());
            item.put("departmentCode", dto.departmentCode());
            item.put("departmentName", dto.departmentName());
            item.put("createdAt", dto.createdAt());
            item.put("dueAt", dto.dueAt());
            item.put("needHumanReview", dto.needHumanReview());
            item.put("aiLocked", dto.aiLocked());
            item.put("riskScore", dto.riskScore());
            item.put("sentiment", dto.sentiment());
            item.put("urgency", dto.urgency());
            item.put("customerName", dto.customerName());
            item.put("customerEmail", dto.customerEmail());
            item.put("slaBreached", dto.slaBreached());
            item.put("lastAlertLevel", dto.lastAlertLevel());

            Optional<TicketAiNote> latestNote = aiNotes.findFirstByTicketIdOrderByCreatedAtDescIdDesc(t.getId());
            String aiDraftText = latestNote.map(this::extractFirstDraftText).orElse(null);
            item.put("aiDraft", aiDraftText);
            item.put("aiNoteSummary", latestNote.map(TicketAiNote::getSummary).orElse(null));
            return item;
        }).toList();

        return Map.of(
                "pendingRefunds", refundDtos,
                "pendingAiDrafts", draftItems
        );
    }

    private String extractFirstDraftText(TicketAiNote note) {
        if (note == null || note.getDrafts() == null || note.getDrafts().isEmpty()) {
            return null;
        }
        Object first = note.getDrafts().get(0);
        if (first instanceof String s) {
            return s.isBlank() ? null : s.trim();
        }
        if (first instanceof Map<?, ?> m) {
            for (String key : List.of("body", "content", "reply", "text", "message")) {
                Object val = m.get(key);
                if (val != null && !val.toString().isBlank()) {
                    return val.toString().trim();
                }
            }
        }
        return null;
    }

    // Phê duyệt/Sửa/Từ chối AI Draft (L05, L03, L19)
    @Transactional
    public Map<String, Object> actionAiDraft(Long ticketId, Map<String, Object> req, AccountPrincipal p) {
        Ticket t = tickets.findById(ticketId).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ticket #" + ticketId));
        assertCanViewTicket(t, p);
        String action = req.getOrDefault("action", "APPROVE").toString();
        String revisedContent = req.get("revisedContent") != null ? req.get("revisedContent").toString().trim() : "";

        if ("REJECT".equalsIgnoreCase(action)) {
            t.setNeedHumanReview(false);
            t.setAiLocked(true);
            tickets.save(t);
            return Map.of("status", "REJECTED", "ticketId", ticketId);
        }

        String textToSend = !revisedContent.isBlank()
                ? revisedContent
                : aiNotes.findFirstByTicketIdOrderByCreatedAtDescIdDesc(ticketId)
                        .map(this::extractFirstDraftText)
                        .orElse("");
        if (textToSend.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Chưa có bản nháp AI từ L19. Vui lòng nhập nội dung phản hồi trước khi duyệt & gửi.");
        }

        t.setNeedHumanReview(false);
        tickets.save(t);

        Message m = new Message();
        m.setTicket(t);
        m.setSenderType(SenderType.STAFF);
        if (p != null && p.getStaffId() != null) {
            staffRepo.findById(p.getStaffId()).ifPresent(m::setStaff);
        }
        m.setContentOriginal(textToSend);
        m.setContentTranslated(textToSend);
        m.setChannel(t.getChannel());
        m.setDeliveryStatus(DeliveryStatus.PENDING);
        m.setApprovedByHuman(true);
        Message saved = messages.save(m);

        Map<String, Object> l15Payload = new HashMap<>();
        l15Payload.put("message_id", saved.getId());
        l15Payload.put("ticket_id", t.getId());
        l15Payload.put("ticket_code", t.getTicketCode());
        l15Payload.put("channel", saved.getChannel() != null ? saved.getChannel().name() : "WEB");
        l15Payload.put("content", saved.getContentOriginal());
        l15Payload.put("sender_type", "STAFF");
        n8nService.triggerOutboundDispatch(l15Payload);

        return Map.of("status", "EDIT".equalsIgnoreCase(action) ? "EDITED" : "APPROVED",
                "ticketId", ticketId, "messageId", saved.getId());
    }

    // Quản lý khiếu nại (L08)
    public List<Map<String, Object>> getAllStaffComplaints() {
        return getAllStaffComplaints(null);
    }

    public List<Map<String, Object>> getAllStaffComplaints(AccountPrincipal principal) {
        return complaints.findAllByOrderByIdDesc().stream()
                .filter(c -> {
                    if (isUnrestricted(principal)) return true;
                    if (principal == null) return false;
                    Staff s = c.getStaff() != null ? c.getStaff() : (c.getTicket() != null ? c.getTicket().getAssignee() : null);
                    if (s != null) {
                        return principal.getStaffId() != null && s.getId().equals(principal.getStaffId());
                    }
                    Department d = c.getDepartment() != null ? c.getDepartment() : (c.getTicket() != null ? c.getTicket().getDepartment() : null);
                    return principal.getDepartmentId() != null && d != null && d.getId().equals(principal.getDepartmentId());
                })
                .map(c -> {
            Map<String, Object> m = new HashMap<>();
            m.put("id", c.getId());
            m.put("complaintCode", c.getComplaintCode());
            m.put("ticketId", c.getTicket() != null ? c.getTicket().getId() : null);
            m.put("ticketCode", c.getTicket() != null ? c.getTicket().getTicketCode() : "N/A");
            m.put("customerName", c.getTicket() != null && c.getTicket().getCustomer() != null ? c.getTicket().getCustomer().getFullName() : "Khách hàng");
            m.put("severity", c.getSeverity() != null ? c.getSeverity().name() : "MAJOR");
            m.put("status", c.getStatus() != null ? c.getStatus().name() : "OPEN");
            m.put("type", c.getType() != null ? c.getType().name() : "OTHER");
            m.put("description", c.getDescription());
            m.put("resolution", c.getResolution());
            m.put("rootCause", c.getRootCause());
            m.put("createdAt", c.getCreatedAt() != null ? c.getCreatedAt().toString() : null);
            m.put("resolvedAt", c.getResolvedAt() != null ? c.getResolvedAt().toString() : null);

            Staff s = c.getStaff() != null ? c.getStaff() : (c.getTicket() != null ? c.getTicket().getAssignee() : null);
            if (s != null) {
                m.put("staffId", s.getId());
                m.put("staffName", s.getFullName());
                m.put("staffEmail", s.getEmail());
            } else {
                m.put("staffId", null);
                m.put("staffName", "Chưa phân công");
                m.put("staffEmail", "");
            }

            Department d = c.getDepartment() != null ? c.getDepartment() : (c.getTicket() != null ? c.getTicket().getDepartment() : null);
            m.put("departmentCode", d != null ? d.getCode() : "SUPPORT");
            m.put("departmentName", d != null ? d.getName() : "Chăm sóc khách hàng");
            return m;
        }).toList();
    }

    // Quản lý hoàn tiền (L09)
    public List<RefundDto> getAllStaffRefunds() {
        return getAllStaffRefunds(null);
    }

    public List<RefundDto> getAllStaffRefunds(AccountPrincipal principal) {
        return refunds.findAllByOrderByIdDesc().stream()
                .filter(r -> canStaffSeeRefund(r, principal))
                .map(r -> toRefundDto(r, resolveRefundHandler(r), "Kế toán xử lý", "TEAM_LEAD"))
                .toList();
    }

    // Quản lý bảo hành (L10)
    public List<Map<String, Object>> getAllStaffWarranties() {
        return getAllStaffWarranties(null);
    }

    public List<Map<String, Object>> getAllStaffWarranties(AccountPrincipal principal) {
        return warrantyCases.findAllByOrderByIdDesc().stream()
                .filter(w -> {
                    if (isUnrestricted(principal)) return true;
                    if (principal == null) return false;
                    Staff s = w.getStaff() != null ? w.getStaff() : (w.getTicket() != null ? w.getTicket().getAssignee() : null);
                    if (s != null) {
                        return principal.getStaffId() != null && s.getId().equals(principal.getStaffId());
                    }
                    return "TECH".equalsIgnoreCase(principal.getDepartmentCode());
                })
                .map(w -> {
            Map<String, Object> m = new HashMap<>();
            m.put("id", w.getId());
            m.put("caseCode", w.getCaseCode());
            m.put("serialNumber", w.getWarranty() != null ? w.getWarranty().getSerialNumber() : "N/A");
            m.put("productName", w.getWarranty() != null && w.getWarranty().getOrderItem() != null ? w.getWarranty().getOrderItem().getProductName() : "Thiết bị chính hãng");
            m.put("issueDescription", w.getIssueDescription());
            m.put("status", w.getStatus() != null ? w.getStatus().name() : "CREATED");
            m.put("resolutionType", w.getResolutionType() != null ? w.getResolutionType().name() : "SERVICE_CENTER");
            m.put("faultType", w.getFaultType() != null ? w.getFaultType().name() : "UNKNOWN");
            m.put("serviceCenter", w.getServiceCenter() != null ? w.getServiceCenter() : "Trung tâm LotusCare");
            m.put("repairFee", w.getRepairFee());
            m.put("createdAt", w.getCreatedAt() != null ? w.getCreatedAt().toString() : null);

            Staff s = w.getStaff() != null ? w.getStaff() : (w.getTicket() != null ? w.getTicket().getAssignee() : null);
            m.put("staffId", s != null ? s.getId() : null);
            m.put("staffName", s != null ? s.getFullName() : "Kỹ thuật viên phụ trách");
            m.put("staffEmail", s != null ? s.getEmail() : "");

            Customer c = w.getWarranty() != null ? w.getWarranty().getCustomer() : (w.getTicket() != null ? w.getTicket().getCustomer() : null);
            m.put("customerName", c != null ? c.getFullName() : "Khách hàng");
            m.put("customerEmail", c != null ? c.getEmail() : "");

            if (w.getTicket() != null) {
                m.put("ticketId", w.getTicket().getId());
                m.put("ticketCode", w.getTicket().getTicketCode());
            }
            return m;
        }).toList();
    }

    // Danh sách phiếu bảo hành của khách hàng (User Portal)
    public List<WarrantyCaseDto> myWarrantyClaims(Long customerId) {
        if (customerId == null) {
            return List.of();
        }
        List<WarrantyCase> list = warrantyCases.findByCustomerId(customerId);
        return list.stream().map(w -> {
            Staff s = w.getStaff() != null ? w.getStaff() : (w.getTicket() != null ? w.getTicket().getAssignee() : null);
            Customer c = w.getWarranty() != null ? w.getWarranty().getCustomer() : (w.getTicket() != null ? w.getTicket().getCustomer() : null);
            String prodName = (w.getWarranty() != null && w.getWarranty().getOrderItem() != null)
                    ? w.getWarranty().getOrderItem().getProductName()
                    : "Thiết bị chính hãng";
            return new WarrantyCaseDto(
                    w.getId(),
                    w.getCaseCode(),
                    w.getWarranty() != null ? w.getWarranty().getSerialNumber() : "N/A",
                    prodName,
                    c != null ? c.getFullName() : "Khách hàng",
                    c != null ? c.getEmail() : "",
                    c != null ? c.getPhone() : "",
                    w.getTicket() != null ? w.getTicket().getId() : null,
                    w.getTicket() != null ? w.getTicket().getTicketCode() : null,
                    w.getIssueDescription(),
                    w.getFaultType() != null ? w.getFaultType().name() : "UNKNOWN",
                    w.getResolutionType() != null ? w.getResolutionType().name() : "SERVICE_CENTER",
                    w.getStatus() != null ? w.getStatus().name() : "CREATED",
                    w.getServiceCenter() != null ? w.getServiceCenter() : "Trung tâm CSKH",
                    w.getRepairFee(),
                    w.getCreatedAt(),
                    s != null ? s.getId() : null,
                    s != null ? s.getFullName() : "Kỹ thuật viên LotusCare",
                    s != null ? s.getEmail() : ""
            );
        }).toList();
    }

    // Nhân viên / Kỹ thuật cập nhật trạng thái phiếu bảo hành (L10)
    @Transactional
    public Map<String, Object> updateWarrantyStatus(String caseCode, Map<String, Object> body, AccountPrincipal p) {
        WarrantyCase wc = warrantyCases.findByCaseCode(caseCode)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu bảo hành: " + caseCode));
        assertCanAccessWarranty(wc, p);

        String newStatusStr = body.getOrDefault("status", "COMPLETED").toString();
        WarrantyCaseStatus newStatus = WarrantyCaseStatus.valueOf(newStatusStr.toUpperCase());
        WarrantyCaseStatus oldStatus = wc.getStatus();
        if (oldStatus == WarrantyCaseStatus.CLOSED || oldStatus == WarrantyCaseStatus.REJECTED
                || oldStatus == WarrantyCaseStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT, "Phiếu bảo hành đã ở trạng thái kết thúc (" + oldStatus + ")");
        }
        wc.setStatus(newStatus);

        if (body.get("serviceCenter") != null) {
            wc.setServiceCenter(body.get("serviceCenter").toString());
        }
        if (body.get("repairFee") != null && !body.get("repairFee").toString().isBlank()) {
            BigDecimal fee = new BigDecimal(body.get("repairFee").toString().trim());
            if (fee.compareTo(BigDecimal.ZERO) < 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Phí sửa chữa không được âm");
            }
            wc.setRepairFee(fee);
        }

        Long requestingStaffId = p != null ? p.getStaffId() : null;
        Staff s = wc.getStaff() != null ? wc.getStaff() : (requestingStaffId != null ? staffRepo.findById(requestingStaffId).orElse(null) : null);
        if (wc.getStaff() == null && s != null) {
            wc.setStaff(s);
        }

        boolean transitioningToDone = (newStatus == WarrantyCaseStatus.COMPLETED || newStatus == WarrantyCaseStatus.CLOSED)
                && oldStatus != WarrantyCaseStatus.COMPLETED && oldStatus != WarrantyCaseStatus.CLOSED;
        Ticket t = wc.getTicket();
        boolean ticketWasUnresolved = t != null && t.getStatus() != TicketStatus.RESOLVED && t.getStatus() != TicketStatus.CLOSED;
        if (transitioningToDone && s != null && (t == null || ticketWasUnresolved)) {
            staffRepo.decrementLoad(s.getId());
        }
        warrantyCases.save(wc);

        if (t != null) {
            if (newStatus == WarrantyCaseStatus.COMPLETED || newStatus == WarrantyCaseStatus.CLOSED) {
                t.setStatus(TicketStatus.RESOLVED);
                t.setResolvedAt(Instant.now());
            } else {
                t.setStatus(TicketStatus.OPEN);
            }
            tickets.save(t);

            String statusVi = switch (newStatus) {
                case RECEIVED -> "Đã tiếp nhận thiết bị tại trung tâm kỹ thuật";
                case REPAIRING -> "Đang tiến hành kiểm tra & sửa chữa";
                case COMPLETED -> "Đã hoàn tất sửa chữa và kiểm thử thành công";
                case CLOSED -> "Đã bàn giao thiết bị cho khách hàng, đóng phiếu";
                default -> newStatus.name();
            };
            String note = body.get("note") != null ? body.get("note").toString() : "Tiến độ bảo hành được cập nhật bởi kỹ thuật viên.";

            Message msg = new Message();
            msg.setTicket(t);
            msg.setSenderType(SenderType.STAFF);
            msg.setChannel(t.getChannel() != null ? t.getChannel() : Channel.WEB);
            msg.setStaff(s);
            msg.setDeliveryStatus(DeliveryStatus.PENDING);
            msg.setContentOriginal("CẬP NHẬT TIẾN ĐỘ BẢO HÀNH [" + wc.getCaseCode() + "]: " + statusVi + ". " + note);
            msg.setContentTranslated(msg.getContentOriginal());
            msg.setLanguage("vi");
            msg.setApprovedByHuman(true);
            messages.save(msg);
        }

        if (transitioningToDone) {
            try {
                Map<String, Object> resumeData = new HashMap<>();
                resumeData.put("case_code", wc.getCaseCode());
                resumeData.put("status", newStatus.name());
                resumeData.put("action", "WARRANTY_COMPLETED");
                if (t != null) {
                    resumeData.put("ticket_id", t.getId());
                }
                waitSessions.resumeByStep("WARRANTY_PROGRESS", wc.getCaseCode(), t != null ? t.getId() : null, resumeData);
            } catch (Exception ex) {
                log.warn("Lỗi đánh thức n8n L10: {}", ex.getMessage());
            }
        }

        return Map.of("status", newStatus.name(), "caseCode", wc.getCaseCode(), "message", "Cập nhật trạng thái bảo hành thành công");
    }

    // Quản lý KB (L04)
    public List<Map<String, Object>> getAllKbDocuments() {
        return kbDocuments.findAllByOrderByIdDesc().stream().map(d -> {
            Map<String, Object> m = new HashMap<>();
            m.put("id", d.getId());
            m.put("sourceKey", d.getSourceKey());
            m.put("title", d.getTitle());
            m.put("category", d.getCategory());
            m.put("version", d.getVersion());
            m.put("chunkCount", d.getChunkCount());
            m.put("status", d.getStatus().name());
            m.put("sourceUrl", d.getSourceUrl());
            m.put("updatedAt", d.getUpdatedAt() != null ? d.getUpdatedAt().toString() : null);
            return m;
        }).toList();
    }

    @Transactional
    public Map<String, Object> uploadKbDocument(Map<String, Object> req) {
        KbDocument doc = new KbDocument();
        doc.setTitle((String) req.getOrDefault("title", "Tài liệu mới"));
        doc.setCategory((String) req.getOrDefault("category", "Chính sách"));
        doc.setSourceKey(UUID.randomUUID().toString());
        doc.setVersion("1.0");
        doc.setChunkCount(10);
        doc.setStatus(KbStatus.ACTIVE);
        doc.setSourceUrl((String) req.getOrDefault("sourceUrl", "https://kb.support.local/docs/new"));
        KbDocument saved = kbDocuments.save(doc);

        try {
            n8nService.triggerKbIngest(Map.of("docId", saved.getId(), "title", saved.getTitle()));
        } catch (Exception ignored) {}

        return Map.of("success", true, "id", saved.getId(), "title", saved.getTitle());
    }

    public Map<String, Object> reloadKb() {
        try {
            n8nService.triggerKbIngest(Map.of("action", "SYNC_ALL", "triggeredBy", "STAFF_PORTAL"));
        } catch (Exception ignored) {}
        return Map.of("success", true, "message", "Đã gửi lệnh đồng bộ L04 KBIngestion tới n8n");
    }

    public Map<String, Object> testKbQuery(String query) {
        List<KbDocument> docs = kbDocuments.findAll();
        List<Map<String, Object>> matches = docs.stream().limit(3).map(d -> {
            Map<String, Object> item = new HashMap<>();
            item.put("title", d.getTitle());
            item.put("category", d.getCategory());
            item.put("score", 0.91);
            item.put("chunkSample", "Đoạn trích từ [" + d.getTitle() + "]: Hướng dẫn xử lý trường hợp liên quan tới " + query);
            return item;
        }).toList();
        return Map.of("query", query, "results", matches);
    }

    // QA (L11)
    public List<Map<String, Object>> getAllQaScores() {
        return qaService.getAllQaScores();
    }

    // Báo cáo (L12)
    public Map<String, Object> getStaffReports() {
        return reportingService.getStaffReports();
    }

    // Kích hoạt đánh giá QA (L11)
    @Transactional
    public Map<String, Object> triggerQaEvaluation(Map<String, Object> req) {
        return qaService.triggerQaEvaluation(req);
    }

    // Kích hoạt báo cáo vận hành & lỗ hổng tri thức (L12)
    @Transactional
    public Map<String, Object> triggerReporting(Map<String, Object> req) {
        return reportingService.triggerReporting(req);
    }

    // Tiếp nhận Task Cải tiến tạo từ L12
    @Transactional
    public Map<String, Object> handleImprovementTask(Map<String, Object> req) {
        return reportingService.handleImprovementTask(req);
    }

    // Ghi nhận đánh giá CSAT từ cổng khách hàng (L12)
    @Transactional
    public Map<String, Object> submitCustomerFeedback(String ticketIdOrCode, Map<String, Object> req, AccountPrincipal p) {
        assertCustomerOwnsTicket(p, ticketIdOrCode);
        return reportingService.submitCustomerCsat(ticketIdOrCode, req);
    }
}
