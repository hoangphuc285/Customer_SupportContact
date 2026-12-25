package com.example.cd2.service;

import com.example.cd2.dto.*;
import com.example.cd2.entity.*;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.StaffRole;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.*;
import com.example.cd2.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthService {

    private static final int MAX_FAILED = 5;
    private static final Duration LOCK_TIME = Duration.ofMinutes(15);
    private static final int MAX_OTP_ATTEMPTS = 5;
    private static final int MAX_OTP_RESENDS_PER_HOUR = 5;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserAccountRepository accounts;
    private final RefreshTokenRepository refreshTokens;
    private final CustomerRepository customers;
    private final StaffRepository staffRepo;
    private final DepartmentRepository departments;
    private final EmailVerificationTokenRepository verificationTokens;
    private final EmailVerificationService emailVerificationService;
    private final PasswordEncoder encoder;
    private final JwtService jwt;

    @Value("${app.jwt.refresh-ttl-days:7}")
    private long refreshTtlDays = 7;

    @Value("${app.mail.otp-ttl-minutes:10}")
    private long otpTtlMinutes = 10;

    @Value("${app.mail.otp-resend-cooldown-seconds:60}")
    private long otpResendCooldownSeconds = 60;

    public AuthService(UserAccountRepository accounts, RefreshTokenRepository refreshTokens,
                       CustomerRepository customers, StaffRepository staffRepo,
                       DepartmentRepository departments,
                       EmailVerificationTokenRepository verificationTokens,
                       EmailVerificationService emailVerificationService,
                       PasswordEncoder encoder, JwtService jwt) {
        this.accounts = accounts;
        this.refreshTokens = refreshTokens;
        this.customers = customers;
        this.staffRepo = staffRepo;
        this.departments = departments;
        this.verificationTokens = verificationTokens;
        this.emailVerificationService = emailVerificationService;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    /** Buoc 1 dang ky: luu dang ky cho xac thuc va gui ma OTP 6 so ve email. */
    @Transactional
    public Map<String, Object> requestCustomerRegistration(RegisterRequest req) {
        String email = req.email().trim().toLowerCase();
        if (accounts.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "Email đã được đăng ký. Vui lòng đăng nhập.");
        }

        Instant now = Instant.now();
        EmailVerificationToken token = verificationTokens.findByEmailIgnoreCase(email).orElse(null);
        if (token != null) {
            enforceResendPolicy(token, now);
            if (token.getWindowStartedAt().plus(Duration.ofHours(1)).isBefore(now)) {
                token.setWindowStartedAt(now);
                token.setResendCount(1);
            } else {
                token.setResendCount(token.getResendCount() + 1);
            }
        } else {
            token = new EmailVerificationToken();
            token.setEmail(email);
            token.setWindowStartedAt(now);
            token.setResendCount(1);
        }

        String otp = generateOtp();
        long ttlMin = Math.max(1, otpTtlMinutes);
        token.setFullName(req.fullName().trim());
        token.setPhone(req.phone() != null && !req.phone().isBlank() ? req.phone().trim() : null);
        token.setPasswordHash(encoder.encode(req.password()));
        token.setOtpHash(encoder.encode(otp));
        token.setExpiresAt(now.plus(Duration.ofMinutes(ttlMin)));
        token.setAttempts(0);
        token.setLastSentAt(now);
        verificationTokens.save(token);

        boolean emailSent = emailVerificationService.sendRegistrationOtp(email, token.getFullName(), otp, ttlMin);
        return buildOtpResponse(email, ttlMin, emailSent);
    }

    /** Buoc 2 dang ky: xac thuc ma OTP 6 so, tao tai khoan chinh thuc va dang nhap tu dong. */
    @Transactional(noRollbackFor = ApiException.class)
    public TokenResponse verifyCustomerRegistration(VerifyOtpRequest req) {
        String email = req.email().trim().toLowerCase();
        String otp = req.otp().trim();

        if (accounts.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "Tài khoản này đã được kích hoạt. Vui lòng đăng nhập.");
        }

        EmailVerificationToken token = verificationTokens.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                        "Không tìm thấy phiên đăng ký cho email này. Vui lòng điền lại thông tin đăng ký."));

        Instant now = Instant.now();
        if (now.isAfter(token.getExpiresAt())) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Mã xác thực đã hết hạn. Vui lòng bấm \"Gửi lại mã\" để nhận mã mới.");
        }
        if (token.getAttempts() >= MAX_OTP_ATTEMPTS) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã nhập sai mã quá " + MAX_OTP_ATTEMPTS + " lần. Vui lòng bấm \"Gửi lại mã\" để lấy mã mới.");
        }
        if (!encoder.matches(otp, token.getOtpHash())) {
            token.setAttempts(token.getAttempts() + 1);
            verificationTokens.save(token);
            int remaining = MAX_OTP_ATTEMPTS - token.getAttempts();
            if (remaining > 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Mã xác thực không chính xác (còn " + remaining + " lần thử).");
            }
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã nhập sai mã quá " + MAX_OTP_ATTEMPTS + " lần. Vui lòng bấm \"Gửi lại mã\" để lấy mã mới.");
        }

        // Sau khi da xac minh chu so huu email bang OTP, an toan gan voi ho so Customer cu neu co
        Optional<Customer> existingCustomer = customers.findFirstByEmailOrderByIdAsc(email);
        Customer c;
        if (existingCustomer.isPresent()) {
            c = existingCustomer.get();
            boolean changed = false;
            if ((c.getFullName() == null || c.getFullName().isBlank()) && token.getFullName() != null) {
                c.setFullName(token.getFullName());
                changed = true;
            }
            if ((c.getPhone() == null || c.getPhone().isBlank()) && token.getPhone() != null) {
                c.setPhone(token.getPhone());
                changed = true;
            }
            if (changed) {
                c = customers.save(c);
            }
        } else {
            c = new Customer();
            c.setEmail(email);
            c.setFullName(token.getFullName());
            c.setPhone(token.getPhone());
            c = customers.save(c);
        }

        UserAccount a = new UserAccount();
        a.setEmail(email);
        a.setPasswordHash(token.getPasswordHash());
        a.setRole(AccountRole.CUSTOMER);
        a.setCustomer(c);
        a.setEnabled(true);
        a = accounts.save(a);

        verificationTokens.delete(token);
        return issueTokens(a);
    }

    /** Gui lai ma OTP xac thuc cho phien dang ky dang cho. */
    @Transactional
    public Map<String, Object> resendRegistrationOtp(ResendOtpRequest req) {
        String email = req.email().trim().toLowerCase();
        if (accounts.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "Email đã được đăng ký và xác thực. Vui lòng đăng nhập.");
        }

        EmailVerificationToken token = verificationTokens.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                        "Không tìm thấy phiên đăng ký cho email này. Vui lòng điền lại biểu mẫu đăng ký."));

        Instant now = Instant.now();
        enforceResendPolicy(token, now);

        if (token.getWindowStartedAt().plus(Duration.ofHours(1)).isBefore(now)) {
            token.setWindowStartedAt(now);
            token.setResendCount(1);
        } else {
            token.setResendCount(token.getResendCount() + 1);
        }

        String otp = generateOtp();
        long ttlMin = Math.max(1, otpTtlMinutes);
        token.setOtpHash(encoder.encode(otp));
        token.setExpiresAt(now.plus(Duration.ofMinutes(ttlMin)));
        token.setAttempts(0);
        token.setLastSentAt(now);
        verificationTokens.save(token);

        boolean emailSent = emailVerificationService.sendRegistrationOtp(email, token.getFullName(), otp, ttlMin);
        return buildOtpResponse(email, ttlMin, emailSent);
    }

    private void enforceResendPolicy(EmailVerificationToken token, Instant now) {
        long cooldownSec = Math.max(1, otpResendCooldownSeconds);
        Instant nextAllowed = token.getLastSentAt().plusSeconds(cooldownSec);
        if (now.isBefore(nextAllowed)) {
            long waitSec = Math.max(1, Duration.between(now, nextAllowed).getSeconds());
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Vui lòng chờ " + waitSec + " giây trước khi yêu cầu gửi lại mã xác thực.");
        }
        boolean withinHour = token.getWindowStartedAt() != null
                && !token.getWindowStartedAt().plus(Duration.ofHours(1)).isBefore(now);
        if (withinHour && token.getResendCount() >= MAX_OTP_RESENDS_PER_HOUR) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã gửi quá nhiều mã xác thực cho email này. Vui lòng thử lại sau 1 giờ.");
        }
    }

    private String generateOtp() {
        return String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
    }

    private Map<String, Object> buildOtpResponse(String email, long ttlMinutes, boolean emailSent) {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("verificationRequired", true);
        res.put("email", email);
        res.put("expiresInSeconds", ttlMinutes * 60);
        res.put("resendCooldownSeconds", Math.max(1, otpResendCooldownSeconds));
        res.put("emailSent", emailSent);
        res.put("message", emailSent
                ? "Đã gửi mã xác thực 6 chữ số tới " + email + ". Vui lòng kiểm tra hộp thư (kể cả mục Spam)."
                : "Đang ở chế độ phát triển chưa cấu hình SMTP — mã OTP đã được ghi vào log backend.");
        return res;
    }

    /** ADMIN tao tai khoan nhan vien. */
    @Transactional
    public MeResponse createStaff(StaffCreateRequest req) {
        if (req.role() == AccountRole.CUSTOMER) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vai tro CUSTOMER khong dung cho nhan vien");
        }
        String email = req.email().trim().toLowerCase();
        if (accounts.existsByEmailIgnoreCase(email) || staffRepo.findByEmail(email).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Email da ton tai");
        }
        Staff s = new Staff();
        s.setFullName(req.fullName());
        s.setEmail(email);
        s.setTelegramChatId(req.telegramChatId());
        s.setRole(StaffRole.valueOf(req.role().name()));
        if (req.departmentCode() != null) {
            s.setDepartment(departments.findFirstByCodeOrderByIdAsc(req.departmentCode())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Phong ban khong ton tai")));
        }
        s = staffRepo.save(s);

        UserAccount a = new UserAccount();
        a.setEmail(email);
        a.setPasswordHash(encoder.encode(req.password()));
        a.setRole(req.role());
        a.setStaff(s);
        a = accounts.save(a);
        return toMe(a);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public TokenResponse login(LoginRequest req) {
        UserAccount a = accounts.findByEmailIgnoreCase(req.email().trim())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Sai email hoac mat khau"));
        if (!a.isEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Tai khoan da bi vo hieu hoa");
        }
        if (a.getLockedUntil() != null && a.getLockedUntil().isAfter(Instant.now())) {
            throw new ApiException(HttpStatus.LOCKED, "Tai khoan tam khoa do dang nhap sai nhieu lan");
        }
        if (!encoder.matches(req.password(), a.getPasswordHash())) {
            a.setFailedAttempts(a.getFailedAttempts() + 1);
            if (a.getFailedAttempts() >= MAX_FAILED) {
                a.setLockedUntil(Instant.now().plus(LOCK_TIME));
                a.setFailedAttempts(0);
            }
            accounts.save(a);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Sai email hoac mat khau");
        }
        a.setFailedAttempts(0);
        a.setLockedUntil(null);
        a.setLastLoginAt(Instant.now());
        accounts.save(a);
        return issueTokens(a);
    }

    /** Xoay vong refresh token: token cu bi thu hoi, cap token moi. */
    @Transactional
    public TokenResponse refresh(String token) {
        RefreshToken rt = refreshTokens.findByToken(token)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token khong hop le"));
        if (rt.isRevoked() || rt.getExpiresAt().isBefore(Instant.now())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token het han hoac da bi thu hoi");
        }
        rt.setRevoked(true);
        refreshTokens.save(rt);
        UserAccount a = rt.getAccount();
        if (!a.isEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Tai khoan da bi vo hieu hoa");
        }
        if (a.getLockedUntil() != null && a.getLockedUntil().isAfter(Instant.now())) {
            throw new ApiException(HttpStatus.LOCKED, "Tai khoan dang bi tam khoa");
        }
        return issueTokens(a);
    }

    @Transactional
    public void logout(String token) {
        refreshTokens.findByToken(token).ifPresent(rt -> {
            rt.setRevoked(true);
            refreshTokens.save(rt);
        });
    }

    @Transactional(readOnly = true)
    public MeResponse me(Long accountId) {
        UserAccount a = accounts.findById(accountId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay tai khoan"));
        return toMe(a);
    }

    private TokenResponse issueTokens(UserAccount a) {
        RefreshToken rt = new RefreshToken();
        rt.setToken(UUID.randomUUID() + "-" + UUID.randomUUID());
        rt.setAccount(a);
        rt.setExpiresAt(Instant.now().plus(Duration.ofDays(refreshTtlDays)));
        refreshTokens.save(rt);
        return new TokenResponse(jwt.generateAccessToken(a), rt.getToken(), "Bearer",
                jwt.getAccessTtlSeconds(), toMe(a));
    }

    private MeResponse toMe(UserAccount a) {
        String name = a.getStaff() != null ? a.getStaff().getFullName()
                : a.getCustomer() != null ? a.getCustomer().getFullName() : a.getEmail();
        String deptCode = (a.getStaff() != null && a.getStaff().getDepartment() != null)
                ? a.getStaff().getDepartment().getCode() : null;
        String deptName = (a.getStaff() != null && a.getStaff().getDepartment() != null)
                ? a.getStaff().getDepartment().getName() : null;
        return new MeResponse(a.getId(), a.getEmail(), name, a.getRole(),
                a.getStaff() != null ? a.getStaff().getId() : null,
                a.getCustomer() != null ? a.getCustomer().getId() : null,
                deptCode, deptName);
    }
}
