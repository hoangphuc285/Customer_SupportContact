package com.example.cd2.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.Map;

/**
 * Tin hieu gian lan / lam dung chinh sach do L20_Fraud_Abuse_Detection ghi nhan.
 */
@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "fraud_signals", indexes = {
        @Index(name = "idx_fraud_customer", columnList = "customer_id"),
        @Index(name = "idx_fraud_refund", columnList = "refund_id"),
        @Index(name = "idx_fraud_warranty", columnList = "warranty_case_id")
})
public class FraudSignal extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "refund_id")
    private Refund refund;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warranty_case_id")
    private WarrantyCase warrantyCase;

    @Column(name = "rule_code", nullable = false, length = 50)
    private String ruleCode;

    @ColumnDefault("0")
    @Column(nullable = false)
    private int score = 0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "json")
    private Map<String, Object> detail;

    @ColumnDefault("'OPEN'")
    @Column(nullable = false, length = 30)
    private String status = "OPEN";
}
