import { useParams, useNavigate } from 'react-router';
import { clinicToday, isAppointmentUsable, EMPTY_VISIT_FORM, NO_INSURANCE_CHECK, loadErrorMessage, isAppointmentExpired, validateVisitForm, isCardNumberFormatValid, MSG17, insuranceErrorKind, formToVisitRequest, msg21, ticketErrorMessage, visitCreateError, msg56 } from './useVisitForm';
import { useState, useCallback, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import { needsPaymentGuide } from './visitData';
import { ROUTES } from '../../routes/routes';

const { RECEPTIONIST } = ROUTES;

// UC-42 step 3: queue counts refresh at least every 10 seconds (UI-04).
const QUEUE_REFRESH_MS = 10000;

/**
 * UC-40 step 8: per room, the number of patients the doctor still has to examine, i.e. today's visits of the room
 * that have a queue number and have not ended. From the UC-42 queue-status summary: every unfinished status except
 * "Chờ thanh toán" (no queue number yet), skipped visits included (they keep their number).
 */
function countByRoom(statuses) {
  const counts = {};
  statuses.forEach((status) => {
    counts[status.roomId] = (status.waitingCount ?? 0) + (status.inExaminationCount ?? 0)
      + (status.waitingParaclinicalCount ?? 0) + (status.waitingConclusionCount ?? 0) + (status.skippedCount ?? 0);
  });
  return counts;
}

export function useVisitRegister({ patientApi, visitApi }) {
  const { id: patientId } = useParams();
  const navigate = useNavigate();
  const today = clinicToday();

  const [patientState, setPatientState] = useState({ id: null, patient: null, error: null });
  // null until the queue status is loaded; failed when no answer has come yet.
  const [roomStatuses, setRoomStatuses] = useState({ list: null, failed: false });
  const [activeVisitState, setActiveVisitState] = useState({ loaded: false, visit: null });
  const [queueKey, setQueueKey] = useState(0);
  const [rooms, setRooms] = useState({ loading: true, list: [], error: null });
  const [roomsKey, setRoomsKey] = useState(0);
  const [appointment, setAppointment] = useState(null);
  const [appointmentKey, setAppointmentKey] = useState(0);
  // AF-05 / AF-06: the suggested room is marked only while the appointment can be linked (BR-124).
  const appointmentDue = isAppointmentUsable(appointment, today);

  const [form, setForm] = useState(EMPTY_VISIT_FORM);
  const [insurance, setInsurance] = useState(NO_INSURANCE_CHECK);
  const [touched, setTouched] = useState(false);
  const [typeNotice, setTypeNotice] = useState(null);
  const [roomNotice, setRoomNotice] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [created, setCreated] = useState(null);

  const goToPatients = useCallback(() => navigate(RECEPTIONIST.PATIENTS), [navigate]);

  useEffect(() => {
    const controller = new AbortController();
    patientApi.detail(patientId, controller.signal)
      .then((patient) => setPatientState({ id: patientId, patient, error: null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setPatientState({ id: patientId, patient: null, error });
      });
    return () => controller.abort();
  }, [patientApi, patientId]);

  // UC-42 queue counts per room for the room picker. They do not hold the form back: the counts fill in when ready.
  useEffect(() => {
    const controller = new AbortController();
    visitApi.getQueueStatus(controller.signal)
      .then((list) => setRoomStatuses({ list: Array.isArray(list) ? list : [], failed: false }))
      .catch((error) => {
        // Keep the last counts on a failed refresh; without any, the picker says the counts are unavailable.
        if (error?.name !== 'AbortError') setRoomStatuses((prev) => ({ ...prev, failed: true }));
      });
    return () => controller.abort();
  }, [visitApi, queueKey]);

  useEffect(() => {
    const controller = new AbortController();
    visitApi.getActiveVisit(patientId, controller.signal)
      .then((visit) => setActiveVisitState({ loaded: true, visit: visit ?? null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setActiveVisitState({ loaded: true, visit: null });
      });
    return () => controller.abort();
  }, [visitApi, patientId, queueKey]);

  useEffect(() => {
    if (created) return undefined;
    const timer = setInterval(() => setQueueKey((key) => key + 1), QUEUE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [created]);

  useEffect(() => {
    const controller = new AbortController();
    visitApi.getActiveExaminationRooms(controller.signal)
      .then((list) => setRooms({ loading: false, list: Array.isArray(list) ? list : [], error: null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setRooms({ loading: false, list: [], error: loadErrorMessage(error) });
      });
    return () => controller.abort();
  }, [visitApi, roomsKey]);

  // TBD endpoint: a failed lookup is treated as "no appointment".
  useEffect(() => {
    const controller = new AbortController();
    visitApi.getFollowUpAppointment(patientId, controller.signal)
      // BR-124: an appointment past its validity period is not shown; the visit is registered as "Khám bệnh".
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

  const errors = validateVisitForm(form, insurance);
  const shownErrors = touched ? errors : {};
  const intakeType = form.followUpAppointmentId ? 'FOLLOW_UP' : 'EXAMINATION';

  const 
  
  update = (changes) => setForm((prev) => ({ ...prev, ...changes }));

  const changeVisitType = (visitType) => {
    update({ visitType });
    setTypeNotice(null);
  };

  // AF-02: an invalid card turns the visit into a self-paid one.
  const switchToSelfPaid = (notice) => {
    update({ visitType: 'DV' });
    setInsurance(NO_INSURANCE_CHECK);
    setTypeNotice(notice);
  };

  const verifyCard = async () => {
    const { cardNumber } = form;
    if (!isCardNumberFormatValid(cardNumber)) return;
    setInsurance({ cardNumber, status: 'VERIFYING', card: null });
    // Ignore an answer for a card number that has since been edited.
    const settle = (next) => setInsurance((prev) => (prev.cardNumber === cardNumber ? next : prev));

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const card = await visitApi.verifyInsurance({ insuranceCode: cardNumber, patientId }, controller.signal);
      if (card?.status === 'MISMATCH') {
        settle({ cardNumber, status: 'MISMATCH', card });
        return;
      }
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
      const kind = insuranceErrorKind(error);
      if (kind === 'invalid') switchToSelfPaid(MSG17);
      else if (kind === 'mismatch') settle({ cardNumber, status: 'MISMATCH', card: null });
      else settle({ cardNumber, status: 'ERROR', card: null, errorMessage: loadErrorMessage(error) });
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const attachAppointment = () => {
    const suggested = rooms.list.some((room) => room.id === appointment.suggestedRoomId);
    update({
      followUpAppointmentId: appointment.id,
      followUpAppointmentVersion: appointment.version,
      ...(suggested ? { roomId: appointment.suggestedRoomId } : {}),
    });
  };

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
      // The preview is advisory; visit creation recalculates the authoritative fee.
    }
    setConfirm((prev) => prev && { ...prev, fee, feeLoading: false });
  };

  const register = async () => {
    setConfirm((prev) => ({ ...prev, submitting: true, error: null }));
    try {
      const visit = await visitApi.create(formToVisitRequest(form, patientId, insurance));
      // MSG21; a visit that must pay first has no queue number yet (I1-D48).
      toast.success(msg21(visit));
      setCreated({ visit, ticket: null, loading: true, error: null });
      setConfirm(null);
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
        // EF-01: the screen reloads the active visit and shows MSG22.
        setConfirm(null);
        setQueueKey((key) => key + 1);
      } else if (result.kind === 'room') {
        // EF-03: back to the room choice with a fresh list.
        setConfirm(null);
        setRoomNotice(msg56(selectedRoom?.name));
        update({ roomId: '' });
        setRoomsKey((key) => key + 1);
      } else if (result.kind === 'appointment') {
        // BR-124: the appointment expired or changed meanwhile; register as a normal visit with a fresh card.
        setConfirm(null);
        update({ followUpAppointmentId: null, followUpAppointmentVersion: null });
        setAppointmentKey((key) => key + 1);
      } else if (result.kind === 'insurance') {
        setConfirm(null);
        switchToSelfPaid(result.message);
      } else {
        // EF-04: MSG80 on the confirmation, which stays open with the entered data.
        setConfirm((prev) => ({ ...prev, submitting: false, error: result.message }));
      }
    }
  };

  // UC-41 AF-02: the patient already has an open visit, e.g. the Receptionist left the ticket screen; show its
  // ticket again so it can be reprinted.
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

  const printTicket = async () => {
    if (!created?.ticket) return;
    // The payment guide is printed as shown; it needs no fresh ticket from the server.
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
