import { MSG12, MSG13, MSG80, msg39 } from '../services/useServiceForm';
import { msg56 as msg53 } from './useVisitForm';


/** YYYY-MM-DD (or an ISO instant) as dd/mm/yyyy. */
export function formatDate(value) {
  if (!value) return '—';
  if (/^\d{4}$/.test(value)) return value;
  if (/^\d{4}-\d{2}$/.test(value)) return `${value.slice(5, 7)}/${value.slice(0, 4)}`;
  const date = value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN');
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('vi-VN');
}

export function formatMoney(value) {
  return typeof value === 'number' ? `${value.toLocaleString('vi-VN')} đ` : '—';
}

export function genderLabel(patient) {
  return PATIENT_GENDER_LABELS[patient?.gioitinh] ?? '—';
}

/** Citizen ID, else passport number. */
export function identityNumber(patient) {
  return patient?.cccdSo || patient?.hochieuSo || '—';
}

export function roomLabel(room) {
  if (!room) return '—';
  return [room.code, room.name].filter(Boolean).join(' – ');
}

/**
 * Age on the registration day in whole years and months: "9 tháng" under one year, "2 tuổi 8 tháng" (or
 * "2 tuổi") from one year.
 */
export function ageText(dateOfBirth, at = new Date()) {
  if (!dateOfBirth) return '—';
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || at < birth) return '—';
  let months = (at.getFullYear() - birth.getFullYear()) * 12 + at.getMonth() - birth.getMonth();
  if (at.getDate() < birth.getDate()) months -= 1;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return `${rest} tháng`;
  return rest === 0 ? `${years} tuổi` : `${years} tuổi ${rest} tháng`;
}

/**
 * I1-D48, BR-16: a Dịch vụ visit that still has to pay has no queue number, so the reception desk prints a payment
 * guide instead of an examination ticket; the Cashier prints the examination ticket after payment (UC-71).
 */
export function needsPaymentGuide(ticket) {
  return Boolean(ticket) && ticket.visitType !== 'BHYT' && ticket.queueNumber == null;
}

// Labels for UC-40 Register Examination. Codes follow the backend enums where they exist.

// VisitDoituongbnLoai (BR-11).
export const VISIT_TYPE_LABELS = {
  BHYT: 'BHYT',
  DV: 'Dịch vụ',
};

// PriorityReason (BR-14, I1-D39).
// BR-14 priority groups that fit this clinic (no emergency care), offered for a new visit.
export const PRIORITY_REASON_OPTIONS = [
  ['CHILD_UNDER_6', 'Trẻ em dưới 06 tuổi'],
  ['PREGNANT', 'Phụ nữ có thai'],
  ['EXTREME_DISABILITY', 'Người khuyết tật đặc biệt nặng'],
  ['SEVERE_DISABILITY', 'Người khuyết tật nặng'],
  ['AGED_75_PLUS', 'Người từ đủ 75 tuổi trở lên'],
  ['MERITORIOUS', 'Người có công với cách mạng'],
];

// Labels for display, including the legacy reasons of visits recorded before V46.
export const PRIORITY_REASON_LABELS = {
  ...Object.fromEntries(PRIORITY_REASON_OPTIONS),
  ELDERLY: 'Người cao tuổi',
  FRAIL_DISABLED: 'Người suy kiệt / khuyết tật',
};

/** Whole years from `birth` to `today`, both [year, month, day]. */
function yearsBetween([by, bm, bd], [ty, tm, td]) {
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/**
 * Youngest and oldest age the patient can have on `today` (YYYY-MM-DD). The date of birth may hold only the year
 * ("YYYY") or the month ("YYYY-MM"), so both ends are kept; null when it is missing or unreadable.
 */
function ageRange(dateOfBirth, today) {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(dateOfBirth ?? '');
  const now = /^(\d{4})-(\d{2})-(\d{2})/.exec(today ?? '');
  if (!match || !now) return null;
  const [, y, m, d] = match.map(Number);
  const current = now.slice(1).map(Number);
  const earliest = [y, m || 1, d || 1];
  const latest = [y, m || 12, d || new Date(y, m || 12, 0).getDate()];
  return { min: yearsBetween(latest, current), max: yearsBetween(earliest, current) };
}

/**
 * The priority reasons the Receptionist can pick for this patient: "Trẻ em dưới 06 tuổi" only under 6, "Phụ nữ có
 * thai" only for a female patient from 10, "Người có công với cách mạng" only from 6, "Người từ đủ 75 tuổi trở lên"
 * only from 75. A reason stays shown when the date of birth is missing or too coarse to rule it out.
 * Chỉ frontend lọc các lựa chọn này; backend chưa đối chiếu lý do ưu tiên với tuổi và giới tính.
 */
export function priorityReasonOptions(patient, today) {
  const age = ageRange(patient?.ngaysinh, today);
  return PRIORITY_REASON_OPTIONS.filter(([value]) => {
    if (value === 'CHILD_UNDER_6') return !age || age.min < 6;
    // ASSUMPTION (team, 17/12/2026): mốc 10 tuổi do nhóm chọn, chưa có văn bản quy định tuổi tối thiểu.
    if (value === 'PREGNANT') return Number(patient?.gioitinh) === 2 && (!age || age.max >= 10);
    // Trẻ dưới 6 tuổi đã có lý do "Trẻ em dưới 06 tuổi".
    if (value === 'MERITORIOUS') return !age || age.max >= 6;
    if (value === 'AGED_75_PLUS') return !age || age.max >= 75;
    return true;
  });
}

// ASSUMPTION: intake-type codes sent as `lydotiepnhan`; the backend has no enum for them yet.
export const INTAKE_TYPE_LABELS = {
  EXAMINATION: 'Khám bệnh',
  FOLLOW_UP: 'Tái khám',
};

// BR-94; labels follow TT 32/2023/TT-BYT mẫu 15/BV1 mục I.13 ("1. Y tế  2. Tự đến").
export const REFERRAL_SOURCE_LABELS = {
  TU_DEN: 'Tự đến',
  CO_SO_Y_TE: 'Được giới thiệu',
};

// VisitStatus.
export const VISIT_STATUS_LABELS = {
  WAITING_FEE_PAYMENT: 'Chờ thanh toán',
  WAITING: 'Chờ khám',
  IN_EXAMINATION: 'Đang khám',
  WAITING_PARACLINICAL: 'Chờ cận lâm sàng',
  WAITING_CONCLUSION: 'Chờ kết luận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  ABANDONED: 'Bỏ khám',
};

// ParaclinicalOrderDetailStatus, labels from docs/state-transitions.md section 3.1.
// PENDING_RESULT has no documented label yet (TBD).
export const ORDERED_SERVICE_STATUS_LABELS = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  WAITING: 'Chờ thực hiện',
  IN_PROGRESS: 'Đang thực hiện',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  ABANDONED: 'Đã hủy',
};

// BR-17: a visit in any other status is active.
export const CLOSED_VISIT_STATUSES = ['COMPLETED', 'CANCELLED', 'ABANDONED'];

// patients.gioitinh.
export const PATIENT_GENDER_LABELS = {
  1: 'Nam',
  2: 'Nữ',
  3: 'Khác',
};

// UC-42: hang doi cac phong
export const REFRESH_MS = 10_000;
export const NO_DEPARTMENT = 'Chưa thuộc khoa';

export const COUNT_COLUMNS = [
    ['waitingPaymentCount', 'Chờ thanh toán', 'text-orange-700'],
    ['waitingCount', 'Chờ khám', 'text-amber-700'],
    ['inExaminationCount', 'Đang khám', 'text-blue-700'],
    ['waitingParaclinicalCount', 'Chờ CLS', 'text-violet-700'],
    ['waitingConclusionCount', 'Chờ kết luận', 'text-teal-700'],
    ['skippedCount', 'Bỏ lượt', 'text-rose-700'],
];

// doi loi tai trang thanh thong bao: het phien MSG12, khong quyen MSG13, con lai MSG80
export function loadErrorMessage(error) {
    if (error?.status === 401) return MSG12;
    if (error?.status === 403) return MSG13;
    return MSG80;
}

// loi mo hang doi 1 phong: phong khong ton tai MSG39, phong ngung / khong co bac si MSG53
export function roomQueueErrorMessage(error) {
    const code = error?.errorResponse?.code;
    if (code === 'ROOM_NOT_FOUND') return msg39('phòng khám');
    // MSG53 names the room; the backend sends its name because the room is no longer on the overview.
    if (code === 'ROOM_NOT_AVAILABLE') return msg53(error.errorResponse?.details?.roomName);
    return loadErrorMessage(error);
}

export function formatTime(value) {
    return value ? value.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
}

export function formatRegistrationTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? '—'
        : date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

// "Bac si con phai kham": luot hom nay da co so thu tu va chua xong (chua thanh toan thi chua tinh)
export function roomTotal(room) {
    return COUNT_COLUMNS
        .filter(([key]) => key !== 'waitingPaymentCount')
        .reduce((sum, [key]) => sum + (room[key] ?? 0), 0);
}

// nhom phong theo khoa, giu thu tu backend tra ve
export function groupByDepartment(rooms) {
    const groups = [];
    const byName = new Map();
    rooms.forEach((room) => {
        const name = room.departmentName || NO_DEPARTMENT;
        if (!byName.has(name)) {
            const group = { name, rooms: [] };
            byName.set(name, group);
            groups.push(group);
        }
        byName.get(name).rooms.push(room);
    });
    return groups;
}

export const PAGE_SIZE = 10;
