package com.example.cd2.service;

import com.example.cd2.entity.*;
import com.example.cd2.enums.Priority;
import com.example.cd2.enums.StaffRole;
import com.example.cd2.enums.TicketStatus;
import com.example.cd2.exception.ApiException;
import com.example.cd2.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Nghiep vu dinh tuyen & phan cong nhan su cho L14_Routing_Assignment.
 */
@Service
public class RoutingService {

    private static final DateTimeFormatter SQL_DT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final StaffRepository staffRepo;
    private final TicketRepository ticketRepo;
    private final DepartmentRepository departmentRepo;
    private final AuditLogRepository auditLogRepo;

    public RoutingService(
            StaffRepository staffRepo,
            TicketRepository ticketRepo,
            DepartmentRepository departmentRepo,
            AuditLogRepository auditLogRepo) {
        this.staffRepo = staffRepo;
        this.ticketRepo = ticketRepo;
        this.departmentRepo = departmentRepo;
        this.auditLogRepo = auditLogRepo;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> findAvailableStaff(String departmentCode, String role, String skill) {
        String normDept = normalizeUpper(departmentCode);
        String normRole = normalizeUpper(role);
        String normSkill = skill != null ? skill.trim().toLowerCase(Locale.ROOT) : "";

        List<Staff> available = staffRepo.findAvailableOnDutyStaff();
        List<Map<String, Object>> candidates = new ArrayList<>();

        for (Staff s : available) {
            String staffDeptCode = s.getDepartment() != null ? normalizeUpper(s.getDepartment().getCode()) : "";
            if (!normDept.isEmpty() && !normDept.equals(staffDeptCode)) {
                continue;
            }
            if (!normRole.isEmpty() && !matchesRole(s.getRole(), normRole)) {
                continue;
            }

            boolean skillMatched = hasSkill(s.getSkills(), normSkill);
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", s.getId());
            item.put("fullName", s.getFullName());
            item.put("email", s.getEmail());
            item.put("telegramChatId", s.getTelegramChatId());
            item.put("role", s.getRole() != null ? s.getRole().name() : StaffRole.AGENT.name());
            item.put("departmentId", s.getDepartment() != null ? s.getDepartment().getId() : null);
            item.put("departmentCode", staffDeptCode);
            item.put("departmentName", s.getDepartment() != null ? s.getDepartment().getName() : null);
            item.put("skills", s.getSkills() != null ? s.getSkills() : "");
            item.put("skillMatched", skillMatched);
            item.put("currentLoad", s.getCurrentLoad());
            item.put("maxLoad", s.getMaxLoad());
            item.put("onDuty", s.isOnDuty());
            candidates.add(item);
        }

        candidates.sort(Comparator
                .comparingInt((Map<String, Object> m) -> ((Number) m.get("currentLoad")).intValue())
                .thenComparing((Map<String, Object> m) -> !Boolean.TRUE.equals(m.get("skillMatched")))
                .thenComparingLong(m -> ((Number) m.get("id")).longValue()));

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("candidates", candidates);
        res.put("count", candidates.size());
        res.put("departmentCode", normDept);
        res.put("role", normRole);
        res.put("skill", normSkill);
        return res;
    }

    @Transactional
    public Map<String, Object> assignTicket(Long ticketId, Map<String, Object> body) {
        if (ticketId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thieu ticketId");
        }
        if (body == null || body.get("staffId") == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thieu staffId");
        }

        Long staffId;
        try {
            staffId = Long.valueOf(body.get("staffId").toString().trim());
        } catch (NumberFormatException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "staffId khong hop le");
        }

        Ticket ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay ticket id=" + ticketId));
        Staff newStaff = staffRepo.findById(staffId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Khong tim thay staff id=" + staffId));

        if (!newStaff.isActive()) {
            throw new ApiException(HttpStatus.CONFLICT, "Nhan vien khong hoat dong: " + newStaff.getFullName());
        }

        Staff oldStaff = ticket.getAssignee();
        Long previousAssigneeId = oldStaff != null ? oldStaff.getId() : null;

        if (ticket.getStatus() == TicketStatus.CLOSED) {
            throw new ApiException(HttpStatus.CONFLICT, "Không thể phân công lại ticket đã đóng");
        }
        if (oldStaff == null || !oldStaff.getId().equals(newStaff.getId())) {
            if (oldStaff != null) {
                staffRepo.decrementLoad(oldStaff.getId());
            }
            staffRepo.incrementLoad(newStaff.getId());
        }

        ticket.setAssignee(newStaff);

        String deptCode = body.get("departmentCode") != null ? normalizeUpper(body.get("departmentCode").toString()) : "";
        Department targetDept = !deptCode.isEmpty()
                ? departmentRepo.findFirstByCodeOrderByIdAsc(deptCode).orElse(newStaff.getDepartment())
                : newStaff.getDepartment();
        if (targetDept != null) {
            ticket.setDepartment(targetDept);
        }

        String priorityStr = body.get("priority") != null ? normalizeUpper(body.get("priority").toString()) : "";
        if (!priorityStr.isEmpty()) {
            try {
                ticket.setPriority(Priority.valueOf(priorityStr));
            } catch (IllegalArgumentException ignored) {
            }
        }

        Instant parsedDueAt = parseInstant(body.get("dueAt"));
        if (parsedDueAt != null) {
            ticket.setDueAt(parsedDueAt);
        }

        String reason = body.get("reason") != null ? normalizeUpper(body.get("reason").toString()) : "NEW";
        if (ticket.getStatus() == TicketStatus.NEW) {
            ticket.setStatus(TicketStatus.OPEN);
        }
        if ("FRAUD".equals(reason) || "FRAUD_SUSPECTED".equals(reason) || "RISK".equals(reason) || "CSAT_LOW".equals(reason)) {
            ticket.setNeedHumanReview(true);
        }

        ticketRepo.save(ticket);

        Map<String, Object> auditDetail = new LinkedHashMap<>();
        auditDetail.put("ticketCode", ticket.getTicketCode());
        auditDetail.put("previousStaffId", previousAssigneeId);
        auditDetail.put("staffId", newStaff.getId());
        auditDetail.put("staffName", newStaff.getFullName());
        auditDetail.put("departmentCode", targetDept != null ? targetDept.getCode() : null);
        auditDetail.put("priority", ticket.getPriority() != null ? ticket.getPriority().name() : null);
        auditDetail.put("dueAt", ticket.getDueAt() != null ? ticket.getDueAt().toString() : null);
        auditDetail.put("reason", reason);

        AuditLog log = new AuditLog();
        log.setWorkflow("L14_Routing");
        log.setEntityType("ticket");
        log.setEntityId(ticket.getId());
        log.setAction("ASSIGNED_TX");
        log.setActor("SYSTEM");
        log.setDetail(auditDetail);
        auditLogRepo.save(log);

        Map<String, Object> assigneeDto = new LinkedHashMap<>();
        assigneeDto.put("id", newStaff.getId());
        assigneeDto.put("fullName", newStaff.getFullName());
        assigneeDto.put("email", newStaff.getEmail());
        assigneeDto.put("telegramChatId", newStaff.getTelegramChatId());
        assigneeDto.put("role", newStaff.getRole() != null ? newStaff.getRole().name() : null);
        assigneeDto.put("currentLoad", newStaff.getCurrentLoad());
        assigneeDto.put("maxLoad", newStaff.getMaxLoad());

        Map<String, Object> deptDto = new LinkedHashMap<>();
        if (targetDept != null) {
            deptDto.put("id", targetDept.getId());
            deptDto.put("code", targetDept.getCode());
            deptDto.put("name", targetDept.getName());
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("ticketId", ticket.getId());
        res.put("ticketCode", ticket.getTicketCode());
        res.put("previousAssigneeId", previousAssigneeId);
        res.put("assignee", assigneeDto);
        res.put("department", deptDto);
        res.put("priority", ticket.getPriority() != null ? ticket.getPriority().name() : null);
        res.put("dueAt", ticket.getDueAt() != null ? ticket.getDueAt().toString() : null);
        res.put("reason", reason);
        return res;
    }

    private boolean matchesRole(StaffRole actual, String requestedRole) {
        if (actual == null || requestedRole.isEmpty()) {
            return true;
        }
        if ("AGENT".equals(requestedRole)) {
            return actual == StaffRole.AGENT || actual == StaffRole.TECHNICIAN || actual == StaffRole.LEGAL;
        }
        return actual.name().equalsIgnoreCase(requestedRole);
    }

    private boolean hasSkill(String skillsCsv, String targetSkill) {
        if (targetSkill == null || targetSkill.isEmpty() || skillsCsv == null || skillsCsv.isBlank()) {
            return false;
        }
        for (String token : skillsCsv.split(",")) {
            if (token.trim().equalsIgnoreCase(targetSkill)) {
                return true;
            }
        }
        return false;
    }

    private Instant parseInstant(Object raw) {
        if (raw == null) {
            return null;
        }
        String text = raw.toString().trim();
        if (text.isEmpty() || "null".equalsIgnoreCase(text)) {
            return null;
        }
        try {
            return Instant.parse(text);
        } catch (Exception ignored) {
        }
        try {
            return LocalDateTime.parse(text, SQL_DT).toInstant(ZoneOffset.UTC);
        } catch (Exception ignored) {
            return null;
        }
    }

    private String normalizeUpper(String raw) {
        return raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    }
}
