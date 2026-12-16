// trang đăng kí khám
import { AlertTriangle, ArrowRight, DoorOpen, FileText, RefreshCw, X } from 'lucide-react';
import defaultPatientApi from '../patients/patientApi';
import defaultVisitApi from './visitApi';
import { AccountPageHeader, FormSection } from '../../components/FormParts';
import { INPUT_CLASS, INLINE_LABEL_CLASS, Field, FormAlert } from '../../components/FormFields';
import { VisitAppointmentCard } from './VisitAppointmentCard';
import { VisitConfirmModal } from './VisitConfirmModal';
import { VisitInsuranceField } from './VisitInsuranceField';
import { VisitPatientCard } from './VisitPatientCard';
import { VisitRoomPicker } from './VisitRoomPicker';
import { VisitTicket } from './VisitTicket';
import { referralSourceOf, loadErrorMessage, msg22 } from './useVisitForm';
import { REFERRAL_SOURCE_LABELS, priorityReasonOptions, VISIT_TYPE_LABELS } from './visitData';
import { ROUTES } from '../../routes/routes';
import { RadioRow } from './RadioRow';
import { StatusCard } from './StatusCard';
import { useVisitRegister } from './useVisitRegister';

const { RECEPTIONIST } = ROUTES;

// UC-40: Hiển thị form đăng ký khám. Hook useVisitRegister quản lý dữ liệu và các thao tác gọi API.
export function ReceptionistVisitRegisterPage({ patientApi = defaultPatientApi, visitApi = defaultVisitApi }) {
  const {
    activeVisit,
    activeVisitState,
    appointment,
    appointmentDue,
    attachAppointment,
    changeVisitType,
    confirm,
    counts,
    created,
    errors,
    form,
    goToPatients,
    insurance,
    intakeType,
    navigate,
    openActiveTicket,
    openConfirm,
    patient,
    patientError,
    printTicket,
    register,
    reloadTicket,
    roomNotice,
    roomStatuses,
    rooms,
    selectedRoom,
    setConfirm,
    setQueueKey,
    setRoomNotice,
    setRoomsKey,
    setTypeNotice,
    shownErrors,
    switchToSelfPaid,
    today,
    touched,
    typeNotice,
    update,
    verifyCard,
  } = useVisitRegister({ patientApi, visitApi });

  const header = (
    <AccountPageHeader
        onHome={() => navigate(RECEPTIONIST.OVERVIEW)}
      title="Đăng ký khám"
      description="Đăng ký lượt khám mới cho bệnh nhân, kể cả lượt tái khám"
      crumbs={[{ label: 'Quản lý bệnh nhân', onClick: goToPatients }, { label: 'Đăng ký khám' }]}
    />
  );

  // Chọn nội dung theo trạng thái tải bệnh nhân, lượt đang mở và kết quả đăng ký.
  let content;
  if (created) {
    // Dùng chung màn phiếu cho lượt vừa tạo và lượt đang mở được chọn để in lại.
    content = (
      <VisitTicket
        title={created.reprint ? 'In lại phiếu khám' : undefined}
        visit={created.visit}
        ticket={created.ticket}
        loading={created.loading}
        error={created.error}
        onReload={reloadTicket}
        onPrint={printTicket}
        onDone={goToPatients}
      />
    );
  } else if (patientError) {
    const notFound = patientError.status === 404 || patientError.status === 400;
    content = (
      <StatusCard
        title={notFound ? 'Không tìm thấy bệnh nhân' : 'Không tải được hồ sơ bệnh nhân'}
        message={notFound ? 'Hồ sơ bệnh nhân không tồn tại hoặc đường dẫn không đúng.' : loadErrorMessage(patientError)}
        actionLabel="Về danh sách bệnh nhân"
        onAction={goToPatients}
      />
    );
  } else if (!patient || !activeVisitState.loaded) {
    content = <p role="status" className="p-10 text-center text-sm text-slate-400">Đang tải thông tin bệnh nhân…</p>;
  } else if (activeVisit) {
    // EF-01: Bệnh nhân đã có lượt đang mở. Hiện thông báo và cho mở lại phiếu của lượt đó.
    content = (
      <StatusCard
        title="Không thể đăng ký khám"
        message={msg22(activeVisit)}
        actionLabel="Về danh sách bệnh nhân"
        onAction={goToPatients}
        secondaryLabel="In lại phiếu khám"
        onSecondary={() => void openActiveTicket()}
      />
    );
  } else {
    const alert = touched && Object.keys(errors).length > 0 ? 'Vui lòng sửa các ô được đánh dấu.' : null;
    content = (
      <>
        <VisitPatientCard patient={patient} intakeType={intakeType} />

        {/* Gắn lịch hẹn để đăng ký tái khám. Khi bỏ gắn, xóa ID và phiên bản lịch hẹn khỏi form. */}
        {appointment && (
          <VisitAppointmentCard
            key={appointment.id}
            appointment={appointment}
            today={today}
            attached={form.followUpAppointmentId === appointment.id}
            onAttach={attachAppointment}
            onDetach={() => update({ followUpAppointmentId: null, followUpAppointmentVersion: null })}
          />
        )}

        <div className="space-y-5">
            <FormSection icon={FileText} title="Thông tin lượt khám" description="Đối tượng, lý do khám và nơi giới thiệu">
              <div className="space-y-5">
                {/* Bật ưu tiên để hiện lý do. Mỗi lần đổi lựa chọn ưu tiên, lý do cũ được xóa. */}
                <div className="flex flex-col md:flex-row md:items-start gap-3 md:gap-4">
                  <label className={`inline-flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer ${INLINE_LABEL_CLASS}`}>
                    <input
                      type="checkbox"
                      checked={form.isPriority}
                      onChange={(e) => update({ isPriority: e.target.checked, priorityReason: '' })}
                      className="w-4 h-4 rounded border-slate-300 accent-[#127e7a] cursor-pointer"
                    />
                    Ưu tiên
                  </label>
                  {form.isPriority && (
                    <Field
                      id="visit-priority-reason"
                      label="Lý do ưu tiên"
                      required
                      inline
                      error={shownErrors.priorityReason}
                      className="flex-1 md:max-w-xl"
                    >
                      <select
                        id="visit-priority-reason"
                        value={form.priorityReason}
                        onChange={(e) => update({ priorityReason: e.target.value })}
                        aria-invalid={Boolean(shownErrors.priorityReason)}
                        aria-describedby={shownErrors.priorityReason ? 'visit-priority-reason-error' : undefined}
                        className={`${INPUT_CLASS} cursor-pointer`}
                      >
                        <option value="">Chọn lý do</option>
                        {priorityReasonOptions(patient, today).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                </div>

                {/* Chọn đối tượng khám để xác định có cần nhập và xác minh BHYT hay không. */}
                <RadioRow
                  name="visit-type"
                  label="Loại lượt khám"
                  options={VISIT_TYPE_LABELS}
                  value={form.visitType}
                  onChange={changeVisitType}
                  error={shownErrors.visitType}
                />

                {typeNotice && (
                  <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 md:ml-44">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="text-sm flex-1">{typeNotice} Vui lòng thông báo cho bệnh nhân.</p>
                    <button type="button" aria-label="Đóng thông báo" onClick={() => setTypeNotice(null)} className="p-0.5 rounded hover:bg-amber-100 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Ô BHYT ghi mã vào form.cardNumber. Nút Xác minh gọi verifyCard của hook. */}
                {form.visitType === 'BHYT' && (
                  <VisitInsuranceField
                    inline
                    value={form.cardNumber}
                    onChange={(cardNumber) => update({ cardNumber })}
                    insurance={insurance}
                    error={shownErrors.cardNumber}
                    onVerify={verifyCard}
                    onSwitchToSelfPaid={() => switchToSelfPaid(null)}
                  />
                )}

                {/* Lưu chữ lễ tân nhập vào form.reason để dùng khi kiểm tra và tạo payload. */}
                <Field
                  id="visit-reason"
                  label="Lý do khám"
                  required
                  inline
                  error={shownErrors.reason}
                  hint={`${form.reason.trim().length} ký tự`}
                >
                  <textarea
                    id="visit-reason"
                    rows={3}
                    value={form.reason}
                    onChange={(e) => update({ reason: e.target.value })}
                    placeholder="VD: Đau đầu, sốt nhẹ 2 ngày"
                    aria-invalid={Boolean(shownErrors.reason)}
                    aria-describedby={shownErrors.reason ? 'visit-reason-error' : undefined}
                    className={`${INPUT_CLASS} resize-y md:max-w-3xl`}
                  />
                </Field>

                {/* Nếu gắn lịch tái khám, nơi giới thiệu được đặt là Tự đến và ô chọn bị khóa. */}
                <RadioRow
                  name="visit-referral"
                  label="Nơi giới thiệu"
                  options={REFERRAL_SOURCE_LABELS}
                  value={referralSourceOf(form)}
                  onChange={(referralSource) => update({ referralSource })}
                  disabled={intakeType === 'FOLLOW_UP'}
                  hint={intakeType === 'FOLLOW_UP' ? 'Lượt tái khám theo lịch hẹn: nơi giới thiệu là Tự đến.' : undefined}
                />
                {/* BR-129: Bác sĩ nhập chẩn đoán của nơi giới thiệu ở bước khám lâm sàng. */}
              </div>
            </FormSection>

            <FormSection
              icon={DoorOpen}
              title="Phòng khám"
              description="Phòng khám đang hoạt động và số bệnh nhân hôm nay"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setRoomsKey((key) => key + 1);
                    setQueueKey((key) => key + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Làm mới
                </button>
              }
            >
              <div className="space-y-3">
                {/* Truyền danh sách phòng, số lượt chờ và ID phòng đang chọn cho bộ chọn phòng. */}
                {roomNotice && <FormAlert>{roomNotice}</FormAlert>}
                <VisitRoomPicker
                  rooms={rooms.list}
                  counts={counts}
                  countsFailed={roomStatuses.failed && !roomStatuses.list}
                  value={form.roomId}
                  onChange={(roomId) => {
                    update({ roomId });
                    setRoomNotice(null);
                  }}
                  error={shownErrors.roomId}
                  loading={rooms.loading}
                  loadError={rooms.error}
                  onReload={() => setRoomsKey((key) => key + 1)}
                  suggestedRoomId={appointmentDue ? appointment.suggestedRoomId : undefined}
                />
              </div>
            </FormSection>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
              {alert && <div className="sm:mr-auto"><FormAlert>{alert}</FormAlert></div>}
              <button
                type="button"
                onClick={goToPatients}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
                Hủy
              </button>
              {/* Tiếp tục kiểm tra form và mở xác nhận. Nút tạm khóa trong lúc xác minh BHYT. */}
              <button
                type="button"
                onClick={openConfirm}
                disabled={insurance.status === 'VERIFYING'}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#127e7a] hover:bg-[#0e6b67] rounded-xl shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Tiếp tục
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
        </div>

        {/* Hộp thoại nhận dữ liệu xem trước. Nút xác nhận bên trong gọi register để tạo lượt khám. */}
        {confirm && (
          <VisitConfirmModal
            patient={patient}
            form={form}
            insurance={insurance}
            room={selectedRoom}
            fee={confirm.fee}
            feeLoading={confirm.feeLoading}
            submitting={confirm.submitting}
            error={confirm.error}
            onBack={() => setConfirm(null)}
            onCancel={goToPatients}
            onConfirm={register}
          />
        )}
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      {header}
      {content}
    </div>
  );
}

export default ReceptionistVisitRegisterPage;
