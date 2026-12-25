package com.example.cd2.entity;

import com.example.cd2.enums.*;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "refunds", indexes = {
        @Index(name = "idx_refund_status", columnList = "status")
})
public class Refund extends BaseEntity {

    @Column(name = "refund_code", nullable = false, unique = true, length = 30)
    private String refundCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_id")
    private Ticket ticket;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private CustomerOrder order;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(columnDefinition = "text")
    private String reason;

    @Column(name = "evidence_url", length = 1000)
    private String evidenceUrl;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30, columnDefinition = "varchar(30)")
    private RefundStatus status = RefundStatus.PENDING_INFO;

    @Enumerated(EnumType.STRING)
    @Column(name = "approval_level", length = 15)
    private ApprovalLevel approvalLevel;  // AUTO <=500k, TEAM_LEAD <=5tr, MANAGER >5tr

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "staff_id")
    private Staff staff;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by_id")
    private Staff approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "fraud_flag", nullable = false)
    private boolean fraudFlag = false;

    @Column(name = "fraud_check_at")
    private Instant fraudCheckAt;         // Moc thoi gian da quet L20

    @Column(name = "payment_ref", length = 100)
    private String paymentRef;

    @Column(name = "paid_at")
    private Instant paidAt;

    // ---- Quy trinh Tra hang (RMA 4 buoc) ----
    @Column(name = "return_required")
    private Boolean returnRequired = false;

    public boolean isReturnRequired() {
        return Boolean.TRUE.equals(returnRequired);
    }

    public void setReturnRequired(boolean returnRequired) {
        this.returnRequired = returnRequired;
    }

    @Column(name = "return_tracking_code", length = 100)
    private String returnTrackingCode;

    @Column(name = "return_carrier", length = 60)
    private String returnCarrier;

    @Column(name = "return_shipped_at")
    private Instant returnShippedAt;

    @Column(name = "return_received_at")
    private Instant returnReceivedAt;

    @Column(name = "inspection_status", length = 30)
    private String inspectionStatus;       // PASSED / FAILED

    @Column(name = "inspection_note", columnDefinition = "text")
    private String inspectionNote;

    @Column(name = "inspected_by", length = 120)
    private String inspectedBy;

    @PrePersist
    void generateCode() {
        if (refundCode == null) {
            refundCode = "RF-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        }
    }
}
