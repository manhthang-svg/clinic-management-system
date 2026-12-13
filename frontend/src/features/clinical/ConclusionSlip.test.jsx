import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConclusionSlip } from './ConclusionSlip';

describe('ConclusionSlip (UC-57)', () => {
    it('shows the closed-record conclusion without a "Bản sao" mark (PO 26/11/2026)', () => {
        render(<ConclusionSlip slip={{
            printedAt: '2026-11-18T02:30:00Z',
            facility: { name: 'Phòng khám Đa khoa A', address: '1 Lê Lợi', phone: '0281234567', code: '79001' },
            patient: {
                fullName: 'Hoàng Thị Mai', patientCode: 'BN00012345', gender: 'Nữ',
                birthDate: '1988-06-14', address: 'Hà Nội',
                insuranceNumber: 'GD4797932145678', insuranceValidFrom: '2026-01-01', insuranceValidTo: '2026-12-31',
            },
            visitCode: 'DK0000004521',
            visitDate: '2026-11-18',
            roomName: 'Phòng Nội 1',
            diagnosis: { code: 'J02.9', name: 'Viêm họng cấp, không đặc hiệu' },
            diagnosisText: 'Viêm họng cấp; Sốt (gộp tên bệnh)',
            secondaryDiagnoses: [{ code: 'R50.9', name: 'Sốt, không đặc hiệu' }],
            treatmentPlan: 'Điều trị ngoại trú',
            treatmentResult: 'Đỡ',
            advice: 'Uống nhiều nước',
            doctorName: 'ThS.BS Nguyễn Đức Hải',
        }} />);

        const sheet = screen.getByRole('article', { name: 'Phiếu kết luận khám bệnh' });
        expect(sheet).toHaveTextContent('Địa chỉ: 1 Lê Lợi');
        expect(sheet).toHaveTextContent('Điện thoại: 0281234567');
        expect(sheet).toHaveTextContent('Mã cơ sở KBCB: 79001');
        expect(sheet).not.toHaveTextContent('BẢN SAO');
        // Tieu de "Kết luận", khong con quoc hieu; ma luot kham kem ma vach
        expect(screen.getByRole('heading', { name: 'Kết luận' })).toBeInTheDocument();
        expect(sheet).not.toHaveTextContent('Cộng hòa xã hội chủ nghĩa Việt Nam');
        expect(screen.getByRole('img', { name: 'Mã vạch DK0000004521' })).toBeInTheDocument();
        expect(sheet).toHaveTextContent('Mã lượt khám: DK0000004521');
        expect(sheet).toHaveTextContent('Họ và tên: Hoàng Thị Mai');
        expect(sheet).toHaveTextContent('Giới tính: Nữ');
        expect(sheet).toHaveTextContent('Ngày sinh: 14/06/1988');
        expect(sheet).not.toHaveTextContent('BN00012345');
        expect(sheet).toHaveTextContent('Số thẻ BHYT: GD4797932145678');
        expect(sheet).toHaveTextContent('Hạn thẻ: từ 01/01/2026 đến 31/12/2026');
        expect(sheet).toHaveTextContent('J02.9 – Viêm họng cấp, không đặc hiệu');
        // Khong in dong chan doan gom ten benh (diagnosisText), chi Chan doan va Benh kem theo
        expect(sheet).not.toHaveTextContent('gộp tên bệnh');
        expect(sheet).toHaveTextContent('Bệnh kèm theo: R50.9 – Sốt, không đặc hiệu');
        expect(sheet).toHaveTextContent('Kết quả điều trị: Đỡ');
        expect(sheet).toHaveTextContent('ThS.BS Nguyễn Đức Hải');
    });

    it('prints no insurance line for a fee-paying visit', () => {
        render(<ConclusionSlip slip={{
            facility: { name: 'Phòng khám Đa khoa A' },
            patient: { fullName: 'Lê Văn B', gender: 'Nam', birthDate: '1990-01-01' },
            visitCode: 'DK0000004522', visitDate: '2026-11-18',
            diagnosis: { code: 'J02.9', name: 'Viêm họng cấp' },
        }} />);

        const sheet = screen.getByRole('article', { name: 'Phiếu kết luận khám bệnh' });
        expect(sheet).not.toHaveTextContent('Số thẻ BHYT');
        expect(sheet).not.toHaveTextContent('Hạn thẻ');
        // Khong co ket qua dieu tri thi khong in dong nay
        expect(sheet).not.toHaveTextContent('Kết quả điều trị');
    });
});
