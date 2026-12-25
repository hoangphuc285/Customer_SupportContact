package com.example.cd2.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** Luu thong tin dang ky cho xac thuc ma OTP 6 so qua email. */
@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "email_verification_tokens", indexes = {
        @Index(name = "idx_email_verif_email", columnList = "email", unique = true),
        @Index(name = "idx_email_verif_expires", columnList = "expires_at")
})
public class EmailVerificationToken extends BaseEntity {

    @Column(nullable = false, unique = true, length = 150)
    private String email;

    @Column(name = "full_name", nullable = false, length = 150)
    private String fullName;

    @Column(length = 30)
    private String phone;

    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;

    @Column(name = "otp_hash", nullable = false, length = 100)
    private String otpHash;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(nullable = false)
    private int attempts = 0;

    @Column(name = "resend_count", nullable = false)
    private int resendCount = 1;

    @Column(name = "window_started_at", nullable = false)
    private Instant windowStartedAt;

    @Column(name = "last_sent_at", nullable = false)
    private Instant lastSentAt;
}
