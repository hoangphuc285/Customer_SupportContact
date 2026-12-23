package com.example.cd2.controller;

import com.example.cd2.dto.NotificationDto;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.NotificationEventType;
import com.example.cd2.enums.NotificationStatus;
import com.example.cd2.exception.ApiException;
import com.example.cd2.security.AccountPrincipal;
import com.example.cd2.service.NotificationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    private boolean isStaff(AccountPrincipal p) {
        return p != null && p.getRole() != null && p.getRole() != AccountRole.CUSTOMER;
    }

    private Long resolveOwnedCustomerId(AccountPrincipal p, Long requestedId) {
        if (p == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Yêu cầu đăng nhập");
        if (isStaff(p)) return requestedId;
        if (p.getCustomerId() == null) throw new ApiException(HttpStatus.FORBIDDEN, "Không có hồ sơ khách hàng");
        return p.getCustomerId();
    }

    // ==========================================
    // 1. CỔNG KHÁCH HÀNG (CUSTOMER PORTAL)
    // ==========================================

    @GetMapping("/portal/notifications")
    public ResponseEntity<List<NotificationDto>> getCustomerNotifications(
            @AuthenticationPrincipal AccountPrincipal p,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) String email) {
        Long cId = resolveOwnedCustomerId(p, customerId);
        String mail = isStaff(p) ? email : null;
        return ResponseEntity.ok(notificationService.getCustomerNotifications(cId, mail));
    }

    @PatchMapping("/portal/notifications/{id}/read")
    public ResponseEntity<Map<String, Object>> markAsRead(
            @AuthenticationPrincipal AccountPrincipal p,
            @PathVariable Long id,
            @RequestParam(required = false) Long customerId) {
        Long cId = resolveOwnedCustomerId(p, customerId);
        return ResponseEntity.ok(notificationService.markAsRead(id, cId));
    }

    @PatchMapping("/portal/notifications/preferences")
    public ResponseEntity<Map<String, Object>> updatePreferences(
            @AuthenticationPrincipal AccountPrincipal p,
            @RequestBody Map<String, Object> body,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) String email) {
        boolean optOut = body != null && Boolean.TRUE.equals(body.get("notifyOptOut"));
        Long requestedId = customerId;
        if (requestedId == null && body != null && body.get("customerId") != null) {
            try { requestedId = Long.parseLong(body.get("customerId").toString()); } catch (Exception ignored) {}
        }
        Long cId = resolveOwnedCustomerId(p, requestedId);
        String mail = isStaff(p)
                ? (email != null ? email : (body != null && body.get("email") != null ? body.get("email").toString() : null))
                : null;
        return ResponseEntity.ok(notificationService.updateCustomerOptOut(cId, mail, optOut));
    }

    // ==========================================
    // 2. CỔNG NHÂN VIÊN & QUẢN TRỊ (STAFF / ADMIN)
    // ==========================================

    @GetMapping("/staff/notifications")
    public ResponseEntity<Map<String, Object>> getStaffNotifications(
            @RequestParam(required = false) NotificationStatus status,
            @RequestParam(required = false) NotificationEventType eventType) {
        return ResponseEntity.ok(notificationService.getStaffNotificationsOverview(status, eventType));
    }

    @PostMapping({"/staff/notifications/trigger", "/notifications/trigger"})
    public ResponseEntity<Map<String, Object>> triggerScan(
            @AuthenticationPrincipal AccountPrincipal p,
            @RequestBody(required = false) Map<String, Object> body) {
        String actor = (p != null && p.getUsername() != null) ? p.getUsername()
                : ((body != null && body.get("actor") != null) ? body.get("actor").toString() : "STAFF_PORTAL");
        return ResponseEntity.ok(notificationService.triggerNotificationScan(actor, body));
    }

    // ==========================================
    // 3. TIẾP NHẬN SỰ KIỆN WEBHOOK (N8N HOẶC LUỒNG KHÁC)
    // ==========================================

    @PostMapping({"/notifications/events", "/staff/notifications/events"})
    public ResponseEntity<Map<String, Object>> handleEvent(
            @RequestBody Map<String, Object> eventData) {
        return ResponseEntity.ok(notificationService.handleWebhookEvent(eventData));
    }
}
