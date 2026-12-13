import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ApiError from '../../apis/apiError';
import { PrescriptionPanel } from './PrescriptionPanel';
import { MSG, doseLabel, suggestedQuantity } from './usePrescriptionForm';

const amoxicillin = {
    id: 'm1', code: 'AMO500', name: 'Amoxicilin 500mg', activeIngredient: 'Amoxicilin', strength: '500mg',
    route: 'Uống', unit: 'Viên',
};

const emptyPrescription = {
    visitId: 'v1', prescriptionId: null, version: null, prescriptionCode: null, slipNumber: null,
    conclusionSaved: true, diagnosis: 'Viêm họng cấp', diagnoses: [{ code: 'J02.9', name: 'Viêm họng cấp' }],
    allergies: ['Penicillin'], longTermAllowed: false, lines: [], notes: null, advice: null, sent: false,
    doctorName: null, prescribedAt: null,
};

const savedPrescription = {
    ...emptyPrescription, prescriptionId: 'p1', version: 0, prescriptionCode: '79001abc1234-c', slipNumber: 'DT-DK1',
    lines: [{
        medicineId: 'm1', code: 'AMO500', name: 'Amoxicilin 500mg', activeIngredient: 'Amoxicilin', strength: '500mg',
        route: 'Uống', unit: 'Viên', quantity: 21, dosePerTime: '1 viên', timesPerDay: 3, days: 7,
        usage: 'Uống sau ăn', note: null,
    }],
    doctorName: 'BS An', prescribedAt: '2026-11-12T03:00:00Z',
};

function api(overrides = {}) {
    return {
        getPrescription: vi.fn().mockResolvedValue(emptyPrescription),
        savePrescription: vi.fn().mockResolvedValue(savedPrescription),
        searchMedicines: vi.fn().mockResolvedValue([amoxicillin]),
        ...overrides,
    };
}

async function addAmoxicillin(user) {
    await user.type(screen.getByLabelText('Thêm thuốc'), 'amox');
    await user.click(await screen.findByRole('option', { name: /Amoxicilin 500mg/ }));
}

async function fillLine(user, { days = '7' } = {}) {
    await user.type(screen.getByLabelText(/^Liều mỗi lần/), '1');
    await user.type(screen.getByLabelText(/^Số lần\/ngày/), '3');
    await user.type(screen.getByLabelText(/^Số ngày/), days);
    await user.type(screen.getByLabelText(/^Cách dùng/), 'Uống sau ăn');
}

describe('PrescriptionPanel (UC-59)', () => {
    it('shows the conclusion diagnoses without a drug allergy notice', async () => {
        render(<PrescriptionPanel visitId="v1" api={api()} />);

        expect(await screen.findByText(/bệnh chính/)).toBeInTheDocument();
        expect(screen.queryByText(/Dị ứng thuốc:/)).not.toBeInTheDocument();
        expect(screen.queryByText('Penicillin')).not.toBeInTheDocument();
        expect(screen.queryByText(/Ngày tái khám/)).not.toBeInTheDocument();
        expect(screen.getByText(/bệnh chính/)).toHaveTextContent('J02.9');
        expect(screen.getByText('Chưa có thuốc nào trong đơn.')).toBeInTheDocument();
    });

    it('does not show an empty drug allergy notice', async () => {
        render(<PrescriptionPanel visitId="v1" api={api({ getPrescription: vi.fn().mockResolvedValue({ ...emptyPrescription, allergies: [] }) })} />);

        expect(await screen.findByText(/bệnh chính/)).toBeInTheDocument();
        expect(screen.queryByText('Chưa ghi nhận dị ứng thuốc')).not.toBeInTheDocument();
    });

    it('adds a medicine, works out the quantity and saves the prescription (steps 1-7, MSG03)', async () => {
        const user = userEvent.setup();
        const client = api();
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);

        await addAmoxicillin(user);
        await fillLine(user);
        // SL tinh san = 1 x 3 x 7, bac si van sua duoc
        expect(screen.getByLabelText(/^Số lượng/)).toHaveValue(21);
        expect(screen.getByLabelText(/^Số lượng/)).not.toHaveAttribute('readonly');
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));

        expect(client.savePrescription).toHaveBeenCalledWith('v1', expect.objectContaining({
            lines: [{ medicineId: 'm1', quantity: 21, dosePerTime: '1', timesPerDay: 3, days: 7, usage: 'Uống sau ăn', note: null }],
            version: null,
        }));
        expect(await screen.findByText('79001abc1234-c')).toBeInTheDocument();
    });

    it('asks for at least one medicine and for the required line fields (EF-01, MSG02)', async () => {
        const user = userEvent.setup();
        const client = api();
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);

        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));
        expect(screen.getByRole('alert')).toHaveTextContent(MSG.NO_LINE);

        await addAmoxicillin(user);
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));
        expect(screen.getByText('Cách dùng là bắt buộc.')).toBeInTheDocument();
        expect(client.savePrescription).not.toHaveBeenCalled();

        // BR-107: cach dung tu 2 ky tu
        await user.type(screen.getByLabelText(/^Cách dùng/), 'U');
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));
        expect(screen.getByText(MSG.USAGE_SHORT)).toBeInTheDocument();
        expect(client.savePrescription).not.toHaveBeenCalled();
    });

    it('explains the 30-day limit at the days field only when more than 30 days are typed (EF-04)', async () => {
        const user = userEvent.setup();
        const client = api();
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);
        await addAmoxicillin(user);
        expect(screen.queryByText(MSG.LONG_TERM)).not.toBeInTheDocument();

        await fillLine(user, { days: '45' });
        expect(screen.getByText(MSG.LONG_TERM)).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));

        expect(screen.getByText(MSG.LONG_TERM)).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent(MSG.CHECK_FIELDS);
        expect(client.savePrescription).not.toHaveBeenCalled();
    });

    it('allows up to 90 days when a diagnosis is a long-term disease (AF-05)', async () => {
        const user = userEvent.setup();
        const client = api({ getPrescription: vi.fn().mockResolvedValue({ ...emptyPrescription, longTermAllowed: true }) });
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);
        await addAmoxicillin(user);

        await fillLine(user, { days: '60' });
        expect(screen.getByText(MSG.LONG_TERM_ALLOWED)).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));

        expect(client.savePrescription.mock.calls[0][1].lines[0].days).toBe(60);
    });

    it('lists each medicine on one grid row with its catalog columns', async () => {
        const user = userEvent.setup();
        render(<PrescriptionPanel visitId="v1" api={api()} />);
        await screen.findByText(/bệnh chính/);
        await addAmoxicillin(user);

        const table = screen.getByRole('table', { name: 'Các thuốc trong đơn' });
        const headers = within(table).getAllByRole('columnheader').map((cell) => cell.textContent);
        // Cot bat buoc co dau * do
        expect(headers).toEqual(expect.arrayContaining(['Tên thuốc', 'Hoạt chất', 'ĐVT', 'Đường dùng', 'Liều mỗi lần*', 'SL*', 'Cách dùng*', 'Ghi chú']));
        const row = within(table).getByRole('row', { name: /Amoxicilin 500mg/ });
        expect(row).toHaveTextContent('Amoxicilin 500mg');
        expect(row).toHaveTextContent('Viên');
        expect(row).toHaveTextContent('Uống');
    });

    it('removes a medicine with the delete button only, without move buttons', async () => {
        const user = userEvent.setup();
        render(<PrescriptionPanel visitId="v1" api={api()} />);
        await screen.findByText(/bệnh chính/);
        await addAmoxicillin(user);

        expect(screen.queryByRole('button', { name: 'Đưa Amoxicilin 500mg lên' })).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Xóa Amoxicilin 500mg' }));

        expect(screen.getByText('Chưa có thuốc nào trong đơn.')).toBeInTheDocument();
    });

    it('saves without an allergy check even when the patient has a recorded drug allergy', async () => {
        const user = userEvent.setup();
        const client = api();
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);
        await addAmoxicillin(user);
        await fillLine(user);

        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));

        expect(await screen.findByText('79001abc1234-c')).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(client.savePrescription).toHaveBeenCalledTimes(1);
        expect(client.savePrescription.mock.calls[0][1]).not.toHaveProperty('confirmAllergy');
    });

    it('takes a decimal dose without unit and rounds the quantity up (BR-59-04)', async () => {
        const user = userEvent.setup();
        const client = api();
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);
        await addAmoxicillin(user);
        await fillLine(user);
        const dose = screen.getByLabelText(/^Liều mỗi lần/);
        expect(dose).toHaveAttribute('placeholder', 'Số viên, VD: 0,5');

        // A dose with its unit is refused: the column takes a number only.
        await user.clear(dose);
        await user.type(dose, '1 viên');
        expect(screen.getByLabelText(/^Số lượng/)).toHaveValue(null);
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));
        expect(screen.getByText(MSG.DOSE_INVALID)).toBeInTheDocument();
        expect(client.savePrescription).not.toHaveBeenCalled();

        // 0,5 × 3 lần × 7 ngày = 10,5 -> 11
        await user.clear(dose);
        await user.type(dose, '0,5');
        const quantity = screen.getByLabelText(/^Số lượng/);
        expect(quantity).toHaveValue(11);

        // Bac si sua SL tinh san 11 thanh 12: gui 12
        await user.clear(quantity);
        await user.type(quantity, '12');
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));
        expect(client.savePrescription.mock.calls[0][1].lines[0]).toMatchObject({ dosePerTime: '0,5', quantity: 12 });
    });

    it('takes a free-text dose and the quantity the doctor enters for a packaged medicine (Lọ)', async () => {
        const user = userEvent.setup();
        const spray = {
            id: 'm2', code: 'BEN', name: 'Benasal', activeIngredient: 'Budesonid', strength: '12,8mg/10ml',
            route: 'Xịt mũi', unit: 'Lọ',
        };
        const client = api({ searchMedicines: vi.fn().mockResolvedValue([spray]) });
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);
        await user.type(screen.getByLabelText('Thêm thuốc'), 'bena');
        await user.click(await screen.findByRole('option', { name: /Benasal/ }));

        expect(screen.getByLabelText(/^Liều mỗi lần/)).toHaveAttribute('placeholder', 'VD: 2 nhát, 1 giọt,...');
        await user.type(screen.getByLabelText(/^Liều mỗi lần/), '2 nhát mỗi bên mũi');
        await user.type(screen.getByLabelText(/^Số lần\/ngày/), '2');
        await user.type(screen.getByLabelText(/^Số ngày/), '10');
        await user.type(screen.getByLabelText(/^Cách dùng/), 'Xịt sau khi vệ sinh mũi');
        const quantity = screen.getByLabelText(/^Số lượng/);
        expect(quantity).not.toHaveAttribute('readonly');
        expect(quantity).toHaveValue(null);

        // SL de trong thi bao bat buoc
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));
        expect(screen.getByText(MSG.required('Số lượng'))).toBeInTheDocument();
        expect(client.savePrescription).not.toHaveBeenCalled();

        await user.type(quantity, '1');
        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));
        expect(client.savePrescription.mock.calls[0][1].lines[0]).toMatchObject({
            medicineId: 'm2', dosePerTime: '2 nhát mỗi bên mũi', quantity: 1,
        });
    });

    it('shows MSG106 under the line when a medicine left the ordinary group (EF-03)', async () => {
        const user = userEvent.setup();
        const client = api({
            savePrescription: vi.fn().mockRejectedValue(new ApiError('raw', {
                status: 409,
                errorResponse: { code: 'PRESCRIPTION_MEDICINE_UNAVAILABLE', details: { line: '0', reason: 'NOT_ORDINARY', medicineName: 'Amoxicilin 500mg' } },
            })),
        });
        render(<PrescriptionPanel visitId="v1" api={client} />);
        await screen.findByText(/bệnh chính/);
        await addAmoxicillin(user);
        await fillLine(user);

        await user.click(screen.getByRole('button', { name: 'Lưu đơn thuốc' }));

        expect(await screen.findAllByText(MSG.MEDICINE_NOT_ORDINARY('Amoxicilin 500mg'))).toHaveLength(2);
    });

    it('disables the form without the link codes (EF-07, MSG116)', async () => {
        render(<PrescriptionPanel visitId="v1" api={api({ getPrescription: vi.fn().mockResolvedValue({ ...emptyPrescription, prescriberLinkCodeMissing: true }) })} />);

        expect(await screen.findByText(MSG.LINK_CODE_MISSING(MSG.PRESCRIBER))).toBeInTheDocument();
        expect(screen.queryByLabelText('Thêm thuốc')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Lưu đơn thuốc' })).not.toBeInTheDocument();
    });

    it('shows the child data with the missing items (BR-59-07)', async () => {
        render(<PrescriptionPanel visitId="v1" api={api({
            getPrescription: vi.fn().mockResolvedValue({
                ...emptyPrescription, followUpDate: '2026-11-10',
                child: { ageMonths: 18, weightKg: null, accompanyingPerson: 'Trần Thị Mẹ' },
            }),
        })} />);

        const child = await screen.findByRole('region', { name: 'Thông tin trẻ dưới 72 tháng tuổi' });
        expect(child).toHaveTextContent('18 tháng');
        expect(child).toHaveTextContent('Trần Thị Mẹ');
        expect(child).toHaveTextContent(MSG.CHILD_DATA_MISSING('cân nặng'));
        expect(screen.queryByText('10/11/2026')).not.toBeInTheDocument();
    });

    it('asks to save the conclusion first and offers no editing until then', async () => {
        render(<PrescriptionPanel visitId="v1" api={api({ getPrescription: vi.fn().mockResolvedValue({ ...emptyPrescription, conclusionSaved: false }) })} />);

        expect(await screen.findByText(MSG.CONCLUSION_REQUIRED)).toBeInTheDocument();
        expect(screen.queryByLabelText('Thêm thuốc')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Lưu đơn thuốc' })).not.toBeInTheDocument();
    });
});

describe('suggestedQuantity', () => {
    const tablet = (dosePerTime, timesPerDay, days) => ({ unit: 'Viên', dosePerTime, timesPerDay, days });

    it('multiplies the dose by times a day and days, rounding up to a whole unit (BR-59-04)', () => {
        expect(suggestedQuantity(tablet('1', '3', '7'))).toBe(21);
        expect(suggestedQuantity(tablet('0,5', '2', '7'))).toBe(7);
        expect(suggestedQuantity(tablet('0.5', '1', '3'))).toBe(2);
        expect(suggestedQuantity(tablet('1/2', '1', '3'))).toBe(2);
        expect(suggestedQuantity(tablet('1/3', '3', '1'))).toBe(1);
        expect(suggestedQuantity(tablet('1,25', '3', '1'))).toBe(4);
        expect(suggestedQuantity({ unit: 'Gói', dosePerTime: '1', timesPerDay: '2', days: '3' })).toBe(6);
        expect(suggestedQuantity({ unit: 'Ống', dosePerTime: '1', timesPerDay: '3', days: '5' })).toBe(15);
    });

    it('suggests nothing for a dose with a unit, more than 2 decimals, free text or a total over 9,999', () => {
        expect(suggestedQuantity(tablet('1 viên', '3', '5'))).toBeNull();
        expect(suggestedQuantity(tablet('500 mg', '3', '5'))).toBeNull();
        expect(suggestedQuantity(tablet('0,125', '3', '5'))).toBeNull();
        expect(suggestedQuantity(tablet('0', '3', '5'))).toBeNull();
        expect(suggestedQuantity(tablet('1/0', '3', '5'))).toBeNull();
        expect(suggestedQuantity(tablet('theo chỉ dẫn', '1', '3'))).toBeNull();
        expect(suggestedQuantity(tablet('50', '24', '90'))).toBeNull();
    });

    it('never works out the quantity of a packaged medicine (Lọ, Tuýp, Chai...)', () => {
        expect(suggestedQuantity({ unit: 'Lọ', dosePerTime: '2', timesPerDay: '2', days: '10' })).toBeNull();
        expect(suggestedQuantity({ unit: 'Tuýp', dosePerTime: '1', timesPerDay: '2', days: '7' })).toBeNull();
    });

    it('shows a number-only dose with the dispensing unit of a counted medicine only', () => {
        expect(doseLabel({ dosePerTime: '0,5', unit: 'Viên' })).toBe('0,5 viên');
        // An older prescription that already wrote the unit keeps it as it is.
        expect(doseLabel({ dosePerTime: '1 viên', unit: 'Viên' })).toBe('1 viên');
        expect(doseLabel({ dosePerTime: '2', unit: 'Lọ' })).toBe('2');
        expect(doseLabel({ dosePerTime: '2 nhát mỗi bên mũi', unit: 'Lọ' })).toBe('2 nhát mỗi bên mũi');
    });
});
