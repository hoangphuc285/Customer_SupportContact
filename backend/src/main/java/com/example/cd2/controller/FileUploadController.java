package com.example.cd2.controller;

import com.example.cd2.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Tải lên và phục vụ tệp bằng chứng (ảnh/PDF) trực tiếp từ khách hàng / nhân viên.
 */
@RestController
@RequestMapping("/api")
public class FileUploadController {

    private static final long MAX_FILE_SIZE_BYTES = 5L * 1024 * 1024; // 5 MB
    private static final long SIGNED_URL_TTL_SECONDS = 7L * 24 * 3600; // 7 ngày
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp", "gif", "pdf");
    private static final Pattern SAFE_FILENAME = Pattern.compile("^[a-zA-Z0-9._-]+$");

    private final Path uploadRoot;
    private final String uploadTokenSecret;

    public FileUploadController(
            @Value("${app.upload.dir:./uploads}") String uploadDir,
            @Value("${app.upload.token-secret:${app.jwt.secret}}") String uploadTokenSecret) throws IOException {
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
        this.uploadTokenSecret = uploadTokenSecret != null ? uploadTokenSecret : "fallback-upload-secret";
        Files.createDirectories(this.uploadRoot);
    }

    @PostMapping(value = "/portal/uploads", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadEvidence(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng chọn tệp để tải lên");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Dung lượng tệp tối đa là 5 MB");
        }

        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename().trim() : "";
        String ext = extractExtension(originalName);
        if (ext.isEmpty()) {
            ext = extensionFromContentType(file.getContentType());
        }
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Định dạng tệp không được hỗ trợ. Chỉ chấp nhận JPG, PNG, WEBP, GIF hoặc PDF.");
        }

        byte[] header = new byte[12];
        int read;
        try (InputStream is = file.getInputStream()) {
            read = is.read(header);
        } catch (IOException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không thể đọc nội dung tệp tải lên");
        }

        if (!matchesMagicBytes(ext, header, read)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Nội dung tệp không khớp với định dạng ảnh/PDF cho phép");
        }

        String storedName = UUID.randomUUID().toString().replace("-", "") + "." + ext;
        Path target = uploadRoot.resolve(storedName).normalize();
        if (!target.startsWith(uploadRoot)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tên tệp không hợp lệ");
        }

        try {
            Files.createDirectories(uploadRoot);
            try (InputStream is = file.getInputStream()) {
                Files.copy(is, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Không thể lưu tệp lên máy chủ: " + e.getMessage());
        }

        String contentType = contentTypeForExtension(ext);
        long exp = Instant.now().getEpochSecond() + SIGNED_URL_TTL_SECONDS;
        String sig = signFilename(storedName, exp);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("url", "/api/uploads/" + storedName + "?exp=" + exp + "&sig=" + sig);
        res.put("filename", storedName);
        res.put("originalName", originalName.isEmpty() ? storedName : originalName);
        res.put("contentType", contentType);
        res.put("size", file.getSize());
        res.put("expiresAt", exp);
        return ResponseEntity.ok(res);
    }

    @GetMapping("/uploads/{filename:.+}")
    public ResponseEntity<Resource> serveUpload(
            @PathVariable String filename,
            @RequestParam(value = "exp", required = false) Long exp,
            @RequestParam(value = "sig", required = false) String sig,
            Authentication authentication) {
        if (filename == null || !SAFE_FILENAME.matcher(filename).matches() || filename.contains("..")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tên tệp không hợp lệ");
        }

        boolean authenticated = authentication != null
                && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken);
        boolean validSignature = isValidSignature(filename, exp, sig);
        if (!authenticated && !validSignature) {
            throw new ApiException(HttpStatus.UNAUTHORIZED,
                    "Yêu cầu đăng nhập hoặc liên kết bằng chứng có chữ ký hợp lệ để xem tệp này");
        }

        Path filePath = uploadRoot.resolve(filename).normalize();
        if (!filePath.startsWith(uploadRoot) || !Files.isRegularFile(filePath)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy tệp bằng chứng");
        }

        String ext = extractExtension(filename);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Loại tệp không được phép truy cập");
        }

        try {
            Resource resource = new UrlResource(filePath.toUri());
            MediaType mediaType = MediaType.parseMediaType(contentTypeForExtension(ext));
            return ResponseEntity.ok()
                    .contentType(mediaType)
                    .cacheControl(CacheControl.maxAge(10, TimeUnit.MINUTES).cachePrivate())
                    .header("X-Content-Type-Options", "nosniff")
                    .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename + "\"")
                    .body(resource);
        } catch (Exception e) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Không thể đọc tệp bằng chứng");
        }
    }

    public String signFilename(String filename, long exp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(uploadTokenSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal((filename + ":" + exp).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(raw);
        } catch (Exception e) {
            throw new IllegalStateException("Không thể ký URL tệp bằng chứng", e);
        }
    }

    private boolean isValidSignature(String filename, Long exp, String sig) {
        if (exp == null || sig == null || sig.isBlank()) return false;
        if (exp < Instant.now().getEpochSecond()) return false;
        String expected = signFilename(filename, exp);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                sig.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
    }

    private String extractExtension(String filename) {
        if (filename == null) return "";
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) return "";
        return filename.substring(dot + 1).trim().toLowerCase(Locale.ROOT);
    }

    private String extensionFromContentType(String contentType) {
        if (contentType == null) return "";
        String ct = contentType.toLowerCase(Locale.ROOT);
        if (ct.contains("jpeg") || ct.contains("jpg")) return "jpg";
        if (ct.contains("png")) return "png";
        if (ct.contains("webp")) return "webp";
        if (ct.contains("gif")) return "gif";
        if (ct.contains("pdf")) return "pdf";
        return "";
    }

    private String contentTypeForExtension(String ext) {
        return switch (ext) {
            case "jpg", "jpeg" -> "image/jpeg";
            case "png" -> "image/png";
            case "webp" -> "image/webp";
            case "gif" -> "image/gif";
            case "pdf" -> "application/pdf";
            default -> "application/octet-stream";
        };
    }

    private boolean matchesMagicBytes(String ext, byte[] h, int len) {
        if (len < 4) return false;
        return switch (ext) {
            case "png" -> (h[0] & 0xFF) == 0x89 && h[1] == 0x50 && h[2] == 0x4E && h[3] == 0x47;
            case "jpg", "jpeg" -> (h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8 && (h[2] & 0xFF) == 0xFF;
            case "gif" -> h[0] == 'G' && h[1] == 'I' && h[2] == 'F' && h[3] == '8';
            case "webp" -> len >= 12
                    && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                    && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P';
            case "pdf" -> h[0] == '%' && h[1] == 'P' && h[2] == 'D' && h[3] == 'F';
            default -> false;
        };
    }
}
