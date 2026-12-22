package com.example.cd2.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * Luu $execution.resumeUrl cua cac node Wait trong n8n (L08, L09, L10)
 * de backend danh thuc dung execution theo ticket_id / entity_code, khong can docker exec.
 */
@Entity
@Table(name = "n8n_wait_sessions", indexes = {
        @Index(name = "idx_wait_entity_step", columnList = "entity_code,step,status"),
        @Index(name = "idx_wait_ticket_step", columnList = "ticket_id,step,status")
})
@Getter
@Setter
public class N8nWaitSession extends BaseEntity {

    @Column(name = "ticket_id")
    private Long ticketId;

    @Column(name = "entity_code", length = 64)
    private String entityCode;

    @Column(nullable = false, length = 64)
    private String workflow;

    @Column(nullable = false, length = 64)
    private String step;

    @Column(name = "execution_id", length = 64)
    private String executionId;

    @Column(name = "resume_url", nullable = false, length = 1000)
    private String resumeUrl;

    @Column(nullable = false, length = 20)
    private String status = "WAITING";

    @Column(name = "resumed_at")
    private Instant resumedAt;
}
