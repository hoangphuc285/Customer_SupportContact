package com.example.cd2.controller;

import com.example.cd2.service.ShopSyncService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * API danh rieng cho L17_Shop_Data_Sync trong n8n (xac thuc bang X-API-Key).
 */
@RestController
@RequestMapping("/api/n8n/shop")
public class N8nShopSyncController {

    private final ShopSyncService shopSyncService;

    public N8nShopSyncController(ShopSyncService shopSyncService) {
        this.shopSyncService = shopSyncService;
    }

    /**
     * Upsert hang loat don hang, order_items theo serial va warranties khi don DELIVERED.
     */
    @PutMapping("/orders/bulk")
    public ResponseEntity<Map<String, Object>> bulkUpsertOrders(@RequestBody Object body) {
        return ResponseEntity.ok(shopSyncService.bulkUpsertOrders(body));
    }

    /**
     * Nguon cua hang gia lap cho L17 buoc 5 (ho tro incremental, full, on-demand va phan trang).
     */
    @GetMapping("/external-orders")
    public ResponseEntity<Map<String, Object>> getExternalShopOrders(
            @RequestParam(required = false, defaultValue = "incremental") String mode,
            @RequestParam(required = false) String updatedAfter,
            @RequestParam(required = false) String orderCode,
            @RequestParam(required = false, defaultValue = "1") int page,
            @RequestParam(required = false, defaultValue = "50") int size) {
        return ResponseEntity.ok(shopSyncService.queryExternalShopOrders(mode, updatedAfter, orderCode, page, size));
    }

    /**
     * Them don hang mau vao nguon gia lap de kiem thu hoac trinh dien Demo Data.
     */
    @PostMapping("/external-orders")
    public ResponseEntity<Map<String, Object>> addExternalShopOrders(@RequestBody List<Map<String, Object>> rows) {
        return ResponseEntity.ok(shopSyncService.addExternalShopRows(rows));
    }
}
