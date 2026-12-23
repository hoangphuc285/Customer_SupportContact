package com.example.cd2.service;

import com.example.cd2.entity.*;
import com.example.cd2.enums.OrderStatus;
import com.example.cd2.enums.WarrantyStatus;
import com.example.cd2.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Luồng 17: L17_Shop_Data_Sync — Đồng bộ đơn hàng, sản phẩm có serial và phiếu bảo hành.
 */
@Service
public class ShopSyncService {

    private static final Logger log = LoggerFactory.getLogger(ShopSyncService.class);
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter SQL_DT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final CustomerOrderRepository orderRepo;
    private final OrderItemRepository orderItemRepo;
    private final WarrantyRepository warrantyRepo;
    private final CustomerRepository customerRepo;
    private final AuditLogRepository auditLogRepo;
    private final TransactionTemplate perOrderTx;

    // Nguồn dữ liệu giả lập đại diện hệ thống cửa hàng bên ngoài (dùng cho incremental / full / on-demand / demo)
    private final CopyOnWriteArrayList<Map<String, Object>> externalShopRows = new CopyOnWriteArrayList<>();

    public ShopSyncService(
            CustomerOrderRepository orderRepo,
            OrderItemRepository orderItemRepo,
            WarrantyRepository warrantyRepo,
            CustomerRepository customerRepo,
            AuditLogRepository auditLogRepo,
            PlatformTransactionManager transactionManager) {
        this.orderRepo = orderRepo;
        this.orderItemRepo = orderItemRepo;
        this.warrantyRepo = warrantyRepo;
        this.customerRepo = customerRepo;
        this.auditLogRepo = auditLogRepo;
        this.perOrderTx = new TransactionTemplate(transactionManager);
        this.perOrderTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        seedExternalMockRows();
    }

    /**
     * Upsert hàng loạt đơn hàng từ L17 (PUT /api/n8n/shop/orders/bulk).
     * Mỗi đơn chạy trong 1 transaction riêng để lỗi 1 đơn không làm hỏng cả lô.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> bulkUpsertOrders(Object rawBody) {
        List<Map<String, Object>> ordersList = extractOrdersList(rawBody);
        String defaultSource = (rawBody instanceof Map<?, ?> m && m.get("source") != null)
                ? String.valueOf(m.get("source")).trim()
                : "EXTERNAL_SHOP_API";

        int created = 0;
        int updated = 0;
        int skipped = 0;
        int failed = 0;
        List<Map<String, Object>> errors = new ArrayList<>();
        List<String> processedOrderCodes = new ArrayList<>();
        List<String> createdOrderCodes = new ArrayList<>();
        List<String> updatedOrderCodes = new ArrayList<>();

        for (int i = 0; i < ordersList.size(); i++) {
            Map<String, Object> orderPayload = ordersList.get(i);
            String rawCode = firstString(orderPayload, "orderCode", "order_code");
            final int idx = i;
            try {
                UpsertOutcome outcome = perOrderTx.execute(status -> upsertSingleOrder(orderPayload, defaultSource));
                if (outcome == null) {
                    skipped++;
                    continue;
                }
                processedOrderCodes.add(outcome.orderCode());
                if (outcome.created()) {
                    created++;
                    createdOrderCodes.add(outcome.orderCode());
                } else {
                    updated++;
                    updatedOrderCodes.add(outcome.orderCode());
                }
            } catch (Exception ex) {
                failed++;
                log.warn("[L17_Shop_Data_Sync] Lỗi upsert đơn index={}, orderCode={}: {}", idx, rawCode, ex.getMessage());
                Map<String, Object> err = new LinkedHashMap<>();
                err.put("index", idx);
                err.put("orderCode", rawCode);
                err.put("error", ex.getMessage());
                errors.add(err);
            }
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("created", created);
        res.put("updated", updated);
        res.put("skipped", skipped);
        res.put("failed", failed);
        res.put("total", ordersList.size());
        res.put("errors", errors);
        res.put("processedOrderCodes", processedOrderCodes);
        res.put("createdOrderCodes", createdOrderCodes);
        res.put("updatedOrderCodes", updatedOrderCodes);
        return res;
    }

    private UpsertOutcome upsertSingleOrder(Map<String, Object> payload, String defaultSource) {
        if (payload == null) {
            throw new IllegalArgumentException("Payload đơn hàng rỗng");
        }

        String orderCode = normalizeOrderCode(firstString(payload, "orderCode", "order_code"));
        if (orderCode.isEmpty()) {
            throw new IllegalArgumentException("Thiếu orderCode");
        }

        BigDecimal totalAmount = parseBigDecimal(firstNonNull(payload, "totalAmount", "total_amount"));
        if (totalAmount == null || totalAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Thiếu hoặc sai totalAmount cho đơn " + orderCode);
        }

        Instant orderedAt = parseInstant(firstNonNull(payload, "orderedAt", "ordered_at"));
        if (orderedAt == null) {
            throw new IllegalArgumentException("Thiếu hoặc sai orderedAt cho đơn " + orderCode);
        }

        Customer customer = resolveOrCreateCustomer(payload, orderCode);

        Optional<CustomerOrder> existingOpt = orderRepo.findByOrderCode(orderCode);
        boolean isNew = existingOpt.isEmpty();
        CustomerOrder order = existingOpt.orElseGet(CustomerOrder::new);

        order.setOrderCode(orderCode);
        if (!isNew && order.getCustomer() != null && customer != null
                && !order.getCustomer().getId().equals(customer.getId())) {
            log.warn("[L17] Bỏ qua đổi chủ đơn hàng {} từ customer#{} sang customer#{}",
                    orderCode, order.getCustomer().getId(), customer.getId());
        } else {
            order.setCustomer(customer);
        }

        OrderStatus incomingStatus = parseOrderStatus(firstString(payload, "status"));
        // Quy tắc quan trọng: KHÔNG ghi đè trạng thái REFUNDED/CANCELLED do nghiệp vụ nội bộ đặt
        if (!isNew && order.getStatus() == OrderStatus.REFUNDED && incomingStatus != OrderStatus.REFUNDED) {
            log.info("[L17] Giữ nguyên trạng thái REFUNDED cho đơn {} (nguồn báo {})", orderCode, incomingStatus);
        } else if (!isNew && order.getStatus() == OrderStatus.CANCELLED && incomingStatus != OrderStatus.CANCELLED) {
            log.info("[L17] Giữ nguyên trạng thái CANCELLED cho đơn {} (nguồn báo {})", orderCode, incomingStatus);
        } else {
            order.setStatus(incomingStatus);
        }

        order.setTotalAmount(totalAmount);

        BigDecimal shippingFee = parseBigDecimal(firstNonNull(payload, "shippingFee", "shipping_fee"));
        order.setShippingFee(shippingFee != null ? shippingFee : BigDecimal.ZERO);

        String paymentMethod = firstString(payload, "paymentMethod", "payment_method");
        if (!paymentMethod.isEmpty()) {
            order.setPaymentMethod(paymentMethod);
        }

        order.setOrderedAt(orderedAt);

        Instant deliveredAt = parseInstant(firstNonNull(payload, "deliveredAt", "delivered_at"));
        if (deliveredAt != null) {
            order.setDeliveredAt(deliveredAt);
        } else if (order.getStatus() == OrderStatus.DELIVERED && order.getDeliveredAt() == null) {
            order.setDeliveredAt(Instant.now());
        }

        Instant expectedDeliveryAt = parseInstant(firstNonNull(payload, "expectedDeliveryAt", "expected_delivery_at"));
        if (expectedDeliveryAt != null) {
            order.setExpectedDeliveryAt(expectedDeliveryAt);
        }

        String trackingCode = firstString(payload, "trackingCode", "tracking_code");
        if (!trackingCode.isEmpty()) {
            order.setTrackingCode(trackingCode);
        }

        String externalId = firstString(payload, "externalId", "external_id");
        if (!externalId.isEmpty()) {
            order.setExternalId(externalId);
        }

        String source = firstString(payload, "source");
        order.setSource(!source.isEmpty() ? source : defaultSource);
        order.setLastSyncedAt(Instant.now());

        CustomerOrder savedOrder = orderRepo.save(order);

        // Upsert các sản phẩm trong đơn
        List<Map<String, Object>> itemsPayload = extractItemsList(payload.get("items"));
        List<OrderItem> existingItems = isNew ? List.of() : orderItemRepo.findByOrderId(savedOrder.getId());

        for (Map<String, Object> itemMap : itemsPayload) {
            OrderItem savedItem = upsertOrderItem(savedOrder, existingItems, itemMap);
            if (savedOrder.getStatus() == OrderStatus.DELIVERED
                    && savedItem.getSerialNumber() != null
                    && !savedItem.getSerialNumber().isBlank()
                    && savedItem.getWarrantyMonths() > 0) {
                upsertWarranty(savedOrder, savedItem, customer);
            }
        }

        return new UpsertOutcome(orderCode, isNew);
    }

    @SuppressWarnings("unchecked")
    private Customer resolveOrCreateCustomer(Map<String, Object> payload, String orderCode) {
        Map<String, Object> custMap = payload.get("customer") instanceof Map<?, ?> m
                ? (Map<String, Object>) m
                : Collections.emptyMap();

        String rawPhone = !firstString(custMap, "phone").isEmpty()
                ? firstString(custMap, "phone")
                : firstString(payload, "customerPhone", "customer_phone", "phone");
        String phone = normalizePhone(rawPhone);

        String rawEmail = !firstString(custMap, "email").isEmpty()
                ? firstString(custMap, "email")
                : firstString(payload, "customerEmail", "customer_email", "email");
        String email = normalizeEmail(rawEmail);

        String fullName = !firstString(custMap, "fullName", "full_name", "name").isEmpty()
                ? firstString(custMap, "fullName", "full_name", "name")
                : firstString(payload, "customerName", "customer_name");

        Optional<Customer> found = Optional.empty();
        if (!phone.isEmpty()) {
            found = customerRepo.findFirstByPhoneOrderByIdAsc(phone);
        }
        if (found.isEmpty() && !email.isEmpty()) {
            found = customerRepo.findFirstByEmailOrderByIdAsc(email);
        }

        if (found.isPresent()) {
            Customer c = found.get();
            boolean dirty = false;
            if ((c.getFullName() == null || c.getFullName().isBlank()) && !fullName.isEmpty()) {
                c.setFullName(fullName);
                dirty = true;
            }
            if ((c.getPhone() == null || c.getPhone().isBlank()) && !phone.isEmpty()) {
                c.setPhone(phone);
                dirty = true;
            }
            if ((c.getEmail() == null || c.getEmail().isBlank()) && !email.isEmpty()) {
                c.setEmail(email);
                dirty = true;
            }
            return dirty ? customerRepo.save(c) : c;
        }

        if (phone.isEmpty() && email.isEmpty() && fullName.isEmpty()) {
            throw new IllegalArgumentException("Thiếu thông tin khách hàng (phone/email/fullName) cho đơn " + orderCode);
        }

        Customer created = new Customer();
        created.setFullName(!fullName.isEmpty() ? fullName : (!phone.isEmpty() ? "Khách " + phone : email));
        created.setPhone(!phone.isEmpty() ? phone : null);
        created.setEmail(!email.isEmpty() ? email : null);
        created.setPreferredLanguage("vi");
        created.setVip(false);
        created.setNotifyOptOut(false);
        return customerRepo.save(created);
    }

    private OrderItem upsertOrderItem(CustomerOrder order, List<OrderItem> existingItems, Map<String, Object> itemMap) {
        String productName = firstString(itemMap, "productName", "product_name", "name");
        if (productName.isEmpty()) {
            productName = "Sản phẩm VKU Store";
        }
        String sku = firstString(itemMap, "sku");
        String serial = normalizeSerial(firstString(itemMap, "serialNumber", "serial_number", "serial"));
        int quantity = parsePositiveInt(firstNonNull(itemMap, "quantity", "qty"), 1);
        BigDecimal unitPrice = parseBigDecimal(firstNonNull(itemMap, "unitPrice", "unit_price", "price"));
        if (unitPrice == null) {
            unitPrice = order.getTotalAmount();
        }
        int warrantyMonths = parseNonNegativeInt(firstNonNull(itemMap, "warrantyMonths", "warranty_months"), 12);

        OrderItem item = null;
        if (!serial.isEmpty()) {
            Optional<OrderItem> bySerial = orderItemRepo.findBySerialNumber(serial);
            if (bySerial.isPresent()) {
                OrderItem found = bySerial.get();
                if (!found.getOrder().getId().equals(order.getId())) {
                    throw new IllegalArgumentException(
                            "Serial " + serial + " đã thuộc đơn khác (" + found.getOrder().getOrderCode() + ")");
                }
                item = found;
            }
        } else if (!existingItems.isEmpty()) {
            for (OrderItem ex : existingItems) {
                boolean sameSku = !sku.isEmpty() && sku.equalsIgnoreCase(ex.getSku());
                boolean sameName = sku.isEmpty() && productName.equalsIgnoreCase(ex.getProductName());
                if ((sameSku || sameName) && (ex.getSerialNumber() == null || ex.getSerialNumber().isBlank())) {
                    item = ex;
                    break;
                }
            }
        }

        if (item == null) {
            item = new OrderItem();
            item.setOrder(order);
        }

        item.setProductName(productName);
        item.setSku(!sku.isEmpty() ? sku : null);
        item.setSerialNumber(!serial.isEmpty() ? serial : null);
        item.setQuantity(quantity);
        item.setUnitPrice(unitPrice);
        item.setWarrantyMonths(warrantyMonths);
        return orderItemRepo.save(item);
    }

    private void upsertWarranty(CustomerOrder order, OrderItem item, Customer customer) {
        String serial = item.getSerialNumber();
        Instant baseInstant = order.getDeliveredAt() != null ? order.getDeliveredAt() : order.getOrderedAt();
        LocalDate startDate = baseInstant.atZone(VN_ZONE).toLocalDate();
        LocalDate endDate = startDate.plusMonths(item.getWarrantyMonths());

        Warranty warranty = warrantyRepo.findBySerialNumber(serial).orElseGet(Warranty::new);
        if (warranty.getId() != null && warranty.getCustomer() != null && customer != null
                && !warranty.getCustomer().getId().equals(customer.getId())) {
            log.warn("[L17] Bỏ qua đổi chủ bảo hành {} từ customer#{} sang customer#{}",
                    serial, warranty.getCustomer().getId(), customer.getId());
            return;
        }
        warranty.setOrderItem(item);
        warranty.setCustomer(customer);
        warranty.setSerialNumber(serial);
        warranty.setStartDate(startDate);
        warranty.setEndDate(endDate);
        if (warranty.getId() == null) {
            warranty.setStatus(WarrantyStatus.ACTIVE);
        } else if (warranty.getStatus() == null) {
            warranty.setStatus(WarrantyStatus.ACTIVE);
        }
        warrantyRepo.save(warranty);
    }

    /**
     * API nguồn cửa hàng giả lập (GET /api/n8n/shop/external-orders) phục vụ bước 5 của L17.
     */
    public Map<String, Object> queryExternalShopOrders(String mode, String updatedAfter, String orderCode, int page, int size) {
        String normMode = mode != null ? mode.trim().toLowerCase(Locale.ROOT) : "incremental";
        String normCode = normalizeOrderCode(orderCode);
        Instant cutoff = parseInstant(updatedAfter);

        List<Map<String, Object>> filtered = new ArrayList<>();
        for (Map<String, Object> row : externalShopRows) {
            if ("on-demand".equals(normMode)) {
                String rowCode = normalizeOrderCode(firstString(row, "order_code", "orderCode"));
                if (!normCode.isEmpty() && !normCode.equals(rowCode)) {
                    continue;
                }
            } else if ("incremental".equals(normMode) && cutoff != null) {
                Instant rowUpdated = parseInstant(firstNonNull(row, "updated_at", "updatedAt", "ordered_at"));
                if (rowUpdated != null && !rowUpdated.isAfter(cutoff)) {
                    continue;
                }
            }
            filtered.add(row);
        }

        int safeSize = Math.max(1, Math.min(size, 200));
        int safePage = Math.max(1, page);
        int fromIdx = (safePage - 1) * safeSize;
        List<Map<String, Object>> pageItems = fromIdx < filtered.size()
                ? filtered.subList(fromIdx, Math.min(fromIdx + safeSize, filtered.size()))
                : List.of();
        boolean hasMore = fromIdx + safeSize < filtered.size();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("items", pageItems);
        res.put("page", safePage);
        res.put("size", safeSize);
        res.put("total", filtered.size());
        res.put("hasMore", hasMore);
        res.put("mode", normMode);
        res.put("source", "EXTERNAL_SHOP_API");
        return res;
    }

    /**
     * Cho phép thêm đơn hàng mẫu vào nguồn giả lập để kiểm thử hoặc thuyết trình Demo Data.
     */
    public Map<String, Object> addExternalShopRows(List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            return Map.of("added", 0, "totalSourceRows", externalShopRows.size());
        }
        int added = 0;
        for (Map<String, Object> row : rows) {
            if (row != null && !row.isEmpty()) {
                Map<String, Object> copy = new LinkedHashMap<>(row);
                copy.putIfAbsent("updated_at", Instant.now().toString());
                externalShopRows.add(copy);
                added++;
            }
        }
        return Map.of("added", added, "totalSourceRows", externalShopRows.size());
    }

    private void seedExternalMockRows() {
        Instant now = Instant.now();
        // Đơn DH-2001: khớp ca kiểm thử nhanh mục 6 (chưa có trong DB hỗ trợ cho tới khi chạy L17)
        externalShopRows.add(mockRow(
                "EXT-2001-1", "DH-2001", "Trần Thị Minh", "+84988112233", "MINH.TRAN@Example.com",
                "Đã giao", "3,290,000 đ", "0", "VNPAY",
                now.minus(Duration.ofDays(3)).toString(),
                now.minus(Duration.ofDays(1)).toString(),
                now.minus(Duration.ofDays(1)).toString(),
                "GHN-200199VN",
                "Chuột không dây Logitech MX Master 3S", "LOGI-MX3S", "  sn-mx3s-2026-01 ", 1, "2,490,000", 24,
                now.minus(Duration.ofHours(2)).toString()
        ));
        externalShopRows.add(mockRow(
                "EXT-2001-2", "DH-2001", "Trần Thị Minh", "+84988112233", "MINH.TRAN@Example.com",
                "Đã giao", "3,290,000 đ", "0", "VNPAY",
                now.minus(Duration.ofDays(3)).toString(),
                now.minus(Duration.ofDays(1)).toString(),
                now.minus(Duration.ofDays(1)).toString(),
                "GHN-200199VN",
                "Đế tản nhiệt nhôm VKU Stand", "VKU-STAND-01", " sn-stand-2026-02 ", 1, "800,000", 12,
                now.minus(Duration.ofHours(2)).toString()
        ));
        // Đơn DH-2002: đang giao
        externalShopRows.add(mockRow(
                "EXT-2002-1", "DH-2002", "Lê Hoàng Nam", "0905123456", "nam.le@example.com",
                "Đang giao", "1.850.000", "30000", "COD",
                now.minus(Duration.ofDays(2)).toString(),
                null,
                now.plus(Duration.ofDays(1)).toString(),
                "JNT-200288VN",
                "Bàn phím cơ Keychron K2 Pro", "KEY-K2PRO", "SN-K2PRO-2026-88", 1, "1.820.000", 12,
                now.minus(Duration.ofHours(1)).toString()
        ));
        // Đơn DH-2003: đã thanh toán
        externalShopRows.add(mockRow(
                "EXT-2003-1", "DH-2003", "Nguyễn Văn An", "+84912345678", "customer@example.com",
                "Đã thanh toán", "590000", "0", "MOMO",
                now.minus(Duration.ofHours(12)).toString(),
                null,
                now.plus(Duration.ofDays(2)).toString(),
                null,
                "Cáp USB-C Thunderbolt 4 Anker", "ANK-TB4-100", "SN-ANK-TB4-77", 1, "590000", 18,
                now.minus(Duration.ofMinutes(30)).toString()
        ));
    }

    private Map<String, Object> mockRow(
            String externalId, String orderCode, String customerName, String phone, String email,
            String status, String totalAmount, String shippingFee, String paymentMethod,
            String orderedAt, String deliveredAt, String expectedDeliveryAt, String trackingCode,
            String productName, String sku, String serialNumber, int quantity, String unitPrice, int warrantyMonths,
            String updatedAt) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("external_id", externalId);
        m.put("order_code", orderCode);
        m.put("customer_name", customerName);
        m.put("customer_phone", phone);
        m.put("customer_email", email);
        m.put("status", status);
        m.put("total_amount", totalAmount);
        m.put("shipping_fee", shippingFee);
        m.put("payment_method", paymentMethod);
        m.put("ordered_at", orderedAt);
        m.put("delivered_at", deliveredAt);
        m.put("expected_delivery_at", expectedDeliveryAt);
        m.put("tracking_code", trackingCode);
        m.put("product_name", productName);
        m.put("sku", sku);
        m.put("serial_number", serialNumber);
        m.put("quantity", quantity);
        m.put("unit_price", unitPrice);
        m.put("warranty_months", warrantyMonths);
        m.put("updated_at", updatedAt);
        m.put("source", "EXTERNAL_SHOP_API");
        return m;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> extractOrdersList(Object rawBody) {
        if (rawBody instanceof List<?> list) {
            List<Map<String, Object>> out = new ArrayList<>();
            for (Object o : list) {
                if (o instanceof Map<?, ?> m) {
                    out.add((Map<String, Object>) m);
                }
            }
            return out;
        }
        if (rawBody instanceof Map<?, ?> map) {
            Object ordersObj = map.get("orders");
            if (ordersObj instanceof List<?> list) {
                return extractOrdersList(list);
            }
            if (map.get("orderCode") != null || map.get("order_code") != null) {
                return List.of((Map<String, Object>) map);
            }
        }
        return List.of();
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> extractItemsList(Object rawItems) {
        if (!(rawItems instanceof List<?> list)) {
            return List.of();
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : list) {
            if (o instanceof Map<?, ?> m) {
                out.add((Map<String, Object>) m);
            }
        }
        return out;
    }

    private OrderStatus parseOrderStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            return OrderStatus.PENDING;
        }
        String norm = raw.trim().toUpperCase(Locale.ROOT);
        try {
            return OrderStatus.valueOf(norm);
        } catch (IllegalArgumentException ignored) {
        }
        if (norm.contains("CANCEL") || norm.contains("HỦY") || norm.contains("HUỶ")) {
            return OrderStatus.CANCELLED;
        }
        if (norm.contains("CHỜ HOÀN TIỀN") || norm.contains("KHÔNG HOÀN TIỀN")) {
            return OrderStatus.PENDING;
        }
        if (norm.contains("REFUND") || norm.contains("HOÀN TIỀN")) {
            return OrderStatus.REFUNDED;
        }
        if (norm.contains("DELIVER") || norm.contains("ĐÃ GIAO") || norm.contains("HOÀN THÀNH")) {
            return OrderStatus.DELIVERED;
        }
        if (norm.contains("SHIP") || norm.contains("ĐANG GIAO") || norm.contains("VẬN CHUYỂN")) {
            return OrderStatus.SHIPPING;
        }
        if (norm.contains("UNPAID") || norm.contains("CHƯA THANH TOÁN") || norm.contains("NOT PAID")) {
            return OrderStatus.PENDING;
        }
        if (norm.contains("PAID") || norm.contains("ĐÃ THANH TOÁN") || norm.contains("THANH TOÁN")) {
            return OrderStatus.PAID;
        }
        return OrderStatus.PENDING;
    }

    private String normalizeOrderCode(String code) {
        if (code == null) {
            return "";
        }
        return code.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizePhone(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String digits = raw.replaceAll("[^0-9+]", "");
        if (digits.startsWith("+84")) {
            digits = "0" + digits.substring(3);
        } else if (digits.startsWith("84") && digits.length() >= 10) {
            digits = "0" + digits.substring(2);
        }
        return digits;
    }

    private String normalizeEmail(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }

    private String normalizeSerial(String raw) {
        return raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    }

    private BigDecimal parseBigDecimal(Object raw) {
        if (raw == null) {
            return null;
        }
        if (raw instanceof Number n) {
            return new BigDecimal(n.toString());
        }
        String cleaned = raw.toString().replaceAll("(?i)(vnd|vnđ|đ|\\s)", "");
        if (cleaned.isEmpty()) {
            return null;
        }
        int lastDot = cleaned.lastIndexOf('.');
        int lastComma = cleaned.lastIndexOf(',');
        if (lastDot >= 0 && lastComma >= 0) {
            if (lastDot > lastComma) {
                // EN format: 1,234,567.89
                cleaned = cleaned.replace(",", "");
            } else {
                // VN format: 1.234.567,89
                cleaned = cleaned.replace(".", "").replace(",", ".");
            }
        } else if (lastComma >= 0) {
            // Single comma with 1-2 trailing digits => decimal; otherwise thousands separator
            if (cleaned.length() - lastComma - 1 <= 2 && cleaned.indexOf(',') == lastComma) {
                cleaned = cleaned.replace(",", ".");
            } else {
                cleaned = cleaned.replace(",", "");
            }
        } else if (lastDot >= 0) {
            // Multiple dots OR dot followed by 3 digits => VN thousands separator; otherwise decimal
            if (cleaned.indexOf('.') != lastDot || cleaned.length() - lastDot - 1 == 3) {
                cleaned = cleaned.replace(".", "");
            }
        }
        try {
            return new BigDecimal(cleaned);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private int parsePositiveInt(Object raw, int defaultVal) {
        if (raw == null) {
            return defaultVal;
        }
        try {
            int val = Integer.parseInt(raw.toString().trim());
            return val > 0 ? val : defaultVal;
        } catch (NumberFormatException ex) {
            return defaultVal;
        }
    }

    private int parseNonNegativeInt(Object raw, int defaultVal) {
        if (raw == null) {
            return defaultVal;
        }
        try {
            int val = Integer.parseInt(raw.toString().trim());
            return Math.max(0, val);
        } catch (NumberFormatException ex) {
            return defaultVal;
        }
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
            return OffsetDateTime.parse(text).toInstant();
        } catch (Exception ignored) {
        }
        try {
            return LocalDateTime.parse(text, SQL_DT).toInstant(ZoneOffset.UTC);
        } catch (Exception ignored) {
        }
        try {
            return LocalDate.parse(text).atStartOfDay(VN_ZONE).toInstant();
        } catch (Exception ignored) {
            return null;
        }
    }

    private Object firstNonNull(Map<String, Object> map, String... keys) {
        if (map == null) {
            return null;
        }
        for (String k : keys) {
            Object v = map.get(k);
            if (v != null) {
                return v;
            }
        }
        return null;
    }

    private String firstString(Map<String, Object> map, String... keys) {
        Object v = firstNonNull(map, keys);
        return v == null ? "" : String.valueOf(v).trim();
    }

    private record UpsertOutcome(String orderCode, boolean created) {
    }
}
