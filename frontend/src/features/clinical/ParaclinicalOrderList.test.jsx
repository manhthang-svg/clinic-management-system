import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import ApiError from '../../apis/apiError';
import { ParaclinicalOrderList } from './ParaclinicalOrderList';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function order(details) {
    return [{
        id: 'o1', sophieu: 'CD1', createdAt: '2026-11-08T03:00:00Z', chandoansobo: 'Đau bụng', tongcong: 280000,
        details,
    }];
}

const ultrasound = {
    id: 'd1', machidinh: 'CD1-01', tenchidinh: 'Siêu âm ổ bụng', thanhtien: 200000, status: 'PENDING_PAYMENT', roomName: 'Phòng siêu âm 1', roomLocation: 'Tầng 2',
    cancellable: true, cancelReason: null,
};
const blood = {
    id: 'd2', machidinh: 'CD1-02', tenchidinh: 'Tổng phân tích máu', thanhtien: 80000, status: 'IN_PROGRESS',
    cancellable: false, cancelReason: null,
};

const slip = {
    orderId: 'o1', sophieu: 'CD1', reprint: false, orderedAt: '2026-11-08T03:00:00Z',
    facility: { tenCskcb: 'Phòng khám Đa khoa A', diachi: '1 Lê Lợi', sodienthoai: '0281234567' },
    patient: {
        fullName: 'Nguyễn Văn An', birthYear: 1980, age: 46, gender: 'Nam', address: 'Hà Nội',
        patientCode: 'BN00000001', visitCode: 'DK0000000001', visitType: 'DV', insuranceCardNumber: null,
    },
    orderingDepartment: 'Khoa Nội', orderingRoom: 'Phòng khám Nội 1', chandoansobo: 'Đau bụng',
    mucdochidinh: 'Thường', doctorName: 'BS. Trần Văn B',
    sheets: [
        {
            index: 1, total: 2, room: { roomCode: 'SA1', roomName: 'Phòng siêu âm 1', location: 'Tầng 2, khu B' },
            serviceGroupName: 'Siêu âm', services: [{ machidinh: 'CD1-01', tenchidinh: 'Siêu âm ổ bụng', soluong: 1 }],
        },
        {
            index: 2, total: 2, room: { roomCode: 'XN1', roomName: 'Phòng xét nghiệm', location: 'Tầng 1' },
            serviceGroupName: 'Huyết học', services: [{ machidinh: 'CD1-02', tenchidinh: 'Tổng phân tích máu', soluong: 1 }],
        },
    ],
};

describe('ParaclinicalOrderList (BR-25, BR-41)', () => {
    it('keeps a checked-in service "Chờ thực hiện" and cancellable, and shows "Đang thực hiện" from the acceptance (BR-25)', async () => {
        const checkedIn = {
            id: 'd3', machidinh: 'CD1-03', tenchidinh: 'Siêu âm tuyến giáp', status: 'WAITING', checkedIn: true,
            roomName: 'Phòng siêu âm 1', cancellable: true, cancelReason: null,
        };
        const performed = {
            id: 'd4', machidinh: 'CD1-04', tenchidinh: 'Glucose máu', status: 'PENDING_RESULT', checkedIn: true,
            roomName: 'Phòng xét nghiệm', cancellable: false, cancelReason: null,
        };
        const notYet = { ...checkedIn, id: 'd5', machidinh: 'CD1-05', tenchidinh: 'Điện tim', checkedIn: false, cancellable: true };
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue(order([checkedIn, performed, notYet])) }} />);

        const checkedInRow = (await screen.findByText('Siêu âm tuyến giáp')).closest('tr');
        expect(checkedInRow).toHaveTextContent('Chờ thực hiện');
        expect(within(checkedInRow).getByRole('button', { name: 'Hủy Siêu âm tuyến giáp' })).toBeInTheDocument();
        // Performed, waiting for its result: being performed for the Doctor, no "Hủy".
        const performedRow = screen.getByText('Glucose máu').closest('tr');
        expect(performedRow).toHaveTextContent('Đang thực hiện');
        expect(within(performedRow).queryByRole('button', { name: /Hủy/ })).not.toBeInTheDocument();
        const waitingRow = screen.getByText('Điện tim').closest('tr');
        expect(waitingRow).toHaveTextContent('Chờ thực hiện');
    });

    it('shows the order time as dd/MM/yyyy HH:mm in clinic time (UC-54 step 2)', async () => {
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound])) }} />);

        // 2026-11-08T03:00:00Z is 10:00 in Ho Chi Minh City.
        expect(await screen.findByText('Chỉ định lúc 08/11/2026 10:00')).toBeInTheDocument();
    });

    it('shows the performing room instead of the amount of each service', async () => {
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound, blood])) }} />);

        const row = (await screen.findByText('Siêu âm ổ bụng')).closest('tr');
        expect(row).toHaveTextContent('Phòng siêu âm 1');
        expect(within(row).getByText('Tầng 2')).toBeInTheDocument();
        expect(within(screen.getByText('Tổng phân tích máu').closest('tr')).getByText('Chưa xếp phòng')).toBeInTheDocument();
        expect(screen.getByRole('columnheader', { name: 'Phòng thực hiện' })).toBeInTheDocument();
        expect(screen.getByRole('columnheader', { name: 'Mã chỉ định' })).toBeInTheDocument();
        expect(screen.queryByRole('columnheader', { name: 'Thành tiền (₫)' })).not.toBeInTheDocument();
        expect(screen.queryByText(/Tổng cộng/)).not.toBeInTheDocument();
    });

    it('lists the newest order slip first (UC-54 step 2)', async () => {
        const older = { ...order([ultrasound])[0], id: 'o1', sophieu: 'CD1', createdAt: '2026-11-08T03:00:00Z' };
        const newer = {
            ...order([{ ...blood, id: 'd3', machidinh: 'CD2-01' }])[0],
            id: 'o2', sophieu: 'CD2', createdAt: '2026-11-08T05:00:00Z',
        };
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue([older, newer]) }} />);

        const codes = (await screen.findAllByText(/^CD\d-01$/)).map((cell) => cell.textContent);
        expect(codes).toEqual(['CD2-01', 'CD1-01']);
    });

    it('shows MSG80 when the order list cannot be loaded (UC-54 EF-02)', async () => {
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockRejectedValue(new Error('down')) }} />);

        expect(await screen.findByRole('alert')).toHaveTextContent('Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.');
    });

    it('shows MSG13 when the Doctor is not the Doctor of the visit (UC-54 EF-01)', async () => {
        const forbidden = new ApiError('Access denied', { status: 403, errorResponse: { code: 'ACCESS_DENIED', message: 'Access denied' } });
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockRejectedValue(forbidden) }} />);

        expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền thực hiện thao tác này.');
        expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    });

    it('shows MSG92 when the visit has no order slip (UC-54 AF-01)', async () => {
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue([]) }} />);

        expect(await screen.findByText('Chưa có dữ liệu để hiển thị.')).toBeInTheDocument();
    });

    it('offers to cancel only the services that can still be cancelled', async () => {
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound, blood])) }} />);

        expect(await screen.findByRole('button', { name: 'Hủy Siêu âm ổ bụng' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Hủy Tổng phân tích máu' })).not.toBeInTheDocument();
    });

    it('cancels a refused service with its reason and shows MSG70', async () => {
        const user = userEvent.setup();
        const result = { serviceName: 'Siêu âm ổ bụng', visitStatus: 'WAITING_PARACLINICAL' };
        const api = {
            getParaclinicalOrders: vi.fn()
                .mockResolvedValueOnce(order([ultrasound, blood]))
                .mockResolvedValueOnce(order([
                    { ...ultrasound, status: 'CANCELLED', cancellable: false, cancelReason: 'Bệnh nhân từ chối' }, blood,
                ])),
            cancelParaclinicalService: vi.fn().mockResolvedValue(result),
        };
        const onCancelled = vi.fn();
        render(<ParaclinicalOrderList visitId="v1" api={api} onCancelled={onCancelled} />);

        await user.click(await screen.findByRole('button', { name: 'Hủy Siêu âm ổ bụng' }));
        const dialog = screen.getByRole('dialog', { name: 'Hủy dịch vụ Siêu âm ổ bụng' });
        expect(within(dialog).getByRole('button', { name: 'Xác nhận hủy' })).toBeDisabled();
        await user.type(within(dialog).getByLabelText('Lý do hủy *'), '  Bệnh nhân từ chối ');
        await user.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy' }));

        expect(api.cancelParaclinicalService).toHaveBeenCalledWith('d1', 'Bệnh nhân từ chối');
        expect(await screen.findByText('Lý do: Bệnh nhân từ chối')).toBeInTheDocument();
        expect(toast.success).toHaveBeenCalledWith('Đã hủy dịch vụ Siêu âm ổ bụng. Khoản thu đã được tính lại.');
        expect(onCancelled).toHaveBeenCalledWith(result);
    });

    it('closes the dialog, reloads the list and shows MSG30 when the service was paid meanwhile (UC-51 EF-02)', async () => {
        const user = userEvent.setup();
        const api = {
            getParaclinicalOrders: vi.fn()
                .mockResolvedValueOnce(order([ultrasound]))
                .mockResolvedValueOnce(order([{ ...ultrasound, status: 'WAITING', cancellable: false }])),
            cancelParaclinicalService: vi.fn().mockRejectedValue(new ApiError('raw', {
                status: 409, errorResponse: { code: 'PARACLINICAL_SERVICE_NOT_CANCELLABLE' },
            })),
        };
        const onCancelled = vi.fn();
        render(<ParaclinicalOrderList visitId="v1" api={api} onCancelled={onCancelled} />);

        await user.click(await screen.findByRole('button', { name: 'Hủy Siêu âm ổ bụng' }));
        await user.type(screen.getByLabelText('Lý do hủy *'), 'Bệnh nhân từ chối');
        await user.click(screen.getByRole('button', { name: 'Xác nhận hủy' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(toast.error).toHaveBeenCalledWith('Không thể hủy dịch vụ đã thanh toán hoặc đã được tiếp nhận.');
        expect(api.getParaclinicalOrders).toHaveBeenCalledTimes(2);
        expect(await screen.findByText('Chờ thực hiện')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Hủy Siêu âm ổ bụng' })).not.toBeInTheDocument();
        expect(onCancelled).not.toHaveBeenCalled();
    });

    it('asks for a reason of at least five characters (BR-97)', async () => {
        const user = userEvent.setup();
        const api = { getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound])), cancelParaclinicalService: vi.fn() };
        render(<ParaclinicalOrderList visitId="v1" api={api} />);

        await user.click(await screen.findByRole('button', { name: 'Hủy Siêu âm ổ bụng' }));
        await user.type(screen.getByLabelText('Lý do hủy *'), 'abcd');
        await user.click(screen.getByRole('button', { name: 'Xác nhận hủy' }));

        expect(screen.getByRole('alert')).toHaveTextContent('Lý do hủy từ 5 đến 500 ký tự.');
        expect(api.cancelParaclinicalService).not.toHaveBeenCalled();
    });
    it('prints every service with its room and location on one sheet (UC-50)', async () => {
        const user = userEvent.setup();
        const print = vi.spyOn(window, 'print').mockImplementation(() => {});
        const api = {
            getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound, blood])),
            prepareParaclinicalOrderPrint: vi.fn().mockResolvedValue(slip),
        };
        render(<ParaclinicalOrderList visitId="v1" api={api} />);

        await user.click(await screen.findByRole('button', { name: 'In phiếu chỉ định' }));

        expect(api.prepareParaclinicalOrderPrint).toHaveBeenCalledWith('o1');
        const sheet = await screen.findByRole('article', { name: 'Phiếu chỉ định cận lâm sàng' });
        expect(screen.getAllByRole('article', { name: 'Phiếu chỉ định cận lâm sàng' })).toHaveLength(1);
        expect(within(sheet).getByText('Phòng khám Đa khoa A')).toBeInTheDocument();
        expect(within(sheet).getByRole('img', { name: 'Mã vạch CD1' })).toBeInTheDocument();
        const rows = within(sheet).getAllByRole('row').slice(2);
        expect(rows[0]).toHaveTextContent('Siêu âm ổ bụng');
        expect(within(sheet).queryByRole('columnheader', { name: 'Mã dòng chỉ định' })).not.toBeInTheDocument();
        expect(within(sheet).getByText('Bác sĩ chỉ định')).toBeInTheDocument();
        expect(within(sheet).getByText('DK0000000001')).toBeInTheDocument();
        expect(rows[0]).toHaveTextContent('Phòng siêu âm 1 – Tầng 2, khu B');
        expect(rows[1]).toHaveTextContent('Tổng phân tích máu');
        expect(rows[1]).toHaveTextContent('Phòng xét nghiệm – Tầng 1');
        expect(within(sheet).getByText('Thời gian chỉ định: 08/11/2026 10:00')).toBeInTheDocument();
        expect(within(sheet).queryByText(/₫/)).not.toBeInTheDocument();
        await vi.waitFor(() => expect(print).toHaveBeenCalled());
        print.mockRestore();
    });

    it('previews the slip on screen without printing, and hides it again (UC-50)', async () => {
        const user = userEvent.setup();
        const print = vi.spyOn(window, 'print').mockImplementation(() => {});
        const api = {
            getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound, blood])),
            prepareParaclinicalOrderPrint: vi.fn().mockResolvedValue(slip),
        };
        render(<ParaclinicalOrderList visitId="v1" api={api} />);

        await user.click(await screen.findByRole('button', { name: 'Xem trước phiếu' }));

        const preview = await screen.findByRole('region', { name: 'Xem trước phiếu chỉ định' });
        expect(within(preview).getByRole('article', { name: 'Phiếu chỉ định cận lâm sàng' })).toHaveTextContent('Siêu âm ổ bụng');
        expect(api.prepareParaclinicalOrderPrint).toHaveBeenCalledWith('o1');
        expect(print).not.toHaveBeenCalled();

        await user.click(within(preview).getByRole('button', { name: 'Ẩn xem trước' }));
        expect(screen.queryByRole('region', { name: 'Xem trước phiếu chỉ định' })).not.toBeInTheDocument();
        print.mockRestore();
    });

    it('keeps one "In phiếu chỉ định" button for every print and shows MSG80 when the order was cancelled meanwhile', async () => {
        const user = userEvent.setup();
        const print = vi.spyOn(window, 'print').mockImplementation(() => {});
        const api = {
            getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound])),
            prepareParaclinicalOrderPrint: vi.fn()
                .mockResolvedValueOnce(slip)
                .mockRejectedValueOnce(new ApiError('raw', {
                    status: 409, errorResponse: { code: 'PARACLINICAL_ORDER_NOT_PRINTABLE' },
                })),
        };
        render(<ParaclinicalOrderList visitId="v1" api={api} />);

        await user.click(await screen.findByRole('button', { name: 'In phiếu chỉ định' }));
        expect(print).toHaveBeenCalled();
        // The same button stays after printing: no "In lại", no reprint mark, no status line.
        expect(await screen.findByRole('button', { name: 'In phiếu chỉ định' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'In lại phiếu chỉ định' })).not.toBeInTheDocument();
        expect(screen.queryByText('BẢN IN LẠI')).not.toBeInTheDocument();
        expect(screen.queryByText(/Đã mở hộp thoại in/)).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'In phiếu chỉ định' }));

        expect(await screen.findByRole('alert')).toHaveTextContent('Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.');
        expect(screen.queryByText('raw')).not.toBeInTheDocument();
        print.mockRestore();
    });

    it('hides the print button of an order whose services were all cancelled (EF-03)', async () => {
        const cancelled = { ...ultrasound, status: 'CANCELLED', cancellable: false, cancelReason: 'Bệnh nhân từ chối' };
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue(order([cancelled])) }} />);

        expect(await screen.findByText('Phiếu chỉ định CD1')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'In phiếu chỉ định' })).not.toBeInTheDocument();
    });
});

describe('ParaclinicalOrderList – submitted results', () => {
    it('opens the result of a completed service below its row, as the technician prints it', async () => {
        const user = userEvent.setup();
        const completed = { ...blood, status: 'COMPLETED' };
        const labOrder = {
            id: 'cls-002', printForm: 'LAB', kind: 'LAB', orderCode: 'CLS-2026-000102', serviceCode: 'XN-SH-GLU',
            serviceName: 'Định lượng Glucose [Máu]', section: 'XÉT NGHIỆM SINH HÓA',
            patient: { code: 'BN-000102', name: 'Trần Thị Hoa', age: 52, gender: 'Nữ', sex: 2 },
            orderedAt: '2026-11-01T07:10:00Z', performedAt: '2026-11-01T07:20:00Z', status: 'COMPLETED',
            performer: { id: 'tech-1', name: 'KTV Nguyễn Minh Tuấn' },
            parameters: [{ code: 'GLU', name: 'Glucose', valueType: 'NUMERIC', unit: 'mmol/L', ref: { type: 'RANGE', low: 3.9, high: 6.4 } }],
            result: { status: 'SUBMITTED', submittedAt: '2026-11-01T08:09:00Z', values: { GLU: '11.4' } },
        };
        const resultApi = { viewForDoctor: vi.fn().mockResolvedValue(labOrder) };
        render(<ParaclinicalOrderList visitId="v1" api={{ getParaclinicalOrders: vi.fn().mockResolvedValue(order([ultrasound, completed])) }} resultApi={resultApi} />);

        // The submitted result is loaded in the background as soon as the list shows, only for completed services.
        await screen.findByText('Siêu âm ổ bụng');
        expect(resultApi.viewForDoctor).toHaveBeenCalledTimes(1);
        expect(resultApi.viewForDoctor).toHaveBeenCalledWith('d2');

        // A service without a result does not open anything.
        await user.click(screen.getByText('Siêu âm ổ bụng'));
        expect(screen.queryByRole('article', { name: 'Phiếu kết quả in' })).not.toBeInTheDocument();

        const row = screen.getByRole('row', { name: 'Xem kết quả Tổng phân tích máu' });
        await user.click(row);
        expect(await screen.findByRole('article', { name: 'Phiếu kết quả in' })).toBeInTheDocument();
        await user.click(row);
        expect(screen.queryByRole('article', { name: 'Phiếu kết quả in' })).not.toBeInTheDocument();

        // Reopening shows it at once, without asking the server again.
        await user.click(row);
        expect(screen.getByRole('article', { name: 'Phiếu kết quả in' })).toBeInTheDocument();
        expect(resultApi.viewForDoctor).toHaveBeenCalledTimes(1);
    });
});
