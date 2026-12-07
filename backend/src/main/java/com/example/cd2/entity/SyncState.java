package com.example.cd2.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "sync_state")
public class SyncState extends BaseEntity {

    @Column(nullable = false, unique = true, length = 100)
    private String name;

    @Column(name = "last_sync_at")
    private Instant lastSyncAt;

    @Column(name = "last_status", length = 30)
    private String lastStatus;

    @Column(name = "last_error", columnDefinition = "text")
    private String lastError;
}
