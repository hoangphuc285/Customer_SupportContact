package com.example.cd2.controller;

import com.example.cd2.service.FraudDetectionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * API cho Luong 20 (L20_Fraud_Abuse_Detection).
 */
@RestController
public class N8nFraudController {

    private final FraudDetectionService fraudService;

    public N8nFraudController(FraudDetectionService fraudService) {
        this.fraudService = fraudService;
    }

    /** n8n L20 ghi tin hieu gian lan vao fraud_signals va cap nhat fraud_flag. */
    @PostMapping("/api/n8n/fraud-signals")
    public ResponseEntity<Map<String, Object>> recordFraudSignals(@RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(fraudService.recordFraudSignals(body));
    }

    /** Giao dien quan ly xem danh sach tin hieu gian lan. */
    @GetMapping("/api/staff/fraud-signals")
    public ResponseEntity<List<Map<String, Object>>> listFraudSignals(
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) Long refundId) {
        return ResponseEntity.ok(fraudService.listSignals(customerId, refundId));
    }

    /** Quan ly cap nhat trang thai tin hieu (REVIEWED / CONFIRMED / DISMISSED). */
    @PatchMapping("/api/staff/fraud-signals/{id}")
    public ResponseEntity<Map<String, Object>> updateSignalStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(fraudService.updateSignalStatus(id, body != null ? body.get("status") : null));
    }
}
