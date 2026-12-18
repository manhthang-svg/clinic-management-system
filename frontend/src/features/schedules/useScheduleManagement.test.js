import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useScheduleManagement } from './useScheduleManagement';
import { dutyScheduleApi } from './dutyScheduleApi';

vi.mock('./dutyScheduleApi', () => ({
  dutyScheduleApi: { getWeeklySchedule: vi.fn(), batchSaveWeeklySchedule: vi.fn() },
}));
vi.mock('../departments/departmentApi', () => ({
  departmentApi: { getAllItems: async () => [] },
}));
vi.mock('../accounts/accountApi', () => ({
  createAccountApi: () => ({ list: async () => ({ content: [] }) }),
}));

it('allows copying only after an empty future week loads and disables copying after success', async () => {
  dutyScheduleApi.getWeeklySchedule.mockResolvedValue({ items: [] });
  const { result } = renderHook(() => useScheduleManagement({ currentAdmin: { role: 'ADMIN' } }));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.copyDisabledReason).toMatch(/tương lai/);

  let finishLoad;
  dutyScheduleApi.getWeeklySchedule.mockImplementationOnce(() => new Promise(resolve => { finishLoad = resolve; }));
  act(() => result.current.handleNextWeek());
  expect(result.current.copyDisabledReason).toMatch(/tải lịch/);
  await waitFor(() => expect(finishLoad).toBeTypeOf('function'));
  await act(async () => finishLoad({ items: [] }));
  expect(result.current.copyDisabledReason).toBe('');
  const { startDateStr, endDateStr } = result.current;
  dutyScheduleApi.batchSaveWeeklySchedule.mockResolvedValue({ items: [{ id: 'copied-shift' }] });
  await act(async () => result.current.executeCopyPreviousWeek());
  expect(dutyScheduleApi.batchSaveWeeklySchedule).toHaveBeenCalledWith({ startDate: startDateStr, endDate: endDateStr });
  expect(result.current.copyDisabledReason).toMatch(/đã có lịch/);
});
