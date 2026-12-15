import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { technicianApi } from './technicianApi';
import { ParaclinicalResultListPage } from './ParaclinicalResultListPage';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
vi.mock('./technicianApi', () => {
  const api = {
    getRooms: vi.fn(),
    getCachedRooms: vi.fn(() => []),
    getActiveRoomId: vi.fn(() => ''),
    setActiveRoomId: vi.fn(),
    getPendingResults: vi.fn(),
    getCompletedResults: vi.fn(),
  };
  return { technicianApi: api, default: api };
});

describe('ParaclinicalResultListPage – tabs Chờ nhập kết quả / Đã hoàn thành', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    technicianApi.getRooms.mockResolvedValue([
      { id: 'room-1', code: 'P.105', name: 'Phòng Siêu âm 01', isAssigned: true },
    ]);
    technicianApi.getPendingResults.mockResolvedValue({
      stats: { total: 0, pending: 0, draft: 0, overdue: 0 }, items: [], canManage: true,
    });
    technicianApi.getCompletedResults.mockResolvedValue({
      results: { content: [], page: { number: 0, size: 20, totalElements: 0, totalPages: 0 } },
      performers: [],
      doctorRooms: [],
    });
  });

  it('shows the unassigned-room notice with no available rooms', async () => {
    technicianApi.getRooms.mockResolvedValue([]);
    render(<MemoryRouter><ParaclinicalResultListPage /></MemoryRouter>);
    expect(await screen.findByText('Bạn chưa được phân công vào phòng nào. Vui lòng liên hệ quản trị viên.')).toBeVisible();
    expect(technicianApi.getPendingResults).not.toHaveBeenCalled();
  });

  it('shows the outside-shift notice while keeping results read-only', async () => {
    technicianApi.getPendingResults.mockResolvedValue({ items: [], canManage: false });
    render(<MemoryRouter><ParaclinicalResultListPage /></MemoryRouter>);
    expect(await screen.findByText('Bạn không có ca làm việc vào lúc này. Bạn chỉ xem được danh sách, không gọi được bệnh nhân mới.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Gửi kết quả' })).not.toBeInTheDocument();
  });

  it('opens on "Chờ nhập kết quả" and keeps the pending list as before', async () => {
    render(<MemoryRouter><ParaclinicalResultListPage /></MemoryRouter>);

    expect(screen.getByRole('tab', { name: 'Chờ nhập kết quả' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Chưa có ca cận lâm sàng nào cần nhập kết quả.')).toBeInTheDocument();
    expect(technicianApi.getCompletedResults).not.toHaveBeenCalled();
  });

  it('keeps the room sent by the queue when opening the pending results tab', async () => {
    technicianApi.getRooms.mockResolvedValue([
      { id: 'room-default', code: 'P.104', name: 'Phòng mặc định', isAssigned: true },
      { id: 'room-1', code: 'P.105', name: 'Phòng Siêu âm 01', isAssigned: true },
    ]);
    render(
      <MemoryRouter initialEntries={[{ pathname: '/technician/results', state: { roomId: 'room-1', tab: 'PENDING' } }]}>
        <ParaclinicalResultListPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Chưa có ca cận lâm sàng nào cần nhập kết quả.')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Chờ nhập kết quả' })).toHaveAttribute('aria-selected', 'true');
    expect(technicianApi.getPendingResults.mock.calls.map(([filters]) => filters.roomId)).toEqual(['room-1']);
  });

  it('shows the completed services of the same room on "Đã hoàn thành"', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ParaclinicalResultListPage /></MemoryRouter>);
    await screen.findByText('Chưa có ca cận lâm sàng nào cần nhập kết quả.');

    await user.click(screen.getByRole('tab', { name: 'Đã hoàn thành' }));

    expect(screen.getByRole('tab', { name: 'Đã hoàn thành' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Chưa có ca nào đã hoàn thành trong khoảng thời gian này.')).toBeInTheDocument();
    expect(technicianApi.getCompletedResults).toHaveBeenCalledWith(
      expect.objectContaining({ roomId: 'room-1' }), expect.anything(),
    );
    expect(screen.queryByText('TỔNG CHỜ NHẬP')).not.toBeInTheDocument();
  });
});
