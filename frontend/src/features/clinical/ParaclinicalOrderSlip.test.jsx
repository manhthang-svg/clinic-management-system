import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ParaclinicalOrderSlip } from './ParaclinicalOrderSlip';

const slip = (patient) => ({
    orderId: 'o1', sophieu: 'CD1', reprint: true, orderedAt: '2026-11-17T03:00:00Z', printedAt: '2026-11-17T04:42:00Z',
    facility: { tenCskcb: 'Phòng khám Đa khoa A', diachi: '1 Lê Lợi', sodienthoai: '0281234567' },
    patient: {
        fullName: 'Nguyễn Văn Bình', birthYear: 1950, age: 76, gender: 'Nam', address: 'Hà Nội',
        patientCode: 'BN00000001', visitCode: 'DK0000000001', visitType: 'BHYT', insuranceCardNumber: 'DN4017000000001',
        ...patient,
    },
    orderingRoom: 'Phòng khám Nội 1', chandoansobo: 'Viêm ruột', mucdochidinh: 'Thường', doctorName: 'BS An',
    sheets: [{
        index: 1, total: 1, room: { roomName: 'Phòng siêu âm 1', location: 'Tầng 2' }, serviceGroupName: 'Siêu âm',
        services: [{ machidinh: 'CD1-01', tenchidinh: 'Siêu âm ổ bụng', soluong: 1 }],
    }],
});

describe('ParaclinicalOrderSlip (UC-50)', () => {
    it('prints the gender, the year of birth and the age in years and months on the order date, without a reprint mark', () => {
        render(<ParaclinicalOrderSlip slip={slip({ dateOfBirth: '1950-03-10' })} />);

        expect(screen.getByText('Giới tính:').parentElement).toHaveTextContent('Giới tính: Nam');
        expect(screen.getByText('Năm sinh:').parentElement).toHaveTextContent('Năm sinh: 1950 (76 tuổi 8 tháng)');
        // The order line code is no longer printed.
        expect(screen.queryByText('CD1-01')).not.toBeInTheDocument();
        expect(screen.queryByText('Mã dòng chỉ định')).not.toBeInTheDocument();
        expect(screen.queryByText('BẢN IN LẠI')).not.toBeInTheDocument();
        // The barcode prints no number under it: the order number is already printed above it.
        expect(screen.getByRole('img', { name: 'Mã vạch CD1' })).toBeInTheDocument();
        expect(screen.getByText('Số: CD1')).toBeInTheDocument();
        expect(screen.queryByText('CD1')).not.toBeInTheDocument();
        // The print time in the top margin, in clinic time.
        expect(screen.getByText('In lúc: 11:42 17/11/2026')).toBeInTheDocument();
    });

    it('prints the insurance card validity for an insurance visit only', () => {
        const { unmount } = render(<ParaclinicalOrderSlip slip={slip({ insuranceValidFrom: '2026-01-01', insuranceValidTo: '2026-12-31' })} />);
        expect(screen.getByText('Hạn thẻ:').parentElement).toHaveTextContent('Hạn thẻ: từ 01/01/2026 đến 31/12/2026');
        unmount();

        render(<ParaclinicalOrderSlip slip={slip({ visitType: 'DV', insuranceCardNumber: null })} />);
        expect(screen.queryByText('Hạn thẻ:')).not.toBeInTheDocument();
    });

    it('lists the services by order line code, merging the room only for consecutive lines', () => {
        const ultrasound = { roomName: 'Phòng siêu âm 2', location: 'Tầng 2' };
        const lab = { roomName: 'Phòng xét nghiệm 1', location: 'Tầng 1' };
        render(<ParaclinicalOrderSlip slip={{
            ...slip({}),
            sheets: [
                { index: 1, total: 2, room: ultrasound, services: [{ machidinh: 'CD9-02', tenchidinh: 'Siêu âm ổ bụng', soluong: 1 }] },
                { index: 2, total: 2, room: lab, services: [
                    { machidinh: 'CD9-01', tenchidinh: 'Tổng phân tích máu', soluong: 1 },
                    { machidinh: 'CD9-03', tenchidinh: 'Glucose máu', soluong: 1 },
                ] },
            ],
        }} />);

        const rows = within(screen.getByRole('table')).getAllByRole('row').slice(2);
        expect(rows.map((row) => row.cells[1].textContent)).toEqual(['Tổng phân tích máu', 'Siêu âm ổ bụng', 'Glucose máu']);
        // The lab room appears for line 1 and again for line 3, the ultrasound room for line 2.
        expect(screen.getAllByTestId('slip-room').map((cell) => cell.textContent))
            .toEqual(['Phòng xét nghiệm 1 – Tầng 1', 'Phòng siêu âm 2 – Tầng 2', 'Phòng xét nghiệm 1 – Tầng 1']);
    });

    it('prints the months only for a baby under one year', () => {
        render(<ParaclinicalOrderSlip slip={slip({ dateOfBirth: '2026-02-01', birthYear: 2026, gender: 'Nữ' })} />);

        expect(screen.getByText('Năm sinh:').parentElement).toHaveTextContent('Năm sinh: 2026 (9 tháng)');
    });
});
