package com.example.cd2.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.List;

/**
 * Luu ket qua tom tat hoi thoai, goi y huong xu ly va 2 ban nhap tra loi cho L19.
 */
@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "ticket_ai_notes", indexes = {
        @Index(name = "idx_ai_notes_ticket_id", columnList = "ticket_id")
})
public class TicketAiNote extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ticket_id", nullable = false)
    private Ticket ticket;

    @Column(nullable = false, columnDefinition = "text")
    private String summary;

    @Column(name = "sentiment_trend", length = 100)
    private String sentimentTrend;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "next_actions", columnDefinition = "json")
    private List<Object> nextActions;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "json")
    private List<Object> drafts;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "json")
    private List<Object> risks;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "policy_refs", columnDefinition = "json")
    private List<Object> policyRefs;

    @ColumnDefault("0")
    @Column(name = "message_count", nullable = false)
    private int messageCount = 0;

    @Column(length = 60)
    private String reason;

    @ColumnDefault("0")
    @Column(name = "manual_check_required", nullable = false)
    private boolean manualCheckRequired = false;
}
