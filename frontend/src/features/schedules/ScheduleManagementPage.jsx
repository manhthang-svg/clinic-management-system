import { AdminLayout } from '../../layouts/AdminLayout';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  ChevronRight,
  House,
  } from 'lucide-react';
import { DutyWeeklyMatrix } from './DutyWeeklyMatrix';
import { DutyScheduleModal } from './DutyScheduleModal';
import { DutyShiftConfigModal } from './DutyShiftConfigModal';
import { ScheduleHeader } from './ScheduleHeader';
import { useScheduleManagement } from './useScheduleManagement';





/**
 * Màn hình Quản lý lịch trực nhân viên (ScheduleManagementPage).
 * 
 * Chức năng chính:
 * 1. Hiển thị ma trận tuần (Thứ 2 -> Chủ Nhật) theo Khoa và Phòng khám.
 * 2. Hỗ trợ lọc ca làm việc: [Tất cả ca], [Ca Sáng], [Ca Chiều].
 * 3. Cho phép Admin phân công ca trực, đổi nhân viên, chỉnh sửa ghi chú và xóa ca trực.
 * 4. Tính năng "Sao chép tuần trước" giúp tạo nhanh lịch cho tuần mới chỉ với 1 click.
 * 5. Tùy chỉnh linh hoạt khung giờ bắt đầu và kết thúc của các ca trực trong tuần.
 * 6. Tích hợp chặt chẽ quy tắc: Ngăn chặn xóa hoặc đổi ca trực khi phòng đang có bệnh nhân.
 */
export function ScheduleManagementPage({
  currentAdmin,
  currentUser,
  onLogout,
  onChangePassword,
  onOpenProfile,
  readOnly = false,
  onHome,
}) {
  const {
    copyDisabledReason,
    copyConfirmOpen,
    copying,
    days,
    deleteConfirmOpen,
    editingItem,
    endDateStr,
    executeCopyPreviousWeek,
    executeDeleteDuty,
    handleConfirmDelete,
    handleCurrentWeek,
    handleNextWeek,
    handleOpenAddForSlot,
    handleOpenEdit,
    handlePrevWeek,
    handleRequestCopy,
    handleSaveDuty,
    handleSaveShiftConfig,
    isAdmin,
    itemToDelete,
    loading,
    metadataLoading,
    modalDefaultDate,
    modalOpen,
    prevWeekDisplayStr,
    roomList,
    scheduleItems,
    setCopyConfirmOpen,
    setDeleteConfirmOpen,
    setEditingItem,
    setItemToDelete,
    setModalOpen,
    setShiftConfigModalOpen,
    setShiftFilter,
    shiftConfig,
    shiftConfigModalOpen,
    shiftFilter,
    staffList,
    startDateStr,
    todayStr,
  } = useScheduleManagement({ currentAdmin, currentUser, readOnly });

  const pageContent = (
    <div className="p-3.5 sm:p-5 max-w-full space-y-4">
      {onHome && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
          <button type="button" aria-label="Trang chủ" onClick={onHome} className="cursor-pointer hover:text-[#127e7a]">
            <House className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span aria-current="page" className="font-medium text-slate-700">Lịch trực</span>
        </nav>
      )}
      {/* Page Header (Chuẩn Image 2: Tiêu đề bên trái, Điều hướng tuần & Sao chép bên phải) */}
      <ScheduleHeader
        copying={copying}
        copyDisabledReason={copyDisabledReason}
        handleCurrentWeek={handleCurrentWeek}
        handleNextWeek={handleNextWeek}
        handlePrevWeek={handlePrevWeek}
        handleRequestCopy={handleRequestCopy}
        isAdmin={isAdmin}
        setShiftConfigModalOpen={setShiftConfigModalOpen}
        shiftConfig={shiftConfig}
      />

      {/* Card Bộ Lọc Ca làm việc */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap text-xs">
          <span className="font-semibold text-slate-700">Ca làm việc:</span>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShiftFilter('ALL')}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                shiftFilter === 'ALL'
                  ? 'bg-[#e8f6f3] text-teal-800 border border-teal-500 font-bold shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              [Tất cả ca]
            </button>
            <button
              type="button"
              onClick={() => setShiftFilter('MORNING')}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                shiftFilter === 'MORNING'
                  ? 'bg-amber-50 text-amber-800 border border-amber-500 font-bold shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {`Ca Sáng (${shiftConfig.morningStartTime} - ${shiftConfig.morningEndTime})`}
            </button>
            <button
              type="button"
              onClick={() => setShiftFilter('AFTERNOON')}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                shiftFilter === 'AFTERNOON'
                  ? 'bg-teal-50 text-teal-800 border border-teal-500 font-bold shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {`Ca Chiều (${shiftConfig.afternoonStartTime} - ${shiftConfig.afternoonEndTime})`}
            </button>
          </div>
        </div>
      </div>

      {/* Weekly Matrix Schedule Grid */}
      <div className="relative min-h-[350px]">
        {loading && (
          <div className="absolute inset-0 bg-white/75 backdrop-blur-[1px] z-20 flex items-center justify-center rounded-2xl transition-all">
            <div className="flex items-center gap-2.5 px-5 py-2.5 bg-white shadow-md rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold">
              <div className="w-4 h-4 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
              <span>Đang tải lịch trực...</span>
            </div>
          </div>
        )}
        {metadataLoading && roomList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-16 flex flex-col items-center justify-center min-h-[350px]">
            <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mb-3" />
            <span className="text-slate-600 font-medium text-sm">Đang tải danh mục phòng và lịch trực...</span>
          </div>
        ) : (
          <DutyWeeklyMatrix
            days={days}
            roomList={roomList}
            staffList={staffList}
            scheduleItems={scheduleItems}
            shiftFilter={shiftFilter}
            shiftConfig={shiftConfig}
            canEdit={isAdmin}
            onAddDutySlot={handleOpenAddForSlot}
            onEditDuty={handleOpenEdit}
            onDeleteDuty={handleConfirmDelete}
          />
        )}
      </div>

      {/* Modal Phân công / Chỉnh sửa (Admin) hoặc Xem chi tiết (Role khác) */}
      <DutyScheduleModal
        isOpen={modalOpen}
        readOnly={!isAdmin}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveDuty}
        onDelete={handleConfirmDelete}
        initialData={editingItem}
        weekStartDate={modalDefaultDate || startDateStr}
        staffList={staffList}
        roomList={roomList}
        existingSchedules={scheduleItems}
        shiftConfig={shiftConfig}
      />

      {/* Modal Chỉnh sửa khung giờ ca trực (Admin only) */}
      {isAdmin && (
        <DutyShiftConfigModal
          isOpen={shiftConfigModalOpen}
          onClose={() => setShiftConfigModalOpen(false)}
          weekStartDate={startDateStr}
          weekEndDate={endDateStr}
          initialConfig={shiftConfig}
          onSave={handleSaveShiftConfig}
        />
      )}

      {/* Modal Xác nhận Xoá (Admin only) */}
      {isAdmin && (
        <ConfirmModal
          isOpen={deleteConfirmOpen}
          title="Xác nhận xoá ca trực"
          description={`Bạn có chắc chắn muốn huỷ phân công ca trực của ${itemToDelete?.staffName || 'nhân viên này'} vào ngày ${itemToDelete?.workDate || ''}?${
            itemToDelete?.workDate === todayStr
              ? '\n\nLưu ý: Nếu phòng khám đang có bệnh nhân chờ hoặc đang có lượt khám/dịch vụ dở dang trong ca trực hôm nay, hệ thống sẽ từ chối xoá.'
              : ''
          }`}
          confirmText="Xoá ca trực"
          cancelText="Hủy"
          variant="destructive"
          onConfirm={executeDeleteDuty}
          onClose={() => {
            setDeleteConfirmOpen(false);
            setItemToDelete(null);
          }}
        />
      )}

      {/* Modal Xác nhận Sao chép tuần trước (Admin only) */}
      {isAdmin && (
        <ConfirmModal
          isOpen={copyConfirmOpen}
          title="Sao chép lịch trực tuần trước"
          description={`Tạo lịch cho tuần ${days[0].displayDate} - ${days[6].displayDate} từ các ca của tuần ${prevWeekDisplayStr}. Sau khi sao chép, bạn có thể điều chỉnh từng ca.`}
          confirmText="Sao chép ngay"
          cancelText="Hủy"
          variant="mint"
          onConfirm={executeCopyPreviousWeek}
          onClose={() => setCopyConfirmOpen(false)}
        />
      )}
    </div>
  );

  // If user is inside Admin route with currentAdmin prop, wrap with AdminLayout
  if (currentAdmin) {
    return (
      <AdminLayout
        activeKey="schedules"
        currentAdmin={currentAdmin}
        onLogout={onLogout}
        onChangePassword={onChangePassword}
        onOpenProfile={onOpenProfile}
      >
        {pageContent}
      </AdminLayout>
    );
  }

  // Otherwise return standard container
  return pageContent;
}

export default ScheduleManagementPage;
