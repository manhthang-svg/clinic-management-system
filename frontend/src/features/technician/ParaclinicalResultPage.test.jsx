import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ParaclinicalResultPage } from './ParaclinicalResultPage';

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

// API gia bang vi.fn(): giu phieu trong 1 Map de luu nhap / gui xong doc lai duoc
function fakeResultApi(orders = ORDERS) {
  const store = new Map(orders.map((order) => [order.id, structuredClone(order)]));
  const view = (order) => ({ ...structuredClone(order), isPerformer: order.performer?.id === TECH.id });
  const find = (id) => {
    const order = store.get(id);
    if (!order) throw Object.assign(new Error('NOT_FOUND'), { code: 'NOT_FOUND' });
    return order;
  };
  return {
    get: vi.fn(async (id) => view(find(id))),
    saveDraft: vi.fn(async (id, form) => {
      const order = find(id);
      order.result = { ...structuredClone(form), status: 'DRAFT', savedAt: new Date().toISOString() };
      return view(order);
    }),
    submit: vi.fn(async (id, form) => {
      const order = find(id);
      const now = new Date().toISOString();
      order.result = { ...structuredClone(form), status: 'SUBMITTED', savedAt: now, submittedAt: now };
      order.status = 'COMPLETED';
      return view(order);
    }),
    recordPrint: vi.fn(async (id) => {
      const order = find(id);
      order.printCount = (order.printCount ?? 0) + 1;
      return view(order);
    }),
  };
}

function renderPage(orderId, api = fakeResultApi()) {
  render(
    <MemoryRouter initialEntries={[`/technician/results/${orderId}`]}>
      <Routes>
        <Route path="/technician/results/:orderId" element={<ParaclinicalResultPage api={api} />} />
        <Route path="/technician/results" element={<p>Danh sách</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return api;
}

describe('ParaclinicalResultPage (UC-67, UC-68)', () => {
  it('opens a draft saved before the conclusion was typed (API returns null fields)', async () => {
    const blankDraft = {
      status: 'DRAFT', savedAt: '2026-11-12T09:31:35Z', submittedAt: null, receivedAt: null, values: {},
      interpretations: {}, conclusion: null, technique: null, description: null, sections: null,
      readingDoctor: null, files: [],
    };
    const lab = ORDERS.find((entry) => entry.id === 'cls-002');
    renderPage('cls-002', fakeResultApi([{ ...lab, result: blankDraft }]));

    expect(await screen.findByRole('button', { name: 'Gửi kết quả' })).toBeInTheDocument();
    expect(screen.getByText(/Lưu nháp lúc/)).toBeInTheDocument();
  });

  it('flags a high glucose value and submits after confirmation', async () => {
    const api = renderPage('cls-002');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Glucose'), '11,4');
    expect(screen.getByText('Cao ↑')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Nhận xét/), 'Tăng đường huyết.');
    // TG nhan mau bat buoc khi gui
    await user.click(screen.getByRole('button', { name: 'Gửi kết quả' }));
    expect(screen.getByLabelText(/^TG nhận mẫu/)).toHaveAccessibleDescription('Vui lòng nhập thời gian nhận mẫu.');
    fireEvent.change(screen.getByLabelText(/^TG nhận mẫu/), { target: { value: '2026-11-30T08:00' } });
    await user.click(screen.getByRole('button', { name: 'Gửi kết quả' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('không thể sửa');
    await user.click(within(dialog).getByRole('button', { name: 'Gửi kết quả' }));

    expect(await screen.findByText(/Kết quả đã được gửi nên không thể sửa nữa/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'In phiếu kết quả' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).not.toBeInTheDocument();
    expect((await api.get('cls-002')).result).toMatchObject({ status: 'SUBMITTED', values: { GLU: '11,4' } });
  });

  it('hides image upload when the API cannot store images', async () => {
    const demo = fakeResultApi();
    const order = await demo.get('cls-004');
    const api = {
      supportsFiles: false,
      get: vi.fn().mockResolvedValue(order),
      saveDraft: vi.fn().mockResolvedValue({ ...order, result: { status: 'DRAFT', savedAt: '2026-11-10T02:00:00Z' } }),
      submit: vi.fn(),
      recordPrint: vi.fn(),
    };
    renderPage('cls-004', api);
    const user = userEvent.setup();

    expect(await screen.findByText('Chức năng tải ảnh kết quả chưa được hỗ trợ.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Máy thực hiện')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));

    expect(api.saveDraft).toHaveBeenCalledWith('cls-004', expect.objectContaining({ description: '' }));
  });

  it.each([
    [{ clinic: null }, 'Chưa cấu hình thông tin phòng khám (UC-77) nên chưa in được phiếu kết quả.'],
    [{ isPerformer: false }, 'Chỉ người thực hiện dịch vụ mới in phiếu kết quả.'],
  ])('does not offer printing when %o', async (patch, message) => {
    const demo = fakeResultApi();
    const order = { ...(await demo.get('cls-008')), ...patch };
    renderPage('cls-008', { ...demo, get: vi.fn().mockResolvedValue(order) });

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^In (phiếu kết quả|lại)/ })).not.toBeInTheDocument();
  });

  it('prints a submitted result and marks the next print as a copy', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderPage('cls-008');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'In phiếu kết quả' }));

    expect(print).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'In lại (bản sao)' })).toBeInTheDocument();
    expect(screen.getByText('BẢN SAO')).toBeInTheDocument();
    print.mockRestore();
  });

  it('prints a copy right away when opened from "In lại (bản sao)" of the completed tab', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const api = fakeResultApi();
    render(
      <MemoryRouter initialEntries={[{ pathname: '/technician/results/cls-008', state: { reprint: true } }]}>
        <Routes>
          <Route path="/technician/results/:orderId" element={<ParaclinicalResultPage api={api} />} />
        </Routes>
      </MemoryRouter>,
    );

    // lan in dau tu tab "Da hoan thanh" van la ban sao
    expect(await screen.findByText('BẢN SAO')).toBeInTheDocument();
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('button', { name: 'In lại (bản sao)' })).toBeInTheDocument();
    print.mockRestore();
  });

  it('shows the signer as the performer account, with no field to type another name', async () => {
    renderPage('cls-004');

    const hint = await screen.findByText('Cố định là tài khoản thực hiện dịch vụ (đang đăng nhập).');
    expect(hint.closest('div')).toHaveTextContent('KTV Nguyễn Minh Tuấn');
    expect(screen.queryByRole('textbox', { name: /ký phiếu/ })).not.toBeInTheDocument();
  });

  it('blocks submission while required fields are empty', async () => {
    renderPage('cls-002');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Gửi kết quả' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng sửa các ô được đánh dấu.');
    expect(screen.getByText('Bắt buộc')).toBeInTheDocument();
  });

  it('has no image section on a lab result', async () => {
    renderPage('cls-002');

    expect(await screen.findByRole('button', { name: 'Gửi kết quả' })).toBeInTheDocument();
    expect(screen.queryByText('File đính kèm')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thêm ảnh' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Link xem phim \(PACS\)/)).not.toBeInTheDocument();
  });

  it('shows the image upload on ultrasound, never a PACS link', async () => {
    renderPage('cls-004');
    expect(await screen.findByText('Hình ảnh')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Link xem phim/)).not.toBeInTheDocument();
  });

  it('shows no image upload on an X-ray result, like the sample slip', async () => {
    renderPage('cls-008');
    expect(await screen.findByLabelText(/^Mô tả/)).toBeInTheDocument();
    expect(screen.queryByText('Hình ảnh')).not.toBeInTheDocument();
  });

  it('does not submit an ultrasound result without an image', async () => {
    const api = renderPage('cls-004');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Điền kết quả bình thường' }));
    await user.type(screen.getByLabelText(/^Kết luận/), 'Bình thường');
    await user.click(screen.getByRole('button', { name: 'Gửi kết quả' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Vui lòng tải lên ít nhất 1 ảnh kết quả.')).toBeInTheDocument();
    expect((await api.get('cls-004')).result?.status).not.toBe('SUBMITTED');
  });

  it('uses one free-text description for ultrasound, like X-ray, and fills it with the normal text', async () => {
    const api = renderPage('cls-004');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Điền kết quả bình thường' }));
    expect(screen.getByLabelText(/^Mô tả/).value).toContain('GAN: Kích thước bình thường');
    expect(screen.queryByLabelText(/^GAN/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^TIỀN LIỆT TUYẾN/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));

    await waitFor(async () => expect((await api.get('cls-004')).result?.status).toBe('DRAFT'));
    expect((await api.get('cls-004')).result.description).toContain('GAN: Kích thước bình thường');
    expect(screen.getByText(/Lưu nháp lúc/)).toBeInTheDocument();
  });

  it.each([
    ['cls-001', 'Phiếu kết quả xét nghiệm', /^WBC/],
    ['cls-005', 'Phiếu nội soi', /^Mô tả/],
    ['cls-006', 'Phiếu chụp cắt lớp vi tính', /^Kỹ thuật/],
    ['cls-009', 'Phiếu chụp cộng hưởng từ', /^Kỹ thuật/],
    ['cls-008', 'Phiếu chiếu/chụp x-quang', /^Mô tả/],
    ['cls-007', 'Phiếu điện tim', /^Kết quả/],
  ])('opens %s on its own page "%s"', async (id, title, field) => {
    renderPage(id);
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByLabelText(field)).toBeInTheDocument();
  });

  it('shows the MRI safety screening from the order', async () => {
    renderPage('cls-009');
    expect(await screen.findByText('Dị vật kim loại trong cơ thể:')).toBeInTheDocument();
  });

  it('is read-only for a service performed by another technician', async () => {
    renderPage('cls-007');

    expect(await screen.findByText(/Chỉ người thực hiện dịch vụ mới được nhập kết quả/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Kết quả/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Gửi kết quả' })).not.toBeInTheDocument();
  });

  it('shows a submitted result with its print preview and marks the reprint as a copy', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderPage('cls-008');
    const user = userEvent.setup();

    expect(await screen.findByRole('article', { name: 'Phiếu kết quả in' })).toHaveTextContent('Hình ảnh tim phổi bình thường.');
    expect(screen.getByLabelText(/^Kết luận/)).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'In phiếu kết quả' }));
    expect(print).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'In lại (bản sao)' })).toBeInTheDocument();
    expect(screen.getByText('BẢN SAO')).toBeInTheDocument();
    print.mockRestore();
  });

  it('previews a draft but does not allow printing it', async () => {
    renderPage('cls-005');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Xem trước phiếu in' }));

    expect(screen.getByRole('article', { name: 'Phiếu kết quả in' })).toHaveTextContent('PHIẾU NỘI SOI');
    expect(screen.queryByRole('button', { name: 'In phiếu kết quả' })).not.toBeInTheDocument();
  });

  describe('tabs of the services ordered together', () => {
    function siblingApi() {
      const labs = ORDERS.filter((entry) => entry.printForm === 'LAB').slice(0, 2);
      const tabs = labs.map((entry) => ({ id: entry.id, serviceName: entry.serviceName, status: 'PERFORMED' }));
      const api = fakeResultApi(labs.map((entry) => ({ ...entry, siblingServices: tabs })));
      // Like the backend, a saved draft comes back with the tab statuses (DRAFT for the saved service).
      const saveDraft = api.saveDraft.getMockImplementation();
      api.saveDraft.mockImplementation(async (id, form) => ({
        ...(await saveDraft(id, form)),
        siblingServices: tabs.map((tab) => (tab.id === id ? { ...tab, status: 'DRAFT' } : tab)),
      }));
      return { api, labs };
    }

    it('preloads the other tabs and switches without loading again', async () => {
      const { api, labs } = siblingApi();
      renderPage(labs[0].id, api);
      await screen.findByRole('button', { name: 'Gửi kết quả' });

      await waitFor(() => expect(api.get).toHaveBeenCalledWith(labs[1].id));
      const calls = api.get.mock.calls.length;
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: new RegExp(labs[1].serviceName.slice(0, 12)) }));

      expect(await screen.findByText(labs[1].orderCode)).toBeInTheDocument();
      expect(api.get).toHaveBeenCalledTimes(calls);
    });

    it('shows the saved draft and its tab status after coming back to a tab', async () => {
      const { api, labs } = siblingApi();
      const user = userEvent.setup();
      renderPage(labs[0].id, api);
      const firstTab = () => screen.getByRole('button', { name: new RegExp(labs[0].serviceName.slice(0, 12)) });
      const secondTab = () => screen.getByRole('button', { name: new RegExp(labs[1].serviceName.slice(0, 12)) });

      await screen.findByRole('button', { name: 'Gửi kết quả' });
      await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
      await waitFor(() => expect(api.saveDraft).toHaveBeenCalled());
      await user.click(secondTab());
      await screen.findByText(labs[1].orderCode);
      await user.click(firstTab());

      expect(await screen.findByText(labs[0].orderCode)).toBeInTheDocument();
      expect(screen.getByText(/Lưu nháp lúc/)).toBeInTheDocument();
      expect(firstTab()).toHaveTextContent('Bản nháp');
    });
  });
});
