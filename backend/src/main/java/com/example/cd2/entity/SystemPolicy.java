package com.example.cd2.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "system_policies")
public class SystemPolicy extends BaseEntity {

    @Column(name = "policy_key", nullable = false, unique = true, length = 50)
    private String policyKey = "DEFAULT";

    @Column(name = "return_window_days", nullable = false)
    private int returnWindowDays = 7;

    @Column(name = "refund_auto_max_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal refundAutoMaxAmount = BigDecimal.valueOf(500_000);

    @Column(name = "refund_team_lead_max_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal refundTeamLeadMaxAmount = BigDecimal.valueOf(5_000_000);

    @Column(name = "rma_enabled", nullable = false)
    private boolean rmaEnabled = true;

    @Column(name = "complaint_critical_hours", nullable = false)
    private int complaintCriticalHours = 2;

    @Column(name = "complaint_major_hours", nullable = false)
    private int complaintMajorHours = 12;

    @Column(name = "complaint_minor_hours", nullable = false)
    private int complaintMinorHours = 24;
}
