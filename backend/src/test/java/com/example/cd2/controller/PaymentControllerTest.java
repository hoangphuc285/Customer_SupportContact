package com.example.cd2.controller;

import com.example.cd2.entity.CustomerOrder;
import com.example.cd2.entity.Refund;
import com.example.cd2.enums.RefundStatus;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.RefundRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentControllerTest {

    @Mock RefundRepository refundRepo;
    private PaymentController controller;

    @BeforeEach
    void setUp() {
        controller = new PaymentController(refundRepo);
    }

    private Refund makeRefund(String code, RefundStatus status) {
        CustomerOrder ord = new CustomerOrder();
        ReflectionTestUtils.setField(ord, "id", 1L);
        Refund r = new Refund();
        ReflectionTestUtils.setField(r, "id", 10L);
        r.setRefundCode(code);
        r.setOrder(ord);
        r.setAmount(BigDecimal.valueOf(500_000));
        r.setStatus(status);
        return r;
    }

    @Test
    void processRefundPayment_blocksPendingApprovalAndRmaStates() {
        for (RefundStatus blocked : new RefundStatus[]{
                RefundStatus.PENDING_INFO,
                RefundStatus.PENDING_APPROVAL,
                RefundStatus.RETURN_APPROVED,
                RefundStatus.ITEM_SHIPPED,
                RefundStatus.ITEM_RECEIVED,
                RefundStatus.REJECTED,
                RefundStatus.CANCELLED
        }) {
            Refund r = makeRefund("REF-" + blocked.name(), blocked);
            when(refundRepo.findByRefundCode(r.getRefundCode())).thenReturn(Optional.of(r));

            ApiException ex = assertThrows(ApiException.class, () ->
                    controller.processRefundPayment(Map.of("refund_code", r.getRefundCode(), "amount", 500000)));
            assertEquals(HttpStatus.CONFLICT, ex.getStatus(), "Status " + blocked + " must not be paid");
        }
        verify(refundRepo, never()).save(any());
    }

    @Test
    void processRefundPayment_paysApprovedRefund() {
        Refund r = makeRefund("REF-AUTO-OK", RefundStatus.APPROVED);
        when(refundRepo.findByRefundCode("REF-AUTO-OK")).thenReturn(Optional.of(r));
        when(refundRepo.save(any(Refund.class))).thenAnswer(inv -> inv.getArgument(0));

        var resp = controller.processRefundPayment(Map.of("refund_code", "REF-AUTO-OK", "amount", 500000));

        assertEquals(HttpStatus.OK, resp.getStatusCode());
        assertEquals("PAID", resp.getBody().get("status"));
        assertEquals(RefundStatus.PAID, r.getStatus());
        assertNotNull(r.getPaymentRef());
        assertNotNull(r.getPaidAt());
    }

    @Test
    void processRefundPayment_isIdempotentWhenAlreadyPaid() {
        Refund r = makeRefund("REF-PAID-01", RefundStatus.PAID);
        r.setPaymentRef("PAY_REF_EXIST");
        r.setPaidAt(Instant.now());
        when(refundRepo.findByRefundCode("REF-PAID-01")).thenReturn(Optional.of(r));

        var resp = controller.processRefundPayment(Map.of("refund_code", "REF-PAID-01", "amount", 500000));

        assertEquals(HttpStatus.OK, resp.getStatusCode());
        assertEquals(true, resp.getBody().get("idempotent"));
        assertEquals("PAY_REF_EXIST", resp.getBody().get("payment_ref"));
        verify(refundRepo, never()).save(any());
    }
}
