import { describe, expect, it } from 'vitest';
import { ageText, priorityReasonOptions } from './visitData';

const at = new Date(2026, 10, 12); // 12/11/2026

describe('ageText', () => {
  it('counts months only under one year', () => {
    expect(ageText('2026-02-10', at)).toBe('9 tháng');
    expect(ageText('2026-10-09', at)).toBe('1 tháng');
    expect(ageText('2026-11-01', at)).toBe('0 tháng');
  });

  it('counts years and months from one year', () => {
    expect(ageText('2024-03-01', at)).toBe('2 tuổi 8 tháng');
    expect(ageText('2010-04-21', at)).toBe('16 tuổi 6 tháng');
  });

  it('leaves out zero months', () => {
    expect(ageText('2024-11-12', at)).toBe('2 tuổi');
  });

  it('does not count a month before its day comes', () => {
    expect(ageText('2024-03-20', at)).toBe('2 tuổi 7 tháng');
  });

  it('shows a dash without a valid date of birth', () => {
    expect(ageText(null, at)).toBe('—');
    expect(ageText('2027-01-01', at)).toBe('—');
  });
});

describe('priorityReasonOptions', () => {
  const today = '2026-12-07';
  const codes = (patient) => priorityReasonOptions(patient, today).map(([value]) => value);

  it('shows "Trẻ em dưới 06 tuổi" only under 6 and "Phụ nữ có thai" only for a female patient', () => {
    expect(codes({ ngaysinh: '2020-12-08', gioitinh: 1 })).toEqual(
      ['CHILD_UNDER_6', 'EXTREME_DISABILITY', 'SEVERE_DISABILITY', 'MERITORIOUS']);
    expect(codes({ ngaysinh: '2020-12-07', gioitinh: 2 })).toEqual(
      ['PREGNANT', 'EXTREME_DISABILITY', 'SEVERE_DISABILITY', 'MERITORIOUS']);
  });

  it('shows "Người từ đủ 75 tuổi trở lên" from the 75th birthday', () => {
    expect(codes({ ngaysinh: '1951-12-07', gioitinh: 1 })).toContain('AGED_75_PLUS');
    expect(codes({ ngaysinh: '1951-12-08', gioitinh: 1 })).not.toContain('AGED_75_PLUS');
  });

  it('keeps a reason the birth year alone cannot rule out', () => {
    expect(codes({ ngaysinh: '2020', gioitinh: 1 })).toContain('CHILD_UNDER_6');
    expect(codes({ ngaysinh: '1951', gioitinh: 1 })).toContain('AGED_75_PLUS');
    expect(codes({ ngaysinh: '2019', gioitinh: 1 })).not.toContain('CHILD_UNDER_6');
    expect(codes({ gioitinh: 1 })).toEqual(expect.arrayContaining(['CHILD_UNDER_6', 'AGED_75_PLUS']));
  });
});
