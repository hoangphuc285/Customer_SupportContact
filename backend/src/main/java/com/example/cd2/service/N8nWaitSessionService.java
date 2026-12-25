package com.example.cd2.service;

import com.example.cd2.entity.N8nWaitSession;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.N8nWaitSessionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Quan ly dang ky va danh thuc cac node Wait n8n (L08, L09, L10) bang $execution.resumeUrl.
 */
@Service
public class N8nWaitSessionService {

    private static final Logger log = LoggerFactory.getLogger(N8nWaitSessionService.class);

    private final N8nWaitSessionRepository repo;
    private final N8nClientService n8nClient;

    @Value("${n8n.base-url:http://n8n:5678}")
    private String n8nBaseUrl;

    public N8nWaitSessionService(N8nWaitSessionRepository repo, N8nClientService n8nClient) {
        this.repo = repo;
        this.n8nClient = n8nClient;
    }

    @Transactional
    public Map<String, Object> register(Map<String, Object> body) {
        String rawUrl = firstNonBlank(body, "resume_url", "resumeUrl");
        if (rawUrl == null || !rawUrl.startsWith("http")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thiếu hoặc sai định dạng resume_url");
        }

        String workflow = firstNonBlank(body, "workflow");
        String step = firstNonBlank(body, "step");
        if (workflow == null || step == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thiếu workflow hoặc step");
        }

        String entityCode = firstNonBlank(body, "entity_code", "entityCode", "complaint_code", "refund_code", "case_code");
        Long ticketId = parseLong(body.get("ticket_id") != null ? body.get("ticket_id") : body.get("ticketId"));
        if (ticketId != null && ticketId <= 0) ticketId = null;
        String executionId = firstNonBlank(body, "execution_id", "executionId");
        String normalizedUrl = normalizeResumeUrl(rawUrl);

        // Danh dau cac phien WAITING cu trung entity/ticket + workflow + step la EXPIRED de tranh trèo cu
        if (entityCode != null) {
            List<N8nWaitSession> old = repo.findByEntityCodeAndWorkflowAndStepAndStatus(entityCode, workflow, step, "WAITING");
            old.forEach(s -> s.setStatus("EXPIRED"));
            if (!old.isEmpty()) repo.saveAll(old);
        } else if (ticketId != null) {
            List<N8nWaitSession> old = repo.findByTicketIdAndWorkflowAndStepAndStatus(ticketId, workflow, step, "WAITING");
            old.forEach(s -> s.setStatus("EXPIRED"));
            if (!old.isEmpty()) repo.saveAll(old);
        }

        N8nWaitSession session = new N8nWaitSession();
        session.setWorkflow(workflow);
        session.setStep(step);
        session.setEntityCode(entityCode);
        session.setTicketId(ticketId);
        session.setExecutionId(executionId);
        session.setResumeUrl(normalizedUrl);
        session.setStatus("WAITING");
        session = repo.save(session);

        log.info("Da dang ky n8n Wait session #{} workflow={} step={} ticketId={} entityCode={} execId={}",
                session.getId(), workflow, step, ticketId, entityCode, executionId);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("id", session.getId());
        resp.put("status", session.getStatus());
        resp.put("workflow", session.getWorkflow());
        resp.put("step", session.getStep());
        resp.put("resumeUrl", session.getResumeUrl());
        return resp;
    }

    @Transactional
    public boolean resumeByStep(String step, String entityCode, Long ticketId, Map<String, Object> payload) {
        Optional<N8nWaitSession> opt = Optional.empty();
        if (entityCode != null && !entityCode.isBlank()) {
            opt = repo.findFirstByEntityCodeAndStepAndStatusOrderByIdDesc(entityCode.trim(), step, "WAITING");
        }
        if (opt.isEmpty() && ticketId != null && ticketId > 0) {
            opt = repo.findFirstByTicketIdAndStepAndStatusOrderByIdDesc(ticketId, step, "WAITING");
        }
        return opt.map(s -> triggerAndUpdate(s, payload)).orElseGet(() -> {
            log.warn("Khong tim thay n8n Wait session WAITING cho step={} entityCode={} ticketId={}", step, entityCode, ticketId);
            return false;
        });
    }

    @Transactional
    public boolean resumeByTicketAndSteps(Long ticketId, List<String> steps, Map<String, Object> payload) {
        if (ticketId == null || ticketId <= 0 || steps == null || steps.isEmpty()) return false;
        return repo.findFirstByTicketIdAndStepInAndStatusOrderByIdDesc(ticketId, steps, "WAITING")
                .map(s -> triggerAndUpdate(s, payload))
                .orElseGet(() -> {
                    log.warn("Khong tim thay n8n Wait session WAITING cho ticketId={} steps={}", ticketId, steps);
                    return false;
                });
    }

    @Transactional(readOnly = true)
    public List<N8nWaitSession> listRecent(String status) {
        if (status != null && !status.isBlank()) {
            return repo.findTop50ByStatusOrderByIdDesc(status.trim().toUpperCase());
        }
        return repo.findTop50ByOrderByIdDesc();
    }

    private boolean triggerAndUpdate(N8nWaitSession session, Map<String, Object> payload) {
        int code = n8nClient.sendFullUrlSync(session.getResumeUrl(), payload,
                "Resume_" + session.getWorkflow() + "_" + session.getStep() + "_#" + session.getId());
        if (code >= 200 && code < 300) {
            session.setStatus("RESUMED");
            session.setResumedAt(Instant.now());
            repo.save(session);
            return true;
        }
        if (code == 401 || code == 404 || code == 410 || code == 409) {
            session.setStatus("EXPIRED");
            repo.save(session);
        }
        return false;
    }

    private String normalizeResumeUrl(String rawUrl) {
        String base = n8nBaseUrl.replaceAll("/+$", "");
        java.net.URI baseUri;
        java.net.URI rawUri;
        try {
            baseUri = java.net.URI.create(base);
            rawUri = java.net.URI.create(rawUrl.trim());
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "resume_url không hợp lệ");
        }
        String scheme = rawUri.getScheme();
        if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "resume_url chỉ hỗ trợ http/https");
        }
        String rawPath = rawUri.getRawPath();
        if (rawPath == null || rawPath.isBlank() || rawPath.contains("..") || rawPath.contains("//")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Đường dẫn resume_url không hợp lệ");
        }

        // Cho phép mọi public origin (VPS IP, domain HTTPS, localhost) miễn path là n8n webhook-waiting,
        // và luôn chuẩn hóa host đích về n8n.base-url nội bộ để chống SSRF tuyệt đối.
        boolean isN8nWaitPath = rawPath.startsWith("/webhook-waiting/")
                || rawPath.startsWith("/webhook-test-waiting/");
        boolean sameOrigin = baseUri.getHost() != null && rawUri.getHost() != null
                && baseUri.getScheme().equalsIgnoreCase(scheme)
                && baseUri.getHost().equalsIgnoreCase(rawUri.getHost())
                && effectivePort(baseUri) == effectivePort(rawUri);

        if (!isN8nWaitPath && !sameOrigin) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "resume_url phải thuộc đường dẫn /webhook-waiting/ của n8n hoặc cùng origin với n8n.base-url");
        }

        String rawQuery = rawUri.getRawQuery();
        String rebuilt = base + rawPath + (rawQuery != null && !rawQuery.isBlank() ? "?" + rawQuery : "");
        return java.net.URI.create(rebuilt).toString();
    }

    private static int effectivePort(java.net.URI uri) {
        if (uri.getPort() != -1) return uri.getPort();
        return "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
    }

    private static String firstNonBlank(Map<String, Object> map, String... keys) {
        for (String k : keys) {
            Object v = map.get(k);
            if (v != null && !v.toString().isBlank()) {
                return v.toString().trim();
            }
        }
        return null;
    }

    private static Long parseLong(Object val) {
        if (val == null) return null;
        try {
            return Long.parseLong(val.toString().trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
