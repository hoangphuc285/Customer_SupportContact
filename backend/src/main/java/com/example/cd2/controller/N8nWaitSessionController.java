package com.example.cd2.controller;

import com.example.cd2.entity.N8nWaitSession;
import com.example.cd2.service.N8nWaitSessionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Endpoint cho n8n (L08/L09/L10) dang ky $execution.resumeUrl truoc khi vao node Wait. */
@RestController
@RequestMapping("/api/n8n/wait-sessions")
public class N8nWaitSessionController {

    private final N8nWaitSessionService service;

    public N8nWaitSessionController(N8nWaitSessionService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> register(@RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(service.register(body));
    }

    @GetMapping
    public ResponseEntity<List<N8nWaitSession>> list(@RequestParam(required = false) String status) {
        return ResponseEntity.ok(service.listRecent(status));
    }
}
