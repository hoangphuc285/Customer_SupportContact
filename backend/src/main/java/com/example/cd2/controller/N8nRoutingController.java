package com.example.cd2.controller;

import com.example.cd2.service.RoutingService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * API danh rieng cho L14_Routing_Assignment trong n8n (xac thuc bang X-API-Key).
 */
@RestController
@RequestMapping("/api/n8n")
public class N8nRoutingController {

    private final RoutingService routingService;

    public N8nRoutingController(RoutingService routingService) {
        this.routingService = routingService;
    }

    @GetMapping("/staff/available")
    public ResponseEntity<Map<String, Object>> getAvailableStaff(
            @RequestParam(required = false) String departmentCode,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String skill) {
        return ResponseEntity.ok(routingService.findAvailableStaff(departmentCode, role, skill));
    }

    @PostMapping("/tickets/{id}/assign")
    public ResponseEntity<Map<String, Object>> assignTicket(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(routingService.assignTicket(id, body));
    }
}
