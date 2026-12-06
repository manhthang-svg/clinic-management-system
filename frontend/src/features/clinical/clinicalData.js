

/** Tailwind classes of the buttons on the prescription tab (UC-59, UC-90 to UC-92, UC-60), kept in one place. */
const BASE = 'inline-flex items-center gap-2 rounded-lg font-semibold disabled:cursor-not-allowed disabled:opacity-50';
const LARGE = `${BASE} min-h-10 py-2 text-sm`;
const SMALL = 'inline-flex items-center gap-1 rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50';

export const BUTTON = {
    /** The main action: save. */
    primary: `${LARGE} bg-teal-700 px-5 text-white hover:bg-teal-800`,
    /** A second action of the same weight: sign and send, print. */
    outline: `${LARGE} border border-teal-700 bg-white px-5 text-teal-800 hover:bg-teal-50`,
    /** A neutral action: show the send result, close. */
    neutral: `${LARGE} border border-slate-300 bg-white px-4 text-slate-700 hover:bg-slate-50`,
    /** A destructive action: delete the prescription. */
    danger: `${LARGE} border border-rose-300 bg-white px-4 text-rose-700 hover:bg-rose-50`,
    /** Small actions inside the rejection (rose) and no-answer (amber) results. */
    smallRose: `${SMALL} border-rose-300 hover:bg-rose-100`,
    smallAmber: `${SMALL} border-amber-300 hover:bg-amber-100`,
};

/** UC-49 Order Paraclinical Services: filtering, cost estimate and messages. */

export const TYPE_LABEL = {
    LAB: 'Xét nghiệm',
    IMAGING: 'Chẩn đoán hình ảnh',
    FUNCTIONAL: 'Thăm dò chức năng',
};

export const MSG = {
    NONE_SELECTED: 'Vui lòng chọn ít nhất một dịch vụ cận lâm sàng.',
    // EF-03: MSG75 ("Lượt khám") when the visit changed meanwhile, MSG68 when its medical record is closed.
    NOT_IN_EXAMINATION: 'Lượt khám vừa được cập nhật. Vui lòng tải lại và thử lại.',
    // ASSUMPTION wording: da luu ket luan thi khong chi dinh them CLS (quyet dinh 06/12/2026).
    AFTER_CONCLUSION: 'Đã lưu kết luận nên không thể chỉ định thêm cận lâm sàng.',
    RECORD_CLOSED: 'Hồ sơ bệnh án đã đóng và không thể chỉnh sửa.',
    // MSG48 (BR-19): outside the Doctor's shift no new order is created.
    OFF_DUTY: 'Bạn không có ca làm việc vào lúc này. Bạn chỉ xem được danh sách, không gọi được bệnh nhân mới.',
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.',
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.',
    LOAD_FAILED: 'Không tải được danh mục dịch vụ cận lâm sàng.',
    // sang loc truoc chup MRI (bac si ghi khi chi dinh, in tren phieu MRI)
    METAL_REQUIRED: 'Vui lòng chọn có hay không có dị vật kim loại trong cơ thể.',
    SCREENING_INVALID: 'Thông tin sàng lọc trước chụp MRI không hợp lệ. Vui lòng kiểm tra lại.',
};

export const formatMoney = (value) => `${Number(value || 0).toLocaleString('vi-VN')} ₫`;

/** Amount without the currency sign, for table cells whose header already names the unit. */
export const formatAmount = (value) => Number(value || 0).toLocaleString('vi-VN');

/** The API returns a list; older responses were a page. */
export function toServiceList(response) {
    if (Array.isArray(response)) return response;
    return response?.content || [];
}


/** Service groups present in the catalogue, sorted by name, for the group filter. */
export function groupOptions(services) {
    const groups = new Map();
    services.forEach((service) => {
        if (service.serviceGroupId) groups.set(service.serviceGroupId, service.serviceGroupName || '—');
    });
    return [...groups].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Step 2: active services matching the keyword, type and group, in Lab → Imaging → Functional order. */
export function filterServices(services, { keyword = '', type = '', groupId = '' } = {}) {
    const term = keyword.trim().toLocaleLowerCase('vi');
    return services
        .filter((service) => !term
            || service.name?.toLocaleLowerCase('vi').includes(term)
            || service.code?.toLocaleLowerCase('vi').includes(term))
        .filter((service) => !type || service.type === type)
        .filter((service) => !groupId || service.serviceGroupId === groupId)
        // Mã dịch vụ tăng dần; numeric để "XN-SH-010" đứng sau "XN-SH-002".
        .sort((a, b) => (a.code ?? '').localeCompare(b.code ?? '', 'vi', { numeric: true }));
}

/**
 * Step 4 (BR-27): each line is charged at the clinic price. For a valid-card insurance visit (`coverage` =
 * { cardRate, ... }), a service with an insurance price is covered for min(insurance price, clinic price) × the
 * card's coverage rate, and the patient pays the rest; other services, and every service of a self-paid visit (no
 * coverage), are paid in full. The estimate always uses the card's rate: the 100% coverage below 15% of the base
 * salary is applied by the backend on the receipts, and the screen only notes that the patient may pay less.
 */
export function estimate(services, selectedIds, coverage = null) {
    const selected = selectedIds
        .map((id) => services.find((service) => service.id === id))
        .filter(Boolean)
        .map((service) => {
            const clinicPrice = Number(service.clinicPrice || 0);
            const insurancePrice = service.insurancePrice == null ? null : Number(service.insurancePrice);
            const scope = insurancePrice == null ? 0 : Math.min(insurancePrice, clinicPrice);
            return { ...service, clinicPrice, insurancePrice, scope };
        });
    const appliedRate = coverage?.cardRate || null;
    const lines = selected.map((line) => {
        const insuranceAmount = appliedRate && line.insurancePrice != null
            ? Math.round((line.scope * appliedRate) / 100)
            : 0;
        return { ...line, insuranceAmount, patientAmount: line.clinicPrice - insuranceAmount };
    });
    const sum = (key) => lines.reduce((total, line) => total + line[key], 0);
    return {
        lines,
        appliedRate,
        clinicTotal: sum('clinicPrice'),
        insuranceTotal: lines.reduce((total, line) => total + (line.insurancePrice ?? 0), 0),
        insuranceAmount: sum('insuranceAmount'),
        patientAmount: sum('patientAmount'),
        total: sum('clinicPrice'),
    };
}

/** MSG63 (toast) after the order is confirmed: "Đã tạo chỉ định cận lâm sàng {order_number}." (UC-49 step 10). */
export function createdMessage(order) {
    return `Đã tạo chỉ định cận lâm sàng ${order?.sophieu}.`;
}

export const PRINT_MSG = {
    NOT_FOUND: 'Không tìm thấy phiếu chỉ định.', // MSG39
    FACILITY_MISSING: 'Chưa có thông tin cơ sở khám bệnh, chữa bệnh. Vui lòng liên hệ quản trị viên.', // EF-04
};

/**
 * UC-50 EF-01, EF-02, EF-04, EF-05: MSG13, MSG39, the facility message, MSG12, MSG80; never the raw backend
 * message. An order with nothing to print has no print button (EF-03); if it was cancelled meanwhile, the backend
 * still refuses and this is MSG80.
 */
export function printErrorMessage(error) {
    const code = error?.errorResponse?.code;
    if (code === 'PARACLINICAL_ORDER_NOT_FOUND') return PRINT_MSG.NOT_FOUND;
    if (code === 'CLINIC_FACILITY_NOT_CONFIGURED') return PRINT_MSG.FACILITY_MISSING;
    if (error?.status === 401) return MSG.SESSION_EXPIRED;
    if (error?.status === 403) return MSG.FORBIDDEN;
    return MSG.SYSTEM_ERROR;
}

/** An order can be printed while it is not cancelled and still has a service to perform (BR-50-05). */
export function isPrintable(order) {
    if (!order || order.status === 'CANCELLED') return false;
    return (order.details ?? []).some((detail) => detail.status !== 'CANCELLED' && detail.status !== 'ABANDONED');
}

/** MSG70 after a refused service is cancelled; BR-41 when no service is left to perform. */
export function cancelledMessage(result) {
    const message = `Đã hủy dịch vụ ${result?.serviceName}. Khoản thu đã được tính lại.`;
    return result?.visitStatus === 'WAITING_CONCLUSION'
        ? `${message} Không còn dịch vụ cận lâm sàng nào phải làm, lượt khám chuyển sang chờ kết luận.`
        : message;
}

/** BR-25 rejections and MSG12 / MSG99; never the raw backend message. */
export function cancelErrorMessage(error) {
    const code = error?.errorResponse?.code;
    if (code === 'PARACLINICAL_SERVICE_NOT_CANCELLABLE') {
        return 'Dịch vụ đã được thanh toán hoặc kỹ thuật viên đã tiếp nhận, không thể hủy.';
    }
    if (code === 'REQUEST_VALIDATION_FAILED') return 'Lý do hủy từ 5 đến 500 ký tự.';
    return orderErrorMessage(error);
}

/**
 * I1-D47, BR-50-01: the room preselected for a service, the least busy Active room of its group. `null` when no
 * Active room performs it; the server then leaves the line without a room (UC-71 AF-02).
 */
export function defaultRoomId(service) {
    if (!service) return null;
    if (service.suggestedRoomId) return service.suggestedRoomId;
    return service.rooms?.[0]?.roomId ?? null;
}

/**
 * Checks whether a paraclinical service currently has an active room with staff on duty.
 * Services without an on-duty room in the current shift cannot be ordered.
 */
export function hasOnDutyRoom(service) {
    if (!service) return false;
    if (Array.isArray(service.rooms)) {
        if (service.rooms.length === 0) return false;
        return service.rooms.some((room) => room.onDuty !== false);
    }
    return true;
}

/**
 * Room choice label: name, location and waiting count, so the Doctor can tell the patient where to go; a room with
 * nobody on duty in the current shift says so (it stays selectable).
 */
export function roomOptionLabel(room) {
    const location = room.location ? ` – ${room.location}` : '';
    const duty = room.onDuty === false ? ' · chưa có người trực' : '';
    return `${room.roomName}${location} (đang chờ: ${room.waitingCount ?? 0}${duty})`;
}

/**
 * Request lines: the selected services; the backend assigns each room when the order is created. An MRI line
 * carries the pre-scan screening the Doctor recorded (metal object yes / no, earlier results); others carry none.
 */
export function orderItems(selectedIds, services = [], screening = {}) {
    return selectedIds.map((serviceId) => {
        const service = services.find((item) => item.id === serviceId);
        if (!service?.mriScreening) return { serviceId, roomId: null };
        const answer = screening[serviceId] ?? {};
        return {
            serviceId,
            roomId: null,
            hasMetalImplant: answer.hasMetalImplant ?? null,
            priorResults: answer.priorResults?.trim() || null,
        };
    });
}

/** Giong backend: moi dich vu MRI da chon phai tra loi co / khong di vat kim loai. Tra ve { serviceId: loi }. */
export function screeningErrors(selectedIds, services = [], screening = {}) {
    const errors = {};
    selectedIds.forEach((serviceId) => {
        const service = services.find((item) => item.id === serviceId);
        if (service?.mriScreening && typeof screening[serviceId]?.hasMetalImplant !== 'boolean') {
            errors[serviceId] = MSG.METAL_REQUIRED;
        }
    });
    return errors;
}

/** MSG42 / MSG40 / MSG12 / MSG99; never the raw backend message. */
export function orderErrorMessage(error) {
    const code = error?.errorResponse?.code;
    if (code === 'PARACLINICAL_ROOM_NOT_ELIGIBLE') {
        const name = error.errorResponse.details?.roomName || 'Phòng thực hiện';
        return `${name} đã chọn hiện không còn khả dụng. Vui lòng chọn mục khác.`;
    }
    if (code === 'SERVICE_INACTIVE') {
        const name = error.errorResponse.details?.serviceName || 'dịch vụ đã chọn';
        // EF-02: MSG40; the panel also removes the service from the selection.
        return `Dịch vụ ${name} đã chọn hiện không còn khả dụng. Vui lòng chọn mục khác.`;
    }
    if (code === 'SERVICE_NOT_FOUND') return 'Dịch vụ đã chọn không còn hợp lệ. Vui lòng chọn dịch vụ khác.';
    const details = error?.errorResponse?.details ?? {};
    if (code === 'REQUEST_VALIDATION_FAILED' && Object.keys(details).some((key) => key.endsWith('.hasMetalImplant'))) {
        return Object.values(details).includes('REQUIRED') ? MSG.METAL_REQUIRED : MSG.SCREENING_INVALID;
    }
    if (code === 'VISIT_NOT_IN_EXAMINATION') return MSG.NOT_IN_EXAMINATION;
    if (code === 'PARACLINICAL_ORDER_AFTER_CONCLUSION') return MSG.AFTER_CONCLUSION;
    if (code === 'MEDICAL_RECORD_CLOSED') return MSG.RECORD_CLOSED;
    if (code === 'DOCTOR_OFF_DUTY' || code === 'ROOM_ASSIGNMENT_REQUIRED') return MSG.OFF_DUTY;
    if (error?.status === 401) return MSG.SESSION_EXPIRED;
    if (error?.status === 403) return MSG.FORBIDDEN;
    return MSG.SYSTEM_ERROR;
}

export function formatDateTime(value) {
    if (!value) return '';
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}
