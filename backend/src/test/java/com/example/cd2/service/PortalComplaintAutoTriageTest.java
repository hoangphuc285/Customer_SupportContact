package com.example.cd2.service;

import com.example.cd2.dto.ComplaintDto;
import com.example.cd2.entity.*;
import com.example.cd2.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PortalComplaintAutoTriageTest {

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

    @BeforeEach
    void setUp() {
        lenient().when(policyService.getPolicyReadOnly()).thenReturn(new SystemPolicy());
        lenient().when(slaRules.findByPriorityAndCategory(any(), any())).thenReturn(Optional.empty());
        portalService = new PortalService(
                orders, orderItems, tickets, messages, warranties, warrantyCases,
                refunds, complaints, customers, departments, n8nService, kbDocuments,
                qaService, knowledgeGaps, qaScores, reportingService, auditLogs,
                staffRepo, waitSessions, aiNotes, policyService, slaRules
        );

        customer = new Customer();
        ReflectionTestUtils.setField(customer, "id", 1L);
        customer.setFullName("Khach Hang");
        lenient().when(customers.findById(1L)).thenReturn(Optional.of(customer));
        lenient().when(tickets.save(any(Ticket.class))).thenAnswer(inv -> {
            Ticket t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 10L);
            return t;
        });
        lenient().when(complaints.save(any(Complaint.class))).thenAnswer(inv -> {
            Complaint c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 20L);
            return c;
        });
    }

    @Test
    void legalComplaintAutoRoutesToLegalDepartmentWithCriticalSeverity() {
        Department legal = dept(5L, "LEGAL", "Ban Pháp chế & Khiếu nại");
        when(departments.findFirstByCodeOrderByIdAsc("LEGAL")).thenReturn(Optional.of(legal));

        ComplaintDto dto = portalService.createComplaint(Map.of(
                "type", "LEGAL",
                "description", "Vi phạm cam kết bảo hành và tranh chấp hợp đồng dịch vụ"
        ), 1L);

        assertEquals("CRITICAL", dto.severity());
        assertEquals("Ban Pháp chế & Khiếu nại", dto.departmentName());
    }

    @Test
    void paymentComplaintAutoRoutesToAccountingWithMajorSeverity() {
        Department accounting = dept(3L, "ACCOUNTING", "Phòng Kế toán & Thanh toán");
        when(departments.findFirstByCodeOrderByIdAsc("ACCOUNTING")).thenReturn(Optional.of(accounting));

        ComplaintDto dto = portalService.createComplaint(Map.of(
                "type", "PAYMENT",
                "description", "Hoàn tiền đã duyệt nhưng 3 ngày rồi tiền chưa về tài khoản"
        ), 1L);

        assertEquals("MAJOR", dto.severity());
        assertEquals("Phòng Kế toán & Thanh toán", dto.departmentName());
    }

    @Test
    void mildStaffSuggestionAutoRoutesToSupportWithMinorSeverity() {
        Department support = dept(1L, "SUPPORT", "Phòng Chăm sóc khách hàng");
        when(departments.findFirstByCodeOrderByIdAsc("SUPPORT")).thenReturn(Optional.of(support));

        ComplaintDto dto = portalService.createComplaint(Map.of(
                "type", "STAFF",
                "description", "Góp ý khâu đóng gói hộp sản phẩm nên có thêm lớp chống sốc"
        ), 1L);

        assertEquals("MINOR", dto.severity());
        assertEquals("Phòng Chăm sóc khách hàng", dto.departmentName());
    }

    private Department dept(Long id, String code, String name) {
        Department d = new Department();
        ReflectionTestUtils.setField(d, "id", id);
        d.setCode(code);
        d.setName(name);
        return d;
    }
}
