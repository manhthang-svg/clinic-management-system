import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import ApiError from '../../apis/apiError';
import { SEARCH_MSG } from './usePatientForm';
import ReceptionistPatientsPage from './ReceptionistPatientsPage';

const patient = (overrides) => ({
    id: 'p-1',
    mabenhnhan: 'BN1234567',
    hoten: 'Nguyễn Văn An',
    ngaysinh: '1990-01-01',
    gioitinh: 1,
    cccdSo: '012345678901',
    sodienthoai: '0901234567',
    lastVisitAt: null,
    activeVisit: null,
    ...overrides,
});

const page = (content, totalElements = content.length) => ({ content, totalElements });

function CreatePage() {
    const location = useLocation();
    return <p>Trang tạo hồ sơ {JSON.stringify(location.state?.prefill)}</p>;
}

function DetailPage() {
    const { id } = useParams();
    return <p>Hồ sơ {id}</p>;
}

function renderPage(patientApi) {
    return render(
        <MemoryRouter initialEntries={['/receptionist/patients']}>
            <Routes>
                <Route path="/receptionist/patients" element={<ReceptionistPatientsPage patientApi={patientApi} />} />
                <Route path="/receptionist/patients/new" element={<CreatePage />} />
                <Route path="/receptionist/patients/:id" element={<DetailPage />} />
            </Routes>
        </MemoryRouter>,
    );
}

describe('ReceptionistPatientsPage (UC-35)', () => {
    it('lists patients on load without a search type', async () => {
        const patientApi = { list: vi.fn().mockResolvedValue(page([patient()])) };

        renderPage(patientApi);

        expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
        expect(patientApi.list).toHaveBeenCalledWith({ page: 0, size: 20 });
    });

    it('searches by citizen ID by default after checking the format', async () => {
        const user = userEvent.setup();
        const patientApi = { list: vi.fn().mockResolvedValue(page([])) };
        renderPage(patientApi);
        await screen.findByText(SEARCH_MSG.NO_RESULT);

        expect(screen.getByLabelText('Tìm theo')).toHaveValue('CITIZEN_ID');
        await user.type(screen.getByLabelText('Từ khóa'), '12a45');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

        expect(screen.getByRole('alert')).toHaveTextContent(SEARCH_MSG.INVALID_FORMAT);
        expect(patientApi.list).toHaveBeenCalledTimes(1);

        await user.clear(screen.getByLabelText('Từ khóa'));
        await user.type(screen.getByLabelText('Từ khóa'), '012345678901');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

        expect(patientApi.list).toHaveBeenLastCalledWith({ page: 0, size: 50, type: 'CITIZEN_ID', keyword: '012345678901' });
    });

    it('keeps the current list when the new keyword is invalid (EF-01)', async () => {
        const user = userEvent.setup();
        const patientApi = { list: vi.fn().mockResolvedValue(page([patient()])) };
        renderPage(patientApi);
        await screen.findByText('Nguyễn Văn An');

        await user.selectOptions(screen.getByLabelText('Tìm theo'), 'PHONE');
        await user.type(screen.getByLabelText('Từ khóa'), '09');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

        expect(screen.getByRole('alert')).toHaveTextContent('Từ khóa không đúng định dạng.');
        expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
        expect(patientApi.list).toHaveBeenCalledTimes(1);
    });

    it('finds a patient by the whole patient code', async () => {
        const user = userEvent.setup();
        const patientApi = {
            list: vi.fn().mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([patient({ mabenhnhan: 'BN00000003' })])),
        };
        renderPage(patientApi);
        await screen.findByText(SEARCH_MSG.NO_RESULT);

        await user.selectOptions(screen.getByLabelText('Tìm theo'), 'PATIENT_CODE');
        await user.type(screen.getByLabelText('Từ khóa'), 'bn00000003');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

        expect(await screen.findByText('BN00000003')).toBeInTheDocument();
        expect(patientApi.list).toHaveBeenLastCalledWith({ page: 0, size: 50, type: 'PATIENT_CODE', keyword: 'bn00000003' });
    });

    it('shows the last visit and the active visit of each result', async () => {
        const user = userEvent.setup();
        const found = patient({
            lastVisitAt: '2026-11-01T02:00:00Z',
            activeVisit: { registrationCode: 'VV001', status: 'WAITING', roomName: 'Phòng khám Nội 1' },
        });
        const patientApi = { list: vi.fn().mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([found])) };
        renderPage(patientApi);
        await screen.findByText(SEARCH_MSG.NO_RESULT);

        await user.selectOptions(screen.getByLabelText('Tìm theo'), 'NAME');
        await user.type(screen.getByLabelText('Từ khóa'), 'nguyen van an');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

        const row = (await screen.findByText('Nguyễn Văn An')).closest('tr');
        expect(within(row).getByText('Chờ khám')).toBeInTheDocument();
        expect(within(row).getByText('VV001 · Phòng khám Nội 1')).toBeInTheDocument();
        expect(within(row).getByText(new Date('2026-11-01T02:00:00Z').toLocaleDateString('vi-VN'))).toBeInTheDocument();
    });

    it('shows the first 50 results and MSG100 when more patients match (AF-04)', async () => {
        const user = userEvent.setup();
        const fifty = Array.from({ length: 50 }, (_, i) => patient({ id: `p-${i}`, mabenhnhan: `BN${1000000 + i}` }));
        const patientApi = { list: vi.fn().mockResolvedValueOnce(page([])).mockResolvedValueOnce(page(fifty, 55)) };
        renderPage(patientApi);
        await screen.findByText(SEARCH_MSG.NO_RESULT);

        await user.selectOptions(screen.getByLabelText('Tìm theo'), 'NAME');
        await user.type(screen.getByLabelText('Từ khóa'), 'Nguyễn');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

        expect(await screen.findByText(SEARCH_MSG.TOO_MANY)).toBeInTheDocument();
        expect(screen.getByText('Có 50 bệnh nhân')).toBeInTheDocument();
        expect(screen.queryByRole('navigation', { name: 'Phân trang' })).not.toBeInTheDocument();
        expect(patientApi.list).toHaveBeenLastCalledWith({ page: 0, size: 50, type: 'NAME', keyword: 'Nguyễn' });
    });

    it('offers to create a profile pre-filled with the keyword when nothing matches', async () => {
        const user = userEvent.setup();
        const patientApi = { list: vi.fn().mockResolvedValue(page([])) };
        renderPage(patientApi);
        await screen.findByText(SEARCH_MSG.NO_RESULT);

        await user.type(screen.getByLabelText('Từ khóa'), '012345678901');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
        const emptyRow = (await screen.findByText(SEARCH_MSG.NO_RESULT)).closest('td');
        await user.click(within(emptyRow).getByRole('button', { name: 'Tạo hồ sơ bệnh nhân mới' }));

        expect(screen.getByText('Trang tạo hồ sơ {"cccdSo":"012345678901"}')).toBeInTheDocument();
    });

    it('pre-fills the searched keyword from the header create button too', async () => {
        const user = userEvent.setup();
        const patientApi = { list: vi.fn().mockResolvedValue(page([])) };
        renderPage(patientApi);
        await screen.findByText(SEARCH_MSG.NO_RESULT);

        await user.type(screen.getByLabelText('Từ khóa'), '012345678901');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
        const emptyRow = (await screen.findByText(SEARCH_MSG.NO_RESULT)).closest('td');
        const headerButton = screen.getAllByRole('button', { name: 'Tạo hồ sơ bệnh nhân mới' })
            .find((button) => !emptyRow.contains(button));
        await user.click(headerButton);

        expect(screen.getByText('Trang tạo hồ sơ {"cccdSo":"012345678901"}')).toBeInTheDocument();
    });

    it('keeps a single match in the list and opens the profile only when its row is clicked', async () => {
        const user = userEvent.setup();
        const patientApi = { list: vi.fn().mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([patient()])) };
        renderPage(patientApi);
        await screen.findByText(SEARCH_MSG.NO_RESULT);

        await user.type(screen.getByLabelText('Từ khóa'), '012345678901');
        await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

        const row = (await screen.findByText('Nguyễn Văn An')).closest('tr');
        expect(screen.queryByText('Hồ sơ p-1')).not.toBeInTheDocument();

        await user.click(within(row).getByText('012345678901'));

        expect(await screen.findByText('Hồ sơ p-1')).toBeInTheDocument();
    });

    it('shows a Vietnamese message instead of the backend message on failure', async () => {
        const patientApi = { list: vi.fn().mockRejectedValue(new ApiError('Forbidden raw', { status: 403 })) };

        renderPage(patientApi);

        expect(await screen.findByRole('alert')).toHaveTextContent(SEARCH_MSG.FORBIDDEN);
        expect(screen.queryByText('Forbidden raw')).not.toBeInTheDocument();
    });
});
