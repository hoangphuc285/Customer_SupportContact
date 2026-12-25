package com.example.cd2.controller;

import com.example.cd2.dto.*;
import com.example.cd2.security.AccountPrincipal;
import com.example.cd2.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    /** Buoc 1: Khach hang tu dang ky -> gui ma OTP 6 so ve email. */
    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@Valid @RequestBody RegisterRequest req) {
        return ResponseEntity.ok(auth.requestCustomerRegistration(req));
    }

    /** Buoc 2: Xac thuc ma OTP 6 so -> tao tai khoan va cap JWT dang nhap ngay. */
    @PostMapping("/register/verify")
    public ResponseEntity<TokenResponse> verifyRegistration(@Valid @RequestBody VerifyOtpRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(auth.verifyCustomerRegistration(req));
    }

    /** Gui lai ma OTP xac thuc email dang ky (co cooldown 60s). */
    @PostMapping("/register/resend")
    public ResponseEntity<Map<String, Object>> resendRegistrationOtp(@Valid @RequestBody ResendOtpRequest req) {
        return ResponseEntity.ok(auth.resendRegistrationOtp(req));
    }

    /** Dang nhap chung cho nhan vien va khach hang. */
    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest req) {
        return auth.login(req);
    }

    @PostMapping("/refresh")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest req) {
        return auth.refresh(req.refreshToken());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@Valid @RequestBody RefreshRequest req) {
        auth.logout(req.refreshToken());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public MeResponse me(@AuthenticationPrincipal AccountPrincipal principal) {
        return auth.me(principal.getAccountId());
    }
}
