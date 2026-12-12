import { ApiError } from '../../apis/apiError';
import { VISIT_STATUS_LABELS } from '../visits/visitData';

/** UC-51, UC-52: messages, filter rules and labels (docs/uc-51-52-medical-record-view.md). */

// BR-51-04: keyword and ICD-10 text limits, mirrored from the backend for feedback only.
export const KEYWORD_MIN_LENGTH = 2;
export const TEXT_FILTER_MAX_LENGTH = 100;

// UC-91 step 2: prescription status labels (SRS 17.2). SENT = sent, no answer yet.
export const PRESCRIPTION_STATUS_LABELS = {
  PENDING: 'Chưa gửi',
  SENT: 'Chưa nhận được phản hồi',
  REJECTED: 'Bị từ chối',
  ACCEPTED: 'Đã được chấp nhận',
};

export const RECORD_MSG = {
  NO_RESULT: 'Không tìm thấy kết quả.', // MSG01
  KEYWORD_TOO_SHORT: `Vui lòng nhập ít nhất ${KEYWORD_MIN_LENGTH} ký tự để tìm kiếm.`, // MSG132
  TOO_LONG: `Vượt quá độ dài tối đa ${TEXT_FILTER_MAX_LENGTH} ký tự.`, // MSG08
  DATE_RANGE: 'Ngày bắt đầu không được sau ngày kết thúc.', // MSG50
  PATIENT_NOT_FOUND: 'Không tìm thấy bệnh nhân.', // MSG39
  RECORD_NOT_FOUND: 'Không tìm thấy hồ sơ bệnh án.', // MSG39
  FILE_NOT_FOUND: 'Không tìm thấy tệp kết quả.', // MSG39
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
  SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
  SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.', // MSG80
};

// BR-51-04: the four status groups of the search; the backend owns which statuses each group holds.
export const VISIT_FILTER_OPTIONS = [
  ['ALL', 'Tất cả trạng thái'],
  ['ACTIVE', 'Đang hoạt động'],
  ['COMPLETED', 'Hoàn thành'],
  ['ABANDONED', 'Bỏ khám'],
  ['CANCELLED', 'Đã hủy'],
];

/** BR-51-04 client checks; returns { keyword?, icd10?, from? } with the message to show under each field. */
export function searchFieldErrors({ keyword, icd10, from, to }) {
  const errors = {};
  const search = (keyword ?? '').trim();
  if (search && search.length < KEYWORD_MIN_LENGTH) errors.keyword = RECORD_MSG.KEYWORD_TOO_SHORT;
  if (search.length > TEXT_FILTER_MAX_LENGTH) errors.keyword = RECORD_MSG.TOO_LONG;
  if ((icd10 ?? '').trim().length > TEXT_FILTER_MAX_LENGTH) errors.icd10 = RECORD_MSG.TOO_LONG;
  if (from && to && from > to) errors.from = RECORD_MSG.DATE_RANGE;
  return errors;
}

const FIELD_REASON_MESSAGES = {
  'keyword:TOO_SHORT': RECORD_MSG.KEYWORD_TOO_SHORT,
  'keyword:TOO_LONG': RECORD_MSG.TOO_LONG,
  'icd10:TOO_LONG': RECORD_MSG.TOO_LONG,
  'from:AFTER_TO': RECORD_MSG.DATE_RANGE,
};

/** Maps a failed UC-51/UC-52 request to a Vietnamese message; never shows the backend's own text. */
export function recordErrorMessage(error) {
  if (!(error instanceof ApiError)) return RECORD_MSG.SYSTEM_ERROR;
  const code = error.errorResponse?.code;
  if (code === 'PATIENT_NOT_FOUND') return RECORD_MSG.PATIENT_NOT_FOUND;
  if (code === 'MEDICAL_RECORD_NOT_FOUND') return RECORD_MSG.RECORD_NOT_FOUND;
  if (code === 'RESULT_IMAGE_NOT_FOUND') return RECORD_MSG.FILE_NOT_FOUND;
  if (code === 'REQUEST_VALIDATION_FAILED') {
    const details = error.errorResponse?.details ?? {};
    for (const [field, reason] of Object.entries(details)) {
      const message = FIELD_REASON_MESSAGES[`${field}:${reason}`];
      if (message) return message;
    }
    return RECORD_MSG.SYSTEM_ERROR;
  }
  if (error.status === 401) return RECORD_MSG.SESSION_EXPIRED;
  if (error.status === 403) return RECORD_MSG.FORBIDDEN;
  return RECORD_MSG.SYSTEM_ERROR;
}

/** BR-51-06: one label per status; a skipped visit keeps its status and reads "Đã bỏ qua". */
export function visitStatusLabel(status, skipped = false) {
  if (skipped) return 'Đã bỏ qua';
  return VISIT_STATUS_LABELS[status] ?? '—';
}

/** An ISO date (yyyy-MM-dd) as dd/MM/yyyy (DESIGN.md Content and Language); "—" when empty. */
export function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return day && month && year ? `${day}/${month}/${year}` : '—';
}

/** UC-53 Export Medical Record: purposes, messages and error mapping (docs/uc-53-export-medical-record.md). */

// BR-43, BR-131: the four export purposes.
export const EXPORT_PURPOSES = [
    ['LIEN_THONG', 'Trao đổi dữ liệu'],
    ['LUU_TRU', 'Lưu trữ'],
    ['CUNG_CAP_NGUOI_BENH', 'Cung cấp cho người bệnh'],
    ['CO_QUAN_CO_THAM_QUYEN', 'Cơ quan có thẩm quyền'],
];

// BR-53-03: the recipient is required when the record leaves the clinic for the patient or an authority.
export const RECIPIENT_REQUIRED = new Set(['CUNG_CAP_NGUOI_BENH', 'CO_QUAN_CO_THAM_QUYEN']);
export const RECIPIENT_MAX_LENGTH = 200;

export const EXPORT_MSG = {
    purposeRequired: 'Mục đích xuất là bắt buộc.', // MSG02
    purposeInvalid: 'Mục đích xuất không đúng định dạng.', // MSG05
    recipientRequired: 'Người nhận là bắt buộc.', // MSG02
    recipientTooLong: `Vượt quá độ dài tối đa ${RECIPIENT_MAX_LENGTH} ký tự.`, // MSG08
    NOT_CLOSED: 'Chỉ xuất được hồ sơ bệnh án đã đóng.', // MSG131
    SUCCESS: 'Xuất tệp thành công.', // MSG34
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.', // MSG80
};

/** BR-53-02: only a closed record has an archive package to export. */
export function isExportable(recordStatus) {
    return recordStatus === 'LOCKED' || recordStatus === 'ARCHIVED';
}

/** Client checks of BR-53-03, for feedback only; the backend decides. */
export function exportFieldErrors(purpose, recipient) {
    const errors = {};
    const trimmed = (recipient ?? '').trim();
    if (!purpose) errors.purpose = EXPORT_MSG.purposeRequired;
    if (RECIPIENT_REQUIRED.has(purpose) && !trimmed) errors.recipient = EXPORT_MSG.recipientRequired;
    if (trimmed.length > RECIPIENT_MAX_LENGTH) errors.recipient = EXPORT_MSG.recipientTooLong;
    return errors;
}

/** Maps an export failure to { field, message } (field-level) or { message } (dialog-level). */
export function exportError(error) {
    if (!(error instanceof ApiError)) return { message: EXPORT_MSG.SYSTEM_ERROR };
    const code = error.errorResponse?.code;
    const details = error.errorResponse?.details ?? {};
    if (code === 'EXPORT_INVALID') {
        if (details.field === 'recipient') {
            return {
                field: 'recipient',
                message: details.reason === 'TOO_LONG' ? EXPORT_MSG.recipientTooLong : EXPORT_MSG.recipientRequired,
            };
        }
        return {
            field: 'purpose',
            message: details.reason === 'INVALID' ? EXPORT_MSG.purposeInvalid : EXPORT_MSG.purposeRequired,
        };
    }
    if (code === 'EXPORT_RECORD_NOT_CLOSED') return { message: EXPORT_MSG.NOT_CLOSED };
    if (error.status === 401) return { message: EXPORT_MSG.SESSION_EXPIRED };
    if (error.status === 403) return { message: EXPORT_MSG.FORBIDDEN };
    return { message: EXPORT_MSG.SYSTEM_ERROR };
}

/** Hands a downloaded file to the browser. */
export function saveFile({ blob, fileName }) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || 'ho-so-benh-an.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
