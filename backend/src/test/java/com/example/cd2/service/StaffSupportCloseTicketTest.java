package com.example.cd2.service;

import com.example.cd2.entity.Complaint;
import com.example.cd2.entity.Staff;
import com.example.cd2.entity.Ticket;
import com.example.cd2.entity.UserAccount;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.ComplaintStatus;
import com.example.cd2.enums.TicketStatus;
import com.example.cd2.repository.*;
import com.example.cd2.security.AccountPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StaffSupportCloseTicketTest {

    @Mock TicketRepository tickets;
    @Mock CustomerRepository customers;
    @Mock StaffRepository staffRepo;
    @Mock MessageRepository messages;
    @Mock AuditLogRepository auditLogs;
    @Mock CustomerOrderRepository orders;
    @Mock KbDocumentRepository kbDocuments;
    @Mock WarrantyCaseRepository warrantyCases;
    @Mock ComplaintRepository complaints;
    @Mock N8nClientService n8nService;
    @Mock OutboundDispatcherService outboundDispatcherService;
    @Mock N8nWaitSessionService waitSessions;

    private StaffSupportService service;
    private AccountPrincipal adminPrincipal;

    @BeforeEach
    void setUp() {
        service = new StaffSupportService(
                tickets, customers, staffRepo, messages, auditLogs, orders, kbDocuments,
                warrantyCases, complaints, n8nService, outboundDispatcherService, waitSessions
        );
        Staff staff = new Staff();
        ReflectionTestUtils.setField(staff, "id", 1L);
        UserAccount acc = new UserAccount();
        ReflectionTestUtils.setField(acc, "id", 1L);
        acc.setEmail("admin@lotuscare.vn");
        acc.setRole(AccountRole.ADMIN);
        acc.setEnabled(true);
        acc.setStaff(staff);
        adminPrincipal = new AccountPrincipal(acc);
    }

    @Test
    void closeTicket_closesTicketAndAllLinkedComplaintsAndDecrementsLoad() {
        Staff assignee = new Staff();
        ReflectionTestUtils.setField(assignee, "id", 5L);

        Ticket t = new Ticket();
        ReflectionTestUtils.setField(t, "id", 100L);
        t.setTicketCode("TK-CMP-2BFB2D26");
        t.setStatus(TicketStatus.OPEN);
        t.setNeedHumanReview(true);
        t.setAssignee(assignee);

        Complaint openCp = new Complaint();
        ReflectionTestUtils.setField(openCp, "id", 201L);
        openCp.setComplaintCode("CP-998651");
        openCp.setStatus(ComplaintStatus.OPEN);

        when(tickets.findById(100L)).thenReturn(Optional.of(t));
        when(complaints.findByTicketId(100L)).thenReturn(List.of(openCp));
        when(staffRepo.findById(1L)).thenReturn(Optional.of(assignee));

        Map<String, Object> res = service.closeTicket(100L, Map.of(), adminPrincipal);

        assertEquals(true, res.get("success"));
        assertEquals("CLOSED", res.get("status"));
        assertEquals(1, res.get("closedComplaints"));
        assertEquals(TicketStatus.CLOSED, t.getStatus());
        assertFalse(t.isNeedHumanReview());
        assertNotNull(t.getClosedAt());
        assertEquals(ComplaintStatus.CLOSED, openCp.getStatus());
        verify(staffRepo, times(1)).decrementLoad(5L);
        verify(messages, times(1)).save(any());
        verify(auditLogs, times(1)).save(any());
    }
}
