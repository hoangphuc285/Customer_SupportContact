package com.example.cd2.controller;

import com.example.cd2.service.GeminiKeyPoolService;
import com.example.cd2.service.GeminiKeyPoolService.KeySlot;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/**
 * Proxy xoay key & failover cho Google Gemini API.
 * Trong n8n chi can doi truong Host cua credential "Google Gemini(PaLM) Api account" thanh:
 *   - VPS Docker: http://backend:8080/api/gemini-proxy
 *   - Local n8n:  http://host.docker.internal:8080/api/gemini-proxy
 */
@RestController
public class GeminiProxyController {

    private static final Logger log = LoggerFactory.getLogger(GeminiProxyController.class);
    private static final String PREFIX = "/api/gemini-proxy";

    private final GeminiKeyPoolService keyPool;
    private final byte[] n8nApiKeyBytes;
    private final String upstreamBaseUrl;
    private final Duration requestTimeout;
    private final HttpClient httpClient;

    public GeminiProxyController(
            GeminiKeyPoolService keyPool,
            @Value("${app.n8n.api-key}") String n8nApiKey,
            @Value("${gemini.upstream-base-url:https://generativelanguage.googleapis.com}") String upstreamBaseUrl,
            @Value("${gemini.timeout-seconds:60}") long timeoutSeconds) {
        this.keyPool = keyPool;
        this.n8nApiKeyBytes = (n8nApiKey != null ? n8nApiKey : "").getBytes(StandardCharsets.UTF_8);
        this.upstreamBaseUrl = upstreamBaseUrl.replaceAll("/+$", "");
        this.requestTimeout = Duration.ofSeconds(Math.max(10L, timeoutSeconds));
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    @RequestMapping(PREFIX + "/**")
    public ResponseEntity<byte[]> proxyGemini(HttpServletRequest request) throws IOException {
        if (!isAuthorizedCaller(request)) {
            return jsonError(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED",
                    "Thiếu hoặc sai khóa xác thực khi gọi Gemini Proxy (dùng N8N_API_KEY hoặc Gemini API key đã cấu hình).");
        }

        if (keyPool.isEmpty()) {
            return jsonError(HttpStatus.SERVICE_UNAVAILABLE, "UNAVAILABLE",
                    "Chưa cấu hình GEMINI_API_KEYS hoặc GEMINI_API_KEY trong backend (.env).");
        }

        String uri = request.getRequestURI();
        String subPath = uri.length() > PREFIX.length() ? uri.substring(PREFIX.length()) : "/";
        if (!subPath.startsWith("/") || subPath.contains("..") || subPath.contains("://") || subPath.contains("@")) {
            return jsonError(HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT", "Đường dẫn Gemini API không hợp lệ.");
        }

        String cleanedQuery = stripKeyParam(request.getQueryString());
        String targetUrl = upstreamBaseUrl + subPath + (cleanedQuery.isEmpty() ? "" : "?" + cleanedQuery);

        String method = request.getMethod() != null ? request.getMethod().toUpperCase() : "GET";
        byte[] bodyBytes = ("GET".equals(method) || "HEAD".equals(method) || "DELETE".equals(method))
                ? new byte[0]
                : request.getInputStream().readAllBytes();
        String incomingContentType = request.getContentType();
        String incomingAccept = request.getHeader(HttpHeaders.ACCEPT);

        List<KeySlot> candidates = keyPool.getAttemptOrder();
        int totalAttempts = candidates.size();
        int failovers = 0;

        HttpResponse<byte[]> lastResponse = null;
        String lastIoError = null;
        KeySlot lastSlot = null;

        for (int i = 0; i < totalAttempts; i++) {
            KeySlot slot = candidates.get(i);
            lastSlot = slot;
            boolean hasNext = (i + 1) < totalAttempts;

            try {
                HttpRequest.Builder reqBuilder = HttpRequest.newBuilder()
                        .uri(URI.create(targetUrl))
                        .timeout(requestTimeout)
                        .header("x-goog-api-key", slot.getApiKey());

                if (incomingContentType != null && !incomingContentType.isBlank()) {
                    reqBuilder.header(HttpHeaders.CONTENT_TYPE, incomingContentType);
                }
                if (incomingAccept != null && !incomingAccept.isBlank()) {
                    reqBuilder.header(HttpHeaders.ACCEPT, incomingAccept);
                }

                HttpRequest.BodyPublisher publisher = bodyBytes.length > 0
                        ? HttpRequest.BodyPublishers.ofByteArray(bodyBytes)
                        : HttpRequest.BodyPublishers.noBody();
                reqBuilder.method(method, publisher);

                HttpResponse<byte[]> upstreamResp = httpClient.send(
                        reqBuilder.build(), HttpResponse.BodyHandlers.ofByteArray());
                lastResponse = upstreamResp;

                int status = upstreamResp.statusCode();
                if (status >= 200 && status < 300) {
                    keyPool.recordSuccess(slot);
                    if (failovers > 0) {
                        log.info("[GeminiProxy] Thành công sau {} lần failover bằng Key #{} ({}) cho {} {}",
                                failovers, slot.getIndex(), slot.getMaskedKey(), method, subPath);
                    }
                    return buildForwardedResponse(upstreamResp, slot, failovers);
                }

                String bodySnippet = snippet(upstreamResp.body());
                if (keyPool.isFailoverEligible(status, bodySnippet)) {
                    long cooldownSec = keyPool.recordFailure(slot, status, bodySnippet);
                    if (hasNext) {
                        failovers++;
                        KeySlot next = candidates.get(i + 1);
                        log.warn("[GeminiProxy] Key #{} ({}) lỗi HTTP {} -> cooldown {}s, chuyển sang Key #{} ({})",
                                slot.getIndex(), slot.getMaskedKey(), status, cooldownSec,
                                next.getIndex(), next.getMaskedKey());
                        continue;
                    }
                    log.error("[GeminiProxy] Toàn bộ {} Gemini key đều thất bại (cuối: Key #{} HTTP {}).",
                            totalAttempts, slot.getIndex(), status);
                    return buildForwardedResponse(upstreamResp, slot, failovers);
                }

                // Loi 4xx do payload/model khong hop le -> tra ve ngay khong lang phi key du phong
                keyPool.recordNonFailoverResponse(slot, status);
                return buildForwardedResponse(upstreamResp, slot, failovers);

            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                return jsonError(HttpStatus.SERVICE_UNAVAILABLE, "CANCELLED", "Request tới Gemini bị ngắt.");
            } catch (Exception ex) {
                lastIoError = ex.getClass().getSimpleName() + ": " + ex.getMessage();
                long cooldownSec = keyPool.recordFailure(slot, 0, lastIoError);
                if (hasNext) {
                    failovers++;
                    KeySlot next = candidates.get(i + 1);
                    log.warn("[GeminiProxy] Key #{} ({}) lỗi kết nối ({}) -> cooldown {}s, thử Key #{} ({})",
                            slot.getIndex(), slot.getMaskedKey(), lastIoError, cooldownSec,
                            next.getIndex(), next.getMaskedKey());
                    continue;
                }
                log.error("[GeminiProxy] Lỗi kết nối tới Gemini trên toàn bộ {} key: {}", totalAttempts, lastIoError);
            }
        }

        if (lastResponse != null && lastSlot != null) {
            return buildForwardedResponse(lastResponse, lastSlot, failovers);
        }
        return jsonError(HttpStatus.BAD_GATEWAY, "UNAVAILABLE",
                "Không thể kết nối tới Google Gemini API sau " + totalAttempts + " lần thử: " + lastIoError);
    }

    private boolean isAuthorizedCaller(HttpServletRequest request) {
        List<String> providedSecrets = new ArrayList<>(3);
        addIfPresent(providedSecrets, request.getHeader("X-API-Key"));
        addIfPresent(providedSecrets, request.getHeader("x-goog-api-key"));
        addIfPresent(providedSecrets, request.getParameter("key"));

        for (String raw : providedSecrets) {
            String candidate = raw.startsWith("=") ? raw.substring(1).trim() : raw.trim();
            if (candidate.isEmpty()) continue;
            if (n8nApiKeyBytes.length > 0
                    && MessageDigest.isEqual(candidate.getBytes(StandardCharsets.UTF_8), n8nApiKeyBytes)) {
                return true;
            }
            if (keyPool.matchesAnyConfiguredKey(candidate)) {
                return true;
            }
        }
        return false;
    }

    private static void addIfPresent(List<String> list, String value) {
        if (value != null && !value.isBlank()) {
            list.add(value);
        }
    }

    private static String stripKeyParam(String query) {
        if (query == null || query.isBlank()) return "";
        String[] parts = query.split("&");
        StringBuilder sb = new StringBuilder();
        for (String part : parts) {
            if (part.isEmpty()) continue;
            int eq = part.indexOf('=');
            String name = eq >= 0 ? part.substring(0, eq) : part;
            if ("key".equalsIgnoreCase(name)) continue;
            if (sb.length() > 0) sb.append('&');
            sb.append(part);
        }
        return sb.toString();
    }

    private static ResponseEntity<byte[]> buildForwardedResponse(
            HttpResponse<byte[]> upstreamResp, KeySlot slot, int failovers) {
        HttpHeaders outHeaders = new HttpHeaders();
        String ct = upstreamResp.headers().firstValue("content-type")
                .orElse(MediaType.APPLICATION_JSON_VALUE);
        outHeaders.set(HttpHeaders.CONTENT_TYPE, ct);
        outHeaders.set("X-Gemini-Key-Slot", "#" + slot.getIndex());
        outHeaders.set("X-Gemini-Failover-Count", String.valueOf(failovers));
        return ResponseEntity.status(upstreamResp.statusCode())
                .headers(outHeaders)
                .body(upstreamResp.body());
    }

    private static ResponseEntity<byte[]> jsonError(HttpStatus status, String googleStatus, String message) {
        String safeMsg = message.replace("\\", "\\\\").replace("\"", "\\\"");
        String payload = "{\"error\":{\"code\":" + status.value()
                + ",\"message\":\"" + safeMsg + "\",\"status\":\"" + googleStatus + "\"}}";
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload.getBytes(StandardCharsets.UTF_8));
    }

    private static String snippet(byte[] body) {
        if (body == null || body.length == 0) return "";
        String s = new String(body, StandardCharsets.UTF_8).replaceAll("\\s+", " ").trim();
        return s.length() > 180 ? s.substring(0, 180) + "..." : s;
    }
}
