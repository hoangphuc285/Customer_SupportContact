package com.example.cd2.controller;

import com.example.cd2.dto.MeResponse;
import com.example.cd2.dto.StaffCreateRequest;
import com.example.cd2.service.AdminService;
import com.example.cd2.service.GeminiKeyPoolService;
import com.example.cd2.service.SystemPolicyService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;
    private final GeminiKeyPoolService geminiKeyPool;
    private final SystemPolicyService policyService;

    public AdminController(AdminService adminService, GeminiKeyPoolService geminiKeyPool, SystemPolicyService policyService) {
        this.adminService = adminService;
        this.geminiKeyPool = geminiKeyPool;
        this.policyService = policyService;
    }

    // ==========================================
    // 1. STATS & DEPARTMENTS
    // ==========================================
    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats() {
        return ResponseEntity.ok(adminService.getAdminStats());
    }

    @GetMapping("/departments")
    public ResponseEntity<List<Map<String, Object>>> getDepartments() {
        return ResponseEntity.ok(adminService.getDepartments());
    }

    // ==========================================
    // 2. STAFF MANAGEMENT & ROLES
    // ==========================================
    @GetMapping("/staff")
    public ResponseEntity<List<Map<String, Object>>> getAllStaff() {
        return ResponseEntity.ok(adminService.getAllStaff());
    }

    @PostMapping("/staff")
    public ResponseEntity<MeResponse> createStaff(@Valid @RequestBody StaffCreateRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createStaff(req));
    }

    @PutMapping("/staff/{id}")
    public ResponseEntity<Map<String, Object>> updateStaff(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(adminService.updateStaff(id, body));
    }

    @PutMapping("/staff/{id}/role")
    public ResponseEntity<Map<String, Object>> changeRole(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String role = body.get("role");
        return ResponseEntity.ok(adminService.changeRole(id, role));
    }

    @PostMapping("/staff/{id}/toggle-status")
    public ResponseEntity<Map<String, Object>> toggleStatus(@PathVariable Long id) {
        return ResponseEntity.ok(adminService.toggleStaffStatus(id));
    }

    @PatchMapping("/staff/{id}/capacity")
    public ResponseEntity<Map<String, Object>> updateCapacity(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminService.updateStaffCapacity(id, body));
    }

    // ==========================================
    // 3. SLA RULES CRUD
    // ==========================================
    @GetMapping("/sla-rules")
    public ResponseEntity<List<Map<String, Object>>> getSlaRules() {
        return ResponseEntity.ok(adminService.getSlaRules());
    }

    @PostMapping("/sla-rules")
    public ResponseEntity<Map<String, Object>> createSlaRule(@RequestBody Map<String, Object> body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createSlaRule(body));
    }

    @PutMapping("/sla-rules/{id}")
    public ResponseEntity<Map<String, Object>> updateSlaRule(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminService.updateSlaRule(id, body));
    }

    @DeleteMapping("/sla-rules/{id}")
    public ResponseEntity<Void> deleteSlaRule(@PathVariable Long id) {
        adminService.deleteSlaRule(id);
        return ResponseEntity.noContent().build();
    }

    // ==========================================
    // 4. GEMINI KEY POOL MONITOR & COOLDOWN RESET
    // ==========================================
    @GetMapping("/gemini-pool")
    public ResponseEntity<Map<String, Object>> getGeminiKeyPoolStatus() {
        return ResponseEntity.ok(geminiKeyPool.getStatusSnapshot());
    }

    @PostMapping("/gemini-pool/reset")
    public ResponseEntity<Map<String, Object>> resetGeminiKeyPoolCooldowns() {
        geminiKeyPool.resetAllCooldowns();
        return ResponseEntity.ok(geminiKeyPool.getStatusSnapshot());
    }

    // ==========================================
    // 5. SYSTEM POLICIES (RETURN WINDOW, APPROVAL THRESHOLDS, RMA, COMPLAINT SLA)
    // ==========================================
    @GetMapping("/policies")
    public ResponseEntity<Map<String, Object>> getPolicies() {
        return ResponseEntity.ok(policyService.toMap(policyService.getPolicy()));
    }

    @PutMapping("/policies")
    public ResponseEntity<Map<String, Object>> updatePolicies(@RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(policyService.updatePolicy(body));
    }
}
