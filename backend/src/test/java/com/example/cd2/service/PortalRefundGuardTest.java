package com.example.cd2.service;

import com.example.cd2.entity.Complaint;
import com.example.cd2.entity.Customer;
import com.example.cd2.entity.CustomerOrder;
import com.example.cd2.entity.Department;
import com.example.cd2.entity.OrderItem;
import com.example.cd2.entity.Refund;
import com.example.cd2.entity.SlaRule;
import com.example.cd2.entity.Staff;
import com.example.cd2.entity.SystemPolicy;
import com.example.cd2.entity.Ticket;
import com.example.cd2.entity.UserAccount;
import com.example.cd2.entity.Warranty;
import com.example.cd2.entity.WarrantyCase;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.ComplaintStatus;
import com.example.cd2.enums.OrderStatus;
import com.example.cd2.enums.Priority;
import com.example.cd2.enums.RefundStatus;
import com.example.cd2.enums.TicketStatus;
import com.example.cd2.enums.WarrantyCaseStatus;
import com.example.cd2.enums.WarrantyStatus;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.*;
import com.example.cd2.security.AccountPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PortalRefundGuardTest {

    @Mock CustomerOrderRepository orders;
    @Mock OrderItemRepository orderItems;
    @Mock TicketRepository tickets;
    @Mock MessageRepository messages;
    @Mock WarrantyRepository warranties;
    @Mock WarrantyCaseRepository warrantyCases;
    @Mock RefundRepository refunds;
    @Mock ComplaintRepository complaints;
    @Mock CustomerRepository customers;
    @Mock DepartmentRepository departments;
    @Mock N8nClientService n8nService;
    @Mock KbDocumentRepository kbDocuments;
    @Mock QaService qaService;
    @Mock KnowledgeGapRepository knowledgeGaps;
    @Mock QaScoreRepository qaScores;
    @Mock ReportingService reportingService;
    @Mock AuditLogRepository auditLogs;
    @Mock StaffRepository staffRepo;
    @Mock N8nWaitSessionService waitSessions;
    @Mock TicketAiNoteRepository aiNotes;
    @Mock SystemPolicyService policyService;
    @Mock SlaRuleRepository slaRules;

    private PortalService portalService;
    private Customer customer;
    private SystemPolicy defaultPolicy;

    @BeforeEach
    void setUp() {
        defaultPolicy = new SystemPolicy();
        lenient().when(policyService.getPolicyReadOnly()).thenReturn(defaultPolicy);
        portalService = new PortalService(
                orders, orderItems, tickets, messages, warranties, warrantyCases,
                refunds, complaints, customers, departments, n8nService, kbDocuments,
                qaService, knowledgeGaps, qaScores, reportingService, auditLogs,
                staffRepo, waitSessions, aiNotes, policyService, slaRules
        );
        customer = new Customer();
        ReflectionTestUtils.setField(customer, "id", 10L);
        customer.setFullName("Phạm Thu Hương");
        customer.setEmail("huong.pham@lotuscare.vn");
    }

    private AccountPrincipal customerPrincipal() {
        UserAccount custAcc = new UserAccount();
        ReflectionTestUtils.setField(custAcc, "id", 2L);
        custAcc.setEmail(customer.getEmail());
        custAcc.setRole(AccountRole.CUSTOMER);
        custAcc.setEnabled(true);
        custAcc.setCustomer(customer);
        return new AccountPrincipal(custAcc);
    }

    private AccountPrincipal staffPrincipal(AccountRole role, String deptCode, Long staffId) {
        Department d = new Department();
        ReflectionTestUtils.setField(d, "id", 5L);
        d.setCode(deptCode);
        d.setName(deptCode);
        Staff s = new Staff();
        ReflectionTestUtils.setField(s, "id", staffId);
        s.setFullName(role.name() + " User");
        s.setEmail(role.name().toLowerCase() + "@support.local");
        s.setDepartment(d);
        UserAccount acc = new UserAccount();
        ReflectionTestUtils.setField(acc, "id", staffId);
        acc.setEmail(s.getEmail());
        acc.setRole(role);
        acc.setEnabled(true);
        acc.setStaff(s);
        return new AccountPrincipal(acc);
    }

    private CustomerOrder makeOrder(Long id, String code, OrderStatus status, long amount) {
        CustomerOrder o = new CustomerOrder();
        ReflectionTestUtils.setField(o, "id", id);
        o.setOrderCode(code);
        o.setCustomer(customer);
        o.setStatus(status);
        o.setTotalAmount(BigDecimal.valueOf(amount));
        return o;
    }

    @Test
    void createRefund_blocksAlreadyRefundedOrder() {
        CustomerOrder refundedOrder = makeOrder(2L, "DH-2302", OrderStatus.REFUNDED, 490_000);
        when(customers.findById(10L)).thenReturn(Optional.of(customer));
        when(orders.findByOrderCode("DH-2302")).thenReturn(Optional.of(refundedOrder));

        ApiException ex = assertThrows(ApiException.class, () ->
                portalService.createRefund(Map.of("orderCode", "DH-2302", "amount", 490000), 10L));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().contains("đã được hoàn tiền trước đó"));
        verify(refunds, never()).save(any());
        verify(n8nService, never()).triggerRefund(any());
    }

    @Test
    void createRefund_blocksDuplicateWhenActiveRefundExists() {
        CustomerOrder deliveredOrder = makeOrder(1L, "DH-2301", OrderStatus.DELIVERED, 3_290_000);
        Refund existing = new Refund();
        ReflectionTestUtils.setField(existing, "id", 99L);
        existing.setRefundCode("REF-20261226-ABC123");
        existing.setStatus(RefundStatus.PENDING_APPROVAL);

        when(customers.findById(10L)).thenReturn(Optional.of(customer));
        when(orders.findByOrderCode("DH-2301")).thenReturn(Optional.of(deliveredOrder));
        when(refunds.findFirstByOrderIdAndStatusInOrderByIdDesc(eq(1L), anyList()))
                .thenReturn(Optional.of(existing));

        ApiException ex = assertThrows(ApiException.class, () ->
                portalService.createRefund(Map.of("orderCode", "DH-2301", "amount", 3290000), 10L));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().contains("REF-20261226-ABC123"));
        assertTrue(ex.getMessage().contains("Đang chờ phê duyệt"));
        verify(refunds, never()).save(any());
    }

    @Test
    void createRefund_allowsDeliveredOrderWhenNoBlockingRefundExists() {
        CustomerOrder deliveredOrder = makeOrder(1L, "DH-2301", OrderStatus.DELIVERED, 3_290_000);
        when(customers.findById(10L)).thenReturn(Optional.of(customer));
        when(orders.findByOrderCode("DH-2301")).thenReturn(Optional.of(deliveredOrder));
        when(refunds.findFirstByOrderIdAndStatusInOrderByIdDesc(eq(1L), anyList()))
                .thenReturn(Optional.empty());
        when(departments.findFirstByCodeOrderByIdAsc(anyString())).thenReturn(Optional.empty());
        when(staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc()).thenReturn(Optional.empty());
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> {
            Ticket t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 500L);
            return t;
        });
        when(refunds.save(any(Refund.class))).thenAnswer(inv -> {
            Refund r = inv.getArgument(0);
            ReflectionTestUtils.setField(r, "id", 600L);
            return r;
        });

        var dto = portalService.createRefund(
                Map.of("orderCode", "DH-2301", "amount", 3290000, "reason", "Lỗi màn hình"), 10L);

        assertEquals("DH-2301", dto.orderCode());
        assertEquals("PENDING_APPROVAL", dto.status());
        verify(n8nService, times(1)).triggerRefund(anyMap());
    }

    @Test
    void approveRefund_marksOrderStatusAsRefundedImmediately() {
        CustomerOrder deliveredOrder = makeOrder(1L, "DH-2301", OrderStatus.DELIVERED, 3_290_000);
        Ticket ticket = new Ticket();
        ReflectionTestUtils.setField(ticket, "id", 500L);
        ticket.setStatus(TicketStatus.OPEN);

        Refund refund = new Refund();
        ReflectionTestUtils.setField(refund, "id", 600L);
        refund.setRefundCode("REF-20261226-XYZ999");
        refund.setStatus(RefundStatus.PENDING_APPROVAL);
        refund.setAmount(BigDecimal.valueOf(3_290_000));
        refund.setOrder(deliveredOrder);
        refund.setTicket(ticket);

        Staff adminStaff = new Staff();
        ReflectionTestUtils.setField(adminStaff, "id", 1L);
        UserAccount adminAcc = new UserAccount();
        ReflectionTestUtils.setField(adminAcc, "id", 1L);
        adminAcc.setEmail("admin@lotuscare.vn");
        adminAcc.setRole(AccountRole.ADMIN);
        adminAcc.setEnabled(true);
        adminAcc.setStaff(adminStaff);
        AccountPrincipal admin = new AccountPrincipal(adminAcc);
        Warranty activeWar = new Warranty();
        ReflectionTestUtils.setField(activeWar, "id", 800L);
        activeWar.setSerialNumber("SN-HUONG-2026-01");
        activeWar.setStatus(WarrantyStatus.ACTIVE);

        when(refunds.findById(600L)).thenReturn(Optional.of(refund));
        when(refunds.save(any(Refund.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orders.save(any(CustomerOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(warranties.findByOrderItemOrderId(1L)).thenReturn(List.of(activeWar));
        when(warranties.save(any(Warranty.class))).thenAnswer(inv -> inv.getArgument(0));
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> result = portalService.approveRefund(600L, Map.of(), admin);

        assertEquals("APPROVED", result.get("status"));
        assertEquals(OrderStatus.REFUNDED, deliveredOrder.getStatus());
        assertEquals(WarrantyStatus.VOID, activeWar.getStatus());
        verify(orders, times(1)).save(deliveredOrder);
        verify(warranties, times(1)).save(activeWar);
    }

    @Test
    void createWarrantyClaim_blocksRefundedOrderEvenIfWarrantyStillActive() {
        CustomerOrder refundedOrder = makeOrder(2L, "DH-2302", OrderStatus.REFUNDED, 490_000);
        OrderItem item = new OrderItem();
        item.setOrder(refundedOrder);
        item.setProductName("Sạc nhanh GaN 65W");
        Warranty war = new Warranty();
        war.setSerialNumber("SN-HUONG-2026-02");
        war.setCustomer(customer);
        war.setOrderItem(item);
        war.setStatus(WarrantyStatus.ACTIVE);
        war.setEndDate(java.time.LocalDate.now().plusMonths(10));

        UserAccount custAcc = new UserAccount();
        ReflectionTestUtils.setField(custAcc, "id", 2L);
        custAcc.setEmail(customer.getEmail());
        custAcc.setRole(AccountRole.CUSTOMER);
        custAcc.setEnabled(true);
        custAcc.setCustomer(customer);
        AccountPrincipal custPrincipal = new AccountPrincipal(custAcc);

        when(warranties.findBySerialNumber("SN-HUONG-2026-02")).thenReturn(Optional.of(war));

        ApiException ex = assertThrows(ApiException.class, () ->
                portalService.createWarrantyClaim(Map.of("serialNumber", "SN-HUONG-2026-02"), 10L, custPrincipal));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().contains("đã được trả hàng / hoàn tiền"));
        verify(warrantyCases, never()).save(any());
    }

    @Test
    void createWarrantyClaim_blocksOrderWithPendingRefund() {
        CustomerOrder deliveredOrder = makeOrder(1L, "DH-2301", OrderStatus.DELIVERED, 3_290_000);
        OrderItem item = new OrderItem();
        item.setOrder(deliveredOrder);
        item.setProductName("Đồng hồ thông minh Lotus Watch S2");
        Warranty war = new Warranty();
        war.setSerialNumber("SN-HUONG-2026-01");
        war.setCustomer(customer);
        war.setOrderItem(item);
        war.setStatus(WarrantyStatus.ACTIVE);
        war.setEndDate(java.time.LocalDate.now().plusMonths(10));

        Refund pendingRef = new Refund();
        pendingRef.setRefundCode("REF-20261226-WAIT");
        pendingRef.setStatus(RefundStatus.PENDING_APPROVAL);

        UserAccount custAcc = new UserAccount();
        ReflectionTestUtils.setField(custAcc, "id", 2L);
        custAcc.setEmail(customer.getEmail());
        custAcc.setRole(AccountRole.CUSTOMER);
        custAcc.setEnabled(true);
        custAcc.setCustomer(customer);
        AccountPrincipal custPrincipal = new AccountPrincipal(custAcc);

        when(warranties.findBySerialNumber("SN-HUONG-2026-01")).thenReturn(Optional.of(war));
        when(refunds.findFirstByOrderIdAndStatusInOrderByIdDesc(eq(1L), anyList()))
                .thenReturn(Optional.of(pendingRef));

        ApiException ex = assertThrows(ApiException.class, () ->
                portalService.createWarrantyClaim(Map.of("serialNumber", "SN-HUONG-2026-01"), 10L, custPrincipal));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().contains("REF-20261226-WAIT"));
        verify(warrantyCases, never()).save(any());
    }

    @Test
    void provideRefundOrderCode_blocksAlreadyRefundedOrder() {
        CustomerOrder refundedOrder = makeOrder(2L, "DH-2302", OrderStatus.REFUNDED, 490_000);
        Refund pendingInfo = new Refund();
        ReflectionTestUtils.setField(pendingInfo, "id", 700L);
        pendingInfo.setRefundCode("REF-WAIT-01");
        pendingInfo.setStatus(RefundStatus.PENDING_INFO);
        Ticket t = new Ticket();
        t.setCustomer(customer);
        pendingInfo.setTicket(t);

        UserAccount custAcc = new UserAccount();
        ReflectionTestUtils.setField(custAcc, "id", 2L);
        custAcc.setEmail(customer.getEmail());
        custAcc.setRole(AccountRole.CUSTOMER);
        custAcc.setEnabled(true);
        custAcc.setCustomer(customer);
        AccountPrincipal custPrincipal = new AccountPrincipal(custAcc);
        when(refunds.findByRefundCode("REF-WAIT-01")).thenReturn(Optional.of(pendingInfo));
        when(orders.findByOrderCode("DH-2302")).thenReturn(Optional.of(refundedOrder));

        ApiException ex = assertThrows(ApiException.class, () ->
                portalService.provideRefundOrderCode("REF-WAIT-01", Map.of("orderCode", "DH-2302"), custPrincipal));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().contains("đã được hoàn tiền trước đó"));
        verify(refunds, never()).save(any());
    }

    @Test
    void createComplaint_truncatesLongDescriptionIntoTicketSubject() {
        String longDesc = "Tôi đã được xác nhận hoàn tiền cho phiếu #REF-20261225-5B1BA0 (đơn hàng DH-2303) "
                + "nhưng đến nay tiền vẫn chưa về tài khoản. Nhờ Phòng Kế toán kiểm tra và đối soát lại giao dịch chuyển khoản giúp tôi. "
                + "[Mã liên quan: REF-20261225-5B1BA0] [SĐT phản hồi: 0901234567]";
        when(customers.findById(10L)).thenReturn(Optional.of(customer));
        when(departments.findFirstByCodeOrderByIdAsc(anyString())).thenReturn(Optional.empty());
        when(staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc()).thenReturn(Optional.empty());
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> {
            Ticket t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 888L);
            return t;
        });
        when(complaints.save(any(com.example.cd2.entity.Complaint.class))).thenAnswer(inv -> {
            com.example.cd2.entity.Complaint cp = inv.getArgument(0);
            ReflectionTestUtils.setField(cp, "id", 999L);
            return cp;
        });

        var dto = portalService.createComplaint(
                Map.of("type", "PAYMENT", "severity", "MAJOR", "departmentCode", "ACCOUNTING", "description", longDesc),
                10L);

        assertNotNull(dto.complaintCode());
        var captor = org.mockito.ArgumentCaptor.forClass(Ticket.class);
        verify(tickets, times(1)).save(captor.capture());
        assertTrue(captor.getValue().getSubject().length() <= 200, "Ticket subject must fit VARCHAR(255)");
    }

    @Test
    void replyTicket_autoOpensPaymentReconciliationWhenRefundPaidAndCustomerSaysNoMoney() {
        CustomerOrder refundedOrder = makeOrder(3L, "DH-2303", OrderStatus.REFUNDED, 1_850_000);
        Ticket ticket = new Ticket();
        ReflectionTestUtils.setField(ticket, "id", 777L);
        ticket.setTicketCode("TK-8DBFCEB2");
        ticket.setCustomer(customer);
        ticket.setStatus(TicketStatus.RESOLVED);

        Refund paidRefund = new Refund();
        ReflectionTestUtils.setField(paidRefund, "id", 888L);
        paidRefund.setRefundCode("REF-20261225-5B1BA0");
        paidRefund.setStatus(RefundStatus.PAID);
        paidRefund.setAmount(BigDecimal.valueOf(1_850_000));
        paidRefund.setPaymentRef("PAY_REF_5B1BA0");
        paidRefund.setOrder(refundedOrder);
        paidRefund.setTicket(ticket);

        UserAccount custAcc = new UserAccount();
        ReflectionTestUtils.setField(custAcc, "id", 2L);
        custAcc.setEmail(customer.getEmail());
        custAcc.setRole(AccountRole.CUSTOMER);
        custAcc.setEnabled(true);
        custAcc.setCustomer(customer);
        AccountPrincipal custPrincipal = new AccountPrincipal(custAcc);

        when(tickets.findById(777L)).thenReturn(Optional.of(ticket));
        when(waitSessions.resumeByTicketAndSteps(eq(777L), anyList(), anyMap())).thenReturn(false);
        when(refunds.findFirstByTicketIdOrderByIdDesc(777L)).thenReturn(Optional.of(paidRefund));
        when(complaints.findFirstByTicketIdAndTypeAndStatusInOrderByIdDesc(eq(777L), eq(com.example.cd2.enums.ComplaintType.PAYMENT), anyList()))
                .thenReturn(Optional.empty());
        when(departments.findFirstByCodeOrderByIdAsc(anyString())).thenReturn(Optional.empty());
        when(staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc()).thenReturn(Optional.empty());
        when(complaints.save(any(com.example.cd2.entity.Complaint.class))).thenAnswer(inv -> {
            com.example.cd2.entity.Complaint cp = inv.getArgument(0);
            ReflectionTestUtils.setField(cp, "id", 901L);
            return cp;
        });

        Map<String, Object> res = portalService.replyTicket(777L, "tôi chưa nhận được tiền", custPrincipal);

        assertEquals("SUCCESS", res.get("status"));
        assertNotNull(res.get("complaintCode"));
        assertTrue(res.get("complaintCode").toString().startsWith("CP-"));
        assertTrue(ticket.isNeedHumanReview());
        assertEquals(TicketStatus.OPEN, ticket.getStatus());

        var msgCaptor = org.mockito.ArgumentCaptor.forClass(com.example.cd2.entity.Message.class);
        verify(messages, times(2)).save(msgCaptor.capture());
        String aiReply = msgCaptor.getAllValues().get(1).getContentOriginal();
        assertTrue(aiReply.contains("REF-20261225-5B1BA0"));
        assertTrue(aiReply.contains("PAY_REF_5B1BA0"));
        assertTrue(aiReply.contains(res.get("complaintCode").toString()));
    }

    // ---- Audit Bug #2: Return window enforcement ----
    @Test
    void createRefund_blocksOrderPastReturnWindowDays() {
        CustomerOrder oldOrder = makeOrder(11L, "DH-OLD-01", OrderStatus.DELIVERED, 1_200_000);
        oldOrder.setDeliveredAt(Instant.now().minus(Duration.ofDays(15)));
        when(customers.findById(10L)).thenReturn(Optional.of(customer));
        when(orders.findByOrderCode("DH-OLD-01")).thenReturn(Optional.of(oldOrder));

        ApiException ex = assertThrows(ApiException.class, () ->
                portalService.createRefund(Map.of("orderCode", "DH-OLD-01", "amount", 1200000), 10L));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().contains("vượt quá thời hạn đổi trả 7 ngày"));
        verify(refunds, never()).save(any());
    }

    @Test
    void createRefund_honorsCustomPolicyReturnWindowAndApprovalThresholds() {
        defaultPolicy.setReturnWindowDays(30);
        defaultPolicy.setRefundAutoMaxAmount(BigDecimal.valueOf(1_000_000));
        defaultPolicy.setRefundTeamLeadMaxAmount(BigDecimal.valueOf(3_000_000));

        CustomerOrder order = makeOrder(12L, "DH-POL-01", OrderStatus.DELIVERED, 4_000_000);
        order.setDeliveredAt(Instant.now().minus(Duration.ofDays(15)));
        when(customers.findById(10L)).thenReturn(Optional.of(customer));
        when(orders.findByOrderCode("DH-POL-01")).thenReturn(Optional.of(order));
        when(refunds.findFirstByOrderIdAndStatusInOrderByIdDesc(eq(12L), anyList())).thenReturn(Optional.empty());
        when(departments.findFirstByCodeOrderByIdAsc(anyString())).thenReturn(Optional.empty());
        when(staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc()).thenReturn(Optional.empty());
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> {
            Ticket t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 510L);
            return t;
        });
        when(refunds.save(any(Refund.class))).thenAnswer(inv -> {
            Refund r = inv.getArgument(0);
            ReflectionTestUtils.setField(r, "id", 610L);
            return r;
        });

        String signedUrl = "/api/uploads/abc123.png?exp=1899999999&sig=" + "a".repeat(64);
        var dto = portalService.createRefund(
                Map.of("orderCode", "DH-POL-01", "amount", 3500000, "evidenceUrl", signedUrl), 10L);

        assertEquals("MANAGER", dto.approvalLevel());
        assertEquals(signedUrl, dto.evidenceUrl());
    }

    // ---- Audit Bug #4: Duplicate active warranty claim per serial ----
    @Test
    void createWarrantyClaim_blocksDuplicateOpenCaseOnSameSerial() {
        CustomerOrder deliveredOrder = makeOrder(13L, "DH-WAR-01", OrderStatus.DELIVERED, 2_000_000);
        OrderItem item = new OrderItem();
        item.setOrder(deliveredOrder);
        item.setProductName("Tai nghe Lotus ANC Pro");
        Warranty war = new Warranty();
        ReflectionTestUtils.setField(war, "id", 55L);
        war.setSerialNumber("SN-DUP-001");
        war.setCustomer(customer);
        war.setOrderItem(item);
        war.setStatus(WarrantyStatus.ACTIVE);
        war.setEndDate(java.time.LocalDate.now().plusMonths(6));

        WarrantyCase activeCase = new WarrantyCase();
        activeCase.setCaseCode("WR-OPEN99");
        activeCase.setStatus(WarrantyCaseStatus.REPAIRING);

        when(warranties.findBySerialNumber("SN-DUP-001")).thenReturn(Optional.of(war));
        when(refunds.findFirstByOrderIdAndStatusInOrderByIdDesc(eq(13L), anyList())).thenReturn(Optional.empty());
        when(warrantyCases.findFirstByWarrantyIdAndStatusInOrderByIdDesc(eq(55L), anyCollection()))
                .thenReturn(Optional.of(activeCase));

        ApiException ex = assertThrows(ApiException.class, () ->
                portalService.createWarrantyClaim(Map.of("serialNumber", "SN-DUP-001"), 10L, customerPrincipal()));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().contains("WR-OPEN99"));
        verify(warrantyCases, never()).save(any());
    }

    // ---- Admin Policy & SLA Rule Lookup for Complaints ----
    @Test
    void createComplaint_usesConfiguredSlaRuleFromDatabase() {
        SlaRule customSla = new SlaRule();
        customSla.setPriority(Priority.P1);
        customSla.setCategory("COMPLAINT");
        customSla.setFirstResponseMinutes(15);
        customSla.setResolutionMinutes(180); // 3 hours

        when(customers.findById(10L)).thenReturn(Optional.of(customer));
        when(slaRules.findByPriorityAndCategory(Priority.P1, "COMPLAINT")).thenReturn(Optional.of(customSla));
        when(departments.findFirstByCodeOrderByIdAsc(anyString())).thenReturn(Optional.empty());
        when(staffRepo.findFirstByActiveTrueOrderByCurrentLoadAsc()).thenReturn(Optional.empty());
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> {
            Ticket t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 900L);
            return t;
        });
        when(complaints.save(any(Complaint.class))).thenAnswer(inv -> {
            Complaint cp = inv.getArgument(0);
            ReflectionTestUtils.setField(cp, "id", 901L);
            return cp;
        });

        Instant before = Instant.now();
        var dto = portalService.createComplaint(
                Map.of("type", "PAYMENT", "severity", "CRITICAL", "description", "Trừ tiền 2 lần"), 10L);

        assertNotNull(dto.dueAt());
        long minutesDiff = Duration.between(before, dto.dueAt()).toMinutes();
        assertTrue(minutesDiff >= 178 && minutesDiff <= 182, "Expected ~180 minutes from SlaRule, got " + minutesDiff);
    }

    // ---- Customer Self-Cancel (Refund / Warranty / Complaint) ----
    @Test
    void customerSelfCancel_refundWarrantyAndComplaint() {
        AccountPrincipal cust = customerPrincipal();

        // 1. Cancel Refund
        CustomerOrder ord = makeOrder(20L, "DH-CAN-01", OrderStatus.DELIVERED, 900_000);
        Ticket rt = new Ticket();
        ReflectionTestUtils.setField(rt, "id", 201L);
        rt.setCustomer(customer);
        rt.setStatus(TicketStatus.OPEN);
        Refund r = new Refund();
        ReflectionTestUtils.setField(r, "id", 202L);
        r.setRefundCode("REF-CAN-01");
        r.setOrder(ord);
        r.setTicket(rt);
        r.setStatus(RefundStatus.PENDING_APPROVAL);
        when(refunds.findByRefundCode("REF-CAN-01")).thenReturn(Optional.of(r));
        when(refunds.save(any(Refund.class))).thenAnswer(inv -> inv.getArgument(0));
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> rRes = portalService.cancelMyRefund("REF-CAN-01", Map.of("reason", "Đổi ý"), cust);
        assertEquals("CANCELLED", rRes.get("status"));
        assertEquals(RefundStatus.CANCELLED, r.getStatus());
        assertEquals(TicketStatus.CLOSED, rt.getStatus());

        // 2. Cancel Warranty Claim
        Warranty w = new Warranty();
        w.setCustomer(customer);
        WarrantyCase wc = new WarrantyCase();
        ReflectionTestUtils.setField(wc, "id", 203L);
        wc.setCaseCode("WR-CAN-01");
        wc.setWarranty(w);
        wc.setStatus(WarrantyCaseStatus.CREATED);
        when(warrantyCases.findByCaseCode("WR-CAN-01")).thenReturn(Optional.of(wc));
        when(warrantyCases.save(any(WarrantyCase.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> wRes = portalService.cancelMyWarrantyClaim("WR-CAN-01", Map.of(), cust);
        assertEquals("CANCELLED", wRes.get("status"));
        assertEquals(WarrantyCaseStatus.CANCELLED, wc.getStatus());

        // 3. Cancel Complaint
        Ticket ct = new Ticket();
        ReflectionTestUtils.setField(ct, "id", 204L);
        ct.setCustomer(customer);
        ct.setStatus(TicketStatus.OPEN);
        Complaint cp = new Complaint();
        ReflectionTestUtils.setField(cp, "id", 205L);
        cp.setComplaintCode("CP-CAN-01");
        cp.setTicket(ct);
        cp.setStatus(ComplaintStatus.OPEN);
        when(complaints.findByComplaintCode("CP-CAN-01")).thenReturn(Optional.of(cp));
        when(complaints.save(any(Complaint.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> cRes = portalService.cancelMyComplaint("CP-CAN-01", Map.of(), cust);
        assertEquals("CANCELLED", cRes.get("status"));
        assertEquals(ComplaintStatus.CANCELLED, cp.getStatus());
        assertEquals(TicketStatus.CLOSED, ct.getStatus());
    }

    // ---- 4-Step RMA Return Flow ----
    @Test
    void rmaFourStepFlow_approveReturn_shipReturn_warehouseInspect_approvePayout() {
        AccountPrincipal admin = staffPrincipal(AccountRole.ADMIN, "SUPPORT", 1L);
        AccountPrincipal warehouse = staffPrincipal(AccountRole.AGENT, "WAREHOUSE", 8L);
        AccountPrincipal cust = customerPrincipal();

        CustomerOrder ord = makeOrder(30L, "DH-RMA-01", OrderStatus.DELIVERED, 2_500_000);
        Ticket t = new Ticket();
        ReflectionTestUtils.setField(t, "id", 301L);
        t.setCustomer(customer);
        t.setStatus(TicketStatus.OPEN);

        Refund r = new Refund();
        ReflectionTestUtils.setField(r, "id", 302L);
        r.setRefundCode("REF-RMA-01");
        r.setOrder(ord);
        r.setTicket(t);
        r.setAmount(BigDecimal.valueOf(2_500_000));
        r.setStatus(RefundStatus.PENDING_APPROVAL);

        when(refunds.findById(302L)).thenReturn(Optional.of(r));
        when(refunds.findByRefundCode("REF-RMA-01")).thenReturn(Optional.of(r));
        when(refunds.save(any(Refund.class))).thenAnswer(inv -> inv.getArgument(0));
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orders.save(any(CustomerOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(warranties.findByOrderItemOrderId(30L)).thenReturn(List.of());

        // Step 1: Staff approves physical return
        Map<String, Object> s1 = portalService.approveReturn(302L, Map.of("returnAddress", "Kho Đà Nẵng"), admin);
        assertEquals("RETURN_APPROVED", s1.get("status"));
        assertTrue(r.isReturnRequired());

        // Step 2: Customer enters return tracking
        Map<String, Object> s2 = portalService.submitReturnShipment(
                "REF-RMA-01", Map.of("returnCarrier", "GHN", "returnTrackingCode", "GHN-RMA-999"), cust);
        assertEquals("ITEM_SHIPPED", s2.get("status"));
        assertEquals("GHN-RMA-999", r.getReturnTrackingCode());

        // Step 3: Warehouse inspects & passes
        Map<String, Object> s3 = portalService.warehouseInspectReturn(
                302L, Map.of("passed", true, "inspectionNote", "Đủ phụ kiện, đúng lỗi"), warehouse);
        assertEquals("ITEM_RECEIVED", s3.get("status"));
        assertEquals("PASSED", r.getInspectionStatus());

        // Step 4: Admin approves payout from ITEM_RECEIVED
        Map<String, Object> s4 = portalService.approveRefund(302L, Map.of(), admin);
        assertEquals("APPROVED", s4.get("status"));
        assertEquals(OrderStatus.REFUNDED, ord.getStatus());
    }

    @Test
    void rmaWarehouseInspect_failedRejectsRefund() {
        AccountPrincipal warehouse = staffPrincipal(AccountRole.AGENT, "WAREHOUSE", 8L);
        CustomerOrder ord = makeOrder(31L, "DH-RMA-02", OrderStatus.DELIVERED, 1_500_000);
        Ticket t = new Ticket();
        ReflectionTestUtils.setField(t, "id", 311L);
        t.setCustomer(customer);
        t.setStatus(TicketStatus.OPEN);

        Refund r = new Refund();
        ReflectionTestUtils.setField(r, "id", 312L);
        r.setRefundCode("REF-RMA-02");
        r.setOrder(ord);
        r.setTicket(t);
        r.setReturnRequired(true);
        r.setStatus(RefundStatus.ITEM_SHIPPED);

        when(refunds.findById(312L)).thenReturn(Optional.of(r));
        when(refunds.save(any(Refund.class))).thenAnswer(inv -> inv.getArgument(0));
        when(tickets.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> res = portalService.warehouseInspectReturn(
                312L, Map.of("passed", false, "inspectionNote", "Thiếu củ sạc và hộp bị xé rách"), warehouse);

        assertEquals("REJECTED", res.get("status"));
        assertEquals("FAILED", r.getInspectionStatus());
        assertEquals(RefundStatus.REJECTED, r.getStatus());
        assertEquals(OrderStatus.DELIVERED, ord.getStatus());
    }
}
