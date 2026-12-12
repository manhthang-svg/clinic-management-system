import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { code128Values, code128Widths, RESULT_TEMPLATES } from './technicianData';
import { resultToForm } from './useResultForm';
import { ResultPrintView } from './ResultPrintView';

// du lieu mau cua test: cac phieu ket qua theo tung mau phieu (giong du lieu API tra ve)
const TECH = { id: 'tech-1', name: 'KTV Nguyễn Minh Tuấn' };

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

const ORDERS = [
  {
    ...common, id: 'cls-001', printForm: 'LAB', orderCode: 'CLS-2026-000101', kind: 'LAB', serviceCode: 'XN-HH-001',
    serviceName: 'Tổng phân tích tế bào máu ngoại vi (bằng máy đếm tổng trở)', section: 'XÉT NGHIỆM HUYẾT HỌC',
    patient: patientA, diagnosis: 'N20.2 – Sỏi thận kèm sỏi niệu quản', clinicalNote: 'Đau hông lưng trái 3 ngày.',
    orderedAt: '2026-11-01T07:40:00Z', performedAt: '2026-11-01T07:55:00Z', status: 'PERFORMED',
    performer: TECH, parameters: CBC, result: null,
  },
  {
    ...common, id: 'cls-002', printForm: 'LAB', orderCode: 'CLS-2026-000102', kind: 'LAB', serviceCode: 'XN-SH-GLU',
    serviceName: 'Định lượng Glucose [Máu]', section: 'XÉT NGHIỆM SINH HÓA',
    patient: patientB, diagnosis: 'E11.9 – Bệnh đái tháo đường týp 2', clinicalNote: 'Theo dõi đường huyết định kỳ.',
    orderedAt: '2026-11-01T07:10:00Z', performedAt: '2026-11-01T07:20:00Z', status: 'PERFORMED',
    performer: TECH,
    parameters: [{
      code: 'GLU', name: 'Glucose', valueType: 'NUMERIC', unit: 'mmol/L', group: null,
      ref: { type: 'RANGE', low: 3.9, high: 6.4 },
    }],
    result: null,
  },
  {
    ...common, id: 'cls-004', printForm: 'ULTRASOUND', orderCode: 'CLS-2026-000104', kind: 'IMAGING', serviceCode: 'SA-OB',
    serviceName: 'Siêu âm ổ bụng tổng quát', section: 'PHIẾU SIÊU ÂM',
    patient: patientA, diagnosis: 'N20.2 – Sỏi thận kèm sỏi niệu quản', clinicalNote: 'Đau hông lưng trái 3 ngày.',
    orderedAt: '2026-11-01T07:40:00Z', performedAt: '2026-11-01T08:20:00Z', status: 'PERFORMED',
    performer: TECH, result: null,
  },
  {
    ...common, id: 'cls-005', printForm: 'ENDOSCOPY', orderCode: 'CLS-2026-000105', kind: 'FUNCTIONAL', serviceCode: 'NS-DDTT',
    serviceName: 'Nội soi thực quản – dạ dày – tá tràng', section: 'PHIẾU NỘI SOI', priority: 'EMERGENCY',
    patient: patientB, diagnosis: 'R07.3 – Đau ngực khác', clinicalNote: 'Đau thượng vị, ợ chua.',
    orderedAt: '2026-11-01T08:00:00Z', performedAt: '2026-11-01T08:40:00Z', status: 'PERFORMED',
    performer: TECH,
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
    performer: TECH, result: null,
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
    performer: TECH, result: null,
  },
  {
    ...common, id: 'cls-008', printForm: 'XRAY', orderCode: 'CLS-2026-000108', kind: 'IMAGING', serviceCode: 'XQ-NT',
    serviceName: 'Chụp X-quang ngực thẳng (số hóa 1 phim)', section: 'PHIẾU CHIẾU/CHỤP X-QUANG',
    patient: patientC, diagnosis: 'J18.9 – Viêm phổi, không xác định', clinicalNote: 'Ho kéo dài 2 tuần.',
    orderedAt: '2026-11-01T07:00:00Z', performedAt: '2026-11-01T07:15:00Z', status: 'COMPLETED',
    performer: TECH,
    result: {
      status: 'SUBMITTED', technique: '',
      description: '- Không thấy bất thường nhu mô phổi.\n- Không thấy tràn dịch, tràn khí màng phổi hai bên.\n- Hình tim và trung thất không thấy bất thường.',
      conclusion: 'Hình ảnh tim phổi bình thường.', files: [],
      savedAt: '2026-11-01T07:30:00Z', submittedAt: '2026-11-01T07:30:00Z',
    },
  },
];

function order(id, patch = {}) {
  return { ...ORDERS.find((item) => item.id === id), ...patch };
}

function descriptive(id, extra = {}) {
  const base = order(id);
  const template = RESULT_TEMPLATES[base.serviceCode];
  const form = {
    ...resultToForm({ ...base, result: null }),
    ...template,
    files: [{ id: 'f1', name: 'a.jpg', type: 'image/jpeg', size: 1, url: 'blob:a', caption: 'Hang vị' }],
    ...extra,
  };
  return { order: { ...base, result: { status: 'SUBMITTED', submittedAt: '2026-11-01T10:00:00Z' } }, form };
}

describe('code128', () => {
  it('adds start, checksum and stop symbols', () => {
    expect(code128Values('A')).toEqual([104, 33, 34, 106]);
  });

  it('uses 11 modules per symbol and 13 for stop', () => {
    const widths = code128Widths('CLS-2026-000101');
    const symbols = 'CLS-2026-000101'.length + 2;
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(symbols * 11 + 13);
  });
});

describe('ResultPrintView', () => {
  it('prints the lab slip with header, barcode, times, flagged values and two signatures', () => {
    const lab = order('cls-002', { result: { status: 'SUBMITTED', submittedAt: '2026-11-01T08:09:00Z' } });
    render(<ResultPrintView order={lab} form={{ ...resultToForm(lab), values: { GLU: '11.4' }, receivedAt: '2026-11-01T07:14', conclusion: 'Tăng' }} />);

    const slip = screen.getByRole('article', { name: 'Phiếu kết quả in' });
    expect(slip).toHaveTextContent('PHIẾU KẾT QUẢ XÉT NGHIỆM');
    expect(slip).toHaveTextContent('MS: 17/BV2');
    expect(slip).toHaveTextContent('TG nhận mẫu');
    expect(slip).toHaveTextContent('XÉT NGHIỆM SINH HÓA');
    expect(slip).toHaveTextContent('Cử nhân xét nghiệm');
    expect(slip).toHaveTextContent('Bác sĩ điều trị');
    expect(screen.getByRole('img', { name: 'Mã vạch CLS-2026-000102' })).toBeInTheDocument();
    // The high value is red and also says so in text, so it reads the same without color (DESIGN.md).
    const value = screen.getByText('11.4', { exact: false });
    expect(value).toHaveClass('text-red-600');
    expect(value).toHaveTextContent('11.4 (Cao ↑)');
  });

  it('numbers the parent group of a blood count like the paper form', () => {
    const cbc = order('cls-001', { result: { status: 'SUBMITTED' } });
    render(<ResultPrintView order={cbc} form={resultToForm(cbc)} />);
    expect(screen.getByRole('article')).toHaveTextContent('Tổng phân tích tế bào máu ngoại vi');
  });

  it.each([
    ['cls-004', 'PHIẾU SIÊU ÂM', 'KẾT QUẢ SIÊU ÂM'],
    ['cls-005', 'PHIẾU NỘI SOI', 'Hang vị'],
    ['cls-006', 'PHIẾU CHỤP CẮT LỚP VI TÍNH', '* Mô tả:'],
    ['cls-009', 'PHIẾU CHỤP CỘNG HƯỞNG TỪ', 'dị vật kim loại'],
    ['cls-008', 'PHIẾU CHIẾU/CHỤP X-QUANG', 'Mô tả kết quả chiếu/chụp'],
    ['cls-007', 'PHIẾU ĐIỆN TIM', '2. Kết luận:'],
  ])('prints %s as %s', (id, title, marker) => {
    const { order: slipOrder, form } = descriptive(id);
    render(<ResultPrintView order={slipOrder} form={form} />);
    const slip = screen.getByRole('article', { name: 'Phiếu kết quả in' });
    expect(slip).toHaveTextContent(title);
    expect(slip).toHaveTextContent(marker);
    expect(slip).toHaveTextContent(slipOrder.patient.name);
    // da bo truong "Loi dan cua BS chuyen khoa"
    expect(slip).not.toHaveTextContent('Lời dặn');
  });

  it('prints no image on the ECG slip, like the sample slip', () => {
    const files = [{ id: 'e1', name: 'dt1.png', type: 'image/png', size: 1, url: 'blob:e1', caption: 'DII dài' }];
    const { order: slipOrder, form } = descriptive('cls-007', { files });
    render(<ResultPrintView order={slipOrder} form={form} />);
    expect(screen.queryByRole('img', { name: 'DII dài' })).not.toBeInTheDocument();
  });

  it('marks a reprint as a copy and is signed by the performer, never a typed name', () => {
    const { order: slipOrder, form } = descriptive('cls-004', { readingDoctor: 'BS Nguyễn Thị Nhàn' });
    render(<ResultPrintView order={{ ...slipOrder, printCount: 1 }} form={form} />);
    expect(screen.getByText('BẢN SAO')).toBeInTheDocument();
    expect(screen.getByText(slipOrder.performer.name)).toBeInTheDocument();
    expect(screen.queryByText('BS Nguyễn Thị Nhàn')).not.toBeInTheDocument();
  });
});

describe('ResultPrintView – UC-68 header and performer', () => {
  it('prints the configured clinic, the registration code and the performed time', () => {
    const { order: base, form } = descriptive('cls-008');
    render(<ResultPrintView
      order={{
        ...base,
        clinic: { name: 'Phòng khám Đa khoa Thử', address: '1 Đường Số 1', phone: '0281234567' },
        registrationCode: 'DK0000000123',
        performedAt: '2026-11-01T09:00:00Z',
      }}
      form={form}
    />);

    expect(screen.getByText('Phòng khám Đa khoa Thử')).toBeInTheDocument();
    expect(screen.queryByText('PHÒNG KHÁM ĐA KHOA METPH')).not.toBeInTheDocument();
    expect(screen.getByText('DK0000000123')).toBeInTheDocument();
    expect(screen.queryByText('Máy thực hiện:')).not.toBeInTheDocument();
    expect(screen.getByText('Thời gian thực hiện:')).toBeInTheDocument();
  });

  it('shows that the clinic is not configured instead of the sample header', () => {
    const { order: base, form } = descriptive('cls-008');
    render(<ResultPrintView order={{ ...base, clinic: null }} form={form} />);

    expect(screen.getByText('CHƯA CẤU HÌNH THÔNG TIN PHÒNG KHÁM')).toBeInTheDocument();
  });
});

describe('ResultPrintView – slips without images', () => {
  it('prints no film image on the X-ray, CT or MRI slip, like the sample slips', () => {
    const files = [1, 2].map((n) => ({
      id: `x${n}`, name: `phim-${n}.jpg`, type: 'image/jpeg', size: 1, url: `blob:x${n}`, caption: `Phim ${n}`,
    }));
    ['cls-008', 'cls-006', 'cls-009'].forEach((id) => {
      const { order: base, form } = descriptive(id, { files, imageLink: 'https://pacs/1' });
      const { unmount } = render(<ResultPrintView order={base} form={form} />);
      expect(screen.queryAllByRole('img', { name: /^Phim / })).toHaveLength(0);
      expect(screen.queryByText(/Link xem phim/)).not.toBeInTheDocument();
      unmount();
    });
  });
});
