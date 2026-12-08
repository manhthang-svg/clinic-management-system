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
 * Dữ liệu mẫu danh sách ca cận lâm sàng chờ nhập kết quả & bản nháp
 * Dùng cho màn hình Quản lý nhập kết quả CLS (ParaclinicalResultListPage)
 */

export const INITIAL_PARACLINICAL_RESULTS = [
  // --- PHÒNG 105: Phòng Siêu âm & X-quang 01 (Tổng 8 ca: 5 Chưa nhập, 3 Đang nháp, 1 Quá hạn >30p) ---
  {
    id: 'ord-res-105-01',
    queueNumber: 1,
    orderCode: 'CLS-105-0820',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'PRIORITY',
    priorityLabel: 'Ưu tiên',
    patientId: 'BN-00971',
    patientName: 'Trần Thị Thu Hà',
    birthYear: 1985,
    age: 41,
    gender: 'Nữ',
    insuranceType: 'BHYT',
    insuranceNumber: 'GD4019876543210',
    cccd: '001156009876',
    phone: '0988 765 432',
    serviceName: 'Chụp X-quang ngực thẳng kỹ thuật số (DR)',
    serviceCode: 'XQ-01',
    clinicalDiagnosis: 'J18.9 - Viêm phổi cộng đồng chưa xác định / Theo dõi tràn dịch màng phổi',
    doctorName: 'ThS.BS Trần Mai Hoa',
    doctorRoom: 'Phòng khám Nội 02',
    completedAtTime: '08:20',
    completedMinutesAgo: 45, // Quá hạn > 30 phút
    status: 'PENDING', // 'PENDING' (Chờ nhập kết quả) | 'DRAFT' (Đang lưu nháp)
  },
  {
    id: 'ord-res-105-02',
    queueNumber: 2,
    orderCode: 'CLS-105-0835',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'PRIORITY',
    priorityLabel: 'Ưu tiên',
    patientId: 'BN-00972',
    patientName: 'Nguyễn Đình Phúc',
    birthYear: 1961,
    age: 65,
    gender: 'Nam',
    insuranceType: 'VIEN_PHI',
    insuranceNumber: null,
    cccd: '001061009876',
    phone: '0973 112 233',
    serviceName: 'Siêu âm ổ bụng tổng quát',
    serviceCode: 'SA-01',
    clinicalDiagnosis: 'K35.8 - Viêm ruột thừa cấp tính nghi ngờ',
    doctorName: 'BS.CKII Lê Đình Trọng',
    doctorRoom: 'Phòng khám Ngoại chấn thương',
    completedAtTime: '08:35',
    completedMinutesAgo: 20,
    status: 'DRAFT', // Đang lưu nháp
  },
  {
    id: 'ord-res-105-03',
    queueNumber: 3,
    orderCode: 'CLS-105-0845',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'PRIORITY',
    priorityLabel: 'Ưu tiên',
    patientId: 'BN-00975',
    patientName: 'Phạm Quốc Bảo',
    birthYear: 2017,
    age: 9,
    gender: 'Nam',
    insuranceType: 'BHYT',
    insuranceNumber: 'TE1019876543210',
    cccd: '001217009876',
    phone: '0912 998 877',
    serviceName: 'Chụp X-quang xoang tư thế Blondeau – Hirtz',
    serviceCode: 'XQ-03',
    clinicalDiagnosis: 'J01.9 - Viêm xoang cấp tính, không xác định',
    doctorName: 'ThS.BS Đỗ Thị Quỳnh',
    doctorRoom: 'Phòng khám Nhi',
    completedAtTime: '08:45',
    completedMinutesAgo: 15,
    status: 'PENDING',
  },
  {
    id: 'ord-res-105-04',
    queueNumber: 4,
    orderCode: 'CLS-105-0850',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'NORMAL',
    priorityLabel: 'Thường',
    patientId: 'BN-00976',
    patientName: 'Đặng Văn Nam',
    birthYear: 1985,
    age: 41,
    gender: 'Nam',
    insuranceType: 'VIEN_PHI',
    insuranceNumber: null,
    cccd: '001085005678',
    phone: '0962 119 988',
    serviceName: 'Chụp X-quang bàn chân phải 2 tư thế (Thẳng - Nghiêng)',
    serviceCode: 'XQ-02',
    clinicalDiagnosis: 'S93.4 - Bong gân và căng cơ khớp cổ chân và bàn chân phải',
    doctorName: 'BS.CKII Lê Đình Trọng',
    doctorRoom: 'Phòng khám Ngoại chấn thương',
    completedAtTime: '08:50',
    completedMinutesAgo: 12,
    status: 'DRAFT',
  },
  {
    id: 'ord-res-105-05',
    queueNumber: 5,
    orderCode: 'CLS-105-0900',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'NORMAL',
    priorityLabel: 'Thường',
    patientId: 'BN-00970',
    patientName: 'Lê Văn Hoàng',
    birthYear: 1980,
    age: 46,
    gender: 'Nam',
    insuranceType: 'BHYT',
    insuranceNumber: 'DN4791234567890',
    cccd: '001080001234',
    phone: '0912 345 678',
    serviceName: 'Siêu âm Doppler tim và mạch máu lớn',
    serviceCode: 'SA-02',
    clinicalDiagnosis: 'I20.9 - Đau thắt ngực, không xác định',
    doctorName: 'BS.CKI Nguyễn Văn An',
    doctorRoom: 'Phòng khám Nội 01',
    completedAtTime: '09:00',
    completedMinutesAgo: 8,
    status: 'PENDING',
  },
  {
    id: 'ord-res-105-06',
    queueNumber: 6,
    orderCode: 'CLS-105-0910',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'NORMAL',
    priorityLabel: 'Thường',
    patientId: 'BN-00973',
    patientName: 'Võ Minh Khôi',
    birthYear: 1998,
    age: 28,
    gender: 'Nam',
    insuranceType: 'BHYT',
    insuranceNumber: 'HC4796677889900',
    cccd: '034098007891',
    phone: '0977 445 566',
    serviceName: 'Siêu âm ổ bụng tổng quát',
    serviceCode: 'SA-01',
    clinicalDiagnosis: 'Z00.0 - Khám sức khỏe tổng quát',
    doctorName: 'BS.CKI Nguyễn Văn An',
    doctorRoom: 'Phòng khám Nội 01',
    completedAtTime: '09:10',
    completedMinutesAgo: 5,
    status: 'PENDING',
  },
  {
    id: 'ord-res-105-07',
    queueNumber: 7,
    orderCode: 'CLS-105-0915',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'NORMAL',
    priorityLabel: 'Thường',
    patientId: 'BN-00977',
    patientName: 'Hoàng Thị Mai Loan',
    birthYear: 1992,
    age: 34,
    gender: 'Nữ',
    insuranceType: 'BHYT',
    insuranceNumber: 'DN4798899001122',
    cccd: '001192001239',
    phone: '0943 887 766',
    serviceName: 'Chụp X-quang khớp gối 2 tư thế (Thẳng - Nghiêng)',
    serviceCode: 'XQ-04',
    clinicalDiagnosis: 'M17.0 - Thoái hóa khớp gối nguyên phát hai bên',
    doctorName: 'ThS.BS Trần Mai Hoa',
    doctorRoom: 'Phòng khám Nội 02',
    completedAtTime: '09:15',
    completedMinutesAgo: 3,
    status: 'DRAFT',
  },
  {
    id: 'ord-res-105-08',
    queueNumber: 8,
    orderCode: 'CLS-105-0920',
    roomId: 'ROOM_US_XRAY_01',
    priority: 'NORMAL',
    priorityLabel: 'Thường',
    patientId: 'BN-00978',
    patientName: 'Bùi Đức Anh',
    birthYear: 1974,
    age: 52,
    gender: 'Nam',
    insuranceType: 'VIEN_PHI',
    insuranceNumber: null,
    cccd: '001074009012',
    phone: '0904 556 677',
    serviceName: 'Chụp X-quang cột sống thắt lưng',
    serviceCode: 'XQ-05',
    clinicalDiagnosis: 'M54.5 - Đau thắt lưng cơ năng / Thoái hóa cột sống',
    doctorName: 'BS.CKII Lê Đình Trọng',
    doctorRoom: 'Phòng khám Ngoại chấn thương',
    completedAtTime: '09:20',
    completedMinutesAgo: 1,
    status: 'PENDING',
  },

  // --- PHÒNG 102: Phòng Xét nghiệm Huyết học & Sinh hóa 01 ---
  {
    id: 'ord-res-102-01',
    queueNumber: 1,
    orderCode: 'CLS-102-0810',
    roomId: 'ROOM_LAB_01',
    priority: 'PRIORITY',
    priorityLabel: 'Ưu tiên',
    patientId: 'BN-00974',
    patientName: 'Hoàng Văn Thái',
    birthYear: 1970,
    age: 56,
    gender: 'Nam',
    insuranceType: 'BHYT',
    insuranceNumber: 'HT2018899001122',
    cccd: '001170008899',
    phone: '0936 998 877',
    serviceName: 'Định lượng Glucose, HbA1c và Bộ mỡ máu (Lipid panel)',
    serviceCode: 'XN-01',
    clinicalDiagnosis: 'E11.9 - Đái tháo đường type 2 không có biến chứng',
    doctorName: 'BS.CKI Nguyễn Văn An',
    doctorRoom: 'Phòng khám Nội 01',
    completedAtTime: '08:10',
    completedMinutesAgo: 40,
    status: 'DRAFT',
  },
  {
    id: 'ord-res-102-02',
    queueNumber: 2,
    orderCode: 'CLS-102-0830',
    roomId: 'ROOM_LAB_01',
    priority: 'NORMAL',
    priorityLabel: 'Thường',
    patientId: 'BN-00979',
    patientName: 'Ngô Thanh Hương',
    birthYear: 2000,
    age: 26,
    gender: 'Nữ',
    insuranceType: 'BHYT',
    insuranceNumber: 'DN4794455667788',
    cccd: '038100002345',
    phone: '0971 223 388',
    serviceName: 'Tổng phân tích nước tiểu 10 thông số & Cặn lắng',
    serviceCode: 'XN-02',
    clinicalDiagnosis: 'N39.0 - Nhiễm trùng đường tiết niệu, vị trí không xác định',
    doctorName: 'ThS.BS Trần Mai Hoa',
    doctorRoom: 'Phòng khám Nội 02',
    completedAtTime: '08:30',
    completedMinutesAgo: 18,
    status: 'PENDING',
  },

  // --- PHÒNG 106: Phòng Siêu âm màu Doppler 4D 02 ---
  {
    id: 'ord-res-106-01',
    queueNumber: 1,
    orderCode: 'CLS-106-0840',
    roomId: 'ROOM_US_02',
    priority: 'PRIORITY',
    priorityLabel: 'Ưu tiên',
    patientId: 'BN-00982',
    patientName: 'Nguyễn Thùy Linh',
    birthYear: 1995,
    age: 31,
    gender: 'Nữ',
    insuranceType: 'BHYT',
    insuranceNumber: 'DN4793344556677',
    cccd: '001195004567',
    phone: '0982 334 455',
    serviceName: 'Siêu âm 4D khảo sát hình thái dị tật thai nhi tuần 24',
    serviceCode: 'SA-4D',
    clinicalDiagnosis: 'Z34.8 - Giám sát thai nghén bình thường khác',
    doctorName: 'BS.CKI Vũ Bích Ngọc',
    doctorRoom: 'Phòng khám Sản phụ khoa',
    completedAtTime: '08:40',
    completedMinutesAgo: 22,
    status: 'DRAFT',
  },

  // --- PHÒNG 108: Phòng Điện tim & Thăm dò chức năng 01 ---
  {
    id: 'ord-res-108-01',
    queueNumber: 1,
    orderCode: 'CLS-108-0815',
    roomId: 'ROOM_ECG_01',
    priority: 'NORMAL',
    priorityLabel: 'Thường',
    patientId: 'BN-00983',
    patientName: 'Lý Quốc Tuấn',
    birthYear: 1968,
    age: 58,
    gender: 'Nam',
    insuranceType: 'VIEN_PHI',
    insuranceNumber: null,
    cccd: '001068007890',
    phone: '0903 112 345',
    serviceName: 'Điện tâm đồ (ECG) 12 đạo trình gắng sức',
    serviceCode: 'TD-ECG',
    clinicalDiagnosis: 'I20.9 - Đau thắt ngực, không xác định',
    doctorName: 'BS.CKI Nguyễn Văn An',
    doctorRoom: 'Phòng khám Nội 01',
    completedAtTime: '08:15',
    completedMinutesAgo: 35, // Quá hạn
    status: 'PENDING',
  },
];

// Demo data for the UC-67 result form until the technician API exists (ASSUMPTION: shapes follow
// docs/paraclinical-db-guide.md). Patients are fictional. Reference ranges are examples only and are
// NOT clinically validated.

// TBD: read from clinic_facility (UC-77). The endpoint is Admin-only today, and the parent agency
// ("Sở Y tế …") is not a facility field yet.
export const MOCK_CLINIC = {
  parentAgency: 'SỞ Y TẾ TỈNH MẪU',
  name: 'PHÒNG KHÁM ĐA KHOA METPH',
  address: 'Thôn Mẫu, xã Mẫu, tỉnh Mẫu',
  phone: '1900 0000',
};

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

/** The signed-in technician in demo mode. */
export const MOCK_TECHNICIAN = { id: 'tech-1', name: 'KTV Nguyễn Minh Tuấn' };

const patientA = {
  code: 'BN-000101', name: 'Nguyễn Văn Bình', age: 45, gender: 'Nam', sex: 1,
  address: 'Phường Mẫu, Tỉnh Mẫu', coverage: 'BHYT', insuranceNumber: 'DN4010000000001',
  ethnicity: 'Kinh', phone: '0900000101',
};
const patientB = {
  code: 'BN-000102', name: 'Trần Thị Hoa', age: 52, gender: 'Nữ', sex: 2,
  address: 'Xã Mẫu, Tỉnh Mẫu', coverage: 'Dịch vụ', insuranceNumber: null,
  ethnicity: 'Kinh', phone: '0900000102',
};
const patientC = {
  code: 'BN-000103', name: 'Lê Minh Khang', age: 33, gender: 'Nam', sex: 1,
  address: 'Phường Mẫu, Tỉnh Mẫu', coverage: 'BHYT', insuranceNumber: 'GD4010000000003',
  ethnicity: 'Kinh', phone: '0900000103',
};

const common = {
  orderingDoctor: 'BS Phạm Thanh Long',
  orderingRoom: 'PK Nội 1',
  department: 'Khoa Khám bệnh',
  performingDepartment: 'CĐHA-TDCN',
  priority: 'NORMAL',
};

// Reference shapes: RANGE (low–high), UPPER (normal below high), LOWER (normal above low),
// QUALITATIVE (normal values). Mirrors lab_reference_ranges.reference_type.
const CBC = [
  { code: 'WBC', name: 'WBC – Số lượng bạch cầu', unit: '10^9/L', ref: { type: 'RANGE', low: 4, high: 10 } },
  { code: 'LYM#', name: 'Lymph# – Số lượng bạch cầu lympho', unit: '10^9/L', ref: { type: 'RANGE', low: 0.8, high: 4 } },
  { code: 'MID#', name: 'Mid# – Số lượng bạch cầu mono', unit: '10^9/L', ref: { type: 'RANGE', low: 0.1, high: 1.2 } },
  { code: 'GRAN#', name: 'Gran# – Số lượng bạch cầu hạt', unit: '10^9/L', ref: { type: 'RANGE', low: 2, high: 7 } },
  { code: 'LYM%', name: 'Lymph% – Tỷ lệ bạch cầu lympho', unit: '%', ref: { type: 'RANGE', low: 18, high: 48 } },
  { code: 'MID%', name: 'Mid% – Tỷ lệ bạch cầu mono', unit: '%', ref: { type: 'RANGE', low: 3, high: 9 } },
  { code: 'GRAN%', name: 'Gran% – Tỷ lệ bạch cầu hạt', unit: '%', ref: { type: 'RANGE', low: 40, high: 75 } },
  { code: 'HGB', name: 'HGB – Nồng độ huyết sắc tố', unit: 'g/L', ref: { type: 'RANGE', low: 130, high: 180 } },
  { code: 'RBC', name: 'RBC – Số lượng hồng cầu', unit: '10^12/L', ref: { type: 'RANGE', low: 4.2, high: 5.8 } },
  { code: 'HCT', name: 'HCT – Hematocrit', unit: '%', ref: { type: 'RANGE', low: 37, high: 50 } },
  { code: 'MCV', name: 'MCV – Thể tích trung bình hồng cầu', unit: 'fL', ref: { type: 'RANGE', low: 82, high: 95 } },
  { code: 'MCH', name: 'MCH – Lượng huyết sắc tố trung bình hồng cầu', unit: 'pg', ref: { type: 'RANGE', low: 27, high: 33 } },
  { code: 'MCHC', name: 'MCHC – Nồng độ huyết sắc tố trung bình hồng cầu', unit: 'g/L', ref: { type: 'RANGE', low: 317, high: 356 } },
  { code: 'PLT', name: 'PLT – Số lượng tiểu cầu', unit: '10^9/L', ref: { type: 'RANGE', low: 140, high: 400 } },
].map((p) => ({ ...p, valueType: 'NUMERIC', group: 'Tổng phân tích tế bào máu ngoại vi' }));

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

const URINE = [
  { code: 'U_PH', name: 'pH', valueType: 'NUMERIC', unit: '', ref: { type: 'RANGE', low: 5, high: 8 } },
  { code: 'U_SG', name: 'Tỷ trọng (SG)', valueType: 'NUMERIC', unit: '', ref: { type: 'RANGE', low: 1.005, high: 1.03 } },
  { code: 'U_PRO', name: 'Protein niệu', valueType: 'QUALITATIVE', unit: '', ref: { type: 'QUALITATIVE', normal: ['NEGATIVE'] } },
  { code: 'U_GLU', name: 'Glucose niệu', valueType: 'QUALITATIVE', unit: '', ref: { type: 'QUALITATIVE', normal: ['NEGATIVE'] } },
  { code: 'U_LEU', name: 'Bạch cầu niệu', valueType: 'QUALITATIVE', unit: '', ref: { type: 'QUALITATIVE', normal: ['NEGATIVE'] } },
  { code: 'U_NIT', name: 'Nitrit', valueType: 'QUALITATIVE', unit: '', ref: { type: 'QUALITATIVE', normal: ['NEGATIVE'] } },
].map((p) => ({ ...p, group: 'Tổng phân tích nước tiểu' }));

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

export const MOCK_RESULT_ORDERS = [
  {
    ...common, id: 'cls-001', printForm: 'LAB', orderCode: 'CLS-2026-000101', kind: 'LAB', serviceCode: 'XN-HH-001',
    serviceName: 'Tổng phân tích tế bào máu ngoại vi (bằng máy đếm tổng trở)', section: 'XÉT NGHIỆM HUYẾT HỌC',
    patient: patientA, diagnosis: 'N20.2 – Sỏi thận kèm sỏi niệu quản', clinicalNote: 'Đau hông lưng trái 3 ngày.',
    orderedAt: '2026-11-01T07:40:00Z', performedAt: '2026-11-01T07:55:00Z', status: 'PERFORMED',
    performer: MOCK_TECHNICIAN, parameters: CBC, result: null,
  },
  {
    ...common, id: 'cls-002', printForm: 'LAB', orderCode: 'CLS-2026-000102', kind: 'LAB', serviceCode: 'XN-SH-GLU',
    serviceName: 'Định lượng Glucose [Máu]', section: 'XÉT NGHIỆM SINH HÓA',
    patient: patientB, diagnosis: 'E11.9 – Bệnh đái tháo đường týp 2', clinicalNote: 'Theo dõi đường huyết định kỳ.',
    orderedAt: '2026-11-01T07:10:00Z', performedAt: '2026-11-01T07:20:00Z', status: 'PERFORMED',
    performer: MOCK_TECHNICIAN,
    parameters: [{
      code: 'GLU', name: 'Glucose', valueType: 'NUMERIC', unit: 'mmol/L', group: null,
      ref: { type: 'RANGE', low: 3.9, high: 6.4 },
    }],
    result: null,
  },
  {
    ...common, id: 'cls-003', printForm: 'LAB', orderCode: 'CLS-2026-000103', kind: 'LAB', serviceCode: 'XN-NT-001',
    serviceName: 'Tổng phân tích nước tiểu', section: 'XÉT NGHIỆM NƯỚC TIỂU',
    patient: patientC, diagnosis: 'N39.0 – Nhiễm khuẩn đường tiết niệu', clinicalNote: 'Tiểu buốt, tiểu rắt.',
    orderedAt: '2026-11-01T08:05:00Z', performedAt: '2026-11-01T08:15:00Z', status: 'PERFORMED',
    performer: MOCK_TECHNICIAN, parameters: URINE, result: null,
  },
  {
    ...common, id: 'cls-004', printForm: 'ULTRASOUND', orderCode: 'CLS-2026-000104', kind: 'IMAGING', serviceCode: 'SA-OB',
    serviceName: 'Siêu âm ổ bụng tổng quát', section: 'PHIẾU SIÊU ÂM',
    patient: patientA, diagnosis: 'N20.2 – Sỏi thận kèm sỏi niệu quản', clinicalNote: 'Đau hông lưng trái 3 ngày.',
    orderedAt: '2026-11-01T07:40:00Z', performedAt: '2026-11-01T08:20:00Z', status: 'PERFORMED',
    performer: MOCK_TECHNICIAN, result: null,
  },
  {
    ...common, id: 'cls-005', printForm: 'ENDOSCOPY', orderCode: 'CLS-2026-000105', kind: 'FUNCTIONAL', serviceCode: 'NS-DDTT',
    serviceName: 'Nội soi thực quản – dạ dày – tá tràng', section: 'PHIẾU NỘI SOI', priority: 'EMERGENCY',
    patient: patientB, diagnosis: 'R07.3 – Đau ngực khác', clinicalNote: 'Đau thượng vị, ợ chua.',
    orderedAt: '2026-11-01T08:00:00Z', performedAt: '2026-11-01T08:40:00Z', status: 'PERFORMED',
    performer: MOCK_TECHNICIAN,
    result: {
      status: 'DRAFT', technique: '', description: '', sections: { thucQuan: 'Có vết trợt dài < 5 mm trên đường Z.' },
      conclusion: '', files: [], savedAt: '2026-11-01T08:45:00Z',
    },
  },
  {
    ...common, id: 'cls-006', printForm: 'CT', orderCode: 'CLS-2026-000106', kind: 'IMAGING', serviceCode: 'CT-OB',
    serviceName: 'Chụp CT ổ bụng không tiêm thuốc cản quang', section: 'PHIẾU CHỤP CẮT LỚP VI TÍNH',
    patient: patientC, diagnosis: 'N20.2 – Sỏi thận kèm sỏi niệu quản', clinicalNote: 'Siêu âm nghi sỏi niệu quản trái.',
    orderedAt: '2026-11-01T08:30:00Z', performedAt: '2026-11-01T09:00:00Z', status: 'PERFORMED',
    performer: MOCK_TECHNICIAN, result: null,
  },
  {
    ...common, id: 'cls-007', printForm: 'ECG', symptoms: 'Đau tức ngực trái, hồi hộp.', orderCode: 'CLS-2026-000107', kind: 'FUNCTIONAL', serviceCode: 'DT',
    serviceName: 'Điện tim thường', section: 'PHIẾU ĐIỆN TIM',
    patient: patientA, diagnosis: 'R07.3 – Đau ngực khác', clinicalNote: 'Đau tức ngực trái.',
    orderedAt: '2026-11-01T07:40:00Z', performedAt: '2026-11-01T09:10:00Z', status: 'PERFORMED',
    performer: { id: 'tech-2', name: 'KTV Phạm Thu Hà' }, result: null,
  },
  {
    ...common, id: 'cls-009', printForm: 'MRI', orderCode: 'CLS-2026-000109', kind: 'IMAGING', serviceCode: 'MRI-CSC',
    serviceName: 'Chụp MRI cột sống cổ không tiêm thuốc đối quang từ', section: 'PHIẾU CHỤP CỘNG HƯỞNG TỪ',
    patient: patientB, diagnosis: 'M47.8 – Thoái hóa cột sống cổ', clinicalNote: 'Đau vai gáy lan tay trái.',
    screening: { metalImplant: 'Không', priorResults: 'X-quang cột sống cổ: thoái hóa C4–C6' },
    orderedAt: '2026-11-01T09:00:00Z', performedAt: '2026-11-01T09:40:00Z', status: 'PERFORMED',
    performer: MOCK_TECHNICIAN, result: null,
  },
  {
    ...common, id: 'cls-008', printForm: 'XRAY', orderCode: 'CLS-2026-000108', kind: 'IMAGING', serviceCode: 'XQ-NT',
    serviceName: 'Chụp X-quang ngực thẳng (số hóa 1 phim)', section: 'PHIẾU CHIẾU/CHỤP X-QUANG',
    patient: patientC, diagnosis: 'J18.9 – Viêm phổi, không xác định', clinicalNote: 'Ho kéo dài 2 tuần.',
    orderedAt: '2026-11-01T07:00:00Z', performedAt: '2026-11-01T07:15:00Z', status: 'COMPLETED',
    performer: MOCK_TECHNICIAN,
    result: {
      status: 'SUBMITTED', technique: '',
      description: '- Không thấy bất thường nhu mô phổi.\n- Không thấy tràn dịch, tràn khí màng phổi hai bên.\n- Hình tim và trung thất không thấy bất thường.',
      conclusion: 'Hình ảnh tim phổi bình thường.', files: [],
      savedAt: '2026-11-01T07:30:00Z', submittedAt: '2026-11-01T07:30:00Z',
    },
  },
];

const BIOCHEMISTRY = [
  { code: 'GLU', name: 'Glucose', unit: 'mmol/L', ref: { type: 'RANGE', low: 3.9, high: 6.4 } },
  { code: 'HBA1C', name: 'HbA1c', unit: '%', ref: { type: 'UPPER', high: 6.5 } },
  { code: 'CHOL', name: 'Cholesterol toàn phần', unit: 'mmol/L', ref: { type: 'UPPER', high: 5.2 } },
  { code: 'TG', name: 'Triglycerid', unit: 'mmol/L', ref: { type: 'UPPER', high: 1.7 } },
  { code: 'HDL', name: 'HDL-C', unit: 'mmol/L', ref: { type: 'LOWER', low: 0.9 } },
  { code: 'LDL', name: 'LDL-C', unit: 'mmol/L', ref: { type: 'UPPER', high: 3.4 } },
].map((p) => ({ ...p, valueType: 'NUMERIC', group: null }));

/** Form, kind, printed section and lab parameters of each service in the technician result list. */
const LIST_SERVICE_FORMS = {
  XQ: { printForm: 'XRAY', kind: 'IMAGING', section: 'PHIẾU CHIẾU/CHỤP X-QUANG' },
  SA: { printForm: 'ULTRASOUND', kind: 'IMAGING', section: 'PHIẾU SIÊU ÂM' },
  TD: { printForm: 'ECG', kind: 'FUNCTIONAL', section: 'PHIẾU ĐIỆN TIM' },
  'XN-01': { printForm: 'LAB', kind: 'LAB', section: 'XÉT NGHIỆM SINH HÓA', parameters: BIOCHEMISTRY },
  'XN-02': { printForm: 'LAB', kind: 'LAB', section: 'XÉT NGHIỆM NƯỚC TIỂU', parameters: URINE },
};

// The normal-result texts of the list services reuse the templates of the matching demo services.
Object.assign(RESULT_TEMPLATES, {
  'XQ-01': RESULT_TEMPLATES['XQ-NT'],
  'SA-01': RESULT_TEMPLATES['SA-OB'],
  'TD-ECG': RESULT_TEMPLATES.DT,
});

function todayAt(time) {
  const [hours, minutes] = String(time ?? '00:00').split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

/**
 * Turns one row of the technician result list (constants/technicianResultData) into the order shape that the
 * result form reads, so that every row of the list opens its form. Demo data until the API exists.
 */
export function resultOrderFromListEntry(entry) {
  const form = LIST_SERVICE_FORMS[entry.serviceCode] ?? LIST_SERVICE_FORMS[entry.serviceCode.split('-')[0]];
  const performedAt = todayAt(entry.completedAtTime);
  return {
    ...common,
    id: entry.id,
    orderCode: entry.orderCode,
    printForm: form?.printForm ?? 'XRAY',
    kind: form?.kind ?? 'IMAGING',
    section: form?.section ?? 'PHIẾU KẾT QUẢ',
    serviceCode: entry.serviceCode,
    serviceName: entry.serviceName,
    orderingDoctor: entry.doctorName,
    orderingRoom: entry.doctorRoom,
    patient: {
      code: entry.patientId, name: entry.patientName, age: entry.age, gender: entry.gender,
      sex: entry.gender === 'Nam' ? 1 : 2, address: '', coverage: entry.insuranceType === 'BHYT' ? 'BHYT' : 'Dịch vụ',
      insuranceNumber: entry.insuranceNumber ?? null, ethnicity: 'Kinh', phone: entry.phone,
    },
    diagnosis: entry.clinicalDiagnosis,
    clinicalNote: '',
    orderedAt: performedAt,
    performedAt,
    status: 'PERFORMED',
    performer: MOCK_TECHNICIAN,
    ...(form?.parameters ? { parameters: form.parameters } : {}),
    result: entry.status === 'DRAFT' ? { status: 'DRAFT', savedAt: performedAt } : null,
  };
}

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

// In-memory stand-in for the technician result API (UC-64, UC-67). ASSUMPTION: replace with a real
// adapter (same method names) once the backend exposes the endpoints. Data resets on page reload.

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ResultApiError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/** Creates an independent mock store; tests create their own. */
export function createMockResultApi({ orders = MOCK_RESULT_ORDERS, technician = MOCK_TECHNICIAN, latency = 150 } = {}) {
  const store = new Map(clone(orders).map((order) => [order.id, order]));

  const view = (order) => ({ ...clone(order), isPerformer: order.performer?.id === technician.id });

  const editable = (id) => {
    const order = store.get(id);
    if (!order) throw new ResultApiError('NOT_FOUND');
    if (order.performer?.id !== technician.id) throw new ResultApiError('NOT_PERFORMER');
    if (order.result?.status === 'SUBMITTED') throw new ResultApiError('RESULT_ALREADY_SUBMITTED');
    return order;
  };

  return {
    technician,

    /** UC-64: performed orders whose result is not submitted, earliest performed first. */
    async listPending() {
      await delay(latency);
      return [...store.values()]
        .sort((a, b) => a.performedAt.localeCompare(b.performedAt))
        .map(view);
    },

    async get(id) {
      await delay(latency);
      const order = store.get(id);
      if (!order) throw new ResultApiError('NOT_FOUND');
      return view(order);
    },

    /** UC-67 AF-01: saves without locking. */
    async saveDraft(id, form) {
      await delay(latency);
      const order = editable(id);
      order.result = { ...clone(form), status: 'DRAFT', savedAt: new Date().toISOString() };
      return view(order);
    },

    /** UC-68: counts prints so that a reprint is marked "Bản sao" (AF-01). */
    async recordPrint(id) {
      await delay(0);
      const order = store.get(id);
      if (!order?.result || order.result.status !== 'SUBMITTED') throw new ResultApiError('RESULT_NOT_SUBMITTED');
      order.printCount = (order.printCount ?? 0) + 1;
      return view(order);
    },

    /** UC-67 step 9: saves and locks the result and completes the order (BR-29). */
    async submit(id, form) {
      await delay(latency);
      const order = editable(id);
      const now = new Date().toISOString();
      order.result = { ...clone(form), status: 'SUBMITTED', savedAt: now, submittedAt: now };
      order.status = 'COMPLETED';
      return view(order);
    },
  };
}

// The technician result list shows INITIAL_PARACLINICAL_RESULTS, so the store holds those orders too;
// otherwise opening a row of the list finds no order.
export const resultMockApi = createMockResultApi({
  orders: [...MOCK_RESULT_ORDERS, ...INITIAL_PARACLINICAL_RESULTS.map(resultOrderFromListEntry)],
});
