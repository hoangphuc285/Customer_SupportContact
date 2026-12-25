package com.example.cd2.controller;

import com.example.cd2.entity.Customer;
import com.example.cd2.entity.Message;
import com.example.cd2.entity.Ticket;
import com.example.cd2.entity.UserAccount;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.TicketStatus;
import com.example.cd2.repository.CustomerOrderRepository;
import com.example.cd2.repository.CustomerRepository;
import com.example.cd2.repository.MessageRepository;
import com.example.cd2.repository.TicketRepository;
import com.example.cd2.repository.WarrantyRepository;
import com.example.cd2.security.AccountPrincipal;
import com.example.cd2.service.EscalationService;
import com.example.cd2.service.N8nClientService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ChatControllerLazyTicketTest {

    @Mock TicketRepository ticketRepo;
    @Mock MessageRepository messageRepo;
    @Mock CustomerRepository customerRepo;
    @Mock CustomerOrderRepository orderRepo;
    @Mock WarrantyRepository warrantyRepo;
    @Mock N8nClientService n8nService;
    @Mock EscalationService escalationService;

    private ChatController chatController;
    private Customer customer;
    private AccountPrincipal customerPrincipal;

    @BeforeEach
    void setUp() {
        chatController = new ChatController(
                ticketRepo, messageRepo, customerRepo, orderRepo, warrantyRepo,
                n8nService, escalationService, "test-chat-secret-key-1234567890"
        );
        customer = new Customer();
        ReflectionTestUtils.setField(customer, "id", 10L);
        customer.setFullName("Phạm Thu Hương");
        customer.setEmail("huong.pham@lotuscare.vn");

        UserAccount acc = new UserAccount();
        ReflectionTestUtils.setField(acc, "id", 10L);
        acc.setEmail(customer.getEmail());
        acc.setRole(AccountRole.CUSTOMER);
        acc.setEnabled(true);
        acc.setCustomer(customer);
        customerPrincipal = new AccountPrincipal(acc);
    }

    @Test
    void startSession_doesNotCreateEmptyTicketInDatabase() {
        when(ticketRepo.findByTicketCode("CHAT-999001")).thenReturn(Optional.empty());

        ResponseEntity<Map<String, Object>> resp = chatController.startSession(
                customerPrincipal, null, Map.of("conversationId", "CHAT-999001"));

        assertEquals(200, resp.getStatusCode().value());
        assertEquals("DRAFT", resp.getBody().get("status"));
        assertNull(resp.getBody().get("ticketId"));
        assertNotNull(resp.getBody().get("chatToken"));
        verify(ticketRepo, never()).save(any());
    }

    @Test
    void sendMessage_createsTicketLazilyWithSmartSubjectFromFirstMessage() {
        when(ticketRepo.findByTicketCode("CHAT-999002")).thenReturn(Optional.empty());
        when(customerRepo.findById(10L)).thenReturn(Optional.of(customer));
        when(ticketRepo.save(any(Ticket.class))).thenAnswer(inv -> {
            Ticket t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 123L);
            return t;
        });
        when(messageRepo.save(any(Message.class))).thenAnswer(inv -> {
            Message m = inv.getArgument(0);
            ReflectionTestUtils.setField(m, "id", 456L);
            return m;
        });

        ResponseEntity<Map<String, Object>> resp = chatController.sendMessage(
                customerPrincipal, null,
                Map.of("conversationId", "CHAT-999002", "message", "Đơn đồng hồ thông minh của tôi giao vào ngày nào?"));

        assertEquals(200, resp.getStatusCode().value());
        assertEquals(123L, resp.getBody().get("ticketId"));

        ArgumentCaptor<Ticket> captor = ArgumentCaptor.forClass(Ticket.class);
        verify(ticketRepo, times(1)).save(captor.capture());
        assertEquals("Đơn đồng hồ thông minh của tôi giao vào ngày nào?", captor.getValue().getSubject());
        verify(n8nService, times(1)).triggerIntakeOmnichannel(anyMap());
    }

    @Test
    void escalate_createsAndEscalatesDraftSessionWithout404() {
        when(ticketRepo.findByTicketCode("CHAT-999003")).thenReturn(Optional.empty());
        when(customerRepo.findById(10L)).thenReturn(Optional.of(customer));
        when(ticketRepo.save(any(Ticket.class))).thenAnswer(inv -> {
            Ticket t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 789L);
            return t;
        });

        ResponseEntity<Map<String, Object>> resp = chatController.escalate(
                customerPrincipal, null,
                Map.of("conversationId", "CHAT-999003", "reason", "Khách hàng cần gặp chuyên viên ngay"));

        assertEquals(200, resp.getStatusCode().value());
        assertEquals("ESCALATED", resp.getBody().get("status"));

        ArgumentCaptor<Ticket> captor = ArgumentCaptor.forClass(Ticket.class);
        verify(ticketRepo, times(1)).save(captor.capture());
        assertEquals(TicketStatus.ESCALATED, captor.getValue().getStatus());
        assertTrue(captor.getValue().isNeedHumanReview());
        assertTrue(captor.getValue().isAiLocked());
        verify(escalationService, times(1)).evaluateAndProcessEscalation(eq(789L), anyString());
    }
}
