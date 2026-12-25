package com.example.cd2.service;

import com.example.cd2.entity.SlaRule;
import com.example.cd2.entity.SystemPolicy;
import com.example.cd2.enums.Priority;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.SlaRuleRepository;
import com.example.cd2.repository.SystemPolicyRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class SystemPolicyService {

    public static final String DEFAULT_KEY = "DEFAULT";

    private final SystemPolicyRepository repo;
    private final SlaRuleRepository slaRules;

    public SystemPolicyService(SystemPolicyRepository repo, SlaRuleRepository slaRules) {
        this.repo = repo;
        this.slaRules = slaRules;
    }

    @Transactional
    public SystemPolicy getPolicy() {
        return repo.findByPolicyKey(DEFAULT_KEY).orElseGet(() -> {
            SystemPolicy p = new SystemPolicy();
            p.setPolicyKey(DEFAULT_KEY);
            return repo.save(p);
        });
    }

    @Transactional(readOnly = true)
    public SystemPolicy getPolicyReadOnly() {
        return repo.findByPolicyKey(DEFAULT_KEY).orElseGet(SystemPolicy::new);
    }

    @Transactional
    public Map<String, Object> updatePolicy(Map<String, Object> body) {
        SystemPolicy p = getPolicy();
        if (body.get("returnWindowDays") != null) {
            int days = parseInt(body.get("returnWindowDays"), "returnWindowDays", 1, 365);
            p.setReturnWindowDays(days);
        }
        if (body.get("refundAutoMaxAmount") != null) {
            BigDecimal v = parseNonNegativeAmount(body.get("refundAutoMaxAmount"), "refundAutoMaxAmount");
            p.setRefundAutoMaxAmount(v);
        }
        if (body.get("refundTeamLeadMaxAmount") != null) {
            BigDecimal v = parseNonNegativeAmount(body.get("refundTeamLeadMaxAmount"), "refundTeamLeadMaxAmount");
            p.setRefundTeamLeadMaxAmount(v);
        }
        if (p.getRefundTeamLeadMaxAmount().compareTo(p.getRefundAutoMaxAmount()) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Ngưỡng duyệt Trưởng nhóm phải lớn hơn hoặc bằng ngưỡng tự duyệt (AUTO)");
        }
        if (body.get("rmaEnabled") != null) {
            p.setRmaEnabled(Boolean.parseBoolean(body.get("rmaEnabled").toString()));
        }
        if (body.get("complaintCriticalHours") != null) {
            p.setComplaintCriticalHours(parseInt(body.get("complaintCriticalHours"), "complaintCriticalHours", 1, 720));
        }
        if (body.get("complaintMajorHours") != null) {
            p.setComplaintMajorHours(parseInt(body.get("complaintMajorHours"), "complaintMajorHours", 1, 720));
        }
        if (body.get("complaintMinorHours") != null) {
            p.setComplaintMinorHours(parseInt(body.get("complaintMinorHours"), "complaintMinorHours", 1, 720));
        }
        SystemPolicy saved = repo.save(p);
        syncComplaintSlaRule(Priority.P1, saved.getComplaintCriticalHours() * 60, 15);
        syncComplaintSlaRule(Priority.P2, saved.getComplaintMajorHours() * 60, 60);
        syncComplaintSlaRule(Priority.P3, saved.getComplaintMinorHours() * 60, 120);
        return toMap(saved);
    }

    private void syncComplaintSlaRule(Priority priority, int resolutionMinutes, int defaultFirstResponse) {
        if (slaRules == null) return;
        SlaRule rule = slaRules.findByPriorityAndCategory(priority, "COMPLAINT").orElseGet(() -> {
            SlaRule r = new SlaRule();
            r.setPriority(priority);
            r.setCategory("COMPLAINT");
            r.setFirstResponseMinutes(Math.min(defaultFirstResponse, resolutionMinutes));
            return r;
        });
        rule.setResolutionMinutes(resolutionMinutes);
        if (rule.getFirstResponseMinutes() > resolutionMinutes) {
            rule.setFirstResponseMinutes(Math.max(1, resolutionMinutes / 4));
        }
        slaRules.save(rule);
    }

    public Map<String, Object> toMap(SystemPolicy p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("policyKey", p.getPolicyKey());
        m.put("returnWindowDays", p.getReturnWindowDays());
        m.put("refundAutoMaxAmount", p.getRefundAutoMaxAmount());
        m.put("refundTeamLeadMaxAmount", p.getRefundTeamLeadMaxAmount());
        m.put("rmaEnabled", p.isRmaEnabled());
        m.put("complaintCriticalHours", p.getComplaintCriticalHours());
        m.put("complaintMajorHours", p.getComplaintMajorHours());
        m.put("complaintMinorHours", p.getComplaintMinorHours());
        m.put("updatedAt", p.getUpdatedAt() != null ? p.getUpdatedAt().toString() : null);
        return m;
    }

    private int parseInt(Object raw, String field, int min, int max) {
        try {
            int val = Integer.parseInt(raw.toString().trim());
            if (val < min || val > max) {
                throw new ApiException(HttpStatus.BAD_REQUEST, field + " phải nằm trong khoảng " + min + "–" + max);
            }
            return val;
        } catch (NumberFormatException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, field + " không phải số nguyên hợp lệ");
        }
    }

    private BigDecimal parseNonNegativeAmount(Object raw, String field) {
        try {
            BigDecimal val = new BigDecimal(raw.toString().trim());
            if (val.compareTo(BigDecimal.ZERO) < 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, field + " không được âm");
            }
            return val;
        } catch (NumberFormatException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, field + " không phải số tiền hợp lệ");
        }
    }
}
