import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DutyScheduleModal } from './DutyScheduleModal';

const room = { id: 'room-1', code: 'PK-01', name: 'Phòng khám Nội 1', type: 'EXAMINATION' };
const doctor = { id: 'doc-1', fullName: 'Bác sĩ An', role: 'DOCTOR', roomId: 'room-1' };
const shift = {
  id: 'duty-1', workDate: '2099-01-05', shift: 'MORNING', staffAccountId: 'doc-1', staffName: 'Bác sĩ An',
  staffRole: 'DOCTOR', roomId: 'room-1', notes: '', assignedByName: 'Administrator',
};

function renderModal(props) {
  return render(
    <DutyScheduleModal
      isOpen
      onClose={vi.fn()}
      onSave={vi.fn()}
      onDelete={vi.fn()}
      weekStartDate="2099-01-05"
      staffList={[doctor]}
      roomList={[room]}
      existingSchedules={[shift]}
      {...props}
    />,
  );
}

describe('DutyScheduleModal (UC-87 Chỉnh sửa ca trực)', () => {
  it('shows who assigned the shift, read-only, in the Admin edit dialog (SRS 15.3)', () => {
    renderModal({ initialData: shift });

    expect(screen.getByRole('heading', { name: 'Chỉnh sửa ca trực' })).toBeInTheDocument();
    expect(screen.getByText('Người phân công:')).toHaveTextContent('Người phân công: Administrator');
    expect(screen.getByText('Không có ghi chú')).toBeVisible();
  });

  it('has no assigner line for a new assignment', () => {
    renderModal({ initialData: { workDate: '2099-01-05', shift: 'MORNING', roomId: 'room-1' } });

    expect(screen.getByRole('heading', { name: 'Phân công ca trực mới' })).toBeInTheDocument();
    expect(screen.queryByText(/Người phân công/)).not.toBeInTheDocument();
  });
});
