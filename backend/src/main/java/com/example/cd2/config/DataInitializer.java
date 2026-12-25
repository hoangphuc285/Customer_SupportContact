package com.example.cd2.config;

import com.example.cd2.entity.*;
import com.example.cd2.enums.AccountRole;
import com.example.cd2.enums.OrderStatus;
import com.example.cd2.enums.StaffRole;
import com.example.cd2.enums.WarrantyStatus;
import com.example.cd2.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;

/** Tao tai khoan mau (nhan vien cac phong ban + khach hang + don hang mau) khi khoi dong, idempotent. */
@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserAccountRepository accounts;
    private final StaffRepository staffRepo;
    private final CustomerRepository customerRepo;
    private final DepartmentRepository departmentRepo;
    private final CustomerOrderRepository orderRepo;
    private final OrderItemRepository orderItemRepo;
    private final WarrantyRepository warrantyRepo;
    private final PasswordEncoder encoder;

    @Value("${app.seed.enabled:true}")
    private boolean enabled;

    @Value("${app.seed.password:ChangeMe@123}")
    private String seedPassword;

    public DataInitializer(UserAccountRepository accounts,
                           StaffRepository staffRepo,
                           CustomerRepository customerRepo,
                           DepartmentRepository departmentRepo,
                           CustomerOrderRepository orderRepo,
                           OrderItemRepository orderItemRepo,
                           WarrantyRepository warrantyRepo,
                           PasswordEncoder encoder) {
        this.accounts = accounts;
        this.staffRepo = staffRepo;
        this.customerRepo = customerRepo;
        this.departmentRepo = departmentRepo;
        this.orderRepo = orderRepo;
        this.orderItemRepo = orderItemRepo;
        this.warrantyRepo = warrantyRepo;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!enabled) return;

        // 1. Tai khoan cot loi
        seedStaff("admin@support.local", "Quản trị hệ thống", AccountRole.ADMIN, StaffRole.ADMIN, "SUPPORT");
        seedStaff("manager@support.local", "Quản lý CSKH", AccountRole.MANAGER, StaffRole.MANAGER, "SUPPORT");
        seedStaff("teamlead@support.local", "Trưởng nhóm CSKH", AccountRole.TEAM_LEAD, StaffRole.TEAM_LEAD, "SUPPORT");
        seedStaff("agent@support.local", "Nhân viên CSKH", AccountRole.AGENT, StaffRole.AGENT, "SUPPORT");
        seedStaff("tech@support.local", "Kỹ thuật viên", AccountRole.TECHNICIAN, StaffRole.TECHNICIAN, "TECH");
        seedStaff("delivery@support.local", "Điều phối Giao hàng", AccountRole.AGENT, StaffRole.AGENT, "DELIVERY");
        seedStaff("accounting@support.local", "Kế toán viên", AccountRole.AGENT, StaffRole.AGENT, "ACCOUNTING");
        seedStaff("legal@support.local", "Chuyên viên Pháp chế", AccountRole.LEGAL, StaffRole.LEGAL, "LEGAL");

        // 2. 3 nhan vien mau cho moi phong ban (7 phong ban x 3 = 21 tai khoan)
        seedStaff("support.nv1@support.local", "Nguyễn Minh Anh", AccountRole.AGENT, StaffRole.AGENT, "SUPPORT");
        seedStaff("support.nv2@support.local", "Lê Hoàng Nam", AccountRole.AGENT, StaffRole.AGENT, "SUPPORT");
        seedStaff("support.nv3@support.local", "Võ Thị Mai", AccountRole.AGENT, StaffRole.AGENT, "SUPPORT");

        seedStaff("warehouse.nv1@support.local", "Trần Đức Hùng", AccountRole.AGENT, StaffRole.AGENT, "WAREHOUSE");
        seedStaff("warehouse.nv2@support.local", "Phạm Quốc Bảo", AccountRole.AGENT, StaffRole.AGENT, "WAREHOUSE");
        seedStaff("warehouse.nv3@support.local", "Đặng Thị Hoa", AccountRole.AGENT, StaffRole.AGENT, "WAREHOUSE");

        seedStaff("delivery.nv1@support.local", "Bùi Văn Tuấn", AccountRole.AGENT, StaffRole.AGENT, "DELIVERY");
        seedStaff("delivery.nv2@support.local", "Hoàng Văn Dũng", AccountRole.AGENT, StaffRole.AGENT, "DELIVERY");
        seedStaff("delivery.nv3@support.local", "Đỗ Minh Khoa", AccountRole.AGENT, StaffRole.AGENT, "DELIVERY");

        seedStaff("tech.nv1@support.local", "Ngô Thành Đạt", AccountRole.TECHNICIAN, StaffRole.TECHNICIAN, "TECH");
        seedStaff("tech.nv2@support.local", "Phan Văn Kiệt", AccountRole.TECHNICIAN, StaffRole.TECHNICIAN, "TECH");
        seedStaff("tech.nv3@support.local", "Trịnh Hải Long", AccountRole.TECHNICIAN, StaffRole.TECHNICIAN, "TECH");

        seedStaff("accounting.nv1@support.local", "Lý Thu Trang", AccountRole.AGENT, StaffRole.AGENT, "ACCOUNTING");
        seedStaff("accounting.nv2@support.local", "Vũ Ngọc Hân", AccountRole.AGENT, StaffRole.AGENT, "ACCOUNTING");
        seedStaff("accounting.nv3@support.local", "Mai Thị Yến", AccountRole.AGENT, StaffRole.AGENT, "ACCOUNTING");

        seedStaff("sales.nv1@support.local", "Dương Gia Huy", AccountRole.AGENT, StaffRole.AGENT, "SALES");
        seedStaff("sales.nv2@support.local", "Lâm Bảo Ngọc", AccountRole.AGENT, StaffRole.AGENT, "SALES");
        seedStaff("sales.nv3@support.local", "Hồ Anh Thư", AccountRole.AGENT, StaffRole.AGENT, "SALES");

        seedStaff("legal.nv1@support.local", "Nguyễn Pháp Quân", AccountRole.LEGAL, StaffRole.LEGAL, "LEGAL");
        seedStaff("legal.nv2@support.local", "Trần Thị Thanh", AccountRole.LEGAL, StaffRole.LEGAL, "LEGAL");
        seedStaff("legal.nv3@support.local", "Phạm Đức Việt", AccountRole.LEGAL, StaffRole.LEGAL, "LEGAL");

        // Dam bao staff cu khong bi mac kẹt maxLoad=0 / onDuty=false
        for (Staff s : staffRepo.findAll()) {
            boolean changed = false;
            if (s.getMaxLoad() <= 0) {
                s.setMaxLoad(20);
                s.setOnDuty(true);
                changed = true;
            }
            if (s.getSkills() == null || s.getSkills().isBlank()) {
                s.setSkills("vi");
                changed = true;
            }
            if (changed) staffRepo.save(s);
        }

        // 3. Khach hang mau + 3 khach hang moi kem don hang va bao hanh thuc te
        seedCustomer("customer@example.com", "Khách hàng mẫu", "0901234567");

        Customer lan = seedCustomer("lan.nguyen@example.com", "Nguyễn Thị Lan", "0905111222");
        seedOrderWithWarranty(lan, "DH-2101", OrderStatus.DELIVERED, 2490000, 3,
                "Tai nghe chống ồn Lotus ANC Pro", "SKU-ANC-01", "SN-LAN-2026-01", 12, WarrantyStatus.ACTIVE);
        seedOrderWithWarranty(lan, "DH-2102", OrderStatus.DELIVERED, 1450000, 5,
                "Bàn phím cơ Lotus K68 Wireless", "SKU-KB-K68", "SN-LAN-2026-02", 12, WarrantyStatus.ACTIVE);
        seedOrderWithWarranty(lan, "DH-2103", OrderStatus.SHIPPING, 890000, 1,
                "Chuột công thái học Lotus Ergo M5", "SKU-MS-M5", "SN-LAN-2026-03", 12, WarrantyStatus.ACTIVE);

        Customer minh = seedCustomer("minh.tran@example.com", "Trần Quang Minh", "0905333444");
        seedOrderWithWarranty(minh, "DH-2201", OrderStatus.DELIVERED, 5290000, 4,
                "Màn hình IPS Lotus View 27 inch 2K", "SKU-MON-27", "SN-MINH-2026-01", 24, WarrantyStatus.ACTIVE);
        seedOrderWithWarranty(minh, "DH-2202", OrderStatus.DELIVERED, 1190000, 6,
                "Loa Bluetooth Lotus Sound Mini", "SKU-SPK-M1", "SN-MINH-2026-02", 12, WarrantyStatus.ACTIVE);
        seedOrderWithWarranty(minh, "DH-2203", OrderStatus.PAID, 650000, 1,
                "Hub USB-C 8-in-1 Lotus Dock", "SKU-HUB-8C", "SN-MINH-2026-03", 12, WarrantyStatus.ACTIVE);

        Customer huong = seedCustomer("huong.pham@example.com", "Phạm Thu Hương", "0905555666");
        seedOrderWithWarranty(huong, "DH-2301", OrderStatus.DELIVERED, 3290000, 2,
                "Đồng hồ thông minh Lotus Watch S2", "SKU-WTC-S2", "SN-HUONG-2026-01", 12, WarrantyStatus.ACTIVE);
        seedOrderWithWarranty(huong, "DH-2302", OrderStatus.REFUNDED, 490000, 10,
                "Sạc nhanh GaN 65W Lotus Power", "SKU-CHG-65", "SN-HUONG-2026-02", 12, WarrantyStatus.VOID);
        seedOrderWithWarranty(huong, "DH-2303", OrderStatus.DELIVERED, 1850000, 4,
                "Webcam Full HD Lotus Cam Pro", "SKU-CAM-P1", "SN-HUONG-2026-03", 12, WarrantyStatus.ACTIVE);

        log.warn("Da dong bo tai khoan mau (mat khau mac dinh) - hay DOI MAT KHAU truoc khi trien khai that.");
    }

    private void seedStaff(String email, String name, AccountRole role, StaffRole staffRole, String deptCode) {
        Staff s = staffRepo.findByEmail(email).orElseGet(() -> {
            Staff n = new Staff();
            n.setFullName(name);
            n.setEmail(email);
            n.setRole(staffRole);
            n.setActive(true);
            n.setOnDuty(true);
            n.setMaxLoad(20);
            n.setCurrentLoad(0);
            n.setSkills("vi");
            departmentRepo.findFirstByCodeOrderByIdAsc(deptCode).ifPresent(n::setDepartment);
            return staffRepo.save(n);
        });
        if (!accounts.existsByEmailIgnoreCase(email)) {
            UserAccount a = new UserAccount();
            a.setEmail(email);
            a.setPasswordHash(encoder.encode(seedPassword));
            a.setRole(role);
            a.setStaff(s);
            accounts.save(a);
        }
    }

    private Customer seedCustomer(String email, String name, String phone) {
        Customer c = customerRepo.findFirstByEmailOrderByIdAsc(email).orElseGet(() -> {
            Customer n = new Customer();
            n.setFullName(name);
            n.setEmail(email);
            n.setPhone(phone);
            return customerRepo.save(n);
        });
        if (!accounts.existsByEmailIgnoreCase(email)) {
            UserAccount a = new UserAccount();
            a.setEmail(email);
            a.setPasswordHash(encoder.encode(seedPassword));
            a.setRole(AccountRole.CUSTOMER);
            a.setCustomer(c);
            accounts.save(a);
        }
        return c;
    }

    private void seedOrderWithWarranty(Customer customer,
                                       String orderCode,
                                       OrderStatus status,
                                       long amount,
                                       int daysAgo,
                                       String productName,
                                       String sku,
                                       String serialNumber,
                                       int warrantyMonths,
                                       WarrantyStatus warrantyStatus) {
        if (orderRepo.findByOrderCode(orderCode).isPresent()) return;

        Instant orderedAt = Instant.now().minus(Duration.ofDays(daysAgo));
        CustomerOrder order = new CustomerOrder();
        order.setOrderCode(orderCode);
        order.setCustomer(customer);
        order.setStatus(status);
        order.setTotalAmount(BigDecimal.valueOf(amount));
        order.setShippingFee(BigDecimal.valueOf(30000));
        order.setPaymentMethod("BANK_TRANSFER");
        order.setOrderedAt(orderedAt);
        if (status == OrderStatus.DELIVERED || status == OrderStatus.REFUNDED) {
            order.setDeliveredAt(orderedAt.plus(Duration.ofDays(1)));
        }
        order.setTrackingCode("GHN" + orderCode.replaceAll("[^0-9]", "") + "VN");
        order.setSource("DEMO");
        order.setLastSyncedAt(Instant.now());
        order = orderRepo.save(order);

        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setProductName(productName);
        item.setSku(sku);
        item.setSerialNumber(serialNumber);
        item.setQuantity(1);
        item.setUnitPrice(BigDecimal.valueOf(amount));
        item.setWarrantyMonths(warrantyMonths);
        item = orderItemRepo.save(item);

        if (warrantyRepo.findBySerialNumber(serialNumber).isEmpty()) {
            Warranty w = new Warranty();
            w.setOrderItem(item);
            w.setCustomer(customer);
            w.setSerialNumber(serialNumber);
            LocalDate start = LocalDate.now().minusDays(daysAgo);
            w.setStartDate(start);
            w.setEndDate(start.plusMonths(warrantyMonths));
            w.setStatus(warrantyStatus);
            warrantyRepo.save(w);
        }
    }
}
