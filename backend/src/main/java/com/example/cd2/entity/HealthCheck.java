package com.example.cd2.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Lưu lịch sử kiểm tra sức khỏe các thành phần hệ thống (L00_Error_Handler_Health),
 * phục vụ cảnh báo thay đổi trạng thái và vẽ biểu đồ uptime ở L12.
 */
@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "health_checks", indexes = {
        @Index(name = "idx_health_component_checked", columnList = "component,checked_at")
})
public class HealthCheck {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String component; // BACKEND, MYSQL, QDRANT, LLM, TELEGRAM

    @Column(nullable = false, length = 20)
    private String status;    // OK, DEGRADED, DOWN

    @Column(name = "latency_ms")
    private Integer latencyMs;

    @Column(name = "checked_at", nullable = false)
    private Instant checkedAt = Instant.now();

    @Column(columnDefinition = "text")
    private String message;
}
