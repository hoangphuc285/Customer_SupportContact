package com.example.cd2.service;

import com.example.cd2.exception.ApiException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Gui email xac thuc OTP 6 chu so qua Spring JavaMailSender (Gmail SMTP).
 * Neu chua cau hinh MAIL_USERNAME/MAIL_PASSWORD:
 * - Moi truong prod: tu choi gui (503) de dam bao khong bo qua xac thuc that.
 * - Moi truong dev/test: ghi log ma OTP de thuan tien phat trien va chay test.
 */
@Service
public class EmailVerificationService {

    private static final Logger log = LoggerFactory.getLogger(EmailVerificationService.class);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${spring.mail.password:}")
    private String mailPassword;

    @Value("${app.mail.from:}")
    private String mailFrom;

    @Value("${app.mail.from-name:LotusCare Support}")
    private String mailFromName;

    @Value("${spring.profiles.active:}")
    private String activeProfiles;

    public EmailVerificationService(ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.mailSenderProvider = mailSenderProvider;
    }

    /**
     * Gui ma OTP 6 chu so toi email dang ky.
     *
     * @return true neu da gui email that qua SMTP, false neu dang o che do fallback dev (chua cau hinh SMTP).
     */
    public boolean sendRegistrationOtp(String toEmail, String fullName, String otp, long ttlMinutes) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        boolean smtpConfigured = sender != null
                && mailUsername != null && !mailUsername.isBlank()
                && mailPassword != null && !mailPassword.isBlank();

        if (!smtpConfigured) {
            if (isProdProfile()) {
                log.error("Khong the gui OTP cho {} vi thieu cau hinh MAIL_USERNAME / MAIL_PASSWORD trong moi truong prod.", toEmail);
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Hệ thống gửi email xác thực chưa được cấu hình. Vui lòng liên hệ quản trị viên.");
            }
            log.warn("[DEV MAIL FALLBACK] Chua cau hinh SMTP — Ma OTP dang ky cho {} la: {} (hieu luc {} phut)",
                    toEmail, otp, ttlMinutes);
            return false;
        }

        try {
            MimeMessage mime = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, false, StandardCharsets.UTF_8.name());

            String fromAddress = (mailFrom != null && !mailFrom.isBlank()) ? mailFrom.trim() : mailUsername.trim();
            if (mailFromName != null && !mailFromName.isBlank()) {
                helper.setFrom(fromAddress, mailFromName.trim());
            } else {
                helper.setFrom(fromAddress);
            }
            helper.setTo(toEmail);
            helper.setSubject("[LotusCare] Mã xác thực đăng ký tài khoản: " + otp);
            helper.setText(buildOtpHtml(fullName, otp, ttlMinutes), true);

            sender.send(mime);
            log.info("Da gui email OTP xac thuc dang ky toi {}", toEmail);
            return true;
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Loi gui email OTP toi {}: {}", toEmail, ex.getMessage(), ex);
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Không thể gửi mã xác thực tới địa chỉ email này. Vui lòng kiểm tra lại email hoặc thử lại sau giây lát.");
        }
    }

    private boolean isProdProfile() {
        if (activeProfiles == null || activeProfiles.isBlank()) return false;
        return Arrays.stream(activeProfiles.split(","))
                .map(String::trim)
                .anyMatch(p -> p.equalsIgnoreCase("prod") || p.equalsIgnoreCase("production"));
    }

    private String buildOtpHtml(String fullName, String otp, long ttlMinutes) {
        String safeName = HtmlUtils.htmlEscape(fullName != null && !fullName.isBlank() ? fullName.trim() : "Quý khách");
        String safeOtp = HtmlUtils.htmlEscape(otp);
        return "<div style=\"font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:14px;border:1px solid #e2e8f0;color:#0f172a\">"
                + "<div style=\"text-align:center;margin-bottom:20px\">"
                + "<span style=\"display:inline-block;padding:6px 14px;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-size:12px;font-weight:700;letter-spacing:0.5px\">LOTUSCARE SUPPORT</span>"
                + "<h2 style=\"margin:12px 0 4px;font-size:22px;color:#0b1b34\">Xác thực đăng ký tài khoản</h2>"
                + "</div>"
                + "<div style=\"background:#ffffff;border-radius:12px;padding:22px;border:1px solid #e2e8f0\">"
                + "<p style=\"margin:0 0 12px;font-size:14px;line-height:1.6\">Xin chào <strong>" + safeName + "</strong>,</p>"
                + "<p style=\"margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155\">Cảm ơn bạn đã đăng ký tài khoản tại <strong>LotusCare</strong>. Vui lòng nhập mã xác thực 6 chữ số bên dưới để hoàn tất kích hoạt tài khoản:</p>"
                + "<div style=\"text-align:center;margin:20px 0\">"
                + "<div style=\"display:inline-block;padding:14px 28px;background:#eef4fe;border:1px dashed #2563eb;border-radius:12px;font-family:'Courier New',monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#1d4ed8\">"
                + safeOtp
                + "</div></div>"
                + "<p style=\"margin:0 0 10px;font-size:13px;color:#475569;text-align:center\">Mã có hiệu lực trong vòng <strong>" + ttlMinutes + " phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.</p>"
                + "</div>"
                + "<p style=\"margin:16px 0 0;font-size:12px;color:#64748b;text-align:center;line-height:1.5\">Nếu bạn không thực hiện yêu cầu đăng ký này, hãy bỏ qua email này.<br>© 2026 LotusCare Support Center • Hotline 1900 6868</p>"
                + "</div>";
    }
}
