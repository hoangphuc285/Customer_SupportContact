package com.example.cd2.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Quan ly danh sach nhieu Gemini API Key (chinh + du phong) voi co che:
 * - Round-robin chia deu tai giua cac key dang khoe manh
 * - Failover tu dong khi gap 429 / 503 / 5xx / 401 / 403 / key invalid
 * - Cooldown rieng cho tung key de tranh spam key dang cham han muc
 */
@Service
public class GeminiKeyPoolService {

    private static final Logger log = LoggerFactory.getLogger(GeminiKeyPoolService.class);

    public static final class KeySlot {
        private final int index;
        private final String apiKey;
        private final String maskedKey;
        private volatile Instant cooldownUntil = Instant.EPOCH;
        private volatile String lastError = null;
        private volatile Instant lastUsedAt = null;
        private volatile Instant lastSuccessAt = null;
        private final AtomicLong totalRequests = new AtomicLong(0);
        private final AtomicLong successCount = new AtomicLong(0);
        private final AtomicLong failoverCount = new AtomicLong(0);

        public KeySlot(int index, String apiKey) {
            this.index = index;
            this.apiKey = apiKey;
            this.maskedKey = mask(apiKey);
        }

        public int getIndex() { return index; }
        public String getApiKey() { return apiKey; }
        public String getMaskedKey() { return maskedKey; }
        public Instant getCooldownUntil() { return cooldownUntil; }
        public String getLastError() { return lastError; }
        public Instant getLastUsedAt() { return lastUsedAt; }
        public Instant getLastSuccessAt() { return lastSuccessAt; }
        public long getTotalRequests() { return totalRequests.get(); }
        public long getSuccessCount() { return successCount.get(); }
        public long getFailoverCount() { return failoverCount.get(); }

        public boolean isHealthy(Instant now) {
            return !cooldownUntil.isAfter(now);
        }

        public long cooldownRemainingSeconds(Instant now) {
            if (!cooldownUntil.isAfter(now)) return 0L;
            return Math.max(1L, Duration.between(now, cooldownUntil).getSeconds());
        }

        private static String mask(String raw) {
            if (raw == null || raw.isBlank()) return "***";
            if (raw.length() <= 10) return raw.substring(0, Math.min(3, raw.length())) + "***";
            return raw.substring(0, 6) + "..." + raw.substring(raw.length() - 4);
        }
    }

    private final List<KeySlot> slots;
    private final AtomicInteger roundRobin = new AtomicInteger(0);
    private final long cooldown429Seconds;
    private final long cooldown503Seconds;
    private final long cooldownAuthSeconds;

    public GeminiKeyPoolService(
            @Value("${gemini.api-key:}") String primaryKey,
            @Value("${gemini.api-keys:}") String extraKeys,
            @Value("${gemini.cooldown-rate-limit-seconds:65}") long cooldown429Seconds,
            @Value("${gemini.cooldown-unavailable-seconds:20}") long cooldown503Seconds,
            @Value("${gemini.cooldown-auth-error-seconds:600}") long cooldownAuthSeconds) {
        this.cooldown429Seconds = Math.max(5L, cooldown429Seconds);
        this.cooldown503Seconds = Math.max(3L, cooldown503Seconds);
        this.cooldownAuthSeconds = Math.max(30L, cooldownAuthSeconds);

        LinkedHashSet<String> uniqueKeys = new LinkedHashSet<>();
        addKeys(uniqueKeys, primaryKey);
        addKeys(uniqueKeys, extraKeys);

        List<KeySlot> built = new ArrayList<>();
        int idx = 1;
        for (String k : uniqueKeys) {
            built.add(new KeySlot(idx++, k));
        }
        this.slots = Collections.unmodifiableList(built);
        if (this.slots.isEmpty()) {
            log.warn("[GeminiKeyPool] Chưa cấu hình GEMINI_API_KEY / GEMINI_API_KEYS.");
        } else {
            log.info("[GeminiKeyPool] Đã nạp {} Gemini API key(s): {}",
                    this.slots.size(),
                    this.slots.stream().map(s -> "#" + s.getIndex() + "(" + s.getMaskedKey() + ")").toList());
        }
    }

    private static void addKeys(Set<String> target, String raw) {
        if (raw == null || raw.isBlank()) return;
        String[] parts = raw.split("[,;\\r\\n]+");
        for (String p : parts) {
            String cleaned = p.trim();
            if ((cleaned.startsWith("\"") && cleaned.endsWith("\""))
                    || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
                cleaned = cleaned.substring(1, cleaned.length() - 1).trim();
            }
            if (!cleaned.isEmpty()) {
                target.add(cleaned);
            }
        }
    }

    public int size() {
        return slots.size();
    }

    public boolean isEmpty() {
        return slots.isEmpty();
    }

    /** Kiem tra bi mat nguoi goi co khop voi 1 trong cac key dang cau hinh hay khong (constant-time). */
    public boolean matchesAnyConfiguredKey(String candidate) {
        if (candidate == null || candidate.isBlank() || slots.isEmpty()) return false;
        byte[] candBytes = candidate.getBytes(StandardCharsets.UTF_8);
        boolean matched = false;
        for (KeySlot slot : slots) {
            if (MessageDigest.isEqual(candBytes, slot.getApiKey().getBytes(StandardCharsets.UTF_8))) {
                matched = true;
            }
        }
        return matched;
    }

    /**
     * Tra ve thu tu thu key cho 1 request:
     * 1. Tat ca key dang khoe manh (xoay vong round-robin de chia deu RPM/RPD).
     * 2. Sau do moi toi cac key dang cooldown (xep theo thoi diem hoi phuc som nhat).
     */
    public List<KeySlot> getAttemptOrder() {
        if (slots.isEmpty()) return List.of();
        int n = slots.size();
        int start = Math.floorMod(roundRobin.getAndIncrement(), n);
        Instant now = Instant.now();

        List<KeySlot> healthy = new ArrayList<>(n);
        List<KeySlot> cooling = new ArrayList<>();
        for (int offset = 0; offset < n; offset++) {
            KeySlot slot = slots.get((start + offset) % n);
            if (slot.isHealthy(now)) {
                healthy.add(slot);
            } else {
                cooling.add(slot);
            }
        }
        cooling.sort(Comparator.comparing(KeySlot::getCooldownUntil));

        List<KeySlot> ordered = new ArrayList<>(n);
        ordered.addAll(healthy);
        ordered.addAll(cooling);
        return ordered;
    }

    /** Xac dinh ma loi HTTP / body tu Gemini co nen failover sang key du phong hay khong. */
    public boolean isFailoverEligible(int httpStatus, String responseBody) {
        if (httpStatus == 429 || httpStatus == 401 || httpStatus == 403) {
            return true;
        }
        if (httpStatus >= 500 && httpStatus <= 599) {
            return true;
        }
        if (httpStatus == 400 && responseBody != null) {
            String lower = responseBody.toLowerCase(Locale.ROOT);
            return lower.contains("api_key_invalid")
                    || lower.contains("api key not valid")
                    || lower.contains("api key expired")
                    || lower.contains("quota")
                    || lower.contains("resource_exhausted");
        }
        return false;
    }

    public void recordSuccess(KeySlot slot) {
        Instant now = Instant.now();
        slot.totalRequests.incrementAndGet();
        slot.successCount.incrementAndGet();
        slot.lastUsedAt = now;
        slot.lastSuccessAt = now;
        slot.lastError = null;
        slot.cooldownUntil = Instant.EPOCH;
    }

    public void recordNonFailoverResponse(KeySlot slot, int httpStatus) {
        slot.totalRequests.incrementAndGet();
        slot.lastUsedAt = Instant.now();
        slot.lastError = "HTTP " + httpStatus;
    }

    public long recordFailure(KeySlot slot, int httpStatus, String reason) {
        Instant now = Instant.now();
        slot.totalRequests.incrementAndGet();
        slot.failoverCount.incrementAndGet();
        slot.lastUsedAt = now;

        long cooldownSec;
        if (httpStatus == 429) {
            cooldownSec = cooldown429Seconds;
        } else if (httpStatus == 401 || httpStatus == 403 || httpStatus == 400) {
            cooldownSec = cooldownAuthSeconds;
        } else {
            cooldownSec = cooldown503Seconds;
        }

        slot.cooldownUntil = now.plusSeconds(cooldownSec);
        slot.lastError = (httpStatus > 0 ? "HTTP " + httpStatus : "IO_ERROR")
                + (reason != null && !reason.isBlank() ? ": " + reason : "");
        return cooldownSec;
    }

    public void resetAllCooldowns() {
        for (KeySlot slot : slots) {
            slot.cooldownUntil = Instant.EPOCH;
            slot.lastError = null;
        }
        log.info("[GeminiKeyPool] Đã xóa toàn bộ cooldown cho {} key(s).", slots.size());
    }

    public Map<String, Object> getStatusSnapshot() {
        Instant now = Instant.now();
        List<Map<String, Object>> items = new ArrayList<>(slots.size());
        int healthyCount = 0;
        for (KeySlot slot : slots) {
            boolean healthy = slot.isHealthy(now);
            if (healthy) healthyCount++;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("index", slot.getIndex());
            row.put("maskedKey", slot.getMaskedKey());
            row.put("status", healthy ? "HEALTHY" : "COOLDOWN");
            row.put("cooldownRemainingSeconds", slot.cooldownRemainingSeconds(now));
            row.put("totalRequests", slot.getTotalRequests());
            row.put("successCount", slot.getSuccessCount());
            row.put("failoverCount", slot.getFailoverCount());
            row.put("lastError", slot.getLastError());
            row.put("lastUsedAt", slot.getLastUsedAt() != null ? slot.getLastUsedAt().toString() : null);
            row.put("lastSuccessAt", slot.getLastSuccessAt() != null ? slot.getLastSuccessAt().toString() : null);
            items.add(row);
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("totalKeys", slots.size());
        res.put("healthyKeys", healthyCount);
        res.put("cooldownKeys", slots.size() - healthyCount);
        res.put("keys", items);
        return res;
    }
}
