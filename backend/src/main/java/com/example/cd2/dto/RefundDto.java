package com.example.cd2.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record RefundDto(
        Long id,
        String refundCode,
        String orderCode,
        BigDecimal amount,
        String reason,
        String status,
        String approvalLevel,
        String evidenceUrl,
        String ticketCode,
        Long ticketId,
        Instant createdAt,
        Long staffId,
        String staffName,
        String staffEmail,
        String paymentRef,
        Instant approvedAt,
        Instant paidAt,
        boolean returnRequired,
        String returnTrackingCode,
        String returnCarrier,
        Instant returnShippedAt,
        Instant returnReceivedAt,
        String inspectionStatus,
        String inspectionNote,
        String inspectedBy) {

    public RefundDto(
            Long id,
            String refundCode,
            String orderCode,
            BigDecimal amount,
            String reason,
            String status,
            String approvalLevel,
            String evidenceUrl,
            String ticketCode,
            Long ticketId,
            Instant createdAt,
            Long staffId,
            String staffName,
            String staffEmail,
            String paymentRef,
            Instant approvedAt,
            Instant paidAt) {
        this(id, refundCode, orderCode, amount, reason, status, approvalLevel, evidenceUrl, ticketCode, ticketId,
                createdAt, staffId, staffName, staffEmail, paymentRef, approvedAt, paidAt,
                false, null, null, null, null, null, null, null);
    }

    public RefundDto(
            Long id,
            String refundCode,
            String orderCode,
            BigDecimal amount,
            String reason,
            String status,
            String approvalLevel,
            String evidenceUrl,
            String ticketCode,
            Long ticketId,
            Instant createdAt,
            Long staffId,
            String staffName,
            String staffEmail) {
        this(id, refundCode, orderCode, amount, reason, status, approvalLevel, evidenceUrl, ticketCode, ticketId,
                createdAt, staffId, staffName, staffEmail, null, null, null,
                false, null, null, null, null, null, null, null);
    }

    public RefundDto(
            Long id,
            String refundCode,
            String orderCode,
            BigDecimal amount,
            String reason,
            String status,
            String approvalLevel,
            String evidenceUrl,
            String ticketCode,
            Long ticketId,
            Instant createdAt) {
        this(id, refundCode, orderCode, amount, reason, status, approvalLevel, evidenceUrl, ticketCode, ticketId,
                createdAt, null, "Đang tự động gán", "", null, null, null,
                false, null, null, null, null, null, null, null);
    }
}
