package com.example.cd2.controller;

import com.example.cd2.dto.IntakeRequest;
import com.example.cd2.dto.IntakeResponse;
import com.example.cd2.entity.Customer;
import com.example.cd2.entity.Message;
import com.example.cd2.entity.Ticket;
import com.example.cd2.enums.Channel;
import com.example.cd2.enums.DeliveryStatus;
import com.example.cd2.enums.SenderType;
import com.example.cd2.repository.*;
import com.example.cd2.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class N8nIntakeTelegramWaitTest {

    @Mock IntakeService intakeService;
    @Mock TicketRepository ticketRepository;
    @Mock MessageRepository messageRepository;
    @Mock StaffRepository staffRepository;
    @Mock AuditLogRepository auditLogRepository;
    @Mock N8nClientService n8nClientService;
    @Mock SlaService slaService;
    @Mock OrderStatusService orderStatusService;
    @Mock N8nWaitSessionService waitSessions;

    private N8nIntakeController controller;
    private OutboundDispatcherService outboundDispatcherService;

    @BeforeEach
    void setUp() {
        outboundDispatcherService = new OutboundDispatcherService(
                messageRepository, ticketRepository, staffRepository, auditLogRepository, n8nClientService
        );
        controller = new N8nIntakeController(
                intakeService, ticketRepository, messageRepository,
                slaService, orderStatusService, outboundDispatcherService, waitSessions
        );
    }

    @Test
    void telegramReplyWithOrderCodeResumesRefundWaitSession() {
        when(intakeService.intake(any(IntakeRequest.class))).thenReturn(
                new IntakeResponse(42L, "TK-TG-01", "OPEN", 9L, 101L, false, false, false));
        when(waitSessions.resumeByTicketAndSteps(eq(42L), anyList(), anyMap())).thenReturn(true);

        ResponseEntity<IntakeResponse> res = controller.intakeFlexible(Map.of(
                "channel", "TELEGRAM",
                "senderId", "9274620117",
                "name", "Khach Telegram",
                "message", "Mã đơn hàng của tôi là dh-1005 ạ",
                "externalMessageId", "msg-777"
        ));

        assertEquals(HttpStatus.OK, res.getStatusCode());
        assertNotNull(res.getBody());
        assertTrue(res.getBody().waitResumed());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(waitSessions).resumeByTicketAndSteps(
                eq(42L),
                eq(List.of("REFUND_ORDER_CODE", "WARRANTY_SERIAL", "REFUND_EVIDENCE")),
                payloadCaptor.capture()
        );
        assertEquals("DH-1005", payloadCaptor.getValue().get("order_code"));
        assertEquals(42L, payloadCaptor.getValue().get("ticket_id"));
    }

    @Test
    void telegramPhotoAttachmentResumesRefundEvidenceWaitSession() {
        when(intakeService.intake(any(IntakeRequest.class))).thenReturn(
                new IntakeResponse(55L, "TK-TG-02", "OPEN", 12L, 202L, false, false, false));
        when(waitSessions.resumeByTicketAndSteps(eq(55L), anyList(), anyMap())).thenReturn(true);

        ResponseEntity<IntakeResponse> res = controller.intakeFlexible(Map.of(
                "channel", "TELEGRAM",
                "senderId", "9274620117",
                "message", "[Khách hàng gửi tệp đính kèm]",
                "attachments", List.of(Map.of(
                        "url", "https://drive.google.com/file/d/abc123/view",
                        "fileName", "telegram_photo.jpg",
                        "mimeType", "image/jpeg"
                ))
        ));

        assertEquals(HttpStatus.OK, res.getStatusCode());
        assertNotNull(res.getBody());
        assertTrue(res.getBody().waitResumed());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(waitSessions).resumeByTicketAndSteps(eq(55L), anyList(), payloadCaptor.capture());
        assertEquals("https://drive.google.com/file/d/abc123/view", payloadCaptor.getValue().get("evidence_url"));
        assertEquals("https://drive.google.com/file/d/abc123/view", payloadCaptor.getValue().get("attachment_url"));
    }

    @Test
    void telegramReplyWithSerialNumberResumesWarrantyWaitSession() {
        when(intakeService.intake(any(IntakeRequest.class))).thenReturn(
                new IntakeResponse(66L, "TK-TG-03", "OPEN", 15L, 303L, false, false, false));
        when(waitSessions.resumeByTicketAndSteps(eq(66L), anyList(), anyMap())).thenReturn(true);

        ResponseEntity<IntakeResponse> res = controller.intakeFlexible(Map.of(
                "channel", "TELEGRAM",
                "senderId", "9274620117",
                "message", "Số serial máy là sn-2026-xyz9"
        ));

        assertEquals(HttpStatus.OK, res.getStatusCode());
        assertTrue(res.getBody().waitResumed());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(waitSessions).resumeByTicketAndSteps(eq(66L), anyList(), payloadCaptor.capture());
        assertEquals("SN-2026-XYZ9", payloadCaptor.getValue().get("serial_number"));
    }

    @Test
    void duplicateTelegramWebhookDoesNotResumeWaitSession() {
        when(intakeService.intake(any(IntakeRequest.class))).thenReturn(
                new IntakeResponse(42L, "TK-TG-01", "OPEN", 9L, 101L, false, false, true));

        ResponseEntity<IntakeResponse> res = controller.intakeFlexible(Map.of(
                "channel", "TELEGRAM",
                "senderId", "9274620117",
                "message", "DH-1005",
                "externalMessageId", "msg-777"
        ));

        assertEquals(HttpStatus.OK, res.getStatusCode());
        assertTrue(res.getBody().duplicate());
        assertFalse(res.getBody().waitResumed());
        verifyNoInteractions(waitSessions);
    }

    @Test
    void pendingMessagesIncludeBothIdAndMessageIdAndCustomerTelegramId() {
        Customer c = new Customer();
        ReflectionTestUtils.setField(c, "id", 7L);
        c.setFullName("Nguyen Telegram");
        c.setTelegramId("9274620117");

        Ticket t = new Ticket();
        ReflectionTestUtils.setField(t, "id", 88L);
        t.setTicketCode("TK-TG-88");
        t.setChannel(Channel.TELEGRAM);
        t.setCustomer(c);

        Message m = new Message();
        ReflectionTestUtils.setField(m, "id", 505L);
        m.setTicket(t);
        m.setChannel(Channel.TELEGRAM);
        m.setSenderType(SenderType.STAFF);
        m.setContentOriginal("Chào anh, nhân viên đang kiểm tra đơn giúp anh.");
        m.setDeliveryStatus(DeliveryStatus.PENDING);

        when(messageRepository.findPendingDelivery(anyList(), eq(3))).thenReturn(List.of(m));

        List<Map<String, Object>> pending = outboundDispatcherService.getPendingMessages();

        assertEquals(1, pending.size());
        assertEquals(505L, pending.get(0).get("id"));
        assertEquals(505L, pending.get(0).get("messageId"));
        assertEquals("TELEGRAM", pending.get(0).get("channel"));
        assertEquals("9274620117", pending.get(0).get("customerTelegramId"));
    }
}
