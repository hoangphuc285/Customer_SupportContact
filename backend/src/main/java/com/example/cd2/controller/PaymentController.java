package com.example.cd2.controller;

import com.example.cd2.entity.Refund;
import com.example.cd2.enums.RefundStatus;
import com.example.cd2.repository.RefundRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);
    private final RefundRepository refundRepo;

    public PaymentController(RefundRepository refundRepo) {
        this.refundRepo = refundRepo;
    }

    /**
     * Cổng thanh toán giả lập xử lý hoàn tiền (Dùng cho n8n Luồng L09_Refund: HTTP Request - Cổng thanh toán hoàn tiền).
     * Endpoint: POST http://172.17.0.1:8080/api/payments/refund
     */
    @PostMapping("/refund")
    @Transactional
    public ResponseEntity<Map<String, Object>> processRefundPayment(@RequestBody Map<String, Object> payload) {
        log.info("💳 [MOCK PAYMENT GATEWAY] Nhận yêu cầu hoàn tiền từ n8n: {}", payload);

        String refundCode = payload.get("refund_code") != null ? payload.get("refund_code").toString().trim() : null;
        if (refundCode == null || refundCode.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Thiếu refund_code"));
        }
        Object orderIdObj = payload.get("order_id");
        Object amount = payload.get("amount");
        String paymentMethod = payload.get("payment_method") != null ? payload.get("payment_method").toString() : "BANK_TRANSFER";

        Refund refund = refundRepo.findByRefundCode(refundCode)
                .orElseThrow(() -> new com.example.cd2.exception.ApiException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu hoàn tiền: " + refundCode));

        // Idempotent nếu đã chi trả trước đó (KHÔNG xóa bất kỳ bản ghi PENDING_INFO nào)
        if (refund.getStatus() == RefundStatus.PAID && refund.getPaymentRef() != null) {
            Map<String, Object> existing = new LinkedHashMap<>();
            existing.put("success", true);
            existing.put("status", "PAID");
            existing.put("payment_ref", refund.getPaymentRef());
            existing.put("refund_code", refund.getRefundCode());
            existing.put("order_id", refund.getOrder() != null ? refund.getOrder().getId() : orderIdObj);
            existing.put("amount", refund.getAmount());
            existing.put("payment_method", paymentMethod);
            existing.put("idempotent", true);
            existing.put("processed_at", refund.getPaidAt() != null ? refund.getPaidAt().toString() : Instant.now().toString());
            return ResponseEntity.ok(existing);
        }

        // Bắt buộc phiếu phải ở trạng thái APPROVED (đã duyệt thủ công hoặc tự duyệt AUTO trong L09) mới được chi tiền
        if (refund.getStatus() != RefundStatus.APPROVED) {
            throw new com.example.cd2.exception.ApiException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Chỉ yêu cầu hoàn tiền đã được phê duyệt chi trả (APPROVED) mới được thanh toán (hiện tại: " + refund.getStatus() + ")");
        }

        String paymentRef = "PAY_REF_" + (System.currentTimeMillis() % 10000000) + "_" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        refund.setPaymentRef(paymentRef);
        refund.setStatus(RefundStatus.PAID);
        refund.setPaidAt(Instant.now());
        refundRepo.save(refund);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("status", "PAID");
        response.put("payment_ref", paymentRef);
        response.put("refund_code", refundCode);
        response.put("order_id", orderIdObj);
        response.put("amount", amount);
        response.put("payment_method", paymentMethod);
        response.put("message", "Giao dịch hoàn tiền qua cổng thanh toán " + paymentMethod + " đã được xử lý THÀNH CÔNG");
        response.put("processed_at", Instant.now().toString());

        log.info("✅ [MOCK PAYMENT GATEWAY] Hoàn tất giao dịch hoàn tiền ref={}, code={}", paymentRef, refundCode);
        return ResponseEntity.ok(response);
    }
}
