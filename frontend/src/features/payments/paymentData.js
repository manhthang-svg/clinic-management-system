

// UC-70, UC-72: chia hoa don gop ca luot kham thanh nhom de hien thi / in.
// I. Kham lam sang; II. Can lam sang, chia tiep Xet nghiem / Chan doan hinh anh / Tham do chuc nang.

export const CLINICAL_LABEL = 'I. Khám lâm sàng';
export const PARACLINICAL_LABEL = 'II. Cận lâm sàng';
export const PARACLINICAL_GROUP_LABELS = {
    LAB: 'Xét nghiệm',
    IMAGING: 'Chẩn đoán hình ảnh',
    FUNCTIONAL: 'Thăm dò chức năng',
};
const PARACLINICAL_ORDER = ['LAB', 'IMAGING', 'FUNCTIONAL'];

const sum = (lines, field) => lines.reduce((total, line) => total + Number(line[field] ?? 0), 0);

function totals(lines) {
    return { amount: sum(lines, 'amount'), insurance: sum(lines, 'bhytChitra'), patient: sum(lines, 'patientAmount') };
}

/** Lines grouped for the bill; empty groups are left out. STT runs across the whole bill. */
export function groupVisitBill(bill) {
    const lines = bill?.lines ?? [];
    let stt = 0;
    const numbered = (items) => items.map((line) => ({ ...line, stt: ++stt }));

    const clinical = numbered(lines.filter((line) => line.group === 'EXAMINATION'));
    const subgroups = PARACLINICAL_ORDER
        .map((group) => ({
            group,
            label: PARACLINICAL_GROUP_LABELS[group],
            lines: numbered(lines.filter((line) => line.group === group)),
        }))
        .filter((subgroup) => subgroup.lines.length > 0);
    const paraclinicalLines = subgroups.flatMap((subgroup) => subgroup.lines);

    return {
        clinical: clinical.length ? { label: CLINICAL_LABEL, lines: clinical, totals: totals(clinical) } : null,
        paraclinical: paraclinicalLines.length
            ? { label: PARACLINICAL_LABEL, subgroups, totals: totals(paraclinicalLines) }
            : null,
    };
}

/** Text of a line's receipt state, for lines charged by another receipt of the visit. */
export function lineReceiptNote(line) {
    if (line.currentPayment) return '';
    if (line.paymentStatus === 'PAID' || line.paymentStatus === 'FEE_EXEMPT') {
        return line.receiptNumber ? `Đã thu (${line.receiptNumber})` : 'Đã thu';
    }
    return `Chưa thu (${line.paymentCode})`;
}

/**
 * So tien thu lan nay. Luot BHYT thu 1 lan cuoi cung: tong cac phieu cho thu cua luot (collectGroup), hoac tong cac
 * phieu da thu chung (bang ke); luot dich vu: so tien cua phieu.
 */
export function collectAmount(payment) {
    return payment?.collectGroup?.patientTotalAmount
        ?? payment?.visitBill?.currentAmount
        ?? payment?.patientTotalAmount;
}

// UC-71: thong bao sau khi thu ngan xac nhan thu tien

const STATUS_LABEL = {
    PAID: 'thanh toán',
    FEE_EXEMPT: 'miễn phí',
    CANCELLED: 'hủy',
};

export const MSG = {
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.',
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.',
    NOT_FOUND: 'Không tìm thấy phiếu thu.',
    AWAITS_CONCLUSION: 'Lượt khám BHYT chỉ thanh toán sau khi bác sĩ xác nhận kết luận.',
};

// nhan thay cho nut thu tien khi phieu BHYT con cho bac si ket luan
export const AWAITING_CONCLUSION_LABEL = 'Chờ kết luận (BHYT)';

// doi loi xac nhan thu thanh thong bao tieng Viet
export function confirmErrorMessage(error) {
    const code = error?.errorResponse?.code;
    if (code === 'PAYMENT_NOT_PENDING') {
        const details = error.errorResponse.details || {};
        const status = STATUS_LABEL[details.status] || 'xử lý';
        return `Phiếu thu ${details.receiptNumber} đã được ${status}.`;
    }
    if (code === 'PAYMENT_NOT_FOUND') return MSG.NOT_FOUND;
    if (code === 'PAYMENT_AWAITS_CONCLUSION') return MSG.AWAITS_CONCLUSION;
    if (error?.status === 401) return MSG.SESSION_EXPIRED;
    if (error?.status === 403) return MSG.FORBIDDEN;
    return MSG.SYSTEM_ERROR;
}

export const PRINT_MSG = {
    NOT_PAID: 'Chỉ in được phiếu thu sau khi đã xác nhận thanh toán.',
};

// UC-72: doi loi in phieu thu thanh thong bao
export function printErrorMessage(error) {
    if (error?.errorResponse?.code === 'PAYMENT_NOT_PAID') return PRINT_MSG.NOT_PAID;
    return confirmErrorMessage(error);
}

// thong bao thu xong: phi kham kem so thu tu; phi CLS kem phong lam tung dich vu
export function confirmedNotice(payment) {
    const lines = [`Đã xác nhận thanh toán phiếu ${payment?.receiptNumber || payment?.paymentCode || ''}.`.trim()];
    if (payment?.type !== 'PARACLINICAL_FEE') {
        if (payment?.type === 'EXAMINATION_FEE' && payment?.visitQueueNumber != null) {
            const room = payment.roomName ? ` – ${payment.roomName}` : '';
            lines.push(`Số thứ tự ${payment.visitQueueNumber}${room}.`);
        }
        return { message: lines.join(' '), rooms: [], unrouted: [] };
    }
    const items = payment.items || [];
    const rooms = items
        .filter((item) => item.roomName)
        .map((item) => ({
            service: item.serviceName || item.tenchidinh,
            room: item.roomName,
            location: item.roomLocation,
            queueNumber: item.queueNumber,
        }));
    const unrouted = items
        .filter((item) => !item.roomName)
        .map((item) => item.serviceName || item.tenchidinh);
    return { message: lines[0], rooms, unrouted };
}

// ban 1 dong cua thong bao tren
export function confirmedNoticeText(payment) {
    const { message, rooms, unrouted } = confirmedNotice(payment);
    const parts = [message];
    rooms.forEach(({ service, room, location, queueNumber }) => {
        const where = location ? `${room} (${location})` : room;
        parts.push(`${service}: ${where}${queueNumber ? `, STT ${queueNumber}` : ''}.`);
    });
    if (unrouted.length) {
        parts.push(`Chưa có phòng đang hoạt động cho: ${unrouted.join(', ')}. Chỉ định vẫn ở trạng thái chờ.`);
    }
    return parts.join(' ');
}

// luot kham can in phieu so thu tu sau khi thu phi kham; khong co thi null
// luot BHYT da co STT tu luc dang ky, thu cuoi khong in lai phieu so thu tu
export function queueTicketVisitId(payment) {
    const type = payment?.type ?? payment?.paymentType;
    if (payment?.insuredVisit) return null;
    return type === 'EXAMINATION_FEE' && payment?.visitId ? payment.visitId : null;
}

// UC-70, UC-73: tham so tim kiem phieu thu va thong bao

export const SEARCH_MSG = {
    TOO_SHORT: 'Từ khóa tìm kiếm phải có ít nhất 2 ký tự.',
    NO_RESULT: 'Không tìm thấy kết quả phù hợp.',
    BAD_RANGE: 'Khoảng thời gian không hợp lệ: ngày bắt đầu phải trước hoặc bằng ngày kết thúc.',
};

const MIN_KEYWORD = 2;

// so phieu moi trang
export const PAYMENT_PAGE_SIZE = 20;

// tao tham so tim phieu thu; tu khoa / khoang ngay sai thi tra loi
export function searchParams({ search = '', status = 'ALL', type = 'ALL', from = '', to = '', page = 0 }) {
    const keyword = search.trim();
    if (keyword && keyword.length < MIN_KEYWORD) return { error: SEARCH_MSG.TOO_SHORT };
    if (from && to && from > to) return { error: SEARCH_MSG.BAD_RANGE };
    return {
        params: {
            page,
            size: PAYMENT_PAGE_SIZE,
            ...(status !== 'ALL' ? { status } : {}),
            ...(type !== 'ALL' ? { type } : {}),
            ...(keyword ? { search: keyword } : {}),
            ...(from ? { from } : {}),
            ...(to ? { to } : {}),
        },
    };
}

// UC-73: tham so lich su (Tat ca = da thu + da huy), tu khoa it nhat 2 ky tu
export function historyParams({
    from, to, status = 'ALL', type = 'ALL', method = 'ALL', mine = true, sort, search = '', page = 0,
}) {
    const keyword = search.trim();
    if (keyword && keyword.length < MIN_KEYWORD) return { error: SEARCH_MSG.TOO_SHORT };
    if (from && to && from > to) return { error: SEARCH_MSG.BAD_RANGE };
    return {
        params: {
            ...(keyword ? { search: keyword } : {}),
            ...(from ? { from } : {}),
            ...(to ? { to } : {}),
            ...(status !== 'ALL' ? { status } : {}),
            ...(type !== 'ALL' ? { type } : {}),
            ...(method !== 'ALL' ? { method } : {}),
            mine: String(mine),
            ...(sort ? { sort } : {}),
            page,
            size: PAYMENT_PAGE_SIZE,
        },
    };
}

/** So giay con lai den expiredAt (ISO tu backend); null khi khong co thoi han. */
export function secondsUntil(expiredAt, now = Date.now()) {
    if (!expiredAt) return null;
    const end = new Date(expiredAt).getTime();
    if (Number.isNaN(end)) return null;
    return Math.max(0, Math.ceil((end - now) / 1000));
}

// hien so giay dang mm:ss
export function formatCountdown(seconds) {
    const m = String(Math.floor(seconds / 60)).padStart(2, '0');
    const s = String(seconds % 60).padStart(2, '0');
    return `${m}:${s}`;
}

export function formatMoney(amount) {
    if (amount === undefined || amount === null) return '0 ₫';
    return Number(amount).toLocaleString('vi-VN') + ' ₫';
}

export function formatDate(dateStr) {
    if (!dateStr) return '—';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr;
        return d.toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
        }) + ' - ' + d.toLocaleDateString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });
    } catch {
        return dateStr;
    }
}

export const money = (n) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
    }).format(n || 0);
