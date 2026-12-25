package com.example.cd2.service;

import com.example.cd2.dto.RegisterRequest;
import com.example.cd2.dto.ResendOtpRequest;
import com.example.cd2.dto.TokenResponse;
import com.example.cd2.dto.VerifyOtpRequest;
import com.example.cd2.entity.Customer;
import com.example.cd2.entity.EmailVerificationToken;
import com.example.cd2.entity.UserAccount;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.*;
import com.example.cd2.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthEmailOtpTest {

    @Mock UserAccountRepository accounts;
    @Mock RefreshTokenRepository refreshTokens;
    @Mock CustomerRepository customers;
    @Mock StaffRepository staffRepo;
    @Mock DepartmentRepository departments;
    @Mock EmailVerificationTokenRepository verificationTokens;
    @Mock EmailVerificationService emailVerificationService;
    @Mock JwtService jwt;

    private PasswordEncoder encoder;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        encoder = new BCryptPasswordEncoder(4); // fast rounds for unit tests
        authService = new AuthService(
                accounts, refreshTokens, customers, staffRepo, departments,
                verificationTokens, emailVerificationService, encoder, jwt
        );
    }

    @Test
    void requestRegistration_generatesHashedSixDigitOtpAndSendsEmail() {
        when(accounts.existsByEmailIgnoreCase("newuser@gmail.com")).thenReturn(false);
        when(verificationTokens.findByEmailIgnoreCase("newuser@gmail.com")).thenReturn(Optional.empty());
        when(verificationTokens.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(emailVerificationService.sendRegistrationOtp(eq("newuser@gmail.com"), eq("Nguyen Van A"), anyString(), eq(10L)))
                .thenReturn(true);

        Map<String, Object> res = authService.requestCustomerRegistration(
                new RegisterRequest("Nguyen Van A", "  NewUser@Gmail.com ", "0905123456", "Password@123")
        );

        assertEquals(true, res.get("verificationRequired"));
        assertEquals("newuser@gmail.com", res.get("email"));
        assertEquals(600L, res.get("expiresInSeconds"));
        assertEquals(60L, res.get("resendCooldownSeconds"));
        assertEquals(true, res.get("emailSent"));

        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailVerificationService).sendRegistrationOtp(eq("newuser@gmail.com"), eq("Nguyen Van A"), otpCaptor.capture(), eq(10L));
        String plainOtp = otpCaptor.getValue();
        assertTrue(plainOtp.matches("^\\d{6}$"), "OTP must be 6 numeric digits");

        ArgumentCaptor<EmailVerificationToken> tokenCaptor = ArgumentCaptor.forClass(EmailVerificationToken.class);
        verify(verificationTokens).save(tokenCaptor.capture());
        EmailVerificationToken saved = tokenCaptor.getValue();
        assertNotEquals("Password@123", saved.getPasswordHash());
        assertTrue(encoder.matches("Password@123", saved.getPasswordHash()));
        assertNotEquals(plainOtp, saved.getOtpHash());
        assertTrue(encoder.matches(plainOtp, saved.getOtpHash()));
        assertEquals(0, saved.getAttempts());
        assertEquals(1, saved.getResendCount());
    }

    @Test
    void requestRegistration_rejectsAlreadyRegisteredEmailWith409() {
        when(accounts.existsByEmailIgnoreCase("taken@gmail.com")).thenReturn(true);

        ApiException ex = assertThrows(ApiException.class, () ->
                authService.requestCustomerRegistration(
                        new RegisterRequest("Taken User", "taken@gmail.com", null, "Password@123")
                ));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        verifyNoInteractions(emailVerificationService);
        verify(verificationTokens, never()).save(any());
    }

    @Test
    void verifyRegistration_withCorrectOtp_createsCustomerAndAccountAndIssuesJwt() {
        EmailVerificationToken pending = buildPendingToken("alice@gmail.com", "Alice", "0905000111", "482910");
        when(accounts.existsByEmailIgnoreCase("alice@gmail.com")).thenReturn(false);
        when(verificationTokens.findByEmailIgnoreCase("alice@gmail.com")).thenReturn(Optional.of(pending));
        when(customers.findFirstByEmailOrderByIdAsc("alice@gmail.com")).thenReturn(Optional.empty());
        when(customers.save(any(Customer.class))).thenAnswer(inv -> {
            Customer c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 10L);
            return c;
        });
        when(accounts.save(any(UserAccount.class))).thenAnswer(inv -> {
            UserAccount a = inv.getArgument(0);
            ReflectionTestUtils.setField(a, "id", 20L);
            return a;
        });
        when(refreshTokens.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(jwt.generateAccessToken(any())).thenReturn("jwt-access-token");
        when(jwt.getAccessTtlSeconds()).thenReturn(900L);

        TokenResponse tokenRes = authService.verifyCustomerRegistration(new VerifyOtpRequest("ALICE@gmail.com", "482910"));

        assertEquals("jwt-access-token", tokenRes.accessToken());
        assertNotNull(tokenRes.refreshToken());
        assertEquals("alice@gmail.com", tokenRes.user().email());
        assertEquals(AccountRole.CUSTOMER, tokenRes.user().role());
        assertEquals(10L, tokenRes.user().customerId());
        assertEquals(20L, tokenRes.user().accountId());
        verify(verificationTokens).delete(pending);
    }

    @Test
    void verifyRegistration_linksExistingUnownedCustomerRecordSafely() {
        EmailVerificationToken pending = buildPendingToken("guest@gmail.com", "Khach Cu", "0909888777", "123456");
        Customer existing = new Customer();
        ReflectionTestUtils.setField(existing, "id", 77L);
        existing.setEmail("guest@gmail.com");
        existing.setFullName("Khach Cu");
        existing.setPhone(null);

        when(accounts.existsByEmailIgnoreCase("guest@gmail.com")).thenReturn(false);
        when(verificationTokens.findByEmailIgnoreCase("guest@gmail.com")).thenReturn(Optional.of(pending));
        when(customers.findFirstByEmailOrderByIdAsc("guest@gmail.com")).thenReturn(Optional.of(existing));
        when(customers.save(existing)).thenReturn(existing);
        when(accounts.save(any(UserAccount.class))).thenAnswer(inv -> {
            UserAccount a = inv.getArgument(0);
            ReflectionTestUtils.setField(a, "id", 88L);
            return a;
        });
        when(refreshTokens.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(jwt.generateAccessToken(any())).thenReturn("jwt-linked");
        when(jwt.getAccessTtlSeconds()).thenReturn(900L);

        TokenResponse res = authService.verifyCustomerRegistration(new VerifyOtpRequest("guest@gmail.com", "123456"));

        assertEquals(77L, res.user().customerId());
        assertEquals("0909888777", existing.getPhone());
        verify(verificationTokens).delete(pending);
    }

    @Test
    void verifyRegistration_wrongOtpIncrementsAttemptsAndLocksOutAfterFiveFailures() {
        EmailVerificationToken pending = buildPendingToken("bob@gmail.com", "Bob", null, "654321");
        when(accounts.existsByEmailIgnoreCase("bob@gmail.com")).thenReturn(false);
        when(verificationTokens.findByEmailIgnoreCase("bob@gmail.com")).thenReturn(Optional.of(pending));
        when(verificationTokens.save(any())).thenAnswer(inv -> inv.getArgument(0));

        for (int i = 1; i <= 4; i++) {
            ApiException ex = assertThrows(ApiException.class, () ->
                    authService.verifyCustomerRegistration(new VerifyOtpRequest("bob@gmail.com", "000000")));
            assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
            assertEquals(i, pending.getAttempts());
        }

        // 5th wrong attempt triggers 429 lockout
        ApiException fifth = assertThrows(ApiException.class, () ->
                authService.verifyCustomerRegistration(new VerifyOtpRequest("bob@gmail.com", "000000")));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, fifth.getStatus());
        assertEquals(5, pending.getAttempts());

        // Subsequent attempt even with correct OTP is rejected with 429 until user resends
        ApiException locked = assertThrows(ApiException.class, () ->
                authService.verifyCustomerRegistration(new VerifyOtpRequest("bob@gmail.com", "654321")));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, locked.getStatus());
        verify(accounts, never()).save(any());
    }

    @Test
    void verifyRegistration_expiredOtpThrows400() {
        EmailVerificationToken pending = buildPendingToken("old@gmail.com", "Old User", null, "111222");
        pending.setExpiresAt(Instant.now().minusSeconds(5));
        when(accounts.existsByEmailIgnoreCase("old@gmail.com")).thenReturn(false);
        when(verificationTokens.findByEmailIgnoreCase("old@gmail.com")).thenReturn(Optional.of(pending));

        ApiException ex = assertThrows(ApiException.class, () ->
                authService.verifyCustomerRegistration(new VerifyOtpRequest("old@gmail.com", "111222")));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        verify(accounts, never()).save(any());
    }

    @Test
    void resendOtp_enforcesCooldownAndHourlyCap_andResetsAttemptsAfterCooldown() {
        EmailVerificationToken pending = buildPendingToken("retry@gmail.com", "Retry User", null, "999888");
        pending.setAttempts(5);
        when(accounts.existsByEmailIgnoreCase("retry@gmail.com")).thenReturn(false);
        when(verificationTokens.findByEmailIgnoreCase("retry@gmail.com")).thenReturn(Optional.of(pending));

        // Within 60s cooldown -> 429
        ApiException cooldownEx = assertThrows(ApiException.class, () ->
                authService.resendRegistrationOtp(new ResendOtpRequest("retry@gmail.com")));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, cooldownEx.getStatus());

        // Past cooldown but reached 5 sends/hour -> 429
        pending.setLastSentAt(Instant.now().minusSeconds(90));
        pending.setResendCount(5);
        ApiException capEx = assertThrows(ApiException.class, () ->
                authService.resendRegistrationOtp(new ResendOtpRequest("retry@gmail.com")));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, capEx.getStatus());

        // Past cooldown and under hourly cap -> succeeds, resets attempts to 0
        pending.setResendCount(2);
        when(verificationTokens.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(emailVerificationService.sendRegistrationOtp(eq("retry@gmail.com"), eq("Retry User"), anyString(), eq(10L)))
                .thenReturn(true);

        Map<String, Object> res = authService.resendRegistrationOtp(new ResendOtpRequest("retry@gmail.com"));

        assertEquals(true, res.get("verificationRequired"));
        assertEquals(true, res.get("emailSent"));
        assertEquals(0, pending.getAttempts());
        assertEquals(3, pending.getResendCount());
    }

    @Test
    void emailVerificationService_handlesMissingSmtpDifferentlyInDevVsProd() {
        @SuppressWarnings("unchecked")
        ObjectProvider<JavaMailSender> emptyProvider = mock(ObjectProvider.class);
        when(emptyProvider.getIfAvailable()).thenReturn(null);

        EmailVerificationService devService = new EmailVerificationService(emptyProvider);
        ReflectionTestUtils.setField(devService, "mailUsername", "");
        ReflectionTestUtils.setField(devService, "mailPassword", "");
        ReflectionTestUtils.setField(devService, "activeProfiles", "dev");

        assertFalse(devService.sendRegistrationOtp("dev@gmail.com", "Dev", "123456", 10L));

        EmailVerificationService prodService = new EmailVerificationService(emptyProvider);
        ReflectionTestUtils.setField(prodService, "mailUsername", "");
        ReflectionTestUtils.setField(prodService, "mailPassword", "");
        ReflectionTestUtils.setField(prodService, "activeProfiles", "prod");

        ApiException prodEx = assertThrows(ApiException.class, () ->
                prodService.sendRegistrationOtp("prod@gmail.com", "Prod", "123456", 10L));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, prodEx.getStatus());
    }

    private EmailVerificationToken buildPendingToken(String email, String fullName, String phone, String rawOtp) {
        Instant now = Instant.now();
        EmailVerificationToken token = new EmailVerificationToken();
        token.setEmail(email);
        token.setFullName(fullName);
        token.setPhone(phone);
        token.setPasswordHash(encoder.encode("Password@123"));
        token.setOtpHash(encoder.encode(rawOtp));
        token.setExpiresAt(now.plus(Duration.ofMinutes(10)));
        token.setAttempts(0);
        token.setResendCount(1);
        token.setWindowStartedAt(now);
        token.setLastSentAt(now);
        return token;
    }
}
