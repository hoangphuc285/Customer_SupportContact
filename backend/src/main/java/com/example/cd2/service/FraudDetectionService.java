package com.example.cd2.service;

import com.example.cd2.entity.*;
import com.example.cd2.enums.ApprovalLevel;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

/**
 * Nghiep vu Luong 20: L20_Fraud_Abuse_Detection — Ghi nhan tin hieu bat thuong & dat co fraud_flag.
 */
@Service
public class FraudDetectionService {

    private final FraudSignalRepository fraudSignalRepo;
    private final CustomerRepository customerRepo;
    private final RefundRepository refundRepo;
    private final WarrantyCaseRepository warrantyCaseRepo;
    private final AuditLogRepository auditLogRepo;

    public FraudDetectionService(
            FraudSignalRepository fraudSignalRepo,
            CustomerRepository customerRepo,
            RefundRepository refundRepo,
            WarrantyCaseRepository warrantyCaseRepo,
            AuditLogRepository auditLogRepo) {
        this.fraudSignalRepo = fraudSignalRepo;
        this.customerRepo = customerRepo;
        this.refundRepo = refundRepo;
        this.warrantyCaseRepo = warrantyCaseRepo;
        this.auditLogRepo = auditLogRepo;
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> recordFraudSignals(Map<String, Object> body) {
        if (body == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thieu body fraud-signals");
        }

        Long customerId = parseLong(firstNonNull(body, "customerId", "customer_id"));
        Long refundId = parseLong(firstNonNull(body, "refundId", "refund_id"));
        Long warrantyCaseId = parseLong(firstNonNull(body, "warrantyCaseId", "warranty_case_id"));
        boolean setFraudFlag = parseBoolean(firstNonNull(body, "setFraudFlag", "fraudFlag", "fraud_flag"));
        boolean elevateToManager = parseBoolean(firstNonNull(body, "elevateToManager", "elevate_to_manager"));

        if (customerId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thieu customerId");
        }

        Customer customer = customerRepo.findById(customerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay customer id=" + customerId));
        Refund refund = refundId != null ? refundRepo.findById(refundId).orElse(null) : null;
        WarrantyCase warrantyCase = warrantyCaseId != null ? warrantyCaseRepo.findById(warrantyCaseId).orElse(null) : null;

        List<Map<String, Object>> signalItems = new ArrayList<>();
        Object rawSignals = body.get("signals");
        if (rawSignals instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Map<?, ?> m) {
                    signalItems.add((Map<String, Object>) m);
                }
            }
        } else if (body.get("ruleCode") != null || body.get("rule_code") != null) {
            signalItems.add(body);
        }

        List<Long> savedIds = new ArrayList<>();
        int totalScore = 0;
        for (Map<String, Object> sig : signalItems) {
            String ruleCode = firstString(sig, "ruleCode", "rule_code");
            if (ruleCode.isEmpty()) {
                continue;
            }
            int score = parseInt(sig.get("score"), 0);
            String status = firstString(sig, "status");
            if (status.isEmpty()) {
                status = "OPEN";
            }
            Map<String, Object> detail = sig.get("detail") instanceof Map<?, ?> d
                    ? new LinkedHashMap<>((Map<String, Object>) d)
                    : new LinkedHashMap<>();

            FraudSignal entity = new FraudSignal();
            entity.setCustomer(customer);
            entity.setRefund(refund);
            entity.setWarrantyCase(warrantyCase);
            entity.setRuleCode(ruleCode);
            entity.setScore(score);
            entity.setDetail(detail);
            entity.setStatus(status);
            FraudSignal saved = fraudSignalRepo.save(entity);
            savedIds.add(saved.getId());
            totalScore += score;
        }

        if (refund != null) {
            if (setFraudFlag) {
                refund.setFraudFlag(true);
            }
            if (elevateToManager) {
                refund.setApprovalLevel(ApprovalLevel.MANAGER);
            }
            refund.setFraudCheckAt(Instant.now());
            refundRepo.save(refund);
        }
        if (warrantyCase != null) {
            warrantyCase.setFraudCheckAt(Instant.now());
            warrantyCaseRepo.save(warrantyCase);
        }

        AuditLog audit = new AuditLog();
        audit.setWorkflow("L20_Fraud_Abuse_Detection");
        audit.setEntityType(refund != null ? "refund" : (warrantyCase != null ? "warranty_case" : "customer"));
        audit.setEntityId(refund != null ? refund.getId() : (warrantyCase != null ? warrantyCase.getId() : customer.getId()));
        audit.setAction("FRAUD_SIGNALS_RECORDED");
        audit.setActor("AI_L20");
        audit.setDetail(Map.of(
                "customerId", customer.getId(),
                "refundId", refundId != null ? refundId : 0,
                "warrantyCaseId", warrantyCaseId != null ? warrantyCaseId : 0,
                "signalCount", savedIds.size(),
                "totalScore", Math.min(100, totalScore),
                "fraudFlag", setFraudFlag
        ));
        auditLogRepo.save(audit);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("savedSignalIds", savedIds);
        res.put("signalCount", savedIds.size());
        res.put("fraudFlagSet", refund != null && refund.isFraudFlag());
        res.put("approvalLevel", refund != null && refund.getApprovalLevel() != null ? refund.getApprovalLevel().name() : null);
        return res;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listSignals(Long customerId, Long refundId) {
        List<FraudSignal> list;
        if (refundId != null) {
            list = fraudSignalRepo.findByRefundIdOrderByCreatedAtDescIdDesc(refundId);
        } else if (customerId != null) {
            list = fraudSignalRepo.findByCustomerIdOrderByCreatedAtDescIdDesc(customerId);
        } else {
            list = fraudSignalRepo.findAllByOrderByCreatedAtDescIdDesc();
        }
        return list.stream().map(this::toDto).toList();
    }

    @Transactional
    public Map<String, Object> updateSignalStatus(Long id, String status) {
        FraudSignal s = fraudSignalRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay fraud signal id=" + id));
        String normStatus = status != null ? status.trim().toUpperCase(Locale.ROOT) : "REVIEWED";
        if (!Set.of("NEW", "REVIEWED", "CONFIRMED", "DISMISSED").contains(normStatus)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Trạng thái không hợp lệ: " + normStatus);
        }
        s.setStatus(normStatus);
        fraudSignalRepo.save(s);
        return toDto(s);
    }

    private Map<String, Object> toDto(FraudSignal s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("customerId", s.getCustomer() != null ? s.getCustomer().getId() : null);
        m.put("customerName", s.getCustomer() != null ? s.getCustomer().getFullName() : null);
        m.put("refundId", s.getRefund() != null ? s.getRefund().getId() : null);
        m.put("refundCode", s.getRefund() != null ? s.getRefund().getRefundCode() : null);
        m.put("warrantyCaseId", s.getWarrantyCase() != null ? s.getWarrantyCase().getId() : null);
        m.put("warrantyCaseCode", s.getWarrantyCase() != null ? s.getWarrantyCase().getCaseCode() : null);
        m.put("ruleCode", s.getRuleCode());
        m.put("score", s.getScore());
        m.put("detail", s.getDetail());
        m.put("status", s.getStatus());
        m.put("createdAt", s.getCreatedAt() != null ? s.getCreatedAt().toString() : null);
        return m;
    }

    private Object firstNonNull(Map<String, Object> map, String... keys) {
        for (String k : keys) {
            if (map.get(k) != null) return map.get(k);
        }
        return null;
    }

    private String firstString(Map<String, Object> map, String... keys) {
        Object v = firstNonNull(map, keys);
        return v == null ? "" : String.valueOf(v).trim();
    }

    private Long parseLong(Object v) {
        if (v == null) return null;
        try {
            String s = String.valueOf(v).trim();
            if (s.isEmpty() || "null".equalsIgnoreCase(s)) return null;
            long val = Long.parseLong(s);
            return val > 0 ? val : null;
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private int parseInt(Object v, int fallback) {
        if (v == null) return fallback;
        try {
            return Integer.parseInt(String.valueOf(v).trim());
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    private boolean parseBoolean(Object v) {
        if (v == null) return false;
        if (v instanceof Boolean b) return b;
        String s = String.valueOf(v).trim();
        return "true".equalsIgnoreCase(s) || "1".equals(s);
    }
}
