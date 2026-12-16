import { useParams, useNavigate } from 'react-router';
import { clinicToday, isAppointmentUsable, EMPTY_VISIT_FORM, NO_INSURANCE_CHECK, loadErrorMessage, isAppointmentExpired, validateVisitForm, isCardNumberFormatValid, MSG17, insuranceErrorKind, formToVisitRequest, msg21, ticketErrorMessage, visitCreateError, msg56 } from './useVisitForm';
import { useState, useCallback, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import { needsPaymentGuide } from './visitData';
import { ROUTES } from '../../routes/routes';

const { RECEPTIONIST } = ROUTES;

// UC-42: Làm mới số lượt chờ theo phòng mỗi 10 giây trong khi đăng ký.
const QUEUE_REFRESH_MS = 10000;

/**
 * UC-40: Tính số lượt đang xử lý của từng phòng từ các bộ đếm backend trả về.
 * Gồm chờ khám, đang khám, chờ CLS, chờ kết luận và đã bỏ qua.
 */
function countByRoom(statuses) {
  const counts = {};
  statuses.forEach((status) => {
    counts[status.roomId] = (status.waitingCount ?? 0) + (status.inExaminationCount ?? 0)
      + (status.waitingParaclinicalCount ?? 0) + (status.waitingConclusionCount ?? 0) + (status.skippedCount ?? 0);
  });
  return counts;
}

// Quản lý dữ liệu và thao tác của màn đăng ký, từ tải hồ sơ đến xác minh BHYT, tạo lượt và in phiếu.
export function useVisitRegister({ patientApi, visitApi }) {
  // ID bệnh nhân trên URL dùng để tải hồ sơ, xác minh BHYT và tạo lượt khám.
  const { id: patientId } = useParams();
  const navigate = useNavigate();
  const today = clinicToday();

  const [patientState, setPatientState] = useState({ id: null, patient: null, error: null });
  // Giữ số lượt chờ gần nhất và đánh dấu failed nếu lần tải mới gặp lỗi.
  const [roomStatuses, setRoomStatuses] = useState({ list: null, failed: false });
  const [activeVisitState, setActiveVisitState] = useState({ loaded: false, visit: null });
  const [queueKey, setQueueKey] = useState(0);
  const [rooms, setRooms] = useState({ loading: true, list: [], error: null });
  const [roomsKey, setRoomsKey] = useState(0);
  const [appointment, setAppointment] = useState(null);
  const [appointmentKey, setAppointmentKey] = useState(0);
  // BR-124: Chỉ hiển thị gợi ý phòng khi lịch hẹn còn dùng được cho lượt này.
  const appointmentDue = isAppointmentUsable(appointment, today);

  // form giữ dữ liệu nhập. insurance giữ kết quả xác minh gắn với một mã cụ thể.
  const [form, setForm] = useState(EMPTY_VISIT_FORM);
  const [insurance, setInsurance] = useState(NO_INSURANCE_CHECK);
  const [touched, setTouched] = useState(false);
  const [typeNotice, setTypeNotice] = useState(null);
  const [roomNotice, setRoomNotice] = useState(null);
  // confirm giữ dữ liệu hộp thoại xem trước. created giữ lượt và phiếu để hiển thị sau khi tạo hoặc in lại.
  const [confirm, setConfirm] = useState(null);
  const [created, setCreated] = useState(null);

  const goToPatients = useCallback(() => navigate(RECEPTIONIST.PATIENTS), [navigate]);

  // Tải hồ sơ theo patientId. Hủy yêu cầu khi rời trang hoặc đổi bệnh nhân.
  useEffect(() => {
    const controller = new AbortController();
    patientApi.detail(patientId, controller.signal)
      .then((patient) => setPatientState({ id: patientId, patient, error: null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setPatientState({ id: patientId, patient: null, error });
      });
    return () => controller.abort();
  }, [patientApi, patientId]);

  // Tải số lượt chờ để bổ sung dữ liệu cho bộ chọn phòng khi API trả về.
  useEffect(() => {
    const controller = new AbortController();
    visitApi.getQueueStatus(controller.signal)
      .then((list) => setRoomStatuses({ list: Array.isArray(list) ? list : [], failed: false }))
      .catch((error) => {
        // Giữ số liệu gần nhất nếu làm mới thất bại. Bộ chọn phòng báo lỗi nếu chưa từng có dữ liệu.
        if (error?.name !== 'AbortError') setRoomStatuses((prev) => ({ ...prev, failed: true }));
      });
    return () => controller.abort();
  }, [visitApi, queueKey]);

  // Kiểm tra bệnh nhân có lượt đang mở để trang hiển thị thông báo và nút in lại phiếu.
  useEffect(() => {
    const controller = new AbortController();
    visitApi.getActiveVisit(patientId, controller.signal)
      .then((visit) => setActiveVisitState({ loaded: true, visit: visit ?? null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setActiveVisitState({ loaded: true, visit: null });
      });
    return () => controller.abort();
  }, [visitApi, patientId, queueKey]);

  // Tăng queueKey để tải lại số lượt chờ và lượt đang mở. Dừng khi đã sang màn hiển thị phiếu.
  useEffect(() => {
    if (created) return undefined;
    const timer = setInterval(() => setQueueKey((key) => key + 1), QUEUE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [created]);

  // Tải danh sách phòng khám có thể chọn mỗi khi mở trang hoặc roomsKey thay đổi.
  useEffect(() => {
    const controller = new AbortController();
    visitApi.getActiveExaminationRooms(controller.signal)
      .then((list) => setRooms({ loading: false, list: Array.isArray(list) ? list : [], error: null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setRooms({ loading: false, list: [], error: loadErrorMessage(error) });
      });
    return () => controller.abort();
  }, [visitApi, roomsKey]);

  // Tải lịch tái khám theo bệnh nhân. Nếu truy vấn thất bại, trang hiển thị form đăng ký thường.
  useEffect(() => {
    const controller = new AbortController();
    visitApi.getFollowUpAppointment(patientId, controller.signal)
      // BR-124: Chỉ đưa lịch đang ở trạng thái đã hẹn và còn hạn lên form.
      .then((data) => setAppointment(
        data?.status === 'SCHEDULED' && !isAppointmentExpired(data, clinicToday()) ? data : null))
      .catch((error) => {
        if (error.name !== 'AbortError') setAppointment(null);
      });
    return () => controller.abort();
  }, [visitApi, patientId, appointmentKey]);

  const patient =patientState.id === patientId ? patientState.patient : null;
  const patientError = patientState.id === patientId ? patientState.error : null;
  const activeVisit = activeVisitState.visit;
  const counts = useMemo(
    () => (roomStatuses.list ? countByRoom(roomStatuses.list) : null),
    [roomStatuses.list],
  );
  const selectedRoom = rooms.list.find((room) => room.id === form.roomId);

  // Tính lỗi theo form hiện tại và kết quả xác minh. Hiện lỗi sau lần bấm Tiếp tục đầu tiên.
  const errors = validateVisitForm(form, insurance);
  const shownErrors = touched ? errors : {};
  const intakeType = form.followUpAppointmentId ? 'FOLLOW_UP' : 'EXAMINATION';

  // Gộp các trường vừa sửa vào form để giữ dữ liệu của các ô còn lại.
  const update = (changes) => setForm((prev) => ({ ...prev, ...changes }));

  // Đổi đối tượng khám và xóa thông báo chuyển loại trước đó.
  const changeVisitType = (visitType) => {
    update({ visitType });
    setTypeNotice(null);
  };

  // Chuyển sang Dịch vụ khi thẻ không hợp lệ hoặc lễ tân chọn chuyển. Xóa kết quả xác minh BHYT.
  const switchToSelfPaid = (notice) => {
    update({ visitType: 'DV' });
    setInsurance(NO_INSURANCE_CHECK);
    setTypeNotice(notice);
  };

  // Nút Xác minh lấy mã từ form và gửi kèm ID bệnh nhân để backend đối chiếu.
  const verifyCard = async () => {
    const { cardNumber } = form;
    if (!isCardNumberFormatValid(cardNumber)) return;
    setInsurance({ cardNumber, status: 'VERIFYING', card: null });
    // Chỉ ghi phản hồi nếu state xác minh vẫn đang giữ mã đã gửi ở lần gọi này.
    const settle = (next) => setInsurance((prev) => (prev.cardNumber === cardNumber ? next : prev));

    const controller = new AbortController();
    // Dừng chờ sau 10 giây để giao diện cho phép xác minh lại.
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const card = await visitApi.verifyInsurance({ insuranceCode: cardNumber, patientId }, controller.signal);
      // Giữ thông tin thẻ để màn hình chỉ ra dữ liệu chưa khớp với bệnh nhân.
      if (card?.status === 'MISMATCH') {
        settle({ cardNumber, status: 'MISMATCH', card });
        return;
      }
      // Kết quả thẻ không hợp lệ chuyển lượt sang Dịch vụ. Thẻ hợp lệ được lưu cùng mã đã xác minh.
      if (card?.status !== 'VALID') {
        switchToSelfPaid(MSG17);
        return;
      }
      settle({ cardNumber, status: 'VALID', card });
    } catch (error) {
      if (error?.name === 'AbortError') {
        settle({ cardNumber, status: 'UNAVAILABLE', card: null });
        return;
      }
      // Nếu API trả lỗi, phân loại lỗi thẻ, lỗi không khớp hoặc lỗi hệ thống để hiện phản hồi tương ứng.
      const kind = insuranceErrorKind(error);
      if (kind === 'invalid') switchToSelfPaid(MSG17);
      else if (kind === 'mismatch') settle({ cardNumber, status: 'MISMATCH', card: null });
      else settle({ cardNumber, status: 'ERROR', card: null, errorMessage: loadErrorMessage(error) });
    } finally {
      window.clearTimeout(timeout);
    }
  };

  // Gắn ID và phiên bản lịch hẹn vào form. Chọn phòng gợi ý nếu còn trong danh sách phòng khả dụng.
  const attachAppointment = () => {
    const suggested = rooms.list.some((room) => room.id === appointment.suggestedRoomId);
    update({
      followUpAppointmentId: appointment.id,
      followUpAppointmentVersion: appointment.version,
      ...(suggested ? { roomId: appointment.suggestedRoomId } : {}),
    });
  };

  // Nút Tiếp tục hiện lỗi và đưa con trỏ đến ô cần sửa, hoặc mở xác nhận và tải phí dự kiến.
  const openConfirm = async () => {
    setTouched(true);
    if (Object.keys(errors).length > 0) {
      const firstErrorId = {
        priorityReason: 'visit-priority-reason',
        cardNumber: 'visit-card-number',
        reason: 'visit-reason',
      }[Object.keys(errors)[0]];
      requestAnimationFrame(() => {
        if (firstErrorId) document.getElementById(firstErrorId)?.focus();
        else if (errors.roomId) document.querySelector('input[name="visit-room"]')?.focus();
      });
      return;
    }

    setConfirm({ fee: null, feeLoading: true, submitting: false, error: null });
    let fee = null;
    try {
      fee = await visitApi.feePreview({
        patientId,
        roomId: form.roomId,
        doituongbnLoai: form.visitType,
        mabhyt: form.visitType === 'BHYT' ? form.cardNumber : undefined,
      });
    } catch {
      // Giữ hộp thoại xác nhận nếu chưa lấy được phí xem trước. Backend tính lại phí khi tạo lượt.
    }
    setConfirm((prev) => prev && { ...prev, fee, feeLoading: false });
  };

  // Nút xác nhận gọi formToVisitRequest để tạo request body rồi gửi POST /visits qua visitApi.create.
  const register = async () => {
    setConfirm((prev) => ({ ...prev, submitting: true, error: null }));
    try {
      // điều hướng nhận req tại VisitController createVisit
      const visit = await visitApi.create(formToVisitRequest(form, patientId, insurance));
      // Báo tạo lượt thành công và chuyển sang màn phiếu. Lượt phải trả trước sẽ được cấp số sau khi thu.
      toast.success(msg21(visit));
      setCreated({ visit, ticket: null, loading: true, error: null });
      setConfirm(null);
      // Tải phiếu bằng ID lượt vừa tạo. Nếu tải phiếu lỗi, màn phiếu cho phép tải lại.
      try {
        const ticket = await visitApi.getTicket(visit.id);
        setCreated((current) => current?.visit.id === visit.id
          ? { ...current, ticket, loading: false, error: null }
          : current);
      } catch (ticketError) {
        setCreated((current) => current?.visit.id === visit.id
          ? { ...current, loading: false, error: ticketErrorMessage(ticketError) }
          : current);
      }
    } catch (error) {
      const result = visitCreateError(error);
      if (result.kind === 'activeVisit') {
        // EF-01: Tải lại lượt đang mở để hiển thị thông báo trùng lượt.
        setConfirm(null);
        setQueueKey((key) => key + 1);
      } else if (result.kind === 'room') {
        // EF-03: Bỏ phòng đã chọn và tải danh sách phòng mới để lễ tân chọn lại.
        setConfirm(null);
        setRoomNotice(msg56(selectedRoom?.name));
        update({ roomId: '' });
        setRoomsKey((key) => key + 1);
      } else if (result.kind === 'appointment') {
        // BR-124: Bỏ gắn lịch hẹn đã đổi hoặc hết hạn rồi tải lại thông tin lịch.
        setConfirm(null);
        update({ followUpAppointmentId: null, followUpAppointmentVersion: null });
        setAppointmentKey((key) => key + 1);
      } else if (result.kind === 'insurance') {
        // Backend báo lỗi BHYT khi tạo lượt. Đóng hộp thoại và chuyển form sang Dịch vụ.
        setConfirm(null);
        switchToSelfPaid(result.message);
      } else {
        // EF-04: Giữ dữ liệu đã nhập và hiện lỗi trong hộp thoại xác nhận.
        setConfirm((prev) => ({ ...prev, submitting: false, error: result.message }));
      }
    }
  };

  // UC-41: Mở lại phiếu của lượt đang có để lễ tân in lại.
  const openActiveTicket = async () => {
    if (!activeVisit) return;
    const visit = { id: activeVisit.id, sovaovien: activeVisit.sovaovien, status: activeVisit.status };
    setCreated({ visit, ticket: null, loading: true, error: null, reprint: true });
    try {
      const ticket = await visitApi.getTicket(visit.id);
      setCreated((current) => current?.visit.id === visit.id ? { ...current, ticket, loading: false } : current);
    } catch (error) {
      setCreated((current) => current?.visit.id === visit.id
        ? { ...current, loading: false, error: ticketErrorMessage(error) }
        : current);
    }
  };

  // Thử tải lại dữ liệu phiếu theo ID lượt đang hiển thị.
  const reloadTicket = async () => {
    if (!created) return;
    setCreated((current) => ({ ...current, loading: true, error: null }));
    try {
      const ticket = await visitApi.getTicket(created.visit.id);
      setCreated((current) => ({ ...current, ticket, loading: false, error: null }));
    } catch (error) {
      setCreated((current) => ({ ...current, loading: false, error: ticketErrorMessage(error) }));
    }
  };

  // In hướng dẫn thanh toán từ màn hiện tại, hoặc lấy bản phiếu in do backend chuẩn bị.
  const printTicket = async () => {
    if (!created?.ticket) return;
    // Lượt chờ thanh toán in nội dung hướng dẫn đang hiển thị.
    if (needsPaymentGuide(created.ticket)) {
      window.print();
      return;
    }
    setCreated((current) => ({ ...current, loading: true, error: null }));
    try {
      const ticket = await visitApi.prepareTicketPrint(created.visit.id);
      setCreated((current) => ({ ...current, ticket, loading: false, error: null }));
      window.setTimeout(() => window.print(), 0);
    } catch (error) {
      setCreated((current) => ({ ...current, loading: false, error: ticketErrorMessage(error) }));
    }
  };

  return {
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
  };
}
