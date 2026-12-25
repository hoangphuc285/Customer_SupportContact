export interface PortalOrderItem {
    id: number;
    productName: string;
    sku: string | null;
    serialNumber: string | null;
    quantity: number;
    unitPrice: number;
    warrantyMonths: number;
}

export interface PortalOrder {
    id: number;
    orderCode: string;
    status: string;
    totalAmount: number;
    orderedAt: string | null;
    deliveredAt: string | null;
    trackingCode: string | null;
    items: PortalOrderItem[];
}

export interface PortalWarranty {
    id: number;
    serialNumber: string;
    productName: string;
    status: string;
    startDate: string | null;
    endDate: string | null;
    customerName: string;
}

export interface PortalWarrantyCase {
    id: number;
    caseCode: string;
    serialNumber: string | null;
    productName: string | null;
    ticketId: number | null;
    ticketCode: string | null;
    issueDescription: string | null;
    faultType: string | null;
    resolutionType: string | null;
    status: string;
    serviceCenter: string | null;
    repairFee: number | null;
    createdAt: string | null;
    staffName: string | null;
}

export interface PortalRefund {
    id: number;
    refundCode: string;
    orderCode: string | null;
    amount: number;
    reason: string | null;
    status: string;
    approvalLevel: string | null;
    evidenceUrl: string | null;
    ticketCode: string | null;
    ticketId: number | null;
    createdAt: string | null;
    staffName: string | null;
    paymentRef?: string | null;
    approvedAt?: string | null;
    paidAt?: string | null;
    returnRequired?: boolean;
    returnTrackingCode?: string | null;
    returnCarrier?: string | null;
    returnShippedAt?: string | null;
    returnReceivedAt?: string | null;
    inspectionStatus?: string | null;
    inspectionNote?: string | null;
    inspectedBy?: string | null;
}

export interface PortalSystemPolicy {
    policyKey?: string;
    returnWindowDays: number;
    refundAutoMaxAmount: number;
    refundTeamLeadMaxAmount: number;
    rmaEnabled: boolean;
    complaintCriticalHours: number;
    complaintMajorHours: number;
    complaintMinorHours: number;
    updatedAt?: string | null;
}

export interface PortalComplaint {
    id: number;
    complaintCode: string;
    departmentName: string | null;
    type: string;
    severity: string;
    status: string;
    description: string | null;
    dueAt: string | null;
    staffName: string | null;
    ticketCode: string | null;
}

export interface PortalTicket {
    id: number;
    ticketCode: string;
    subject: string;
    status: string;
    priority: string;
    channel: string;
    intent?: string | null;
    assignee?: string | null;
    createdAt: string | null;
    dueAt?: string | null;
}

export function formatVnd(amount: number | null | undefined): string {
    if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '0 đ';
    return `${Number(amount).toLocaleString('vi-VN')} đ`;
}

export function formatDateVi(iso: string | null | undefined, withTime = false): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    if (withTime) {
        return d.toLocaleString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });
    }
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function getDaysRemaining(endDate: string | null | undefined): number | null {
    if (!endDate) return null;
    const end = new Date(endDate);
    if (Number.isNaN(end.getTime())) return null;
    const diffMs = end.getTime() - Date.now();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function getStoredUser(): any | null {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem('user_account') || localStorage.getItem('user_info');
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
    PENDING: 'Chờ xác nhận',
    CONFIRMED: 'Đã xác nhận',
    PACKING: 'Đang đóng gói',
    SHIPPING: 'Đang giao hàng',
    DELIVERED: 'Đã giao hàng',
    COMPLETED: 'Hoàn tất',
    CANCELLED: 'Đã hủy',
    RETURNED: 'Đã hoàn hàng',
    REFUNDED: 'Đã hoàn tiền',
};

export const REFUND_STATUS_LABEL: Record<string, string> = {
    PENDING_INFO: 'Cần bổ sung thông tin',
    PENDING_APPROVAL: 'Chờ phê duyệt',
    RETURN_APPROVED: 'Đã duyệt trả hàng (chờ gửi hàng)',
    ITEM_SHIPPED: 'Khách đã gửi hàng hoàn',
    ITEM_RECEIVED: 'Kho đã nhận & kiểm tra đạt',
    APPROVED: 'Đã duyệt hoàn tiền',
    PAID: 'Đã chuyển tiền',
    REJECTED: 'Từ chối',
    CANCELLED: 'Đã hủy',
};

export const WARRANTY_STATUS_LABEL: Record<string, string> = {
    ACTIVE: 'Còn hiệu lực',
    EXPIRED: 'Hết hạn',
    VOID: 'Mất hiệu lực',
    CREATED: 'Đã tiếp nhận',
    RECEIVED: 'Đã nhận máy',
    INSPECTING: 'Đang kiểm tra',
    REPAIRING: 'Đang sửa chữa',
    COMPLETED: 'Hoàn tất bảo hành',
    CLOSED: 'Đã đóng hồ sơ',
    REJECTED: 'Từ chối bảo hành',
    CANCELLED: 'Đã hủy',
};

export const COMPLAINT_TYPE_LABEL: Record<string, string> = {
    STAFF: 'Thái độ / Tư vấn',
    DELIVERY: 'Giao hàng / Vận chuyển',
    PAYMENT: 'Thanh toán / Hoàn tiền',
    PRODUCT: 'Chất lượng sản phẩm',
    LEGAL: 'Pháp lý / Tranh chấp',
    OTHER: 'Khác',
};

export const COMPLAINT_STATUS_LABEL: Record<string, string> = {
    OPEN: 'Đã tiếp nhận',
    WAITING_DEPARTMENT: 'Chờ bộ phận phản hồi',
    IN_PROGRESS: 'Đang xử lý',
    RESOLVED: 'Đã giải quyết',
    CLOSED: 'Đã đóng',
    CANCELLED: 'Đã hủy',
    ESCALATED: 'Ưu tiên cao',
};

export const TICKET_STATUS_LABEL: Record<string, string> = {
    NEW: 'Mới tạo',
    OPEN: 'Đang mở',
    PENDING_CUSTOMER: 'Chờ bạn phản hồi',
    PENDING_APPROVAL: 'Chờ phê duyệt',
    ESCALATED: 'Đang ưu tiên cao',
    RESOLVED: 'Đã giải quyết',
    CLOSED: 'Đã đóng',
};

export const SEVERITY_LABEL: Record<string, string> = {
    CRITICAL: 'Khẩn cấp',
    MAJOR: 'Nghiêm trọng',
    MINOR: 'Thông thường',
};
