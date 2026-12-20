package com.example.cd2.controller;

import com.example.cd2.entity.HealthCheck;
import com.example.cd2.repository.HealthCheckRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * API phục vụ xem trạng thái sức khỏe hệ thống & tỷ lệ uptime (L00 / L12).
 */
@RestController
@RequestMapping("/api")
public class HealthCheckController {

    private final HealthCheckRepository healthCheckRepository;

    public HealthCheckController(HealthCheckRepository healthCheckRepository) {
        this.healthCheckRepository = healthCheckRepository;
    }

    @GetMapping("/staff/health-checks")
    public ResponseEntity<Map<String, Object>> getHealthSummary(
            @RequestParam(defaultValue = "24") int hours) {
        Instant since = Instant.now().minus(hours, ChronoUnit.HOURS);
        List<HealthCheck> recent = healthCheckRepository.findByCheckedAtAfterOrderByCheckedAtDesc(since);

        Map<String, List<HealthCheck>> byComp = new LinkedHashMap<>();
        for (HealthCheck hc : recent) {
            byComp.computeIfAbsent(hc.getComponent(), k -> new ArrayList<>()).add(hc);
        }

        List<Map<String, Object>> components = new ArrayList<>();
        for (Map.Entry<String, List<HealthCheck>> entry : byComp.entrySet()) {
            List<HealthCheck> list = entry.getValue();
            long okCount = list.stream().filter(x -> !"DOWN".equalsIgnoreCase(x.getStatus())).count();
            double uptimePct = list.isEmpty() ? 100.0 : Math.round((okCount * 10000.0 / list.size())) / 100.0;
            HealthCheck latest = list.get(0);

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("component", entry.getKey());
            item.put("latestStatus", latest.getStatus());
            item.put("latestLatencyMs", latest.getLatencyMs());
            item.put("latestCheckedAt", latest.getCheckedAt().toString());
            item.put("latestMessage", latest.getMessage());
            item.put("uptimePercent", uptimePct);
            item.put("totalChecks", list.size());
            components.add(item);
        }

        return ResponseEntity.ok(Map.of(
                "windowHours", hours,
                "components", components
        ));
    }
}
