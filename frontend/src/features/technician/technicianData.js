import { createContext } from 'react';

/**
 * Các hằng số nghiệp vụ cho module Kỹ thuật viên Cận lâm sàng
 */

export const REJECT_REASONS = [
  'Bệnh nhân có thai hoặc nghi ngờ có thai (Chống chỉ định tia X / CT)',
  'Bệnh nhân chưa nhịn ăn đủ thời gian theo quy trình kỹ thuật',
  'Bệnh nhân có tiền sử sốc phản vệ nặng / dị ứng chất khảo sát',
  'Bệnh nhân không hợp tác hoặc tự ý từ chối thực hiện kỹ thuật',
  'Tình trạng lâm sàng chuyển nặng đột xuất, cần chuyển cấp cứu ngay',
  'Máy / Thiết bị y tế gặp sự cố kỹ thuật đột xuất cần bảo trì',
  'Chỉ định sai vị trí giải phẫu / Sai danh mục kỹ thuật',
  'Lý do khác',
];

// UC-66: thong bao va ham dung chung cho hang doi KTV va hop thoai tra ve hang cho

export const RETURN_REASON_MAX_LENGTH = 500;

// ly do tra ve hang cho hay gap (KTV co the tu nhap)
export const RETURN_REASONS = [
  'Bệnh nhân chưa chuẩn bị (chưa nhịn ăn, chưa uống nước, chưa nhịn tiểu…)',
  'Bệnh nhân không muốn thực hiện nữa',
  'Bệnh nhân cần chờ bác sĩ chuyên khoa',
];

export const PERFORM_MESSAGES = {
  performed: 'Chỉ định cập nhật thành công.', // MSG03
  returned: 'Đã trả chỉ định về hàng chờ.',
  notPerformer: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
  notInProgress: 'Chỉ định không còn ở trạng thái đang thực hiện. Vui lòng tải lại danh sách.',
  sessionExpired: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
  systemError: 'Đã có lỗi hệ thống. Vui lòng thử lại sau.', // MSG99
  reasonRequired: 'Lý do trả về hàng chờ là bắt buộc.', // MSG02
  reasonTooLong: `Vượt quá độ dài tối đa ${RETURN_REASON_MAX_LENGTH} ký tự.`, // MSG08
};

// doi loi thao tac UC-66 thanh thong bao tieng Viet
export function performErrorMessage(error) {
  const code = error?.errorResponse?.code;
  if (error?.status === 401) return PERFORM_MESSAGES.sessionExpired;
  if (code === 'PARACLINICAL_SERVICE_NOT_IN_PROGRESS') return PERFORM_MESSAGES.notInProgress;
  if (error?.status === 403) return PERFORM_MESSAGES.notPerformer;
  return PERFORM_MESSAGES.systemError;
}

// kiem tra ly do tra ve, hop le thi tra ''
export function validateReturnReason(reason) {
  const text = String(reason ?? '').trim();
  if (!text) return PERFORM_MESSAGES.reasonRequired;
  if (text.length > RETURN_REASON_MAX_LENGTH) return PERFORM_MESSAGES.reasonTooLong;
  return '';
}

// API ket qua dang dung lam duoc gi (co tai / xoa anh hay chi xem truoc)
export const ResultApiContext = createContext({ supportsFiles: true });

/**
 * Print layout per service, following the clinic's printed forms: form code ("MS"), title, how the
 * result is laid out and who signs it. ASSUMPTION: form codes copied from the sample forms.
 */
export const PRINT_FORMS = {
  LAB: {
    formCode: '17/BV2', title: 'PHIẾU KẾT QUẢ XÉT NGHIỆM', layout: 'LAB', signer: 'Cử nhân xét nghiệm', priorityBox: true,
  },
  ULTRASOUND: {
    formCode: '11/BV-02', title: 'PHIẾU SIÊU ÂM', layout: 'ULTRASOUND', signer: 'Bác sĩ chuyên khoa', priorityBox: false,
    nameLabel: 'Họ tên người bệnh:', fields: ['address', 'room', 'diagnosis', 'request'],
  },
  ENDOSCOPY: {
    formCode: '11/BV-02', title: 'PHIẾU NỘI SOI', layout: 'ENDOSCOPY', signer: 'Bác sĩ chuyên khoa', priorityBox: false,
    nameLabel: 'Họ tên người bệnh:', fields: ['coverage', 'address', 'room', 'diagnosis', 'request'], ethnicity: true,
  },
  XRAY: {
    formCode: '09/BV2', title: 'PHIẾU CHIẾU/CHỤP X-QUANG', layout: 'XRAY', signer: 'BS CN Hình ảnh', priorityBox: true,
    nameLabel: 'Họ và tên:', fields: ['coverage', 'address', 'room', 'diagnosis'], ethnicity: true,
  },
  CT: {
    formCode: '09/BV2', title: 'PHIẾU CHỤP CẮT LỚP VI TÍNH', layout: 'CT_MRI', signer: 'Bác sĩ chuyên khoa', priorityBox: true,
    nameLabel: 'Họ và tên:', fields: ['coverage', 'address', 'room', 'diagnosis', 'request'],
  },
  MRI: {
    formCode: '09/BV2', title: 'PHIẾU CHỤP CỘNG HƯỞNG TỪ', layout: 'CT_MRI', signer: 'Bác sĩ chuyên khoa', priorityBox: true,
    nameLabel: 'Họ và tên:', fields: ['coverage', 'address', 'room', 'diagnosis', 'request', 'screening'], ethnicity: true,
  },
  ECG: {
    formCode: '12/BV-02', title: 'PHIẾU ĐIỆN TIM', layout: 'ECG', signer: 'Bác sĩ', priorityBox: true,
    nameLabel: 'Họ tên người bệnh:', fields: ['coverage', 'address', 'departmentRoom', 'symptoms', 'diagnosis', 'request'],
  },
};

// Nhan tieng Viet cho ma ket qua dinh tinh (lab_parameters.allowed_values). ASSUMPTION: cach dich do nhom dat,
// SRS chua co bang nhan; ma la khong co trong bang thi hien nguyen ma.
export const QUALITATIVE_LABELS = {
  NEGATIVE: 'Âm tính',
  TRACE: 'Vết',
  POSITIVE: 'Dương tính',
  INDETERMINATE: 'Không xác định',
  INVALID: 'Không hợp lệ',
  NORMAL: 'Bình thường',
  ONE_PLUS: '1+',
  TWO_PLUS: '2+',
  THREE_PLUS: '3+',
  FOUR_PLUS: '4+',
  CLEAR: 'Trong',
  SLIGHTLY_CLOUDY: 'Hơi đục',
  CLOUDY: 'Đục',
  TURBID: 'Rất đục',
  PALE_YELLOW: 'Vàng nhạt',
  YELLOW: 'Vàng',
  DARK_YELLOW: 'Vàng sẫm',
  AMBER: 'Vàng cam',
  RED: 'Đỏ',
  BROWN: 'Nâu',
  OTHER: 'Màu khác',
};

// danh sach mac dinh khi chi so khong gui kem allowedValues (du lieu mau cu)
export const QUALITATIVE_OPTIONS = ['NEGATIVE', 'TRACE', 'POSITIVE']
  .map((value) => ({ value, label: QUALITATIVE_LABELS[value] }));

/** Text that pre-fills the description of a descriptive result; no database table until a use case exists (V34). */
export const RESULT_TEMPLATES = {
  'SA-OB': {
    description: [
      'GAN: Kích thước bình thường, nhu mô đều, không có khối.',
      'MẬT: Đường mật trong và ngoài gan không giãn, không có sỏi.',
      'Túi mật: Thành mỏng, dịch trong, không có sỏi.',
      'TỤY: Kích thước bình thường, nhu mô đều.',
      'LÁCH: Kích thước bình thường, nhu mô đều.',
      'THẬN PHẢI: Kích thước bình thường, nhu mô đều, đài bể thận không giãn.',
      'THẬN TRÁI: Kích thước bình thường, nhu mô đều, đài bể thận không giãn.',
      'BÀNG QUANG: Thành mỏng, dịch trong, không có sỏi.',
      'NHẬN XÉT KHÁC: Ổ bụng không có dịch, không có hạch bất thường.',
    ].join('\n'),
    conclusion: 'Hiện tại chưa phát hiện bất thường trên siêu âm.',
  },
  'NS-DDTT': {
    description: [
      'Thực quản: Niêm mạc bình thường.',
      'Tâm vị: Đóng kín bình thường.',
      'Phình vị dạ dày: Sạch, niêm mạc bình thường.',
      'Thân vị: Bình thường.',
      'Hang vị: Niêm mạc bình thường.',
      'Môn vị: Tròn, lưu thông tốt.',
      'Hành tá tràng: Bình thường.',
      'Tá tràng: Bình thường.',
    ].join('\n'),
    conclusion: 'Hình ảnh nội soi thực quản – dạ dày – tá tràng bình thường.',
  },
  'CT-OB': {
    technique: 'Chụp CT ổ bụng độ dày lớp cắt 5 mm từ vòm hoành đến tiểu khung, không tiêm thuốc cản quang.',
    description: [
      '- Gan: Kích thước bình thường, bờ đều. Không thấy khối bất thường.',
      '- Đường mật trong và ngoài gan: Không giãn.',
      '- Tụy, lách: Hình dạng và kích thước bình thường.',
      '- Thận hai bên: Hình dạng và kích thước bình thường, không có sỏi.',
      '- Ổ bụng: Không có dịch, khí tự do.',
    ].join('\n'),
    conclusion: 'Hiện tại chưa phát hiện bất thường trên phim CT ổ bụng.',
  },
  'MRI-CSC': {
    technique: 'Chụp cộng hưởng từ cột sống cổ với các chuỗi xung sagittal T1W, T2W, T2 STIR, axial T2W, không tiêm thuốc đối quang từ.',
    description: [
      '- Đường cong sinh lý cột sống cổ bình thường.',
      '- Các thân đốt sống cổ tín hiệu trong giới hạn bình thường, không có hiện tượng xẹp, trượt đốt sống.',
      '- Các đĩa đệm không thoát vị.',
      '- Hệ thống dây chằng cột sống cổ hình thái và tín hiệu trong giới hạn bình thường.',
      '- Không thấy bất thường về kích thước và tín hiệu của tủy.',
      '- Không thấy bất thường phần mềm quanh thân đốt sống.',
    ].join('\n'),
    conclusion: 'Hiện tại chưa phát hiện bất thường trên phim MRI cột sống cổ.',
  },
  'XQ-NT': {
    description: [
      '- Không thấy bất thường nhu mô phổi.',
      '- Không thấy hạch rốn phổi.',
      '- Không thấy tràn dịch, tràn khí màng phổi hai bên.',
      '- Hình tim và trung thất không thấy bất thường.',
    ].join('\n'),
    conclusion: '- Hình ảnh tim phổi bình thường.',
  },
  'DT': {
    description: [
      'Huyết áp: … mmHg',
      'Chuyển đạo mẫu: DII',
      'Nhịp: Nhịp xoang, tần số … CK/P',
      'Trục: Trung gian',
      'P: Bình thường',
      'PQ: Bình thường',
      'QRS: Bình thường',
      'ST: Bình thường',
      'T: Bình thường',
      'QT: Bình thường',
    ].join('\n'),
    conclusion: 'Hiện tại điện tim đồ bình thường.',
  },
};

// ma dich vu dung chung mau mo ta binh thuong
Object.assign(RESULT_TEMPLATES, {
  'XQ-01': RESULT_TEMPLATES['XQ-NT'],
  'SA-01': RESULT_TEMPLATES['SA-OB'],
  'TD-ECG': RESULT_TEMPLATES.DT,
});

// Tab "Đã hoàn thành" (UC-67, UC-68): ngay theo gio Asia/Ho_Chi_Minh, khong phu thuoc mui gio may tinh

export const CLINIC_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const PRINT_OWNER_ONLY = 'Chỉ người thực hiện dịch vụ mới in phiếu kết quả';

// ngay (YYYY-MM-DD) theo gio phong kham, lui lai `daysBack` ngay
export function clinicDate(now = new Date(), daysBack = 0) {
  const shifted = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
  // en-CA cho dang YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(shifted);
}

// khoang ngay cua nut chon nhanh: Hom nay / 7 ngay qua (tinh ca hom nay)
export function quickRange(kind, now = new Date()) {
  const today = clinicDate(now);
  if (kind === 'LAST_7_DAYS') return { fromDate: clinicDate(now, 6), toDate: today };
  return { fromDate: today, toDate: today };
}

// thoi diem gui KQ: dd/MM/yyyy HH:mm gio VN
export function formatSubmittedAt(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

// nhan cua 1 KTV trong dropdown: chinh minh co them "(Tôi)"
export function performerLabel(performer) {
  return performer.current ? `${performer.name} (Tôi)` : performer.name;
}

// Gom nhom danh sach da hoan thanh: 1 benh nhan / 1 phieu chi dinh hien 1 dong duy nhat (giong hang doi & cho nhap KQ)
export function groupCompletedResults(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const groups = new Map();

  for (const item of rows) {
    const baseOrderCode = item.orderCode?.replace(/-\d+$/, '') || item.orderCode || '';
    const groupKey = `${item.patientId || ''}_${baseOrderCode || item.id}`;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, { ...item, baseOrderCode, services: [item] });
    } else {
      groups.get(groupKey).services.push(item);
    }
  }

  return Array.from(groups.values()).map((group) => {
    const { services } = group;
    const performers = Array.from(new Set(services.map((s) => s.performerName).filter(Boolean)));
    const latestSubmittedAt = services.reduce((latest, s) => {
      if (!s.submittedAt) return latest;
      if (!latest) return s.submittedAt;
      return new Date(s.submittedAt).getTime() > new Date(latest).getTime() ? s.submittedAt : latest;
    }, group.submittedAt);
    const printableService = services.find((s) => Boolean(s.canPrint)) || null;
    const displayOrderCode = services.length > 1 ? group.baseOrderCode : group.orderCode;

    return {
      ...group,
      displayOrderCode,
      performerName: performers.join(', ') || group.performerName,
      submittedAt: latestSubmittedAt,
      canPrint: Boolean(printableService),
      printableServiceId: printableService?.id || services[0]?.id,
      viewServiceId: (printableService || services[0])?.id,
    };
  });
}

// Backend trả một phần tử cho mỗi dịch vụ. Hàng đợi hiển thị một dòng cho mỗi phiếu chỉ định.
// Các hàm dưới đây xác định trạng thái của dòng và chọn dịch vụ tương ứng khi kỹ thuật viên thao tác.

// dich vu da vao hang doi phong: da check-in, co so thu tu hoac da lam tiep
export function isServiceCheckedIn(service) {
  return Boolean(
    service?.isCheckedIn
      || (service?.queueNumber != null && service.queueNumber > 0)
      || service?.status === 'IN_PROGRESS'
      || service?.status === 'PENDING_RESULT'
      || service?.status === 'COMPLETED',
  );
}

// dich vu bi bo qua (goi khong co mat)
function isSkippedService(service) {
  return Boolean(service.isSkipped) || service.status === 'SKIPPED';
}

// trang thai cua dong, uu tien viec gap nhat: dang lam > cho > bo qua > cho ket qua > xong > huy
// dong da lam het thi khong duoc quay ve cho (neu khong nut Tiep nhan hien lai)
export function groupStatusOf(services) {
  if (services.some((s) => s.status === 'IN_PROGRESS')) return 'IN_PROGRESS';
  if (services.some((s) => s.status === 'WAITING' && !isSkippedService(s))) return 'WAITING';
  if (services.some((s) => (s.status === 'WAITING' || s.status === 'SKIPPED') && isSkippedService(s))) return 'SKIPPED';
  if (services.some((s) => s.status === 'PENDING_RESULT')) return 'PENDING_RESULT';
  if (services.some((s) => s.status === 'COMPLETED')) return 'COMPLETED';
  return 'CANCELLED';
}

// dich vu ma nut thao tac cua dong ap dung
export function serviceForAction(group, canAct) {
  const services = group.roomServices ?? [group];
  const matches = group.status === 'SKIPPED'
    ? (s) => isSkippedService(s)
    : group.status === 'WAITING'
      ? (s) => s.status === 'WAITING' && !isSkippedService(s)
      : (s) => s.status === group.status;
  return canAct
    ? services.find((service) => matches(service) && canAct(service))
    : services.find(matches) ?? services[0];
}

// ma vach Code 128 cho ma phieu in tren phieu ket qua
// TBD: thu voi may quet ma vach cua phong kham

const PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const START_B = 104;
const STOP = 106;

// cac gia tri ky hieu: start, du lieu, checksum, stop
export function code128Values(text) {
  const data = Array.from(text).map((char) => {
    const code = char.charCodeAt(0);
    if (code < 32 || code > 126) throw new Error(`Code 128B cannot encode "${char}"`);
    return code - 32;
  });
  const checksum = data.reduce((sum, value, index) => sum + value * (index + 1), START_B) % 103;
  return [START_B, ...data, checksum, STOP];
}

// do rong vach den / trang xen ke
export function code128Widths(text) {
  return code128Values(text).flatMap((value) => Array.from(PATTERNS[value], Number));
}

