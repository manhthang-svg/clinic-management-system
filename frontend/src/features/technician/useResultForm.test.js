import { describe, expect, it } from 'vitest';
import { MAX_FILES, checkFiles, formForSave, formatReference, interpret, parseNumber, qualitativeOptions, resultToForm, RECEIVED_BEFORE_ORDER, RECEIVED_IN_FUTURE, receivedAtError, resultErrorMessage, resultFieldErrors, templateFor, validateResult, composeDescription, normalSections } from './useResultForm';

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

const glucose = { code: 'GLU', valueType: 'NUMERIC', ref: { type: 'RANGE', low: 3.9, high: 6.4 } };
const ldl = { code: 'LDL', valueType: 'NUMERIC', ref: { type: 'UPPER', high: 3.9 } };
const hdl = { code: 'HDL', valueType: 'NUMERIC', ref: { type: 'LOWER', low: 0.9 } };
const protein = { code: 'U_PRO', valueType: 'QUALITATIVE', ref: { type: 'QUALITATIVE', normal: ['NEGATIVE'] } };

const order = (id) => ORDERS.find((item) => item.id === id);

describe('resultForm', () => {
  it('parses decimal commas and rejects text', () => {
    expect(parseNumber('6,2')).toBe(6.2);
    expect(parseNumber('abc')).toBeNull();
  });

  it('interprets values against each reference type', () => {
    expect(interpret(glucose, '11.4')).toBe('HIGH');
    expect(interpret(glucose, '3.5')).toBe('LOW');
    expect(interpret(glucose, '5')).toBe('NORMAL');
    expect(interpret(ldl, '6.4')).toBe('HIGH');
    expect(interpret(hdl, '1.8')).toBe('NORMAL');
    expect(interpret(hdl, '0.5')).toBe('LOW');
    expect(interpret(protein, 'POSITIVE')).toBe('ABNORMAL');
    expect(interpret(glucose, '')).toBeNull();
  });

  it('formats references like the printed slip', () => {
    expect(formatReference(glucose.ref)).toBe('3.9 – 6.4');
    expect(formatReference(ldl.ref)).toBe('< 3.9');
    expect(formatReference(hdl.ref)).toBe('> 0.9');
    expect(formatReference(protein.ref)).toBe('Âm tính');
  });

  it('requires the sample time, every lab value, numbers for numeric ones, and a conclusion', () => {
    const lab = order('cls-002');
    const errors = validateResult(lab, { ...resultToForm(lab), receivedAt: '', values: { GLU: 'x' } });
    expect(errors).toEqual({
      receivedAt: 'Vui lòng nhập thời gian nhận mẫu.',
      'value:GLU': 'Phải là số',
      conclusion: 'Vui lòng nhập kết luận.',
    });
    expect(validateResult(lab, {
      ...resultToForm(lab), receivedAt: '2026-11-30T08:00', values: { GLU: '5,1' }, conclusion: 'Bình thường',
    })).toEqual({});
  });

  it('uses one free-text description for an endoscopy and keeps the sites of an old draft', () => {
    const endoscopy = order('cls-005');
    const form = resultToForm(endoscopy);
    expect(form.sections).toBeUndefined();
    expect(form.description).toContain('Thực quản: Có vết trợt');
    // vi tri khong soi (de trong) khong con bi bao loi
    expect(validateResult(endoscopy, form)).not.toHaveProperty('section:tamVi');
    expect(validateResult(endoscopy, { ...form, description: ' ' })).toHaveProperty('description');
    expect(formForSave(endoscopy, form).description).toBe(form.description);
  });

  it('refuses a sample received in the future, like the backend', () => {
    const lab = order('cls-002');
    const now = new Date('2026-11-30T10:00:00');
    const form = { ...resultToForm(lab), values: { GLU: '5' }, conclusion: 'Bình thường' };
    expect(receivedAtError({ receivedAt: '2026-11-30T10:01' }, now)).toBe(RECEIVED_IN_FUTURE);
    expect(receivedAtError({ receivedAt: '2026-11-30T10:00' }, now)).toBe('');
    expect(receivedAtError({ receivedAt: '' }, now)).toBe('');
    expect(validateResult(lab, { ...form, receivedAt: '2026-12-01T08:00' }, now))
      .toHaveProperty('receivedAt', RECEIVED_IN_FUTURE);
    expect(validateResult(lab, { ...form, receivedAt: '2026-11-30T08:00' }, now)).toEqual({});
  });

  it('refuses a sample received before the order, compared by the minute (BR-104)', () => {
    const now = new Date('2026-11-30T10:00:00');
    const orderedAt = new Date('2026-11-30T09:00:40').toISOString();
    expect(receivedAtError({ receivedAt: '2026-11-30T08:59' }, now, orderedAt)).toBe(RECEIVED_BEFORE_ORDER);
    // cung phut voi luc chi dinh thi hop le (o nhap chi co den phut)
    expect(receivedAtError({ receivedAt: '2026-11-30T09:00' }, now, orderedAt)).toBe('');
    expect(receivedAtError({ receivedAt: '2026-11-30T09:30' }, now, null)).toBe('');
  });

  it('lists the field errors the backend returns, even for a field the form does not show', () => {
    const error = {
      code: 'REQUEST_VALIDATION_FAILED',
      errorResponse: { details: { description: 'Vui lòng nhập mô tả kết quả', 'section:huyetAp': 'Bắt buộc' } },
    };
    expect(resultFieldErrors(error)).toEqual({ description: 'Vui lòng nhập mô tả kết quả', 'section:huyetAp': 'Bắt buộc' });
    expect(resultErrorMessage(error)).toBe('Vui lòng sửa các ô được đánh dấu. Vui lòng nhập mô tả kết quả; Bắt buộc.');
    expect(resultFieldErrors({ code: 'NOT_FOUND' })).toEqual({});
  });

  it('requires a free-text description for X-ray', () => {
    const xray = order('cls-008');
    expect(validateResult(xray, { ...resultToForm(xray), description: ' ' })).toHaveProperty('description');
  });

  it('fills the normal ECG text into the one result box, blood pressure then the analysis', () => {
    const ecg = order('cls-007');
    const text = composeDescription(ecg, { ...normalSections(ecg), huyetAp: '120/70' });
    expect(templateFor(ecg).description).toContain('- PHÂN TÍCH KẾT QUẢ');
    expect(text.split('\n').slice(0, 3)).toEqual(['- HA: 120/70 mmHg', '- PHÂN TÍCH KẾT QUẢ', '- Chuyển đạo mẫu: DII']);
  });

  it('rejects wrong types, large files and more than 10 files', () => {
    const files = [
      { name: 'a.jpg', type: 'image/jpeg', size: 1000 },
      { name: 'b.docx', type: 'application/msword', size: 1000 },
      { name: 'c.png', type: 'image/png', size: 21 * 1024 * 1024 },
    ];
    const result = checkFiles(files, 0);
    expect(result.accepted.map((file) => file.name)).toEqual(['a.jpg']);
    expect(result.errors).toHaveLength(2);
    expect(checkFiles([files[0]], MAX_FILES).accepted).toEqual([]);
  });

  // The API returns null for every blank field of a draft (here: saved before anything was typed).
  const blankDraft = {
    status: 'DRAFT', savedAt: '2026-11-12T09:31:35Z', submittedAt: null, receivedAt: null, values: {},
    interpretations: {}, conclusion: null, technique: null, description: null, sections: null,
    readingDoctor: null, files: [],
  };

  it('opens a lab draft saved without a conclusion instead of crashing', () => {
    const lab = { ...order('cls-002'), result: blankDraft };
    const form = resultToForm(lab);

    expect(form.conclusion).toBe('');
    expect(Object.values(form.values).every((value) => value === '')).toBe(true);
    expect(validateResult(lab, form)).toHaveProperty('conclusion');
  });

  it('opens a descriptive draft whose fields are all null', () => {
    const xray = { ...order('cls-008'), result: blankDraft };
    const form = resultToForm(xray);

    expect(form).toMatchObject({ conclusion: '', description: '', technique: '' });
    expect(() => validateResult(xray, form)).not.toThrow();
  });
});

describe('anh ket qua: chi noi soi, sieu am co anh (bat buoc); phieu khac khong co anh', () => {
  const filled = (id, extra) => ({ ...resultToForm(order(id)), description: 'Mô tả', conclusion: 'Bình thường', ...extra });
  const image = { id: 'img-1', name: 'a.png', type: 'image/png', size: 10, url: 'https://x/a.png', caption: '' };

  it('never asks a lab result for an image', () => {
    const lab = order('cls-002');
    const errors = validateResult(lab, { ...resultToForm(lab), values: { GLU: '5' }, conclusion: 'Bình thường' });
    expect(errors).not.toHaveProperty('files');
    expect(errors).not.toHaveProperty('imageLink');
  });

  it('requires at least one image for endoscopy and ultrasound, the slips that print images', () => {
    expect(validateResult(order('cls-004'), filled('cls-004', { files: [] })))
      .toHaveProperty('files', 'Vui lòng tải lên ít nhất 1 ảnh kết quả.');
    expect(validateResult(order('cls-005'), filled('cls-005', { files: [] }))).toHaveProperty('files');
    expect(validateResult(order('cls-004'), filled('cls-004', { files: [image] }))).not.toHaveProperty('files');
  });

  it('never asks X-ray, CT, MRI or ECG for an image or a PACS link', () => {
    ['cls-008', 'cls-007'].forEach((id) => {
      const errors = validateResult(order(id), filled(id, { files: [] }));
      expect(errors).not.toHaveProperty('files');
      expect(errors).not.toHaveProperty('imageLink');
    });
    ['cls-006', 'cls-009'].forEach((id) => {
      expect(validateResult(order(id), filled(id, { technique: 'T1, T2', files: [] }))).not.toHaveProperty('files');
    });
  });

  it('requires the technique for CT and MRI, like the backend', () => {
    expect(validateResult(order('cls-009'), filled('cls-009', { technique: '', files: [image] })))
      .toHaveProperty('technique', 'Vui lòng nhập kỹ thuật.');
    expect(validateResult(order('cls-008'), filled('cls-008', { technique: '', files: [image] })))
      .not.toHaveProperty('technique');
  });
});

describe('chi so xet nghiem khong bat buoc', () => {
  it('lets an optional parameter stay empty, like the backend', () => {
    const lab = order('cls-002');
    const optional = { ...lab, parameters: lab.parameters.map((parameter, index) => ({ ...parameter, required: index !== 0 })) };
    const values = Object.fromEntries(optional.parameters.slice(1).map((parameter) => [parameter.code, '5']));
    const errors = validateResult(optional, { ...resultToForm(optional), values, conclusion: 'Bình thường' });
    expect(errors).not.toHaveProperty(`value:${optional.parameters[0].code}`);
    expect(validateResult(lab, { ...resultToForm(lab), values: {}, conclusion: 'x' }))
      .toHaveProperty(`value:${lab.parameters[0].code}`, 'Bắt buộc');
  });
});

describe('qualitative options (UC-67)', () => {
  const color = {
    code: 'U_COLOR', name: 'Màu sắc nước tiểu', valueType: 'QUALITATIVE', required: true,
    allowedValues: ['PALE_YELLOW', 'YELLOW', 'RED'],
    ref: { type: 'QUALITATIVE', normal: ['PALE_YELLOW', 'YELLOW'] },
  };

  it('offers the allowed values of the parameter with Vietnamese labels', () => {
    expect(qualitativeOptions(color)).toEqual([
      { value: 'PALE_YELLOW', label: 'Vàng nhạt' },
      { value: 'YELLOW', label: 'Vàng' },
      { value: 'RED', label: 'Đỏ' },
    ]);
    expect(formatReference(color.ref)).toBe('Vàng nhạt, Vàng');
  });

  it('rates a normal colour as normal and another as abnormal', () => {
    expect(interpret(color, 'YELLOW')).toBe('NORMAL');
    expect(interpret(color, 'RED')).toBe('ABNORMAL');
  });

  it('rejects a value outside the allowed list on submit', () => {
    const order = { kind: 'LAB', parameters: [color] };
    expect(validateResult(order, { values: { U_COLOR: 'TRACE' }, conclusion: '' })['value:U_COLOR']).toBe('Giá trị không hợp lệ');
    expect(validateResult(order, { values: { U_COLOR: 'YELLOW' }, conclusion: '' })['value:U_COLOR']).toBeUndefined();
  });
});
