package com.example.cd2.service;

import com.example.cd2.entity.Customer;
import com.example.cd2.entity.CustomerOrder;
import com.example.cd2.entity.OrderItem;
import com.example.cd2.entity.Refund;
import com.example.cd2.entity.Staff;
import com.example.cd2.entity.Ticket;
import com.example.cd2.entity.UserAccount;
import com.example.cd2.entity.Warranty;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.OrderStatus;
import com.example.cd2.enums.RefundStatus;
import com.example.cd2.enums.TicketStatus;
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

    private PortalService portalService;
    private Customer customer;

    @BeforeEach
    void setUp() {
        portalService = new PortalService(
                orders, orderItems, tickets, messages, warranties, warrantyCases,
                refunds, complaints, customers, departments, n8nService, kbDocuments,
                qaService, knowledgeGaps, qaScores, reportingService, auditLogs,
                staffRepo, waitSessions, aiNotes
        );
        customer = new Customer();
        ReflectionTestUtils.setField(customer, "id", 10L);
        customer.setFullName("Phạm Thu Hương");
        customer.setEmail("huong.pham@lotuscare.vn");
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
}
