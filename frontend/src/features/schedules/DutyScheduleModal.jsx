import { X, Sun, Sunset, DoorOpen, Calendar, Link2, AlertCircle, Eye } from 'lucide-react';
import { DutyFormActions } from './DutyFormActions';
import { DutyStaffPicker } from './DutyStaffPicker';
import { DutyViewDetails } from './DutyViewDetails';
import { useDutyScheduleForm } from './useDutyScheduleForm';
import { formatDisplayDate } from './scheduleData';

export function DutyScheduleModal(props) {
  if (!props.isOpen) return null;
  return (
    <DutyScheduleModalContent
      key={`${props.initialData?.id || 'new'}-${props.weekStartDate || ''}-${props.initialData?.shift || ''}-${props.initialData?.roomId || ''}`}
      {...props}
    />
  );
}

function DutyScheduleModalContent({
  onClose,
  onSave,
  onDelete,
  readOnly = false,
  initialData = null,
  weekStartDate,
  staffList = [],
  roomList = [],
  existingSchedules = [],
  shiftConfig = null,
}) {
  const {
    availableStaff,
    displayRoomTitle,
    displayStaffName,
    displayStaffRole,
    errors,
    formData,
    handleStaffChange,
    handleSubmit,
    isPast,
    isPrimary,
    roleName,
    roomConflict,
    selectedRoom,
    selectedStaff,
    setFormData,
    shiftTimeDisplay,
    staffConflict,
  } = useDutyScheduleForm({ existingSchedules, initialData, onSave, readOnly, roomList, shiftConfig, staffList, weekStartDate });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150">
      <div
        className="w-full max-w-xl sm:max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-100 overflow-hidden transform transition-all"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-slate-800">
                {readOnly
                  ? (formData.id ? 'Chi tiết ca trực' : 'Chi tiết ca trực (Chưa phân công)')
                  : (formData.id ? 'Chỉnh sửa ca trực' : 'Phân công ca trực mới')}
              </h3>
              {readOnly && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-700 flex items-center gap-1">
                  <Eye className="w-3 h-3 text-slate-600" />
                  Chế độ chỉ xem
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {readOnly
                ? 'Thông tin phân công lịch trực phòng khám'
                : 'Nhân viên phụ trách ca và phòng làm việc được liên kết tự động theo phân công'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* View-Only Mode for Non-Admin Roles */}
        {readOnly ? (
          <DutyViewDetails
            displayRoomTitle={displayRoomTitle}
            displayStaffName={displayStaffName}
            displayStaffRole={displayStaffRole}
            formData={formData}
            onClose={onClose}
            selectedRoom={selectedRoom}
            shiftTimeDisplay={shiftTimeDisplay}
          />
        ) : (
          /* Form Body khi Admin sửa/phân công */
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Cố định Ca trực & Ngày trực đã chọn ở bảng ngoài */}
            <div className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${
              formData.shift === 'MORNING'
                ? 'bg-amber-50/70 border-amber-200/90 text-amber-950'
                : 'bg-sky-50/70 border-sky-200/90 text-sky-950'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${
                  formData.shift === 'MORNING'
                    ? 'bg-amber-100 text-amber-700 shadow-2xs'
                    : 'bg-sky-100 text-sky-700 shadow-2xs'
                }`}>
                  {formData.shift === 'MORNING' ? (
                    <Sun className="w-5 h-5" />
                  ) : (
                    <Sunset className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold">
                      {formData.shift === 'MORNING' ? 'Ca Sáng' : 'Ca Chiều'}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/90 border border-slate-200/80 text-slate-600">
                      {shiftTimeDisplay}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Ngày trực: <strong className="text-slate-800">{formatDisplayDate(formData.workDate)}</strong></span>
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/95 border border-slate-200/80 text-slate-500 shadow-2xs">
                Cố định
              </span>
            </div>

            {/* NHÂN VIÊN PHỤ TRÁCH CA (Bác sĩ cho phòng khám, KTV cho phòng cận lâm sàng) */}
            <DutyStaffPicker
              availableStaff={availableStaff}
              errors={errors}
              formData={formData}
              handleStaffChange={handleStaffChange}
              isPrimary={isPrimary}
              roleName={roleName}
              selectedStaff={selectedStaff}
            />

            {/* PHÒNG LÀM VIỆC (Hiển thị tên phòng cố định, không còn dropdown) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Phòng làm việc <span className="text-rose-500">*</span>
                </label>
                <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200/80 flex items-center gap-1">
                  <Link2 className="w-3 h-3 text-teal-600" />
                  Đã cố định theo ô chọn
                </span>
              </div>
              <div className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-2.5 truncate">
                  <DoorOpen className="w-4 h-4 text-teal-600 shrink-0" />
                  <span className="truncate">
                    {selectedRoom ? (
                      <>
                        {selectedRoom.code ? <span className="text-teal-700 font-bold">[{selectedRoom.code}] </span> : ''}
                        <span>{selectedRoom.name || selectedRoom.roomName}</span>
                        {selectedRoom.departmentName ? (
                          <span className="text-xs font-normal text-slate-500 ml-1.5">
                            ({selectedRoom.departmentName})
                          </span>
                        ) : null}
                      </>
                    ) : (
                      formData.roomName ? `[${formData.roomCode || ''}] ${formData.roomName}` : 'Phòng làm việc chỉ định'
                    )}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 shrink-0">
                  Cố định
                </span>
              </div>
              {errors.roomId && (
                <p className="text-xs text-rose-500 mt-1">{errors.roomId}</p>
              )}
            </div>

            {/* CẢNH BÁO XUNG ĐỘT (Conflict Warning) */}
            {roomConflict && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Trùng phòng trực:</span>{' '}
                  Phòng <strong>{selectedRoom?.name || selectedRoom?.roomName || 'này'}</strong> đã có <strong>{roomConflict.staffName || 'nhân viên khác'}</strong> trực trong {formData.shift === 'MORNING' ? 'Ca Sáng' : 'Ca Chiều'}. Mỗi phòng chỉ có 1 nhân viên trực trong mỗi ca.
                </div>
              </div>
            )}

            {staffConflict && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Trùng lịch nhân viên:</span>{' '}
                  Nhân viên <strong>{selectedStaff?.fullName || 'này'}</strong> đã có lịch trực trong {formData.shift === 'MORNING' ? 'Ca Sáng' : 'Ca Chiều'} ngày {formatDisplayDate(formData.workDate)}.
                </div>
              </div>
            )}

            {/* Ghi chú thêm */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Ghi chú ca trực
              </label>
              <input
                type="text"
                disabled={isPast}
                value={formData.notes || ''}
                onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Ví dụ: Trực chính, khám cấp cứu..."
                maxLength={255}
                className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all placeholder:text-slate-400 ${
                  isPast ? 'bg-slate-50 cursor-not-allowed opacity-80' : ''
                }`}
              />
              {formData.id && !formData.notes?.trim() && (
                <p className="mt-1 text-xs text-slate-500">Không có ghi chú</p>
              )}
            </div>

            {/* SRS 15.3: "Người phân công" is read-only in the edit dialog of an assigned shift. */}
            {formData.id && formData.assignedByName && (
              <p className="text-xs text-slate-500">
                Người phân công: <strong className="text-slate-700">{formData.assignedByName}</strong>
              </p>
            )}

            {/* Warning banner if in the past */}
            {isPast && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-[12.5px] text-amber-800 flex items-start gap-2.5 animate-in fade-in leading-relaxed">
                <span className="font-bold shrink-0 whitespace-nowrap">Lưu ý:</span>
                <span>Ca trực này đã kết thúc hoặc thuộc thời gian trong quá khứ nên chỉ có thể xem thông tin, không thể chỉnh sửa hay phân công lại.</span>
              </div>
            )}

            {/* Actions for Admin */}
            <DutyFormActions
              availableStaff={availableStaff}
              formData={formData}
              isPast={isPast}
              onClose={onClose}
              onDelete={onDelete}
              roomConflict={roomConflict}
              selectedStaff={selectedStaff}
              staffConflict={staffConflict}
            />
          </form>
        )}
      </div>
    </div>
  );
}

export default DutyScheduleModal;
