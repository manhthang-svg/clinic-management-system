package clinic.backend.service.impl;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import clinic.backend.dto.request.CreateVisitRequest;
import clinic.backend.dto.response.RoomQueueStatusResponse;
import clinic.backend.dto.response.DoctorQueueItemResponse;
import clinic.backend.dto.response.DoctorQueueResponse;
import clinic.backend.dto.response.PageResponse;
import clinic.backend.dto.response.VisitFeePreviewResponse;
import clinic.backend.dto.response.VisitResponse;
import clinic.backend.dto.response.VisitTicketResponse;
import clinic.backend.entity.ClinicFacility;
import clinic.backend.entity.FollowUpAppointment;
import clinic.backend.entity.DutySchedule;
import clinic.backend.entity.Department;
import clinic.backend.entity.MedicalService;
import clinic.backend.entity.Patient;
import clinic.backend.entity.Payment;
import clinic.backend.entity.PaymentItem;
import clinic.backend.entity.Room;
import clinic.backend.entity.StaffRoomAssignment;
import clinic.backend.entity.StaffAccount;
import clinic.backend.entity.Visit;
import clinic.backend.entity.VisitTransfer;
import clinic.backend.enums.AccountStatus;
import clinic.backend.enums.ActivationStatus;
import clinic.backend.enums.AuditLogAction;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.DoctorQueueTab;
import clinic.backend.enums.FollowUpAppointmentStatus;
import clinic.backend.enums.MedicalServiceType;
import clinic.backend.enums.PaymentType;
import clinic.backend.enums.PriorityReason;
import clinic.backend.enums.Role;
import clinic.backend.enums.RoomType;
import clinic.backend.enums.VisitDoituongbnLoai;
import clinic.backend.enums.VisitInsuranceVerifyStatus;
import clinic.backend.enums.VisitStatus;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.ClinicFacilityRepository;
import clinic.backend.repository.DepartmentRepository;
import clinic.backend.repository.FollowUpAppointmentRepository;
import clinic.backend.repository.DutyScheduleRepository;
import clinic.backend.repository.MedicalServiceRepository;
import clinic.backend.repository.PatientRepository;
import clinic.backend.repository.PaymentRepository;
import clinic.backend.repository.RoomQueueCounterRepository;
import clinic.backend.repository.RoomRepository;
import clinic.backend.repository.StaffAccountRepository;
import clinic.backend.repository.StaffRoomAssignmentRepository;
import clinic.backend.repository.VisitRepository;
import clinic.backend.repository.VisitTransferRepository;
import clinic.backend.security.user.StaffPrincipal;
import clinic.backend.service.AuditLogService;
import clinic.backend.service.DutyShiftConfigService;
import clinic.backend.service.InsuranceCoverageService;
import clinic.backend.service.InsuranceVerificationService;
import clinic.backend.service.VisitService;
import clinic.backend.utils.UuidV7Generator;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// UC-40 -> UC-46: luot kham va hang cho (BR-11, BR-13 -> BR-21, BR-55, BR-96)
@Service
@RequiredArgsConstructor
public class VisitServiceImpl implements VisitService {

    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String VISIT_AUDIT_ENTITY = "visits";
    private static final List<VisitStatus> DOCTOR_QUEUE_STATUSES = List.of(
            VisitStatus.WAITING,
            VisitStatus.IN_EXAMINATION,
            VisitStatus.WAITING_PARACLINICAL,
            VisitStatus.WAITING_CONCLUSION);

    private final MedicalServiceRepository medicalServiceRepository;
    private final PaymentRepository paymentRepository;
    private final PatientRepository patientRepository;
    private final RoomRepository roomRepository;
    private final DepartmentRepository departmentRepository;
    private final VisitRepository visitRepository;
    private final VisitTransferRepository visitTransferRepository;
    private final StaffRoomAssignmentRepository staffRoomAssignmentRepository;
    private final DutyScheduleRepository dutyScheduleRepository;
    private final StaffAccountRepository staffAccountRepository;
    private final ClinicFacilityRepository clinicFacilityRepository;
    private final FollowUpAppointmentRepository appointmentRepository;
    private final InsuranceVerificationService insuranceVerificationService;
    private final RoomQueueCounterRepository queueCounterRepository;
    private final AuditLogService auditLogService;
    private final UuidV7Generator ids;
    private final ExaminationRoomDuty examinationRoomDuty;
    private final DutyShiftConfigService dutyShiftConfigService;
    private final InsuranceCoverageService insuranceCoverageService;
    private final FollowUpValidity followUpValidity;
    private final Clock clock;

    // UC-40: Xác nhận đăng ký, tạo lượt khám và phiếu thu phí khám ban đầu.
    @Override
    @Transactional
    public VisitResponse createVisit(StaffPrincipal principal, CreateVisitRequest request) {
        // Chặn đăng ký trùng nếu bệnh nhân đã có lượt đang mở, rồi tải hồ sơ bệnh nhân.
        rejectExistingActiveVisit(request.patientId());
        Patient patient = patientRepository.findById(request.patientId())
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_NOT_FOUND));
        // Kiểm tra lại phòng đã chọn còn hoạt động và có bác sĩ trực trong ca đăng ký.
        Room room = requireAvailableExaminationRoom(request.roomId());
        // Nếu chọn ưu tiên, lý do phải thuộc danh mục hợp lệ cho lượt mới.
        PriorityReason priorityReason = parsePriorityReason(request.isPriority(), request.priorityReason());
        // Xác minh lại mã BHYT khi tạo lượt. Lượt dịch vụ dùng thông tin bảo hiểm không áp dụng.
        InsuranceData insurance = resolveInsurance(patient, request);
        // Nếu gắn lịch tái khám, khóa lịch và kiểm tra bệnh nhân, phiên bản, trạng thái và thời hạn sử dụng.
        FollowUpAppointment appointment = lockAppointment(request, patient);
        // Lấy dịch vụ khám đang cấu hình để tính phí chính thức và phần BHYT, bệnh nhân chi trả.
        MedicalService examinationService = requireExaminationService();
        FeeCalculation fee = calculateFee(examinationService, insurance);

        Instant now = clock.instant();
        LocalDate queueDate = LocalDate.ofInstant(now, CLINIC_ZONE);
        VisitStatus initialStatus = initialStatusFor(request.doituongbnLoai(), fee);
        // Lượt vào hàng chờ ngay lấy số theo phòng và ngày. Lượt phải thu trước lấy số sau thanh toán.
        Integer queueNumber = initialStatus == VisitStatus.WAITING
                ? queueCounterRepository.takeNext(room.getId(), queueDate)
                : null;
        // Sinh mã đăng ký riêng cho lượt khám, kể cả khi chưa có số thứ tự.
        String registrationCode = "DK%010d".formatted(visitRepository.nextRegistrationCode());

        // Tạo lượt khám từ thông tin form, người đăng ký, dữ liệu BHYT đã xác minh và trạng thái ban đầu.
        Visit visit = new Visit(
                ids.next(), now, registrationCode, patient.getId(), room.getId(), principal.accountId(), now,
                request.doituongbnLoai(), insurance.submittedCode(), insurance.socialInsuranceNumber(),
                insurance.validFrom(), insurance.validTo(), insurance.primaryCareFacilityCode(),
                insurance.primaryCareFacility(), null, insurance.coverageRate(),
                normalize(request.lydotiepnhan()), normalize(request.noigioithieuLoai()),
                request.lydovaovien().strip(), Boolean.TRUE.equals(request.isPriority()), priorityReason,
                queueDate, queueNumber,
                initialStatus,
                insurance.status());

        // BR-129: Chẩn đoán của nơi giới thiệu do bác sĩ nhập sau. Gắn ID lịch hẹn nếu đây là lượt tái khám.
        if (appointment != null) {
            visit.linkFollowUpAppointment(appointment.getId());
        }
        // Ghi lượt khám xuống DB và bắt lỗi ràng buộc nếu hai yêu cầu đồng thời cùng tạo lượt cho một bệnh nhân.
        Visit savedVisit;
        try {
            savedVisit = visitRepository.saveAndFlush(visit);
        } catch (DataIntegrityViolationException exception) {
            if (hasConstraint(exception, "uq_visits_active_patient")) {
                throw new AppException(ErrorCode.ACTIVE_VISIT_EXISTS);
            }
            throw exception;
        }
        // Tạo phiếu thu EXAMINATION_FEE và dòng phí khám gắn với lượt vừa lưu.
        paymentRepository.save(createExaminationPayment(savedVisit, examinationService, fee, now));

        if (appointment != null) {
            // Khi tạo lượt tái khám thành công nếu có, đánh dấu lịch đã đến và liên kết với lượt vừa tạo.
            appointment.markArrived(savedVisit.getId(), now);
            appointmentRepository.save(appointment);
        }

        // UC-40 không có bước ghi audit đăng ký. Trả dữ liệu lượt vừa tạo để frontend tải phiếu khám.
        return toResponse(savedVisit);
    }

    // UC-40 buoc 2: luot kham dang mo cua benh nhan (BR-17)
    @Override
    @Transactional(readOnly = true)
    public VisitResponse getActiveVisit(UUID patientId) {
        return visitRepository.findFirstByPatientIdAndStatusNotInOrderByThoigianvaovienDesc(
                        patientId, VisitRepository.FINISHED_STATUSES)
                .map(this::toResponse)
                .orElse(null);
    }

    // UC-40 buoc 10: xem truoc phi kham (BR-08, BR-15, BR-27)
    @Override
    @Transactional(readOnly = true)
    public VisitFeePreviewResponse previewFee(
            UUID patientId,
            VisitDoituongbnLoai visitType,
            String insuranceCardNumber) {
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_NOT_FOUND));
        MedicalService service = requireExaminationService();
        InsuranceData insurance = visitType == VisitDoituongbnLoai.DV
                ? InsuranceData.notApplicable()
                : resolveInsurance(patient, insuranceCardNumber);
        FeeCalculation fee = calculateFee(service, insurance);
        return new VisitFeePreviewResponse(
                service.getTenchidinh(), service.getClinicPrice(), service.getInsurancePrice(), fee.appliedPrice(),
                fee.insuranceAmount(), fee.patientAmount());
    }

    // UC-40 buoc 2, 12 (EF-01): da co luot dang mo thi bao loi (BR-17, MSG22)
    private void rejectExistingActiveVisit(UUID patientId) {
        if (visitRepository.existsByPatientIdAndStatusNotIn(patientId, VisitRepository.FINISHED_STATUSES)) {
            throw new AppException(ErrorCode.ACTIVE_VISIT_EXISTS);
        }
    }

    // UC-40 buoc 12 (EF-03): phong hoat dong co bac si trong ca (BR-07, BR-55, BR-96, MSG53)
    private Room requireAvailableExaminationRoom(UUID roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_NOT_AVAILABLE));
        // BR-96: an active examination room with a doctor on duty in the current registration shift.
        if (room.getStatus() != ActivationStatus.ACTIVE
                || room.getType() != RoomType.EXAMINATION
                || examinationRoomDuty.onDutyDoctor(roomId, clock.instant()).isEmpty()) {
            throw new AppException(ErrorCode.ROOM_NOT_AVAILABLE);
        }
        return room;
    }

    // UC-40 buoc 13: dich vu kham duy nhat (BR-137)
    private MedicalService requireExaminationService() {
        return medicalServiceRepository
                .findByTypeAndDepartmentIdIsNullAndServiceGroupIdIsNullAndStatus(
                        MedicalServiceType.EXAMINATION, ActivationStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.EXAMINATION_SERVICE_NOT_CONFIGURED));
    }

    // UC-40 buoc 4: ly do uu tien (BR-14, BR-94)
    private PriorityReason parsePriorityReason(Boolean priority, String value) {
        if (!Boolean.TRUE.equals(priority)) {
            return null;
        }
        PriorityReason reason;
        try {
            reason = PriorityReason.valueOf(value == null ? "" : value.strip());
        } catch (IllegalArgumentException exception) {
            reason = null;
        }
        // Legacy reasons are kept for old visits only; a new visit uses the current BR-14 groups.
        if (reason == null || reason.isLegacy()) {
            throw new AppException(
                    ErrorCode.REQUEST_VALIDATION_FAILED,
                    Map.of("priorityReason", "Vui lòng chọn lý do ưu tiên hợp lệ"));
        }
        return reason;
    }

    // UC-40 buoc 12, UC-74 buoc 9: thong tin BHYT cua luot (BR-11, BR-13)
    private InsuranceData resolveInsurance(Patient patient, CreateVisitRequest request) {
        if (request.doituongbnLoai() == VisitDoituongbnLoai.DV) {
            return InsuranceData.notApplicable();
        }
        return resolveInsurance(patient, request.mabhyt());
    }

    // UC-40 (AF-02, AF-03), UC-74 buoc 9: xac minh lai the khi dang ky (BR-13, BR-50)
    private InsuranceData resolveInsurance(Patient patient, String cardNumber) {
        String normalizedCard = normalize(cardNumber);
        if (normalizedCard == null) {
            throw new AppException(
                    ErrorCode.REQUEST_VALIDATION_FAILED,
                    Map.of("mabhyt", "Vui lòng nhập số thẻ BHYT"));
        }
        var result = insuranceVerificationService.verify(
                new clinic.backend.dto.request.InsuranceVerificationRequest(patient.getId(), normalizedCard));
        if ("INVALID".equals(result.status())) {
            throw new AppException(ErrorCode.INSURANCE_CARD_INVALID);
        }
        if ("MISMATCH".equals(result.status())) {
            throw new AppException(ErrorCode.INSURANCE_PATIENT_MISMATCH);
        }
        return new InsuranceData(
                result.submittedCode(), result.socialInsuranceNumber(), result.validFrom(), result.validTo(),
                result.primaryCareFacilityCode(), result.primaryCareFacility(), result.coverageRate(),
                VisitInsuranceVerifyStatus.VALID);
    }

    // UC-40 (AF-05): gan lich hen tai kham vao luot (BR-34, BR-121, BR-124)
    private FollowUpAppointment lockAppointment(CreateVisitRequest request, Patient patient) {
        if (request.followUpAppointmentId() == null) {
            return null;
        }
        FollowUpAppointment appointment = appointmentRepository.findByIdForUpdate(request.followUpAppointmentId())
                .orElseThrow(() -> new AppException(ErrorCode.FOLLOW_UP_APPOINTMENT_NOT_SCHEDULED));
        boolean staleVersion = request.followUpAppointmentVersion() == null
                || !request.followUpAppointmentVersion().equals(appointment.getVersion());
        if (staleVersion || appointment.getStatus() != FollowUpAppointmentStatus.SCHEDULED
                || !appointment.getPatientId().equals(patient.getId())) {
            throw new AppException(ErrorCode.FOLLOW_UP_APPOINTMENT_NOT_SCHEDULED);
        }
        // BR-124 (UC-40 AF-06, AF-09): only from the appointment date to the end of its validity period.
        LocalDate today = LocalDate.now(clock.withZone(CLINIC_ZONE));
        if (!followUpValidity.usableOn(appointment.getFollowUpDate(), today)) {
            throw new AppException(ErrorCode.FOLLOW_UP_APPOINTMENT_NOT_USABLE);
        }
        return appointment;
    }

    // UC-40 buoc 10, 13: tinh phi kham, phan BHYT va phan benh nhan (BR-08, BR-27)
    /**
     * BR-27: the fee is the clinic price. With a valid card and an insurance price, insurance pays the cost within
     * scope, min(insurance price, clinic price), at the applied rate; the examination is the visit's only service
     * so far, so it alone decides whether the visit is under the co-payment exemption threshold.
     */
    private FeeCalculation calculateFee(MedicalService service, InsuranceData insurance) {
        BigDecimal clinicPrice = service.getClinicPrice();
        boolean covered = insurance.status() == VisitInsuranceVerifyStatus.VALID
                && insurance.coverageRate() != null
                && service.getInsurancePrice() != null;
        if (!covered) {
            return new FeeCalculation(clinicPrice, BigDecimal.ZERO, clinicPrice, null);
        }
        BigDecimal scope = PaymentItem.insuranceScope(service);
        short appliedRate = insuranceCoverageService.appliedCoverageRate(scope, insurance.coverageRate());
        BigDecimal insuranceAmount = PaymentItem.insuranceAmount(scope, appliedRate);
        return new FeeCalculation(clinicPrice, insuranceAmount, clinicPrice.subtract(insuranceAmount), appliedRate);
    }

    // UC-40 buoc 13: tao khoan thu phi kham (BR-09, BR-15, BR-53)
    private Payment createExaminationPayment(
            Visit visit, MedicalService service, FeeCalculation fee, Instant now) {
        Payment payment = Payment.createExaminationFee(
                ids.next(), now, "HD%010d".formatted(visitRepository.nextPaymentCode()), visit.getId(),
                fee.appliedPrice(), fee.insuranceAmount(), fee.patientAmount());
        PaymentItem item = fee.appliedCoverageRate() != null
                ? PaymentItem.createInsuranceItem(ids.next(), now, payment, service, fee.appliedCoverageRate())
                : PaymentItem.createClinicItem(ids.next(), now, payment, service, BigDecimal.ONE);
        payment.addItem(item);
        return payment;
    }

    // UC-42, UC-43: hang cho cua 1 phong (BR-18, BR-19)
    @Override
    @Transactional(readOnly = true)
    public List<VisitResponse> getRoomQueue(UUID roomId, LocalDate date) {
        LocalDate queryDate = date != null ? date : LocalDate.now(clock.withZone(CLINIC_ZONE));
        UUID targetRoomId;
        if (currentCallerIsDoctor()) {
            targetRoomId = currentAssignedRoom();
            if (targetRoomId == null) {
                throw new AppException(ErrorCode.ROOM_ASSIGNMENT_REQUIRED);
            }
        } else {
            targetRoomId = roomId;
            if (roomId != null) {
                requireViewableQueueRoom(roomId);
            }
        }
        List<Visit> visits = targetRoomId == null
                ? visitRepository.findAllByQueueDate(queryDate)
                : visitRepository.findRoomQueue(targetRoomId, queryDate);
        return visits.stream().map(this::toResponse).toList();
    }

    // UC-42 (AF-03): le tan chi xem phong kham dang hoat dong
    /**
     * UC-42 AF-03: the Receptionist sees a room's waiting list only for a room listed on the overview, an active
     * examination room with a doctor on duty now (BR-96). An unknown room answers ROOM_NOT_FOUND (MSG39), any other
     * room ROOM_NOT_AVAILABLE (MSG53).
     */
    private void requireViewableQueueRoom(UUID roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_NOT_FOUND));
        if (room.getStatus() != ActivationStatus.ACTIVE
                || room.getType() != RoomType.EXAMINATION
                || examinationRoomDuty.onDutyDoctor(roomId, clock.instant()).isEmpty()) {
            // MSG53 names the room: "{room_name} đã ngừng hoạt động hoặc ...".
            throw new AppException(ErrorCode.ROOM_NOT_AVAILABLE, room.getRoomName() == null
                    ? Map.of()
                    : Map.of("roomName", room.getRoomName()));
        }
    }

    // UC-41 (EF-03): thu ngan chi in phieu kham sau khi thu phi (BR-16)
    /** I1-D48: the Cashier prints the queue-number ticket, so only for a visit that already has its number. */
    private static void rejectCashierBeforePayment(Visit visit) {
        if (currentCallerHasRole("ROLE_CASHIER") && visit.getQueueNumber() == null) {
            throw new AppException(ErrorCode.PAYMENT_NOT_PAID);
        }
    }

    // UC-41: vai tro nguoi dang thao tac (BR-02)
    private static boolean currentCallerHasRole(String role) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> role.equals(authority.getAuthority()));
    }

    // UC-42, UC-43: nguoi goi la bac si (BR-02)
    private static boolean currentCallerIsDoctor() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_DOCTOR".equals(authority.getAuthority()));
    }

    // UC-43, UC-45: Lấy hàng chờ của phòng bác sĩ, áp dụng bộ lọc của tab và trả dữ liệu phân trang.
    @Override
    @Transactional(readOnly = true)
    public DoctorQueueResponse getDoctorQueue(
            StaffPrincipal principal,
            DoctorQueueTab tab,
            String keyword,
            Boolean priority,
            VisitDoituongbnLoai visitType,
            VisitStatus interruptedStage,
            int page,
            int size) {
        // Bộ lọc giai đoạn lúc bỏ qua chỉ áp dụng cho tab Đã bỏ qua và phải là giai đoạn chờ hợp lệ.
        validateInterruptedStageFilter(tab, interruptedStage);
        // Dùng ngày và giờ của phòng khám để lấy hàng chờ hôm nay và kiểm tra ca trực.
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
        LocalTime localTime = LocalTime.ofInstant(now, CLINIC_ZONE);
        // Xác thực tài khoản bác sĩ và tìm phòng khám đang hoạt động mà bác sĩ được phân công.
        StaffAccount doctor = staffAccountRepository.findById(principal.accountId())
                .filter(account -> account.getRole() == Role.DOCTOR && account.canAuthenticate())
                .orElseThrow(() -> new AppException(ErrorCode.ACCESS_DENIED));
        Room room = staffRoomAssignmentRepository
                .findByStaffAccountIdAndRemovedAtIsNull(principal.accountId())
                .flatMap(assignment -> roomRepository.findById(assignment.getRoomId()))
                .filter(candidate -> candidate.getType() == RoomType.EXAMINATION)
                .filter(candidate -> candidate.getStatus() == ActivationStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_ASSIGNMENT_REQUIRED));

        // Lấy các lượt khám trong ngày của phòng theo những trạng thái thuộc hàng chờ bác sĩ.
        List<Visit> visits = visitRepository.findAllByRoomIdAndQueueDateAndStatusIn(
                room.getId(), today, DOCTOR_QUEUE_STATUSES);
        // Tải thông tin bệnh nhân theo lô để ghép tên, mã và các thông tin hiển thị vào từng dòng.
        Map<UUID, Patient> patientsById = patientRepository.findAllById(
                        visits.stream().map(Visit::getPatientId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(Patient::getId, patient -> patient));

        // Lấy dữ liệu chuyển phòng để hiển thị và thời điểm thu phí khám để sắp hàng chờ lượt dịch vụ.
        Map<UUID, VisitTransfer> latestTransfers = latestTransfers(visits, room.getId());
        Map<UUID, Instant> paymentTimes = examinationPaymentTimes(visits);
        Map<UUID, String> sourceRoomNames = sourceRoomNames(latestTransfers.values());

        // Chuyển mỗi lượt khám thành một dòng trả về, rồi sắp xếp toàn bộ hàng chờ theo nghiệp vụ.
        // Với lượt chờ khám, ưu tiên ca ưu tiên trước, sau đó xét thời điểm vào hàng và số thứ tự.
        List<DoctorQueueItemResponse> allItems = visits.stream()
                .map(visit -> toDoctorQueueItem(
                        visit,
                        principal.accountId(),
                        patientsById.get(visit.getPatientId()),
                        latestTransfers.get(visit.getId()),
                        sourceRoomNames))
                .sorted((left, right) -> compareDoctorQueueItems(left, right, paymentTimes))
                .toList();

        // Lọc theo tab, mức ưu tiên, đối tượng khám, giai đoạn bỏ qua và từ khóa trước khi phân trang.
        // Từ khóa được bỏ khoảng trắng hai đầu và chuyển về chữ thường để so khớp.
        String normalizedKeyword = keyword == null ? "" : keyword.strip().toLowerCase(Locale.ROOT);
        List<DoctorQueueItemResponse> filtered = allItems.stream()
                .filter(item -> matchesTab(item, tab))
                .filter(item -> priority == null || item.isPriority() == priority)
                .filter(item -> visitType == null || item.doituongbnLoai() == visitType)
                .filter(item -> interruptedStage == null || item.status() == interruptedStage)
                .filter(item -> matchesKeyword(item, normalizedKeyword))
                .toList();

        // API đếm trang từ 0. Cắt dữ liệu của trang hiện tại và tính tổng trang trên danh sách đã lọc.
        int fromIndex = (int) Math.min((long) page * size, filtered.size());
        int toIndex = Math.min(fromIndex + size, filtered.size());
        int totalPages = filtered.isEmpty() ? 0 : (int) Math.ceil((double) filtered.size() / size);
        PageResponse<DoctorQueueItemResponse> pageResponse = new PageResponse<>(
                filtered.subList(fromIndex, toIndex),
                new PageResponse.PageMetadata(page, size, filtered.size(), totalPages));

        // Trả thông tin phòng, bác sĩ, ca trực, thời điểm cập nhật và dữ liệu trang hiện tại.
        // Các bộ đếm và ID lượt chờ khám đứng đầu lấy từ allItems trước khi áp dụng bộ lọc giao diện.
        return new DoctorQueueResponse(
                room.getId(), room.getRoomCode(), room.getRoomName(),
                staffDisplayName(doctor.getAcademicTitle(), doctor.getFullName()),
                isOnDuty(principal.accountId(), room.getId(), today, localTime),
                now,
                countTab(allItems, DoctorQueueTab.WAITING),
                countTab(allItems, DoctorQueueTab.IN_EXAMINATION),
                countWaitingParaclinical(allItems),
                countTab(allItems, DoctorQueueTab.WAITING_CONCLUSION),
                countTab(allItems, DoctorQueueTab.SKIPPED),
                allItems.stream().filter(VisitServiceImpl::isWaiting)
                        .map(DoctorQueueItemResponse::id).findFirst().orElse(null),
                pageResponse);
    }

    // UC-43 buoc 5: so luong cua tung tab
    private static long countTab(List<DoctorQueueItemResponse> items, DoctorQueueTab tab) {
        return items.stream().filter(item -> matchesTab(item, tab)).count();
    }

    // UC-43: so luot cho CLS
    private static long countWaitingParaclinical(List<DoctorQueueItemResponse> items) {
        return items.stream()
                .filter(item -> !item.isSkipped() && item.status() == VisitStatus.WAITING_PARACLINICAL)
                .count();
    }

    // UC-43 buoc 5, UC-45, UC-54: luot thuoc tab nao (BR-18, BR-21)
    // Waiting for Paraclinical stays in the patient list so the Doctor can review the examination and orders.
    private static boolean matchesTab(DoctorQueueItemResponse item, DoctorQueueTab tab) {
        return switch (tab) {
            case PATIENT_LIST -> !item.isSkipped()
                    && (item.status() == VisitStatus.WAITING
                        || item.status() == VisitStatus.IN_EXAMINATION
                        || item.status() == VisitStatus.WAITING_PARACLINICAL);
            case WAITING -> !item.isSkipped() && item.status() == VisitStatus.WAITING;
            case IN_EXAMINATION -> !item.isSkipped() && item.status() == VisitStatus.IN_EXAMINATION;
            case WAITING_CONCLUSION -> !item.isSkipped() && item.status() == VisitStatus.WAITING_CONCLUSION;
            case SKIPPED -> item.isSkipped();
        };
    }

    // UC-43 buoc 8: tim theo ten, ma BN, the BHYT (BR-110)
    private static boolean matchesKeyword(DoctorQueueItemResponse item, String keyword) {
        if (keyword.isEmpty()) {
            return true;
        }
        return containsIgnoreCase(item.patientName(), keyword)
                || containsIgnoreCase(item.patientCode(), keyword)
                || containsIgnoreCase(item.mabhyt(), keyword);
    }

    // UC-45 buoc 4: bo loc giai doan bi gian doan (BR-21)
    private static void validateInterruptedStageFilter(
            DoctorQueueTab tab,
            VisitStatus interruptedStage) {
        if (interruptedStage == null) {
            return;
        }
        if (tab != DoctorQueueTab.SKIPPED || !isDoctorWaitingStage(interruptedStage)) {
            throw new AppException(ErrorCode.REQUEST_PARAMETER_INVALID);
        }
    }

    // UC-43 buoc 8: tim khong phan biet hoa thuong, dau (BR-110)
    private static boolean containsIgnoreCase(String value, String normalizedKeyword) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(normalizedKeyword);
    }

    // UC-43 buoc 6: lan chuyen phong gan nhat (BR-24)
    private Map<UUID, VisitTransfer> latestTransfers(List<Visit> visits, UUID roomId) {
        if (visits.isEmpty()) {
            return Map.of();
        }
        List<UUID> visitIds = visits.stream().map(Visit::getId).toList();
        Map<UUID, VisitTransfer> latest = new HashMap<>();
        visitTransferRepository.findAllByVisitIdInAndToRoomIdOrderByTransferredAtDesc(visitIds, roomId)
                .forEach(transfer -> latest.putIfAbsent(transfer.getVisitId(), transfer));
        return latest;
    }

    // UC-43 buoc 6: ten phong chuyen di (BR-24)
    private Map<UUID, String> sourceRoomNames(java.util.Collection<VisitTransfer> transfers) {
        Set<UUID> roomIds = transfers.stream()
                .map(VisitTransfer::getFromRoomId)
                .collect(Collectors.toCollection(HashSet::new));
        if (roomIds.isEmpty()) {
            return Map.of();
        }
        return roomRepository.findAllById(roomIds).stream()
                .collect(Collectors.toMap(Room::getId, Room::getRoomName));
    }

    // UC-43 buoc 6: 1 dong hang cho
    private DoctorQueueItemResponse toDoctorQueueItem(
            Visit visit,
            UUID doctorAccountId,
            Patient patient,
            VisitTransfer transfer,
            Map<UUID, String> sourceRoomNames) {
        return new DoctorQueueItemResponse(
                visit.getId(),
                patient == null ? "—" : patient.getHoten(),
                patient == null ? "—" : patient.getMabenhnhan(),
                patient == null ? null : patient.getNgaysinh(),
                patient == null ? null : patientGender(patient),
                visit.getQueueNumber(), visit.isPriority(),
                visit.getPriorityReason() == null ? null : visit.getPriorityReason().name(),
                visit.getDoituongbnLoai(), visit.getMabhyt(), visit.getLydovaovien(),
                visit.getThoigianvaovien(), visit.getStatus(), visit.isSkipped(), visit.getSkippedAt(),
                canAcceptSkippedVisit(visit),
                transfer == null ? null : sourceRoomNames.get(transfer.getFromRoomId()),
                transfer == null ? null : transfer.getTransferredAt(),
                buildDoctorQueueNote(visit, transfer, sourceRoomNames),
                doctorAccountId.equals(visit.getDoctorAccountId()));
    }

    // UC-43 buoc 6: ghi chu uu tien / chuyen phong (BR-14, BR-24)
    private static String buildDoctorQueueNote(
            Visit visit,
            VisitTransfer transfer,
            Map<UUID, String> sourceRoomNames) {
        List<String> notes = new ArrayList<>(2);
        if (visit.isPriority() && visit.getPriorityReason() != null) {
            notes.add("Ưu tiên: " + visit.getPriorityReason().label());
        }
        if (transfer != null) {
            String sourceRoomName = sourceRoomNames.get(transfer.getFromRoomId());
            if (sourceRoomName != null && !sourceRoomName.isBlank()) {
                notes.add("Chuyển từ phòng " + sourceRoomName);
            }
        }
        return notes.isEmpty() ? null : String.join("\n", notes);
    }

    // UC-43 buoc 7: thoi diem thu phi kham cua luot dich vu (BR-18)
    /** Examination fee payment times of the waiting service (DV) visits, keyed by visit id. */
    private Map<UUID, Instant> examinationPaymentTimes(List<Visit> visits) {
        List<UUID> serviceVisitIds = visits.stream()
                .filter(visit -> visit.getStatus() == VisitStatus.WAITING && !visit.isSkipped())
                .filter(visit -> visit.getDoituongbnLoai() == VisitDoituongbnLoai.DV)
                .map(Visit::getId)
                .toList();
        if (serviceVisitIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, Instant> times = new HashMap<>();
        paymentRepository.findAllByVisitIdInAndTypeAndPaidAtIsNotNull(serviceVisitIds, PaymentType.EXAMINATION_FEE)
                .forEach(payment -> times.put(payment.getVisitId(), payment.getPaidAt()));
        return times;
    }

    /**
     * UC-43, UC-45: So sánh hai lượt để sắp danh sách bác sĩ và xác định lượt chờ khám kế tiếp.
     * left và right là hai lượt đang được so. Kết quả âm xếp left trước, kết quả dương xếp right trước.
     * Mỗi tiêu chí trả 0 khi hai lượt bằng nhau theo tiêu chí đó, lúc này mới xét tiếp tiêu chí sau.
     * paymentTimes chứa thời điểm thu phí khám theo ID lượt dịch vụ, đã được tải trước khi sắp xếp.
     */
    private int compareDoctorQueueItems(DoctorQueueItemResponse left, DoctorQueueItemResponse right,
                                       Map<UUID, Instant> paymentTimes) {
        // 1. So nhóm trạng thái trước mọi tiêu chí khác. Ví dụ, Đang khám (0) đứng trước Chờ khám (1).
        int category = Integer.compare(queueCategory(left), queueCategory(right));
        if (category != 0) {
            return category;
        }

        // 2. Hai lượt đã cùng nhóm nên chỉ cần xem left để chọn nhánh. Cờ bỏ qua đã được tính khi chia nhóm.
        if (left.isSkipped()) {
            // Đã bỏ qua: so thời điểm bỏ qua từ sớm đến muộn. Giá trị null đứng sau thời điểm có dữ liệu.
            int skippedAt = Comparator.nullsLast(Comparator.<Instant>naturalOrder())
                    .compare(left.skippedAt(), right.skippedAt());
            if (skippedAt != 0) {
                return skippedAt;
            }
        } else if (isWaiting(left)) {
            // Chờ khám: so cờ ưu tiên trước. Java xếp false trước true khi so theo thứ tự tự nhiên.
            // Đảo đối số để lượt ưu tiên đứng trước. Ví dụ, left ưu tiên và right thường thì
            int priority = Boolean.compare(right.isPriority(), left.isPriority());
            if (priority != 0) {
                return priority;
            }
            // Chỉ khi cùng mức ưu tiên mới so giờ vào hàng. Ai vào hàng sớm hơn thì đứng trước.
            int queueTime = Comparator.nullsLast(Comparator.<Instant>naturalOrder())
                    .compare(queueTime(left, paymentTimes), queueTime(right, paymentTimes));
            if (queueTime != 0) {
                return queueTime;
            }
        } else if (left.status() == VisitStatus.WAITING_CONCLUSION) {
            // Chờ kết luận: ca ưu tiên đứng trước. Hai ca cùng mức ưu tiên được xếp theo số thứ tự.
            int priority = Boolean.compare(right.isPriority(), left.isPriority());
            if (priority != 0) {
                return priority;
            }
        }
        // 3. So số thứ tự khi các tiêu chí trên bằng nhau hoặc nhóm không cần so thêm.
        return Integer.compare(left.queueNumber(), right.queueNumber());
    }

    // Nhóm Đã bỏ qua lấy theo cờ isSkipped, kể cả khi lượt vẫn mang trạng thái chờ ban đầu.
    private static int queueCategory(DoctorQueueItemResponse item) {
        if (item.isSkipped()) {
            return 4;
        }
        // Nhóm có số nhỏ hơn được xếp trước trong danh sách gộp.
        return switch (item.status()) {
            case IN_EXAMINATION -> 0;
            case WAITING -> 1;
            case WAITING_PARACLINICAL -> 2;
            case WAITING_CONCLUSION -> 3;
            default -> 5;
        };
    }

    // UC-43 buoc 7: luot dang cho kham
    private static boolean isWaiting(DoctorQueueItemResponse item) {
        return !item.isSkipped() && item.status() == VisitStatus.WAITING;
    }

    // BR-18: Lượt dịch vụ vào hàng theo giờ thu phí khám, dùng giờ vào viện nếu không có mốc thu phí.
    // Lượt BHYT dùng giờ vào viện vì được xếp hàng ngay khi đăng ký.
    private static Instant queueTime(DoctorQueueItemResponse item, Map<UUID, Instant> paymentTimes) {
        if (item.doituongbnLoai() == VisitDoituongbnLoai.DV) {
            return paymentTimes.getOrDefault(item.id(), item.thoigianvaovien());
        }
        return item.thoigianvaovien();
    }

    // UC-43 buoc 2, UC-44 buoc 2: bac si dang trong ca (BR-55)
    private boolean isOnDuty(UUID doctorId, UUID roomId, LocalDate date, LocalTime time) {
        return dutyShiftConfigService.shiftAt(date, time)
                .flatMap(shift -> dutyScheduleRepository.findByWorkDateAndShiftAndStaffAccountId(date, shift, doctorId))
                .map(DutySchedule::getRoomId)
                .filter(roomId::equals)
                .isPresent();
    }

    // UC-43 buoc 2: phong bac si duoc phan cong (BR-05, BR-19)
    private UUID currentAssignedRoom() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) {
            return null;
        }
        try {
            return staffRoomAssignmentRepository
                    .findByStaffAccountIdAndRemovedAtIsNull(UUID.fromString(jwt.getSubject()))
                    .map(StaffRoomAssignment::getRoomId)
                    .orElse(null);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    // UC-44 buoc 2-4: goi benh nhan vao kham (BR-19, BR-20, BR-42, BR-119)
    @Override
    @Transactional
    public VisitResponse startExamination(StaffPrincipal principal, UUID visitId) {
        Visit visit = requireCallableVisit(principal, visitId);
        if (visit.isSkipped() || !isDoctorWaitingStage(visit.getStatus())) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }

        Instant now = clock.instant();
        requireClinicalQueueTurn(principal, visit, now, false);
        if (visit.getStatus() == VisitStatus.WAITING) {
            visit.startExamination(principal.accountId(), now);//Set visit status to 'IN_EXAMINATION'
        } else {
            visit.continueConclusion(principal.accountId(), now);
        }
        auditLogService.recordBusinessChange(
                principal.accountId(), AuditLogAction.UPDATE, VISIT_AUDIT_ENTITY, visit.getId(),
                visit.getSovaovien(), Map.of("action", "START", "status", visit.getStatus().name()), now);
        return toResponse(visitRepository.save(visit));
    }

    // UC-44 (AF-01): vang mat, chuyen danh sach bo qua (BR-20, BR-21, MSG54)
    @Override
    @Transactional
    public VisitResponse skipVisit(StaffPrincipal principal, UUID visitId) {
        Visit visit = requireCallableVisit(principal, visitId);
        if (visit.isSkipped() || !isDoctorWaitingStage(visit.getStatus())) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }

        Instant now = clock.instant();
        requireClinicalQueueTurn(principal, visit, now, false);
        visit.markSkipped(now);//Set  isSkipped = true
        auditLogService.recordBusinessChange(
                principal.accountId(), AuditLogAction.UPDATE, VISIT_AUDIT_ENTITY, visit.getId(),
                visit.getSovaovien(), Map.of("action", "SKIP", "status", visit.getStatus().name()), now);
        return toResponse(visitRepository.save(visit));
    }

    // UC-46 buoc 2-4: tiep nhan lai benh nhan da bo qua (BR-20, BR-21, BR-119)
    @Override
    @Transactional
    public VisitResponse acceptSkippedVisit(StaffPrincipal principal, UUID visitId) {
        Visit visit = requireCallableVisit(principal, visitId);
        if (!canAcceptSkippedVisit(visit)) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }

        VisitStatus interruptedStage = visit.getStatus();
        Instant now = clock.instant();
        requireClinicalQueueTurn(principal, visit, now, true);
        visit.acceptSkipped(principal.accountId(), now);//tiep nhan lai
        auditLogService.recordBusinessChange(
                principal.accountId(), AuditLogAction.UPDATE, VISIT_AUDIT_ENTITY, visit.getId(),
                visit.getSovaovien(), Map.of(
                        "action", "ACCEPT_SKIPPED",
                        "interruptedStage", interruptedStage.name(),
                        "status", visit.getStatus().name()), now);
        return toResponse(visitRepository.save(visit));
    }

    /**
     * kiểm tra xem bác sĩ có được khám ko
     * UC-44, UC-46: Kiểm tra lượt chờ khám trước khi bắt đầu, bỏ qua hoặc tiếp nhận lại.
     * returning là true khi tiếp nhận lại lượt đã bỏ qua. Bắt đầu và bỏ qua truyền false.
     */
    private void requireClinicalQueueTurn(StaffPrincipal principal, Visit visit, Instant now, boolean returning) {
        // Quy tắc đứng đầu hàng chỉ áp dụng cho WAITING. Lượt chờ kết luận đi tiếp theo kiểm tra của hàm gọi.
        if (visit.getStatus() != VisitStatus.WAITING) {
            return;
        }
        // Đọc lại các lượt đang chờ hoặc đang khám của chính phòng này trong ngày theo giờ phòng khám.
        LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
        List<Visit> queue = visitRepository.findAllByRoomIdAndQueueDateAndStatusIn(
                visit.getRoomId(), today, List.of(VisitStatus.WAITING, VisitStatus.IN_EXAMINATION));
        // Cả gọi theo thứ tự và tiếp nhận lại đều yêu cầu lượt thuộc hôm nay và phòng chưa có ca đang khám.
        if (!today.equals(visit.getQueueDate())
                || queue.stream().anyMatch(item -> item.getStatus() == VisitStatus.IN_EXAMINATION)) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }
        // Lượt đã bỏ qua quay lại được tiếp nhận sau hai kiểm tra trên, không cần đứng đầu hàng chờ thường.
        if (returning) {
            return;
        }
        // Chỉ xét lượt đang chờ và chưa bị bỏ qua khi tìm bệnh nhân kế tiếp.
        List<Visit> waiting = queue.stream()
                .filter(item -> item.getStatus() == VisitStatus.WAITING && !item.isSkipped())
                .toList();
        // Nạp giờ thu phí của lượt dịch vụ để dùng đúng quy tắc sắp xếp đang áp dụng trên danh sách bác sĩ.
        Map<UUID, Instant> paymentTimes = examinationPaymentTimes(waiting);
        // min() lấy lượt đứng đầu theo comparator: ưu tiên, thời điểm vào hàng, rồi số thứ tự khi bằng nhau.
        // So ID vừa tìm với ID bác sĩ chọn. Hàng rỗng hoặc chọn lượt khác đầu hàng thì báo xung đột.
        boolean isNext = waiting.stream()
                .map(item -> toDoctorQueueItem(item, principal.accountId(), null, null, Map.of()))
                .min((left, right) -> compareDoctorQueueItems(left, right, paymentTimes))
                .map(item -> item.id().equals(visit.getId())).orElse(false);
        if (!isNext) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }
    }

    // UC-44 buoc 3, UC-46 buoc 3 (EF-02): luot thuoc phong cua bac si (BR-19)
    private Visit requireVisitInRoom(UUID visitId, UUID roomId) {
        Visit visit = visitRepository.findById(visitId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (!roomId.equals(visit.getRoomId())) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
        return visit;
    }

    // UC-44, UC-45: dang cho kham hoac cho ket luan (BR-21)
    private static boolean isDoctorWaitingStage(VisitStatus status) {
        return status == VisitStatus.WAITING || status == VisitStatus.WAITING_CONCLUSION;
    }

    // UC-45 buoc 6, UC-46 buoc 3: luot bo qua con tiep nhan lai duoc (BR-21)
    private static boolean canAcceptSkippedVisit(Visit visit) {
        if (!visit.isSkipped() || !isDoctorWaitingStage(visit.getStatus())) {
            return false;
        }
        return visit.getStatus() != VisitStatus.WAITING_CONCLUSION
                || visit.getDoctorAccountId() != null;
    }

    // UC-44 buoc 2-3 (EF-01): dung phong, dung ca moi duoc goi (BR-19, BR-20, BR-55, MSG48)
    /**
     * BR-19, BR-20: Chỉ trong ca trực của bác sĩ, bác sĩ mới được gọi bệnh nhân mới. Ngoài ca trực, bác sĩ vẫn có thể gọi lại,
     * bỏ qua hoặc nhận lại bệnh nhân của ngày hôm nay đang chờ kết thúc lượt khám được chỉ định cho họ.
     */
    private Visit requireCallableVisit(StaffPrincipal principal, UUID visitId) {
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
        UUID roomId = requireDoctorRoom(principal);
        roomRepository.findByIdForQueueUpdate(roomId)
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_ASSIGNMENT_REQUIRED));
        Visit visit = requireVisitInRoom(visitId, roomId);
        boolean ownConclusion = visit.getStatus() == VisitStatus.WAITING_CONCLUSION
                && DoctorShiftCheck.isOwnVisitOfToday(visit, principal.accountId(), today);
        if (!ownConclusion && !isOnDuty(principal.accountId(), roomId, today, LocalTime.ofInstant(now, CLINIC_ZONE))) {
            throw new AppException(ErrorCode.DOCTOR_OFF_DUTY);
        }
        return visit;
    }

    // UC-43 (EF-01), UC-44 buoc 2: bac si phai co phong kham (BR-05, MSG99)
    private UUID requireDoctorRoom(StaffPrincipal principal) {
        StaffAccount doctor = staffAccountRepository.findById(principal.accountId())
                .filter(account -> account.getRole() == Role.DOCTOR && account.canAuthenticate())
                .orElseThrow(() -> new AppException(ErrorCode.ACCESS_DENIED));
        UUID roomId = staffRoomAssignmentRepository
                .findByStaffAccountIdAndRemovedAtIsNull(doctor.getId())
                .map(StaffRoomAssignment::getRoomId)
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_ASSIGNMENT_REQUIRED));
        roomRepository.findById(roomId)
                .filter(room -> room.getType() == RoomType.EXAMINATION)
                .filter(room -> room.getStatus() == ActivationStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_ASSIGNMENT_REQUIRED));
        return roomId;
    }

    // UC-42: so luot cho / dang kham / bo qua cua tung phong kham dang mo, nhom theo khoa
    @Override
    @Transactional(readOnly = true)
    public List<RoomQueueStatusResponse> getRoomQueueStatus(LocalDate date) {
        LocalDate queryDate = date != null ? date : LocalDate.now(clock.withZone(CLINIC_ZONE));
        Map<UUID, List<VisitRepository.RoomQueueCount>> countsByRoom = visitRepository.countRoomQueues(queryDate)
                .stream().collect(Collectors.groupingBy(VisitRepository.RoomQueueCount::getRoomId));
        // chi lay phong co bac si dang truc ca hien tai (BR-96)
        Map<UUID, StaffAccount> doctorsByRoom = examinationRoomDuty.onDutyDoctorsByRoom(clock.instant());
        List<Room> rooms = roomRepository.findByTypeAndStatusOrderByRoomCodeAsc(
                        RoomType.EXAMINATION, ActivationStatus.ACTIVE).stream()
                .filter(room -> doctorsByRoom.containsKey(room.getId()))
                .toList();
        Map<UUID, String> departmentNames = departmentRepository.findAllById(rooms.stream()
                        .map(Room::getDepartmentId)
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet()))
                .stream()
                .collect(Collectors.toMap(Department::getId, Department::getDepartmentName));
        // sap theo ten khoa A-Z, trong khoa giu thu tu ma phong
        return rooms.stream()
                .map(room -> toQueueStatus(
                        room,
                        departmentNames.get(room.getDepartmentId()),
                        List.of(ExaminationRoomDuty.displayName(doctorsByRoom.get(room.getId()))),
                        countsByRoom.getOrDefault(room.getId(), List.of())))
                .sorted(Comparator.comparing(
                        RoomQueueStatusResponse::departmentName,
                        Comparator.nullsLast(Comparator.<String>naturalOrder())))
                .toList();
    }

    // UC-41 buoc 1-3: xem truoc phieu kham / phieu huong dan thanh toan (BR-16)
    @Override
    @Transactional(readOnly = true)
    public VisitTicketResponse getTicket(UUID visitId) {
        Visit visit = visitRepository.findById(visitId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        rejectCashierBeforePayment(visit);
        return toTicketResponse(visit, false);
    }

    // UC-41 buoc 4-5: in phieu (BR-16)
    @Override
    @Transactional(readOnly = true)
    public VisitTicketResponse prepareTicketPrint(StaffPrincipal principal, UUID visitId) {
        Visit visit = visitRepository.findById(visitId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        rejectCashierBeforePayment(visit);
        // UC-41: printing is not logged and every print is the same ticket (no "IN LẠI"); the slip shows the print
        // time instead.
        return toTicketResponse(visit, false);
    }

    // UC-41 buoc 2-3: noi dung phieu kham (BR-14, BR-15, BR-16)
    private VisitTicketResponse toTicketResponse(Visit visit, boolean reprint) {
        Patient patient = patientRepository.findById(visit.getPatientId())
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_NOT_FOUND));
        Room room = roomRepository.findById(visit.getRoomId())
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_NOT_AVAILABLE));
        Payment payment = paymentRepository.findByVisitIdAndType(visit.getId(), PaymentType.EXAMINATION_FEE)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        List<String> doctorNames = ticketDoctorName(visit).map(List::of).orElse(List.of());
        ClinicFacility facility = clinicFacilityRepository.findCurrent()
                .orElseThrow(() -> new AppException(ErrorCode.CLINIC_FACILITY_NOT_CONFIGURED));
        return new VisitTicketResponse(
                visit.getId(), facility.getTenCskcb(), visit.getSovaovien(), patient.getMabenhnhan(),
                patient.getHoten(), patient.getNgaysinh().getYear(), patientGender(patient), visit.getQueueNumber(),
                room.getRoomName(), room.getLocation(), doctorNames, visit.getDoituongbnLoai(),
                visit.getInsuranceCoverageRate(), visit.isPriority(),
                visit.getPriorityReason() == null ? null : visit.getPriorityReason().name(),
                visit.getThoigianvaovien(), payment.getPatientTotalAmount(), visit.getStatus(), reprint,
                patient.getNgaysinh(), patient.getSodienthoai(), joinAddress(patient), patient.getNghenghiep(),
                patient.getDantoc(), visit.getMabhyt(), visit.getTungaybhyt(), visit.getDenngaybhyt(),
                visit.getLydovaovien(), registrarName(visit), facility.getDiachi());
    }

    // UC-41: le tan dang ky luot
    /** The Receptionist who registered the visit, named on the ticket. */
    private String registrarName(Visit visit) {
        return visit.getRegisteredByAccountId() == null ? null
                : staffAccountRepository.findById(visit.getRegisteredByAccountId())
                        .map(StaffAccount::getFullName)
                        .orElse(null);
    }

    // UC-41: dia chi benh nhan
    private static String joinAddress(Patient patient) {
        String address = Stream.of(patient.getDiachi(), patient.getXaphuong(), patient.getTinhthanh())
                .map(VisitServiceImpl::normalize)
                .filter(Objects::nonNull)
                .collect(Collectors.joining(", "));
        return address.isEmpty() ? null : address;
    }

    // UC-40 buoc 12: trang thai dau cua luot theo loai kham (BR-15)
    /**
     * BR-15: an insurance visit joins the waiting list at once and its fee stays pending until after the
     * conclusion; a self-paid visit waits for the cashier unless the patient pays nothing.
     * chuyển trạng thái thành waiting cho bhyt
     */
    private static VisitStatus initialStatusFor(VisitDoituongbnLoai visitType, FeeCalculation fee) {
        if (visitType == VisitDoituongbnLoai.BHYT || fee.patientAmount().signum() == 0) {
            return VisitStatus.WAITING;
        }
        return VisitStatus.WAITING_FEE_PAYMENT;
    }

    // UC-41: bac si ghi tren phieu kham (BR-16)
    /**
     * The one doctor named on the ticket: the doctor who took the visit once examination has started, otherwise
     * the doctor on duty in the visit's room for the shift the registration fell into (BR-55, BR-96) — not every
     * doctor assigned to the room.
     */
    private Optional<String> ticketDoctorName(Visit visit) {
        Optional<StaffAccount> doctor = visit.getDoctorAccountId() != null
                ? staffAccountRepository.findById(visit.getDoctorAccountId())
                : examinationRoomDuty.onDutyDoctor(visit.getRoomId(), visit.getThoigianvaovien());
        return doctor.map(ExaminationRoomDuty::displayName);
    }

    // UC-41, UC-43: ten nhan vien kem hoc ham
    private static String staffDisplayName(String academicTitle, String fullName) {
        return academicTitle == null || academicTitle.isBlank()
                ? fullName
                : academicTitle.strip() + " " + fullName;
    }

    // UC-41, UC-43: doi ma gioi tinh (BR-85)
    private static String patientGender(Patient patient) {
        return switch (patient.getGioitinh()) {
            case 1 -> "Nam";
            case 2 -> "Nữ";
            default -> "Khác";
        };
    }

    // UC-42: so luong cho / dang kham cua 1 phong
    private RoomQueueStatusResponse toQueueStatus(
            Room room,
            String departmentName,
            List<String> doctorNames,
            List<VisitRepository.RoomQueueCount> counts) {
        long waitingPayment = 0;
        long waiting = 0;
        long inExamination = 0;
        long waitingParaclinical = 0;
        long waitingConclusion = 0;
        long skipped = 0;
        for (VisitRepository.RoomQueueCount count : counts) {
            if (Boolean.TRUE.equals(count.getSkipped())) {
                skipped += count.getTotal();
                continue;
            }
            switch (count.getStatus()) {
                case WAITING_FEE_PAYMENT -> waitingPayment += count.getTotal();
                case WAITING -> waiting += count.getTotal();
                case IN_EXAMINATION -> inExamination += count.getTotal();
                case WAITING_PARACLINICAL -> waitingParaclinical += count.getTotal();
                case WAITING_CONCLUSION -> waitingConclusion += count.getTotal();
                default -> { }
            }
        }
        return new RoomQueueStatusResponse(
                room.getId(), room.getRoomCode(), room.getRoomName(), room.getLocation(),
                room.getDepartmentId(), departmentName, doctorNames, !doctorNames.isEmpty(),
                waitingPayment, waiting, inExamination, waitingParaclinical, waitingConclusion, skipped);
    }

    private VisitResponse toResponse(Visit visit) {
        Patient patient = patientRepository.findById(visit.getPatientId()).orElse(null);
        Room room = roomRepository.findById(visit.getRoomId()).orElse(null);
        String gender = patient == null ? null : patientGender(patient);
        return new VisitResponse(
                visit.getId(), visit.getSovaovien(), visit.getPatientId(),
                patient == null ? "—" : patient.getHoten(), patient == null ? "—" : patient.getMabenhnhan(),
                patient == null ? null : patient.getNgaysinh().toString(), gender,
                patient == null ? null : patient.getSodienthoai(), visit.getRoomId(),
                room == null ? null : room.getRoomName(), visit.getDoctorAccountId(),
                visit.getRegisteredByAccountId(), visit.getThoigianvaovien(), visit.getDenkhambenhluc(),
                visit.getDoituongbnLoai(), visit.getMabhyt(), visit.getTungaybhyt(), visit.getDenngaybhyt(),
                visit.getNoidangkykcbbd(), visit.getLydotiepnhan(), visit.getNoigioithieuLoai(),
                visit.getChandoancuanoigioithieu(),
                visit.getLydovaovien(), visit.isPriority(),
                visit.getPriorityReason() == null ? null : visit.getPriorityReason().name(), visit.getQueueDate(),
                visit.getQueueNumber(), visit.getStatus(), visit.isSkipped(), visit.getSkippedAt(),
                visit.getCompletedAt());
    }

    // UC-40: bo khoang trang, rong thanh null
    private static String normalize(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    // UC-40 buoc 12 (EF-01): trung luot do 2 nguoi dang ky cung luc (BR-17, BR-119)
    private static boolean hasConstraint(Throwable exception, String constraintName) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause.getMessage() != null && cause.getMessage().contains(constraintName)) {
                return true;
            }
        }
        return false;
    }

    // UC-40 buoc 13: ket qua tinh phi kham (BR-27)
    private record FeeCalculation(
            BigDecimal appliedPrice,
            BigDecimal insuranceAmount,
            BigDecimal patientAmount,
            Short appliedCoverageRate) {
    }

    // UC-40 buoc 12: thong tin BHYT luu theo luot (BR-50)
    private record InsuranceData(
            String submittedCode,
            String socialInsuranceNumber,
            LocalDate validFrom,
            LocalDate validTo,
            String primaryCareFacilityCode,
            String primaryCareFacility,
            Short coverageRate,
            VisitInsuranceVerifyStatus status) {

        // UC-40 (AF-01): luot dich vu khong co BHYT (BR-11)
        static InsuranceData notApplicable() {
            return new InsuranceData(null, null, null, null, null, null, null,
                    VisitInsuranceVerifyStatus.NOT_APPLICABLE);
        }
    }
}
