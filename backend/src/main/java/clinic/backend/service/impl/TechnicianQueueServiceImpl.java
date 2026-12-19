package clinic.backend.service.impl;

import java.text.Collator;
import java.text.Normalizer;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.Period;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import clinic.backend.dto.request.ReturnParaclinicalOrderToWaitingRequest;
import clinic.backend.dto.response.DutyShiftConfigResponse;
import clinic.backend.dto.response.PageResponse;
import clinic.backend.dto.response.TechnicianCompletedItemResponse;
import clinic.backend.dto.response.TechnicianCompletedResultResponse;
import clinic.backend.dto.response.TechnicianPendingItemResponse;
import clinic.backend.dto.response.TechnicianPendingResultResponse;
import clinic.backend.dto.response.TechnicianPendingStatsResponse;
import clinic.backend.dto.response.TechnicianQueueItemResponse;
import clinic.backend.dto.response.TechnicianQueueResponse;
import clinic.backend.dto.response.TechnicianQueueStatsResponse;
import clinic.backend.dto.response.TechnicianRoomResponse;
import clinic.backend.dto.response.TechnicianSiblingOrderResponse;
import clinic.backend.entity.ClinicalExamination;
import clinic.backend.entity.DutySchedule;
import clinic.backend.entity.ImagingResult;
import clinic.backend.entity.LabResult;
import clinic.backend.entity.MedicalHistory;
import clinic.backend.entity.MedicalRecord;
import clinic.backend.entity.MedicalService;
import clinic.backend.entity.ParaclinicalOrder;
import clinic.backend.entity.ParaclinicalOrderDetail;
import clinic.backend.entity.Patient;
import clinic.backend.entity.Room;
import clinic.backend.entity.StaffAccount;
import clinic.backend.entity.StaffRoomAssignment;
import clinic.backend.entity.Visit;
import clinic.backend.enums.AccountStatus;
import clinic.backend.enums.ActivationStatus;
import clinic.backend.enums.AuditLogAction;
import clinic.backend.enums.DutyShift;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.MedicalHistoryType;
import clinic.backend.enums.ParaclinicalOrderDetailStatus;
import clinic.backend.enums.Role;
import clinic.backend.enums.RoomType;
import clinic.backend.enums.VisitDoituongbnLoai;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.ClinicalExaminationRepository;
import clinic.backend.repository.DutyScheduleRepository;
import clinic.backend.repository.ImagingResultRepository;
import clinic.backend.repository.LabResultRepository;
import clinic.backend.repository.MedicalHistoryRepository;
import clinic.backend.repository.MedicalRecordRepository;
import clinic.backend.repository.MedicalServiceRepository;
import clinic.backend.repository.ParaclinicalOrderDetailRepository;
import clinic.backend.repository.PatientRepository;
import clinic.backend.repository.RoomQueueCounterRepository;
import clinic.backend.repository.RoomRepository;
import clinic.backend.repository.StaffAccountRepository;
import clinic.backend.repository.StaffRoomAssignmentRepository;
import clinic.backend.repository.VisitRepository;
import clinic.backend.service.AuditLogService;
import clinic.backend.service.DutyShiftConfigService;
import clinic.backend.service.TechnicianQueueService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// UC-63 -> UC-68: hang cho va ket qua CLS cua KTV (BR-14, BR-18 -> BR-21, BR-26, BR-29)
@Service
@RequiredArgsConstructor
public class TechnicianQueueServiceImpl implements TechnicianQueueService {

    // bo loc danh sach KTV (UC-66): trang thai chi nhan cac gia tri FE dung, tu khoa toi da 100 ky tu
    static final Set<String> QUEUE_STATUSES = Set.of("ALL", "WAITING", "SKIPPED", "IN_PROGRESS", "CANCELLED");
    static final Set<String> PENDING_RESULT_STATUSES = Set.of("ALL", "PENDING", "DRAFT");
    static final int MAX_SEARCH_LENGTH = 100;

    // UC-63 (AF-01), UC-64 (AF-01): kiem tra bo loc (BR-110)
    static void validateFilters(String search, String status, Set<String> allowedStatuses) {
        Map<String, String> errors = new java.util.LinkedHashMap<>();
        if (search != null && search.strip().length() > MAX_SEARCH_LENGTH) {
            errors.put("search", "TOO_LONG");
        }
        if (status != null && !status.isBlank() && !allowedStatuses.contains(status.strip().toUpperCase(Locale.ROOT))) {
            errors.put("status", "INVALID_FORMAT");
        }
        if (!errors.isEmpty()) {
            throw new AppException(ErrorCode.REQUEST_PARAMETER_INVALID, errors);
        }
    }


    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm").withZone(CLINIC_ZONE);
    private static final String AUDIT_ENTITY = "paraclinical_order_details";

    private final RoomRepository roomRepository;
    private final RoomQueueCounterRepository roomQueueCounterRepository;
    private final StaffAccountRepository staffAccountRepository;
    private final StaffRoomAssignmentRepository staffRoomAssignmentRepository;
    private final ParaclinicalOrderDetailRepository paraclinicalOrderDetailRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final VisitRepository visitRepository;
    private final PatientRepository patientRepository;
    private final ClinicalExaminationRepository clinicalExaminationRepository;
    private final MedicalHistoryRepository medicalHistoryRepository;
    private final MedicalServiceRepository medicalServiceRepository;
    private final DutyScheduleRepository dutyScheduleRepository;
    private final DutyShiftConfigService dutyShiftConfigService;
    private final ImagingResultRepository imagingResultRepository;
    private final LabResultRepository labResultRepository;
    private final AuditLogService auditLogService;
    private final Clock clock;

    // UC-63 buoc 1, UC-64 buoc 1: phong CLS cua KTV va quyen thao tac (BR-05, BR-19, BR-55)
    // Lấy danh sách phòng cận lâm sàng kèm thông tin KTV trực ca và quyền thao tác (canManage)
    /**
     * Lấy danh sách các phòng cận lâm sàng (XN, CĐHA, TDCN...) mà KTV phụ trách hoặc có quyền trực.
     * Logic phân quyền & hiển thị:
     * 1. Xác định ca làm việc hiện tại (Sáng / Chiều) qua DutyShiftConfigService.
     * 2. Lấy danh sách DutySchedule hôm nay: nếu phòng có lịch trực, hiển thị KTV đang trực ca này.
     * 3. Nếu phòng chưa xếp lịch trực: fallback hiển thị KTV được phân công phòng cố định (StaffRoomAssignment).
     * 4. Tính toán quyền quản lý (isManageable): KTV có đúng ca trực tại phòng đó trong ngày và giờ hiện tại.
     * 5. Chỉ trả về danh sách nếu người dùng hiện tại mang role TECHNICIAN (theo BR-120).
     */
    @Override
    @Transactional(readOnly = true)
    public List<TechnicianRoomResponse> getTechnicianRooms(UUID currentUserId) {
        List<Room> rooms = roomRepository.findByTypeAndStatusOrderByRoomCodeAsc(
                RoomType.PARACLINICAL, ActivationStatus.ACTIVE);

        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
        LocalTime localTime = LocalTime.ofInstant(now, CLINIC_ZONE);
        Optional<DutyShift> currentShift = dutyShiftConfigService != null
                ? dutyShiftConfigService.shiftAt(today, localTime)
                : Optional.empty();

        Map<UUID, String> roomTechMap = new HashMap<>();

        // Kiểm tra xem hệ thống có thiết lập lịch trực cho ngày hôm nay không (DutySchedule - BR-55)
        List<DutySchedule> todaySchedules = dutyScheduleRepository
                .findByWorkDateBetweenOrderByWorkDateAscShiftAsc(today, today);

        Set<UUID> roomsWithScheduleToday = todaySchedules.stream()
                .map(DutySchedule::getRoomId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());

        // 1. Với các phòng có lịch trực: lấy đúng KTV đang trực trong ca hiện tại
        if (currentShift.isPresent() && !todaySchedules.isEmpty()) {
            Set<UUID> onDutyStaffIds = todaySchedules.stream()
                    .filter(s -> s.getShift() == currentShift.get())
                    .map(DutySchedule::getStaffAccountId)
                    .collect(Collectors.toSet());
            Map<UUID, StaffAccount> onDutyStaffMap = staffAccountRepository.findAllById(onDutyStaffIds).stream()
                    .collect(Collectors.toMap(StaffAccount::getId, Function.identity()));

            for (DutySchedule schedule : todaySchedules) {
                if (schedule.getShift() == currentShift.get() && schedule.getRoomId() != null) {
                    StaffAccount staff = onDutyStaffMap.get(schedule.getStaffAccountId());
                    if (staff != null && staff.getStatus() == AccountStatus.ACTIVE) {
                        roomTechMap.put(schedule.getRoomId(), staffDisplayName(staff.getAcademicTitle(), staff.getFullName()));
                    }
                }
            }
        }

        // 2. Với các phòng chưa cấu hình lịch trực hôm nay: fallback phân công phòng cố định nếu trong ca làm việc
        boolean hasShiftOrNoConfig = currentShift.isPresent() || dutyShiftConfigService == null;
        List<StaffRoomAssignment> activeAssignments = null;
        boolean hasRoomsWithoutSchedule = rooms.stream().anyMatch(r -> !roomsWithScheduleToday.contains(r.getId()));
        if (hasRoomsWithoutSchedule && hasShiftOrNoConfig) {
            activeAssignments = staffRoomAssignmentRepository.findByRemovedAtIsNull();
            Set<UUID> assignedStaffIds = activeAssignments.stream()
                    .map(StaffRoomAssignment::getStaffAccountId)
                    .collect(Collectors.toSet());
            Map<UUID, StaffAccount> assignedStaffMap = staffAccountRepository.findAllById(assignedStaffIds).stream()
                    .collect(Collectors.toMap(StaffAccount::getId, Function.identity()));

            Map<UUID, List<String>> defaultTechNamesByRoom = new HashMap<>();
            for (StaffRoomAssignment assignment : activeAssignments) {
                if (!roomsWithScheduleToday.contains(assignment.getRoomId())) {
                    StaffAccount staff = assignedStaffMap.get(assignment.getStaffAccountId());
                    if (staff != null && staff.getRole() == Role.TECHNICIAN) {
                        defaultTechNamesByRoom
                                .computeIfAbsent(assignment.getRoomId(), ignored -> new ArrayList<>())
                                .add(staffDisplayName(staff.getAcademicTitle(), staff.getFullName()));
                    }
                }
            }
            Collator viCollator = Collator.getInstance(Locale.forLanguageTag("vi-VN"));
            defaultTechNamesByRoom.forEach((rId, names) -> {
                List<String> sortedNames = names.stream().distinct().sorted(viCollator).toList();
                if (!sortedNames.isEmpty()) {
                    roomTechMap.putIfAbsent(rId, "Chưa phân ca trực (Mặc định: " + String.join(", ", sortedNames) + ")");
                }
            });
        }

        StaffAccount currentStaff = null;
        if (currentUserId != null) {
            currentStaff = staffAccountRepository.findById(currentUserId).orElse(null);
            if (currentStaff == null || currentStaff.getRole() != Role.TECHNICIAN) {
                return List.of();
            }
        }

        final Set<UUID> manageableRoomIds = new HashSet<>();

        // Tối ưu hóa: tính toán trước quyền quản lý phòng trong bộ nhớ, loại bỏ N+1 truy vấn DB lặp lại
        if (currentStaff != null && currentStaff.getRole() == Role.TECHNICIAN) {
            // Phòng có lịch trực: KTV phải trực đúng ca hiện tại
            if (currentShift.isPresent()) {
                for (DutySchedule s : todaySchedules) {
                    if (s.getShift() == currentShift.get() && currentUserId.equals(s.getStaffAccountId()) && s.getRoomId() != null) {
                        manageableRoomIds.add(s.getRoomId());
                    }
                }
            }
            // Phòng chưa có lịch trực: xét phân công phòng cố định nếu trong ca làm việc
            if (hasShiftOrNoConfig) {
                UUID userAssignedRoomId = null;
                if (activeAssignments != null) {
                    for (StaffRoomAssignment a : activeAssignments) {
                        if (currentUserId.equals(a.getStaffAccountId())) {
                            userAssignedRoomId = a.getRoomId();
                            break;
                        }
                    }
                } else {
                    userAssignedRoomId = staffRoomAssignmentRepository.findByStaffAccountIdAndRemovedAtIsNull(currentUserId)
                            .map(StaffRoomAssignment::getRoomId)
                            .orElse(null);
                }
                if (userAssignedRoomId != null && !roomsWithScheduleToday.contains(userAssignedRoomId)) {
                    manageableRoomIds.add(userAssignedRoomId);
                }
            }
        }

        QueueAccess access = new QueueAccess(currentUserId, currentStaff);
        Set<UUID> workRoomIds = access.isTechnician() && !rooms.isEmpty()
                ? paraclinicalOrderDetailRepository.findQueueWorkForTechnician(
                                rooms.stream().map(Room::getId).toList(), manageableRoomIds, currentUserId, List.of(
                                        ParaclinicalOrderDetailStatus.PENDING_PAYMENT, ParaclinicalOrderDetailStatus.WAITING,
                                        ParaclinicalOrderDetailStatus.IN_PROGRESS, ParaclinicalOrderDetailStatus.PENDING_RESULT))
                        .stream()
                        .filter(access::hasOwnWork)
                        .map(ParaclinicalOrderDetail::getRoomId)
                        .collect(Collectors.toSet())
                : Set.of();

        List<Room> targetRooms = rooms;
        if (currentStaff != null && currentStaff.getRole() == Role.TECHNICIAN) {
            Set<UUID> ownRoomIds = new HashSet<>(manageableRoomIds);
            ownRoomIds.addAll(workRoomIds);
            todaySchedules.stream()
                    .filter(s -> currentUserId.equals(s.getStaffAccountId()) && s.getRoomId() != null)
                    .map(DutySchedule::getRoomId)
                    .forEach(ownRoomIds::add);
            dutyScheduleRepository
                    .findByStaffAccountIdAndWorkDateGreaterThanEqualOrderByWorkDateAscShiftAsc(currentUserId, today)
                    .stream().map(DutySchedule::getRoomId).filter(Objects::nonNull)
                    .forEach(ownRoomIds::add);
            staffRoomAssignmentRepository.findByStaffAccountIdAndRemovedAtIsNull(currentUserId)
                    .map(StaffRoomAssignment::getRoomId)
                    .ifPresent(ownRoomIds::add);

            targetRooms = rooms.stream().filter(r -> ownRoomIds.contains(r.getId())).toList();
        }

        return targetRooms.stream()
                .map(room -> {
                    boolean canManage = manageableRoomIds.contains(room.getId());
                    return new TechnicianRoomResponse(
                            room.getId(),
                            room.getRoomCode(),
                            room.getRoomName(),
                            room.getLocation(),
                            roomTechMap.getOrDefault(room.getId(), "Chưa có"),
                            canManage,
                            workRoomIds.contains(room.getId())
                    );
                })
                .toList();
    }

    // UC-63 buoc 2-6: hang cho CLS cua phong (BR-14, BR-18, BR-26)
    /**
     * Tải danh sách hàng đợi chỉ định CLS theo phòng máy (kèm chi tiết lâm sàng đầy đủ).
     * Phục vụ màn hình Danh sách chờ & Phân loại của KTV.
     */
    @Override
    @Transactional(readOnly = true)
    public TechnicianQueueResponse getQueue(UUID roomId, String search, String status, String doctorRoom, UUID currentUserId) {
        return getQueue(roomId, search, status, doctorRoom, currentUserId, true);
    }

    // UC-63 buoc 2-6: hang cho rut gon (BR-14, BR-18)
    /**
     * Tải tóm tắt danh sách hàng đợi (rút gọn chi tiết lâm sàng) để tối ưu hiệu năng cho dashboard tổng quan.
     */
    @Override
    @Transactional(readOnly = true)
    public TechnicianQueueResponse getQueueSummary(
            UUID roomId, String search, String status, String doctorRoom, UUID currentUserId) {
        return getQueue(roomId, search, status, doctorRoom, currentUserId, false);
    }

    // UC-63, UC-64: hang cho + cho nhap ket qua cho dashboard (BR-19)
    /**
     * Tải đồng thời cả 2 danh sách: Hàng đợi chờ tiếp nhận (WAITING) và Danh sách chờ nhập kết quả (PENDING_RESULT)
     * trong một lần gọi API duy nhất để phục vụ trang Dashboard của KTV, tránh gọi nhiều API rời rạc.
     */
    @Override
    @Transactional(readOnly = true)
    public DashboardLists getDashboardLists(UUID roomId, UUID currentUserId) {
        QueueAccess access = queueAccess(currentUserId);
        List<ParaclinicalOrderDetail> waiting = new ArrayList<>();
        List<ParaclinicalOrderDetail> pending = new ArrayList<>();
        var candidates = paraclinicalOrderDetailRepository.findByRoomIdAndStatusInOrderByQueueNumberAscNgaychidinhAsc(
                roomId, List.of(ParaclinicalOrderDetailStatus.WAITING, ParaclinicalOrderDetailStatus.PENDING_RESULT));
        for (var detail : candidates) {
            if (detail.getStatus() == ParaclinicalOrderDetailStatus.WAITING) {
                if (access.canShowWaitingOnDashboard(detail)) {
                    waiting.add(detail);
                }
            } else if (access.canShowPendingResultOnDashboard(detail)) {
                pending.add(detail);
            }
        }
        List<ParaclinicalOrderDetail> visible = new ArrayList<>(waiting);
        visible.addAll(pending);
        DisplayData data = loadDisplayData(visible);
        return new DashboardLists(
                queueResponse(waiting, data, access, roomId, null, "WAITING", null, true, false, false),
                pendingResponse(pending, data, access, roomId, null, null, null, true));
    }

    // UC-63, UC-64: du lieu hien thi nap truoc theo lo
    /**
     * DTO nội bộ chứa dữ liệu hiển thị nạp trước theo lô (batch loading)
     * giúp loại bỏ hoàn toàn vấn đề N+1 query khi hiển thị danh sách hàng đợi.
     */
    private record DisplayData(Map<UUID, MedicalService> services, Map<UUID, MedicalRecord> records,
                               Map<UUID, Visit> visits, Map<UUID, Patient> patients, Map<UUID, StaffAccount> doctors) {}

    // UC-63, UC-64: nap truoc dich vu, luot kham, benh nhan
    /**
     * Nạp trước toàn bộ Service, MedicalRecord, Visit, Patient, Bác sĩ chỉ định cho danh sách chi tiết y lệnh.
     * Gom tất cả các ID liên quan và chỉ thực hiện 5 câu truy vấn findAllById duy nhất.
     */
    private DisplayData loadDisplayData(List<ParaclinicalOrderDetail> details) {
        if (details.isEmpty()) {
            return new DisplayData(Map.of(), Map.of(), Map.of(), Map.of(), Map.of());
        }
        Set<UUID> serviceIds = details.stream().map(ParaclinicalOrderDetail::getServiceId).collect(Collectors.toSet());
        Set<UUID> recordIds = details.stream().map(d -> d.getOrder().getMedicalRecordId()).collect(Collectors.toSet());

        Map<UUID, MedicalService> serviceMap = medicalServiceRepository.findAllById(serviceIds).stream()
                .collect(Collectors.toMap(MedicalService::getId, Function.identity()));

        Map<UUID, MedicalRecord> recordMap = medicalRecordRepository.findAllById(recordIds).stream()
                .collect(Collectors.toMap(MedicalRecord::getId, Function.identity()));

        Set<UUID> visitIds = recordMap.values().stream().map(MedicalRecord::getVisitId).collect(Collectors.toSet());
        Map<UUID, Visit> visitMap = visitRepository.findAllById(visitIds).stream()
                .collect(Collectors.toMap(Visit::getId, Function.identity()));

        Set<UUID> patientIds = visitMap.values().stream().map(Visit::getPatientId).collect(Collectors.toSet());
        Map<UUID, Patient> patientMap = patientRepository.findAllById(patientIds).stream()
                .collect(Collectors.toMap(Patient::getId, Function.identity()));

        Set<UUID> doctorAccountIds = details.stream().map(d -> d.getOrder().getDoctorAccountId()).collect(Collectors.toSet());
        Map<UUID, StaffAccount> doctorMap = staffAccountRepository.findAllById(doctorAccountIds).stream()
                .collect(Collectors.toMap(StaffAccount::getId, Function.identity()));
        return new DisplayData(serviceMap, recordMap, visitMap, patientMap, doctorMap);
    }

    /**
     * UC-63, BR-18, BR-19: Tải hàng đợi theo phòng và quyền xem từng dòng chỉ định của người dùng.
     * Dùng chung cho hàng đợi đầy đủ và bản tóm tắt. includeClinicalDetails quyết định mức chi tiết trả về.
     */
    private TechnicianQueueResponse getQueue(UUID roomId, String search, String status, String doctorRoom,
                                              UUID currentUserId, boolean includeClinicalDetails) {
        // 1. Kiểm tra từ khóa và trạng thái lọc trước khi truy vấn danh sách.
        validateFilters(search, status, QUEUE_STATUSES);
        UUID targetRoomId = roomId;
        if (targetRoomId == null) {
            // Khi client chưa chọn phòng, lấy phòng đầu tiên trong danh sách phòng của người dùng.
            // Nếu danh sách phòng rỗng, trả số liệu 0 và không có dòng dịch vụ.
            List<TechnicianRoomResponse> userRooms = getTechnicianRooms(currentUserId);
            if (userRooms.isEmpty()) {
                return new TechnicianQueueResponse(
                        new TechnicianQueueStatsResponse(0, 0, 0, 0),
                        Collections.emptyList(),
                        false
                );
            }
            targetRoomId = userRooms.getFirst().id();
        }

        // 2. Xác định quyền xem từng dòng và quyền thao tác trên hàng đợi của phòng.
        QueueAccess access = queueAccess(currentUserId);
        boolean canManage = access.canManageRoom(targetRoomId);
        // Kiểm tra riêng công việc của kỹ thuật viên đang chờ thanh toán hoặc chờ nhập kết quả.
        // Cờ này bổ sung thông tin có công việc, không đưa các dòng vừa kiểm tra vào danh sách hàng đợi.
        boolean hasWorkOutsideQueue = access.isTechnician()
                && paraclinicalOrderDetailRepository.findQueueWorkForTechnician(
                        List.of(targetRoomId), canManage ? List.of(targetRoomId) : List.of(), currentUserId, List.of(
                                ParaclinicalOrderDetailStatus.PENDING_PAYMENT, ParaclinicalOrderDetailStatus.PENDING_RESULT))
                        .stream().anyMatch(access::hasOwnWork);
        // 3. Lấy dòng chỉ định theo phòng. Mốc đầu ngày giới hạn các trạng thái ngoài WAITING và IN_PROGRESS.
        // Sau truy vấn, chỉ giữ những dòng người dùng có quyền xem.
        Instant startOfDay = LocalDate.now(clock.withZone(CLINIC_ZONE)).atStartOfDay(CLINIC_ZONE).toInstant();
        var details = paraclinicalOrderDetailRepository.findQueueDetails(targetRoomId, startOfDay)
                .stream().filter(access::canView).toList();
        // 4. Ghép dữ liệu hiển thị rồi tính thống kê, lọc và sắp xếp trong queueResponse().
        // Số thứ tự được đọc từ dòng chỉ định. checkInOrder() cấp số khi kỹ thuật viên xác nhận có mặt.
        // doc queueResponse
        return queueResponse(details, loadDisplayData(details), access, targetRoomId, search, status, doctorRoom,
                false, includeClinicalDetails, hasWorkOutsideQueue);
    }

    // UC-63 buoc 2-6: so lieu va danh sach da sap xep (BR-14, BR-18, BR-21)
    /**
     * Chuyển đổi danh sách thực thể ParaclinicalOrderDetail thành TechnicianQueueResponse:
     * - Tính toán 4 chỉ số thống kê (Stats): Tổng BN, Đang chờ vào phòng, Ưu tiên, Đã bỏ qua
     *   (dựa trên toàn bộ danh sách phòng trước khi áp dụng bộ lọc tìm kiếm để số liệu luôn chính xác).
     * - Áp dụng bộ lọc tìm kiếm (tên bệnh nhân, mã hồ sơ, BHYT, CCCD...), lọc theo trạng thái và phòng bác sĩ gửi.
     * - Sắp xếp theo mức độ ưu tiên: Cấp cứu/Ưu tiên -> STT hàng đợi -> Thời gian chỉ định.
     */
    private TechnicianQueueResponse queueResponse(List<ParaclinicalOrderDetail> details, DisplayData data,
            QueueAccess access, UUID targetRoomId, String search, String status, String doctorRoom,
            boolean dashboard, boolean includeClinicalDetails, boolean hasWorkOutsideQueue) {
        boolean canManage = access.canManageRoom(targetRoomId);
        if (details.isEmpty()) {
            return new TechnicianQueueResponse(new TechnicianQueueStatsResponse(0, 0, 0, 0),
                    List.of(), canManage, hasWorkOutsideQueue);
        }
        LocalDate today = LocalDate.ofInstant(access.now, CLINIC_ZONE);
        Map<UUID, List<ParaclinicalOrderDetail>> siblingOrdersMap = Map.of();
        if (includeClinicalDetails) {
            Set<UUID> orderIds = details.stream().map(d -> d.getOrder().getId()).collect(Collectors.toSet());
            siblingOrdersMap = paraclinicalOrderDetailRepository.findByOrderIdIn(orderIds).stream()
                    .filter(access::canView)
                    .collect(Collectors.groupingBy(d -> d.getOrder().getId()));
        }

        Set<UUID> neededRoomIds = new HashSet<>();
        // gom dich vu cung dot chi dinh vao phong lien quan
        siblingOrdersMap.values().forEach(list -> {
            for (ParaclinicalOrderDetail sib : list) {
                if (sib.getRoomId() != null) {
                    neededRoomIds.add(sib.getRoomId());
                }
            }
        });

        // Tối ưu hóa: chỉ fetch những phòng liên quan thay vì findAll toàn bộ phòng trong viện
        Map<UUID, Room> allRoomsMap = neededRoomIds.isEmpty() ? Collections.emptyMap() :
                roomRepository.findAllById(neededRoomIds).stream()
                        .collect(Collectors.toMap(Room::getId, Function.identity()));

        // Tối ưu hóa: Batch fetch tất cả thông tin lâm sàng, tiền sử và y lệnh liên quan tránh lỗi N+1 truy vấn
        Map<UUID, ClinicalExamination> examMap = !includeClinicalDetails ? Map.of() :
                clinicalExaminationRepository.findByMedicalRecordIdIn(data.records().keySet()).stream()
                        .collect(Collectors.toMap(ClinicalExamination::getMedicalRecordId, Function.identity(), (a, b) -> a));

        Map<UUID, List<MedicalHistory>> historiesMap = !includeClinicalDetails || data.patients().keySet().isEmpty() ? Map.of() :
                medicalHistoryRepository.findByPatientIdInOrderByCreatedAtAsc(data.patients().keySet()).stream()
                        .collect(Collectors.groupingBy(MedicalHistory::getPatientId));

        List<TechnicianQueueItemResponse> allItems = new ArrayList<>();
        for (ParaclinicalOrderDetail detail : details) {
            allItems.add(mapToItemResponse(
                    detail,
                    data.services().get(detail.getServiceId()),
                    data.records().get(detail.getOrder().getMedicalRecordId()),
                    data.visits(),
                    data.patients(),
                    data.doctors().get(detail.getOrder().getDoctorAccountId()),
                    allRoomsMap,
                    examMap,
                    historiesMap,
                    siblingOrdersMap,
                    targetRoomId,
                    today,
                    access,
                    includeClinicalDetails
            ));
        }

        // Calculate stats on all room orders today
        TechnicianQueueStatsResponse statsResponse;
        if (dashboard) {
            Map<String, List<TechnicianQueueItemResponse>> grouped = new LinkedHashMap<>();
            for (TechnicianQueueItemResponse item : allItems) {
                String key = groupKeyOf(item.patientId(), item.orderCode(), item.orderId() != null ? item.orderId() : item.id());
                grouped.computeIfAbsent(key, ignored -> new ArrayList<>()).add(item);
            }
            long total = grouped.size();
            long waiting = 0;
            long priority = 0;
            long skipped = 0;
            for (List<TechnicianQueueItemResponse> group : grouped.values()) {
                boolean hasWaiting = group.stream().anyMatch(i -> "WAITING".equals(i.status()) && !i.isSkipped());
                boolean hasSkippedOnly = !hasWaiting && group.stream().anyMatch(TechnicianQueueItemResponse::isSkipped);
                if (hasWaiting) {
                    waiting++;
                    if (group.stream().anyMatch(i -> "PRIORITY".equals(i.priority()))) {
                        priority++;
                    }
                } else if (hasSkippedOnly) {
                    skipped++;
                }
            }
            statsResponse = new TechnicianQueueStatsResponse(total, waiting, priority, skipped);
        } else {
            long total = allItems.size();
            long waiting = allItems.stream().filter(i -> "WAITING".equals(i.status())).count();
            long priority = allItems.stream()
                    .filter(i -> "PRIORITY".equals(i.priority()) && !"CANCELLED".equals(i.status()))
                    .count();
            long skipped = allItems.stream().filter(TechnicianQueueItemResponse::isSkipped).count();
            statsResponse = new TechnicianQueueStatsResponse(total, waiting, priority, skipped);
        }

        // Apply filters
        List<TechnicianQueueItemResponse> filtered = allItems.stream()
                .filter(item -> {
                    if (search != null && !search.isBlank()) {
                        String q = search.trim().toLowerCase(Locale.ROOT);
                        boolean matchName = item.patientName() != null && item.patientName().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchId = item.patientId() != null && item.patientId().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchCode = item.orderCode() != null && item.orderCode().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchCccd = item.cccd() != null && item.cccd().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchIns = item.insuranceNumber() != null && item.insuranceNumber().toLowerCase(Locale.ROOT).contains(q);
                        if (!matchName && !matchId && !matchCode && !matchCccd && !matchIns) {
                            return false;
                        }
                    }

                    if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
                        if ("WAITING".equalsIgnoreCase(status) && (!"WAITING".equals(item.status()) || item.isSkipped())) {
                            return false;
                        }
                        if ("SKIPPED".equalsIgnoreCase(status) && !item.isSkipped() && !"SKIPPED".equals(item.status())) {
                            return false;
                        }
                        if ("IN_PROGRESS".equalsIgnoreCase(status) && !"IN_PROGRESS".equals(item.status())) {
                            return false;
                        }
                        if ("CANCELLED".equalsIgnoreCase(status) && !"CANCELLED".equals(item.status())) {
                            return false;
                        }
                    }

                    if (doctorRoom != null && !doctorRoom.isBlank() && !"ALL".equalsIgnoreCase(doctorRoom)) {
                        if (!Objects.equals(item.doctorRoom(), doctorRoom)) {
                            return false;
                        }
                    }

                    return true;
                }) // sắp xếp stt cls
                .sorted((a, b) -> {
                    // 1. Ưu tiên trước
                    if ("PRIORITY".equals(a.priority()) && !"PRIORITY".equals(b.priority())) return -1;
                    if (!"PRIORITY".equals(a.priority()) && "PRIORITY".equals(b.priority())) return 1;

                    // 2. Đã có mặt (Check-in / có STT) trước người chưa có mặt
                    boolean aIn = a.isCheckedIn() || (a.queueNumber() != null && a.queueNumber() > 0);
                    boolean bIn = b.isCheckedIn() || (b.queueNumber() != null && b.queueNumber() > 0);
                    if (aIn && !bIn) return -1;
                    if (!aIn && bIn) return 1;

                    // 3. Đã check-in: sắp xếp theo số thứ tự tăng dần (thấp lên trước, cao ở sau: #01, #02, #03...)
                    if (aIn && bIn) {
                        int qA = a.queueNumber() != null ? a.queueNumber() : Integer.MAX_VALUE;
                        int qB = b.queueNumber() != null ? b.queueNumber() : Integer.MAX_VALUE;
                        if (qA != qB) return Integer.compare(qA, qB);
                    }

                    // 4. Chưa check-in hoặc bằng nhau: sắp xếp theo thời gian chỉ định
                    String tA = a.orderTime() != null ? a.orderTime() : "";
                    String tB = b.orderTime() != null ? b.orderTime() : "";
                    int cmpTime = tA.compareTo(tB);
                    if (cmpTime != 0) return cmpTime;

                    return a.id().compareTo(b.id());
                })
                .toList();

        return new TechnicianQueueResponse(statsResponse, filtered, canManage,
                hasWorkOutsideQueue || details.stream().anyMatch(access::hasOwnWork));
    }

    // UC-64 buoc 2-3: dich vu cho nhap ket qua (BR-19, BR-29)
    /**
     * Tải danh sách các ca CLS đã thực hiện xong kỹ thuật, đang chờ KTV nhập kết quả hoặc kết luận (PENDING_RESULT)
     * Phục vụ màn hình "Nhập kết quả & Quản lý kết luận CLS" (tab Chờ nhập kết quả).
     */
    @Override
    @Transactional(readOnly = true)
    public TechnicianPendingResultResponse getPendingResults(
            UUID roomId, String search, String status, String doctorRoom, UUID currentUserId) {
        validateFilters(search, status, PENDING_RESULT_STATUSES);
        UUID targetRoomId = roomId;
        if (targetRoomId == null) {
            List<TechnicianRoomResponse> userRooms = getTechnicianRooms(currentUserId);
            if (userRooms.isEmpty()) {
                return new TechnicianPendingResultResponse(
                        new TechnicianPendingStatsResponse(0, 0, 0, 0),
                        Collections.emptyList(),
                        false
                );
            }
            targetRoomId = userRooms.getFirst().id();
        }

        QueueAccess access = queueAccess(currentUserId);
        var details = paraclinicalOrderDetailRepository.findPendingResultsByRoom(targetRoomId)
                .stream().filter(access::canView).toList();
        return pendingResponse(details, loadDisplayData(details), access, targetRoomId, search, status, doctorRoom, false);
    }

    // UC-64 buoc 2-3: so lieu va danh sach cho nhap ket qua (BR-14)
    /**
     * Chuyển đổi và tính toán số liệu thống kê cho danh sách chờ nhập kết quả:
     * - Thống kê 4 thẻ: Tổng chờ nhập, Chưa nhập, Đang lưu nháp, Quá hạn chờ (> 30 phút).
     * - Tra cứu trạng thái bản nháp kết quả từ imagingResultRepository và labResultRepository.
     * - Lọc theo từ khóa tìm kiếm và phòng bác sĩ gửi.
     */
    private TechnicianPendingResultResponse pendingResponse(List<ParaclinicalOrderDetail> details, DisplayData data,
            QueueAccess access, UUID roomId, String search, String status, String doctorRoom, boolean dashboard) {
        boolean canManage = access.canManageRoom(roomId);
        if (details.isEmpty()) {
            return new TechnicianPendingResultResponse(new TechnicianPendingStatsResponse(0, 0, 0, 0), List.of(), canManage);
        }
        Instant now = access.now;
        LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
        List<UUID> detailIds = details.stream().map(ParaclinicalOrderDetail::getId).toList();
        // Tra cứu bản nháp kết quả
        Set<UUID> draftDetailIds = new HashSet<>(imagingResultRepository.findDraftDetailIds(detailIds));
        draftDetailIds.addAll(labResultRepository.findDraftDetailIds(detailIds));

        List<TechnicianPendingItemResponse> allItems = new ArrayList<>();
        for (ParaclinicalOrderDetail detail : details) {
            ParaclinicalOrder order = detail.getOrder();
            MedicalRecord record = data.records().get(order.getMedicalRecordId());
            Visit visit = record != null ? data.visits().get(record.getVisitId()) : null;
            Patient patient = visit != null ? data.patients().get(visit.getPatientId()) : null;
            MedicalService service = data.services().get(detail.getServiceId());
            StaffAccount doctor = data.doctors().get(order.getDoctorAccountId());

            boolean isPriority = visit != null && visit.isPriority();
            String priority = isPriority ? "PRIORITY" : "NORMAL";
            String priorityLabel = isPriority ? "Ưu tiên" : "Thường";

            Integer birthYear = null;
            Integer age = 0;
            String gender = "Khác";
            if (patient != null) {
                if (patient.getNgaysinh() != null) {
                    birthYear = patient.getNgaysinh().getYear();
                    age = Period.between(patient.getNgaysinh(), today).getYears();
                }
                gender = switch (patient.getGioitinh()) {
                    case 1 -> "Nam";
                    case 2 -> "Nữ";
                    default -> "Khác";
                };
            }

            String insuranceType = "Viện phí";
            if ((visit != null && visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT) || order.getDoituongbn() == 1) {
                insuranceType = "BHYT";
            }

            String doctorName = doctor != null ? staffDisplayName(doctor.getAcademicTitle(), doctor.getFullName()) : "—";
            Instant completedAt = detail.getPerformedAt() != null ? detail.getPerformedAt() : detail.getNgaychidinh();
            String completedAtTime = completedAt != null ? TIME_FORMATTER.format(completedAt) : "";
            long completedMinutesAgo = completedAt != null ? java.time.Duration.between(completedAt, now).toMinutes() : 0L;

            boolean isDraft = draftDetailIds.contains(detail.getId());
            String itemStatus = isDraft ? "DRAFT" : "PENDING";

            allItems.add(new TechnicianPendingItemResponse(
                    detail.getId(),
                    detail.getQueueNumber(),
                    detail.getMachidinh(),
                    detail.getRoomId(),
                    priority,
                    priorityLabel,
                    patient != null ? patient.getMabenhnhan() : "—",
                    patient != null ? patient.getHoten() : "—",
                    birthYear,
                    age,
                    gender,
                    insuranceType,
                    visit != null ? visit.getMabhyt() : null,
                    patient != null ? patient.getCccdSo() : null,
                    patient != null ? patient.getSodienthoai() : null,
                    detail.getTenchidinh(),
                    service != null ? service.getCode() : null,
                    order.getChandoansobo() != null ? order.getChandoansobo() : "",
                    doctorName,
                    order.getNoichidinh(),
                    completedAtTime,
                    completedMinutesAgo,
                    itemStatus,
                    detail.awaitsResultFrom(access.staffId)
            ));
        }

        // Stats calculation
        TechnicianPendingStatsResponse statsResponse;
        if (dashboard) {
            Map<String, List<TechnicianPendingItemResponse>> grouped = new LinkedHashMap<>();
            for (TechnicianPendingItemResponse item : allItems) {
                String key = groupKeyOf(item.patientId(), item.orderCode(), item.id());
                grouped.computeIfAbsent(key, ignored -> new ArrayList<>()).add(item);
            }
            long total = grouped.size();
            long pending = 0;
            long draft = 0;
            long overdue = 0;
            for (List<TechnicianPendingItemResponse> group : grouped.values()) {
                boolean allDraft = group.stream().allMatch(i -> "DRAFT".equals(i.status()));
                if (allDraft) {
                    draft++;
                } else {
                    pending++;
                }
                if (group.stream().anyMatch(i -> i.completedMinutesAgo() >= 30)) {
                    overdue++;
                }
            }
            statsResponse = new TechnicianPendingStatsResponse(total, pending, draft, overdue);
        } else {
            long total = allItems.size();
            long pending = allItems.stream().filter(i -> "PENDING".equals(i.status())).count();
            long draft = allItems.stream().filter(i -> "DRAFT".equals(i.status())).count();
            long overdue = allItems.stream().filter(i -> i.completedMinutesAgo() >= 30).count();
            statsResponse = new TechnicianPendingStatsResponse(total, pending, draft, overdue);
        }

        // Apply filters
        List<TechnicianPendingItemResponse> filtered = allItems.stream()
                .filter(item -> {
                    if (search != null && !search.isBlank()) {
                        String q = search.trim().toLowerCase(Locale.ROOT);
                        boolean matchName = item.patientName() != null && item.patientName().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchId = item.patientId() != null && item.patientId().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchCode = item.orderCode() != null && item.orderCode().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchCccd = item.cccd() != null && item.cccd().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchIns = item.insuranceNumber() != null && item.insuranceNumber().toLowerCase(Locale.ROOT).contains(q);
                        boolean matchService = item.serviceName() != null && item.serviceName().toLowerCase(Locale.ROOT).contains(q);
                        if (!matchName && !matchId && !matchCode && !matchCccd && !matchIns && !matchService) {
                            return false;
                        }
                    }

                    if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
                        if (!status.equalsIgnoreCase(item.status())) {
                            return false;
                        }
                    }

                    if (doctorRoom != null && !doctorRoom.isBlank() && !"ALL".equalsIgnoreCase(doctorRoom)) {
                        if (!Objects.equals(item.doctorRoom(), doctorRoom)) {
                            return false;
                        }
                    }

                    return true;
                })
                .sorted((a, b) -> {
                    // Priority first
                    if ("PRIORITY".equals(a.priority()) && !"PRIORITY".equals(b.priority())) return -1;
                    if (!"PRIORITY".equals(a.priority()) && "PRIORITY".equals(b.priority())) return 1;

                    // Then by queueNumber
                    int qA = a.queueNumber() != null ? a.queueNumber() : Integer.MAX_VALUE;
                    int qB = b.queueNumber() != null ? b.queueNumber() : Integer.MAX_VALUE;
                    return Integer.compare(qA, qB);
                })
                .toList();

        return new TechnicianPendingResultResponse(statsResponse, filtered, canManage);
    }

    static final int MAX_COMPLETED_PAGE_SIZE = 100;

    // UC-67, UC-68: ket qua da gui cua phong (BR-29, BR-110)
    /**
     * Tải danh sách kết quả CLS đã hoàn thành (COMPLETED) của phòng máy (UC-67, UC-68).
     * Phục vụ tab "Đã hoàn thành" trên màn hình Nhập kết quả.
     * Hỗ trợ lọc theo khoảng ngày gửi kết quả (giờ VN), người thực hiện, phòng gửi và phân trang.
     */
    @Override
    @Transactional(readOnly = true)
    public TechnicianCompletedResultResponse getCompletedResults(
            UUID roomId, String search, LocalDate fromDate, LocalDate toDate, String doctorRoom, UUID performerId,
            int page, int size, UUID currentUserId) {
        LocalDate today = LocalDate.now(clock.withZone(CLINIC_ZONE));
        LocalDate from = fromDate != null ? fromDate : (toDate != null ? toDate : today);
        LocalDate to = toDate != null ? toDate : (fromDate != null ? fromDate : today);
        validateCompletedFilters(search, from, to, page, size);

        UUID targetRoomId = roomId;
        if (targetRoomId == null) {
            List<TechnicianRoomResponse> userRooms = getTechnicianRooms(currentUserId);
            targetRoomId = userRooms.isEmpty() ? null : userRooms.getFirst().id();
        }
        if (targetRoomId == null || !isRoomMember(targetRoomId, currentUserId)) {
            return new TechnicianCompletedResultResponse(
                    new PageResponse<>(List.of(), new PageResponse.PageMetadata(page, size, 0, 0)), List.of(), List.of());
        }

        Instant fromInstant = from.atStartOfDay(CLINIC_ZONE).toInstant();
        Instant toInstant = to.plusDays(1).atStartOfDay(CLINIC_ZONE).toInstant();
        List<ParaclinicalOrderDetail> details = paraclinicalOrderDetailRepository
                .findCompletedByRoomSubmittedBetween(targetRoomId, fromInstant, toInstant);

        List<UUID> detailIds = details.stream().map(ParaclinicalOrderDetail::getId).toList();
        Map<UUID, Instant> submittedAt = new HashMap<>();
        if (!detailIds.isEmpty()) {
            labResultRepository.findByOrderDetailIdIn(detailIds).stream()
                    .filter(result -> result.getSubmittedAt() != null)
                    .forEach(result -> submittedAt.put(result.getOrderDetailId(), result.getSubmittedAt()));
            imagingResultRepository.findByOrderDetailIdIn(detailIds).stream()
                    .filter(result -> result.getSubmittedAt() != null)
                    .forEach(result -> submittedAt.put(result.getOrderDetailId(), result.getSubmittedAt()));
        }

        Set<UUID> recordIds = details.stream().map(d -> d.getOrder().getMedicalRecordId()).collect(Collectors.toSet());
        Map<UUID, MedicalRecord> recordMap = medicalRecordRepository.findAllById(recordIds).stream()
                .collect(Collectors.toMap(MedicalRecord::getId, Function.identity()));
        Set<UUID> visitIds = recordMap.values().stream().map(MedicalRecord::getVisitId).collect(Collectors.toSet());
        Map<UUID, Visit> visitMap = visitRepository.findAllById(visitIds).stream()
                .collect(Collectors.toMap(Visit::getId, Function.identity()));
        Set<UUID> patientIds = visitMap.values().stream().map(Visit::getPatientId).collect(Collectors.toSet());
        Map<UUID, Patient> patientMap = patientRepository.findAllById(patientIds).stream()
                .collect(Collectors.toMap(Patient::getId, Function.identity()));

        // KTV de loc: KTV dang thuoc phong + KTV da gui KQ trong khoang ngay (ke ca KTV cu) + chinh minh
        Set<UUID> staffIds = new HashSet<>();
        staffRoomAssignmentRepository.findAllByRoomIdAndRemovedAtIsNull(targetRoomId)
                .forEach(assignment -> staffIds.add(assignment.getStaffAccountId()));
        Set<UUID> performerIds = details.stream().map(ParaclinicalOrderDetail::getPerformerAccountId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        staffIds.addAll(performerIds);
        Map<UUID, StaffAccount> staffMap = staffAccountRepository.findAllById(staffIds).stream()
                .collect(Collectors.toMap(StaffAccount::getId, Function.identity()));
        Optional<StaffAccount> currentStaff = currentUserId == null
                ? Optional.empty() : staffAccountRepository.findById(currentUserId);

        List<TechnicianCompletedItemResponse> allItems = new ArrayList<>();
        for (ParaclinicalOrderDetail detail : details) {
            ParaclinicalOrder order = detail.getOrder();
            MedicalRecord record = recordMap.get(order.getMedicalRecordId());
            Visit visit = record != null ? visitMap.get(record.getVisitId()) : null;
            Patient patient = visit != null ? patientMap.get(visit.getPatientId()) : null;
            StaffAccount performer = detail.getPerformerAccountId() == null
                    ? null : staffMap.get(detail.getPerformerAccountId());
            boolean insured = (visit != null && visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT)
                    || order.getDoituongbn() == 1;
            String gender = patient == null ? "Khác" : switch (patient.getGioitinh()) {
                case 1 -> "Nam";
                case 2 -> "Nữ";
                default -> "Khác";
            };
            allItems.add(new TechnicianCompletedItemResponse(
                    detail.getId(),
                    detail.getMachidinh(),
                    detail.getRoomId(),
                    patient != null ? patient.getMabenhnhan() : "—",
                    patient != null ? patient.getHoten() : "—",
                    patient != null && patient.getNgaysinh() != null ? patient.getNgaysinh().getYear() : null,
                    gender,
                    insured ? "BHYT" : "Dịch vụ",
                    visit != null ? visit.getMabhyt() : null,
                    patient != null ? patient.getCccdSo() : null,
                    detail.getTenchidinh(),
                    order.getNoichidinh(),
                    detail.getPerformerAccountId(),
                    performer != null ? staffDisplayName(performer.getAcademicTitle(), performer.getFullName()) : "—",
                    submittedAt.get(detail.getId()),
                    // UC-68 EF-02: chi KTV thuc hien moi in lai (khong xet ca truc)
                    currentUserId != null && currentUserId.equals(detail.getPerformerAccountId())
            ));
        }

        Collator collator = Collator.getInstance(Locale.forLanguageTag("vi"));
        List<String> doctorRooms = allItems.stream().map(TechnicianCompletedItemResponse::doctorRoom)
                .filter(Objects::nonNull).filter(room -> !room.isBlank()).distinct()
                .sorted(collator).toList();

        String query = search == null || search.isBlank() ? null : foldSearch(search.strip());
        boolean anyDoctorRoom = doctorRoom == null || doctorRoom.isBlank() || "ALL".equalsIgnoreCase(doctorRoom);
        List<TechnicianCompletedItemResponse> filtered = allItems.stream()
                .filter(item -> query == null || matchesCompletedSearch(item, query))
                .filter(item -> anyDoctorRoom || Objects.equals(item.doctorRoom(), doctorRoom))
                .filter(item -> performerId == null || performerId.equals(item.performerId()))
                .sorted(Comparator.comparing(TechnicianCompletedItemResponse::submittedAt,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(TechnicianCompletedItemResponse::id))
                .toList();

        int total = filtered.size();
        int fromIndex = (int) Math.min((long) page * size, total);
        int toIndex = Math.min(fromIndex + size, total);
        PageResponse<TechnicianCompletedItemResponse> results = new PageResponse<>(
                filtered.subList(fromIndex, toIndex),
                new PageResponse.PageMetadata(page, size, total, (total + size - 1) / size));

        // "<Ho ten> (Toi)" dung dau, sau do cac KTV khac theo ten
        List<TechnicianCompletedResultResponse.Performer> performers = new ArrayList<>();
        currentStaff.filter(staff -> staff.getRole() == Role.TECHNICIAN).ifPresent(staff -> performers.add(
                new TechnicianCompletedResultResponse.Performer(
                        staff.getId(), staffDisplayName(staff.getAcademicTitle(), staff.getFullName()), true)));
        staffMap.values().stream()
                .filter(staff -> !staff.getId().equals(currentUserId))
                .filter(staff -> staff.getRole() == Role.TECHNICIAN || performerIds.contains(staff.getId()))
                .map(staff -> new TechnicianCompletedResultResponse.Performer(
                        staff.getId(), staffDisplayName(staff.getAcademicTitle(), staff.getFullName()), false))
                .sorted(Comparator.comparing(TechnicianCompletedResultResponse.Performer::name, collator))
                .forEach(performers::add);

        return new TechnicianCompletedResultResponse(results, performers, doctorRooms);
    }

    // UC-67, UC-68: KTV thuoc phong nay (BR-19)
    /**
     * Kiểm tra xem nhân viên có thuộc phòng máy cận lâm sàng này hay không:
     * - Phải có Role TECHNICIAN.
     * - Đang có ca trực hôm nay (canManageRoom) hoặc được phân công theo dõi/phân công phòng cố định (canObserveRoom).
     */
    @Override
    @Transactional(readOnly = true)
    public boolean isRoomMember(UUID roomId, UUID staffId) {
        if (roomId == null || staffId == null) {
            return false;
        }
        QueueAccess access = queueAccess(staffId);
        return access.isTechnician() && (access.canManageRoom(roomId) || access.canObserveRoom(roomId));
    }

    // UC-67, UC-68: kiem tra bo loc (BR-110, BR-111)
    private static void validateCompletedFilters(String search, LocalDate from, LocalDate to, int page, int size) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (search != null && search.strip().length() > MAX_SEARCH_LENGTH) {
            errors.put("search", "TOO_LONG");
        }
        if (from.isAfter(to)) {
            errors.put("fromDate", "AFTER_TO_DATE");
        }
        if (page < 0) {
            errors.put("page", "INVALID_FORMAT");
        }
        if (size < 1 || size > MAX_COMPLETED_PAGE_SIZE) {
            errors.put("size", "INVALID_FORMAT");
        }
        if (!errors.isEmpty()) {
            throw new AppException(ErrorCode.REQUEST_PARAMETER_INVALID, errors);
        }
    }

    // UC-67, UC-68: tim trong ket qua da gui (BR-110)
    private static boolean matchesCompletedSearch(TechnicianCompletedItemResponse item, String query) {
        return java.util.stream.Stream.of(item.patientId(), item.orderCode(), item.patientName(), item.cccd(),
                        item.insuranceNumber(), item.serviceName())
                .filter(Objects::nonNull)
                .anyMatch(value -> foldSearch(value).contains(query));
    }

    // UC-63 -> UC-68: bo dau, chu thuong de tim (BR-110)
    // chu thuong + bo dau tieng Viet: "Nguyễn Đức" -> "nguyen duc"
    static String foldSearch(String text) {
        String lower = text.toLowerCase(Locale.ROOT).replace('đ', 'd');
        return Normalizer.normalize(lower, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
    }

    // UC-63, UC-64 buoc 4: chi tiet 1 chi dinh (BR-19, BR-120)
    /**
     * Lấy thông tin chi tiết đầy đủ của một y lệnh CLS (UC-64 / BR-64):
     * Kèm theo chẩn đoán sơ bộ của bác sĩ khám, tiền sử bệnh án, các dịch vụ cùng đợt chỉ định,
     * kết quả đã nhập (nếu có) và file đính kèm để KTV nắm rõ thông tin trước khi thực hiện.
     */
    @Override
    @Transactional(readOnly = true)
    public TechnicianQueueItemResponse getQueueDetail(UUID detailId, UUID currentUserId) {
        ParaclinicalOrderDetail detail = paraclinicalOrderDetailRepository.findById(detailId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        QueueAccess access = queueAccess(currentUserId);
        if (!access.canView(detail)) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
        return queueDetail(detail, access);
    }

    // UC-63 -> UC-66: du lieu chi tiet chi dinh
    private TechnicianQueueItemResponse queueDetail(ParaclinicalOrderDetail detail, QueueAccess access) {
        LocalDate today = LocalDate.now(clock.withZone(CLINIC_ZONE));
        MedicalService service = medicalServiceRepository.findById(detail.getServiceId()).orElse(null);
        MedicalRecord record = medicalRecordRepository.findById(detail.getOrder().getMedicalRecordId()).orElse(null);
        Map<UUID, Visit> visitMap = record != null
                ? visitRepository.findAllById(List.of(record.getVisitId())).stream().collect(Collectors.toMap(Visit::getId, Function.identity()))
                : Collections.emptyMap();
        Map<UUID, Patient> patientMap = new HashMap<>();
        if (!visitMap.isEmpty()) {
            Visit v = visitMap.values().iterator().next();
            patientRepository.findById(v.getPatientId()).ifPresent(p -> patientMap.put(p.getId(), p));
        }
        StaffAccount doctor = staffAccountRepository.findById(detail.getOrder().getDoctorAccountId()).orElse(null);

        Map<UUID, ClinicalExamination> examMap = record != null
                ? clinicalExaminationRepository.findByMedicalRecordId(record.getId())
                        .map(e -> Map.of(record.getId(), e))
                        .orElse(Collections.emptyMap())
                : Collections.emptyMap();

        Map<UUID, List<MedicalHistory>> historiesMap = new HashMap<>();
        for (Patient p : patientMap.values()) {
            historiesMap.put(p.getId(), medicalHistoryRepository.findByPatientIdOrderByCreatedAtAsc(p.getId()));
        }

        List<ParaclinicalOrderDetail> siblings = paraclinicalOrderDetailRepository.findByOrderId(detail.getOrder().getId())
                .stream().filter(access::canView).toList();
        Set<UUID> siblingRoomIds = siblings.stream().map(ParaclinicalOrderDetail::getRoomId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<UUID, Room> roomMap = siblingRoomIds.isEmpty() ? Map.of() : roomRepository.findAllById(siblingRoomIds)
                .stream().collect(Collectors.toMap(Room::getId, Function.identity()));
        Map<UUID, List<ParaclinicalOrderDetail>> siblingOrdersMap = Map.of(detail.getOrder().getId(), siblings);

        return mapToItemResponse(
                detail, service, record, visitMap, patientMap, doctor, roomMap,
                examMap, historiesMap, siblingOrdersMap,
                detail.getRoomId(), today, access, true
        );
    }

    // UC-65 buoc 1-3: xac nhan co mat, cap so thu tu (BR-18, BR-26)
    /**
     * Xác nhận bệnh nhân có mặt tại phòng thực hiện CLS (Check-in) (UC-65 / BR-65-01):
     * - Kiểm tra y lệnh đã thanh toán (không ở trạng thái PENDING_PAYMENT) và đang ở trạng thái WAITING.
     * - Cấp phát số thứ tự (STT) tự động tăng dần trong ngày của phòng đó qua RoomQueueCounter.
     * - Tự động check-in đồng loạt cho tất cả các dịch vụ khác cùng phiếu chỉ định được thực hiện tại cùng phòng này.
     * - Ghi nhận thời điểm và tài khoản KTV thực hiện check-in vào audit log.
     */
    @Override
    @Transactional
    public TechnicianQueueItemResponse checkInOrder(UUID detailId, UUID technicianAccountId) {
        Instant now = clock.instant();
        ParaclinicalOrderDetail detail = paraclinicalOrderDetailRepository.findById(detailId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        QueueAccess access = queueAccess(technicianAccountId);
        access.verify(detail);

        if (detail.isCheckedIn()) {
            throw new AppException(ErrorCode.ORDER_ALREADY_CHECKED_IN);
        }

        if (detail.getStatus() == ParaclinicalOrderDetailStatus.PENDING_PAYMENT) {
            throw new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_PAID);
        }

        requireWaiting(detail);

        LocalDate today = LocalDate.now(clock.withZone(CLINIC_ZONE));
        Instant startOfDay = today.atStartOfDay(CLINIC_ZONE).toInstant();
        Instant endOfDay = today.plusDays(1).atStartOfDay(CLINIC_ZONE).toInstant();

        int nextQueueNumber = roomQueueCounterRepository.takeNextParaclinical(
                detail.getRoomId(), today, startOfDay, endOfDay);

        detail.checkIn(nextQueueNumber, technicianAccountId, now);
        paraclinicalOrderDetailRepository.save(detail);

        // Check in all sibling details of the same order in the same room that are WAITING
        List<ParaclinicalOrderDetail> checkInSiblings = paraclinicalOrderDetailRepository
                .findByOrderId(detail.getOrder().getId());
        for (ParaclinicalOrderDetail sib : checkInSiblings) {
            if (!sib.getId().equals(detail.getId())
                    && Objects.equals(sib.getRoomId(), detail.getRoomId())
                    && sib.getStatus() == ParaclinicalOrderDetailStatus.WAITING
                    && access.canManage(sib)
                    && !sib.isCheckedIn()) {
                sib.checkIn(nextQueueNumber, technicianAccountId, now);
                paraclinicalOrderDetailRepository.save(sib);

                Map<String, Object> sibAudit = new LinkedHashMap<>();
                sibAudit.put("action", "CHECK_IN");
                sibAudit.put("queueNumber", nextQueueNumber);
                sibAudit.put("checkedInAt", now.toString());
                auditLogService.recordBusinessChange(
                        technicianAccountId, AuditLogAction.UPDATE, AUDIT_ENTITY, sib.getId(),
                        sib.getMachidinh(), sibAudit, now);
            }
        }

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("action", "CHECK_IN");
        audit.put("queueNumber", nextQueueNumber);
        audit.put("checkedInAt", now.toString());
        auditLogService.recordBusinessChange(
                technicianAccountId, AuditLogAction.UPDATE, AUDIT_ENTITY, detail.getId(),
                detail.getMachidinh(), audit, now);

        return queueDetail(detail, access);
    }

    /**
     * Tiếp nhận các dịch vụ đã check-in cùng phiếu, cùng phòng và chuyển ngay sang chờ nhập kết quả.
     */
    @Override
    @Transactional
    public TechnicianQueueItemResponse acceptOrder(UUID detailId, UUID technicianAccountId) {
        Instant now = clock.instant();
        List<ParaclinicalOrderDetail> orderDetails = paraclinicalOrderDetailRepository.findOrderDetailsForUpdate(detailId);
        ParaclinicalOrderDetail detail = orderDetails.stream().filter(item -> detailId.equals(item.getId())).findFirst()
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        QueueAccess access = queueAccess(technicianAccountId);
        if (detail.getStatus() == ParaclinicalOrderDetailStatus.PENDING_RESULT
                && technicianAccountId.equals(detail.getPerformerAccountId())) {
            return queueDetail(detail, access);
        }
        access.verify(detail);
        requireWaiting(detail);

        if (!detail.isCheckedIn()) {
            throw new AppException(ErrorCode.ORDER_NOT_CHECKED_IN);
        }

        acceptForResult(detail, technicianAccountId, now);
        for (ParaclinicalOrderDetail sib : orderDetails) {
            if (!sib.getId().equals(detail.getId())
                    && Objects.equals(sib.getRoomId(), detail.getRoomId())
                    && sib.getStatus() == ParaclinicalOrderDetailStatus.WAITING
                    && access.canManage(sib)
                    && sib.isCheckedIn()) {
                acceptForResult(sib, technicianAccountId, now);
            }
        }

        return queueDetail(detail, access);
    }

    private void acceptForResult(ParaclinicalOrderDetail detail, UUID technicianAccountId, Instant now) {
        detail.accept(technicianAccountId, now);
        recordQueueStatusChange(detail, technicianAccountId, "ACCEPT", now);
        completePerformance(detail, technicianAccountId, now);
    }

    private void recordQueueStatusChange(
            ParaclinicalOrderDetail detail, UUID technicianAccountId, String action, Instant now) {
        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("action", action);
        audit.put("status", detail.getStatus().name());
        auditLogService.recordBusinessChange(
                technicianAccountId, AuditLogAction.UPDATE, AUDIT_ENTITY, detail.getId(),
                detail.getMachidinh(), audit, now);
    }

    // UC-65 (AF-01): vang mat, chuyen danh sach bo qua (BR-20, BR-21)
    /**
     * Đánh dấu tạm bỏ qua bệnh nhân khi gọi tên nhưng vắng mặt (UC-65 / BR-65-03):
     * - Chuyển cờ isSkipped = true để tách bệnh nhân sang tab "Đã bỏ qua", không làm nghẽn hàng đợi chính.
     * - Tự động áp dụng bỏ qua cho các dịch vụ cùng đợt của bệnh nhân tại phòng này.
     */
    @Override
    @Transactional
    public TechnicianQueueItemResponse skipOrder(UUID detailId, UUID technicianAccountId) {
        Instant now = clock.instant();
        ParaclinicalOrderDetail detail = paraclinicalOrderDetailRepository.findById(detailId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        QueueAccess access = queueAccess(technicianAccountId);
        access.verify(detail);
        requireWaiting(detail);

        detail.skip(now);
        paraclinicalOrderDetailRepository.save(detail);

        List<ParaclinicalOrderDetail> skipSiblings = paraclinicalOrderDetailRepository
                .findByOrderId(detail.getOrder().getId());
        for (ParaclinicalOrderDetail sib : skipSiblings) {
            if (!sib.getId().equals(detail.getId())
                    && Objects.equals(sib.getRoomId(), detail.getRoomId())
                    && sib.getStatus() == ParaclinicalOrderDetailStatus.WAITING
                    && access.canManage(sib)) {
                sib.skip(now);
                paraclinicalOrderDetailRepository.save(sib);
            }
        }

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("action", "SKIP");
        audit.put("isSkipped", true);
        auditLogService.recordBusinessChange(
                technicianAccountId, AuditLogAction.UPDATE, AUDIT_ENTITY, detail.getId(),
                detail.getMachidinh(), audit, now);

        return queueDetail(detail, access);
    }

    // UC-46, UC-65: tiep nhan lai benh nhan da bo qua (BR-21)
    /**
     * Khôi phục bệnh nhân đã bị bỏ qua quay lại hàng đợi (UC-65 / BR-65-04):
     * - Khi bệnh nhân quay lại phòng máy, KTV bấm "Có mặt lại".
     * - Bỏ cờ isSkipped = false, đưa bệnh nhân trở lại danh sách chờ tiếp nhận với số STT cũ đã cấp.
     */
    @Override
    @Transactional
    public TechnicianQueueItemResponse unskipOrder(UUID detailId, UUID technicianAccountId) {
        Instant now = clock.instant();
        ParaclinicalOrderDetail detail = paraclinicalOrderDetailRepository.findById(detailId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        QueueAccess access = queueAccess(technicianAccountId);
        access.verify(detail);
        requireWaiting(detail);

        detail.unskip(now);
        paraclinicalOrderDetailRepository.save(detail);

        List<ParaclinicalOrderDetail> unskipSiblings = paraclinicalOrderDetailRepository
                .findByOrderId(detail.getOrder().getId());
        for (ParaclinicalOrderDetail sib : unskipSiblings) {
            if (!sib.getId().equals(detail.getId())
                    && Objects.equals(sib.getRoomId(), detail.getRoomId())
                    && sib.getStatus() == ParaclinicalOrderDetailStatus.WAITING
                    && access.canManage(sib)
                    && sib.isSkipped()) {
                sib.unskip(now);
                paraclinicalOrderDetailRepository.save(sib);
            }
        }

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("action", "UNSKIP");
        audit.put("isSkipped", false);
        auditLogService.recordBusinessChange(
                technicianAccountId, AuditLogAction.UPDATE, AUDIT_ENTITY, detail.getId(),
                detail.getMachidinh(), audit, now);

        return queueDetail(detail, access);
    }

    // UC-66: KTV bam Da thuc hien -> dich vu (va dich vu cung phieu, cung phong) sang cho nhap ket qua (BR-19, BR-29)
    /**
     * KTV hoàn thành thực hiện kỹ thuật chụp chiếu / lấy mẫu (UC-66 / BR-66-01):
     * - Bắt buộc dịch vụ đang ở trạng thái IN_PROGRESS và do đúng KTV này tiếp nhận.
     * - Chuyển trạng thái chi tiết sang PENDING_RESULT (Chờ nhập kết quả).
     * - Dịch vụ rời khỏi hàng đợi tiếp nhận và chuyển sang danh sách chờ nhập kết quả / kết luận.
     * - Hoàn tất đồng thời các dịch vụ cùng phiếu do KTV này tiếp nhận trong phòng.
     */
    @Override
    @Transactional
    public TechnicianQueueItemResponse completeOrder(UUID detailId, UUID technicianAccountId) {
        Instant now = clock.instant();
        ParaclinicalOrderDetail detail = paraclinicalOrderDetailRepository.findById(detailId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        // The technician who accepted the service can finish it after their shift ends.
        requireInProgressBy(detail, technicianAccountId);

        // dich vu -> cho nhap ket qua
        completePerformance(detail, technicianAccountId, now);

        // cac dich vu khac cung phieu, cung phong, KTV nay dang lam thi xong cung luc
        List<ParaclinicalOrderDetail> completeSiblings = paraclinicalOrderDetailRepository
                .findByOrderId(detail.getOrder().getId());
        for (ParaclinicalOrderDetail sib : completeSiblings) {
            if (!sib.getId().equals(detail.getId())
                    && Objects.equals(sib.getRoomId(), detail.getRoomId())
                    && sib.getStatus() == ParaclinicalOrderDetailStatus.IN_PROGRESS
                    && Objects.equals(sib.getPerformerAccountId(), technicianAccountId)) {
                completePerformance(sib, technicianAccountId, now);
            }
        }

        return queueDetail(detail, queueAccess(technicianAccountId));
    }

    private void completePerformance(ParaclinicalOrderDetail detail, UUID technicianAccountId, Instant now) {
        detail.completePerformance(technicianAccountId, now);
        paraclinicalOrderDetailRepository.save(detail);
        recordQueueStatusChange(detail, technicianAccountId, "COMPLETE_PERFORMANCE", now);
    }

    // UC-66 AF-02: tra dich vu ve hang cho kem ly do, ghi audit (BR-19, BR-42)
    /**
     * Trả dịch vụ đang thực hiện (hoặc đang chờ nhập KQ nhưng chưa gửi chính thức) về lại hàng đợi chờ (UC-66 / BR-66-02):
     * - Dùng khi xảy ra sự cố kỹ thuật (máy hỏng, mẫu phẩm lỗi, bệnh nhân cần chuẩn bị lại...).
     * - Khôi phục trạng thái về WAITING, giữ nguyên số thứ tự cũ để bệnh nhân không phải lấy số lại từ đầu.
     * - Bắt buộc nhập lý do trả về và ghi nhận lại vào AuditLog.
     */
    @Override
    @Transactional
    public TechnicianQueueItemResponse returnToWaiting(
            UUID detailId, UUID technicianAccountId, ReturnParaclinicalOrderToWaitingRequest request) {
        Instant now = clock.instant();
        ParaclinicalOrderDetail detail = paraclinicalOrderDetailRepository.findById(detailId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        requireReturnableBy(detail, technicianAccountId);

        // ve lai hang cho dung vi tri cu, ly do ghi vao audit
        detail.returnToWaiting(technicianAccountId, now);
        paraclinicalOrderDetailRepository.save(detail);

        List<ParaclinicalOrderDetail> siblings = paraclinicalOrderDetailRepository
                .findByOrderId(detail.getOrder().getId());
        for (ParaclinicalOrderDetail sib : siblings) {
            if (!sib.getId().equals(detail.getId())
                    && Objects.equals(sib.getRoomId(), detail.getRoomId())
                    && (sib.getStatus() == ParaclinicalOrderDetailStatus.IN_PROGRESS
                        || sib.getStatus() == ParaclinicalOrderDetailStatus.PENDING_RESULT)
                    && Objects.equals(sib.getPerformerAccountId(), technicianAccountId)
                    && !hasSubmittedResult(sib.getId())) {
                sib.returnToWaiting(technicianAccountId, now);
                paraclinicalOrderDetailRepository.save(sib);

                Map<String, Object> sibAudit = new LinkedHashMap<>();
                sibAudit.put("action", "RETURN_TO_WAITING");
                sibAudit.put("status", sib.getStatus().name());
                sibAudit.put("reason", request.reason().strip());
                auditLogService.recordBusinessChange(
                        technicianAccountId, AuditLogAction.UPDATE, AUDIT_ENTITY, sib.getId(),
                        sib.getMachidinh(), sibAudit, now);
            }
        }

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("action", "RETURN_TO_WAITING");
        audit.put("status", detail.getStatus().name());
        audit.put("reason", request.reason().strip());
        auditLogService.recordBusinessChange(
                technicianAccountId, AuditLogAction.UPDATE, AUDIT_ENTITY, detail.getId(),
                detail.getMachidinh(), audit, now);

        return queueDetail(detail, queueAccess(technicianAccountId));
    }

    // UC-66 AF-02: chi tra ve khi chua co ket qua da gui va dung KTV dang lam (BR-29)
    private void requireReturnableBy(ParaclinicalOrderDetail detail, UUID technicianAccountId) {
        if (detail.getStatus() != ParaclinicalOrderDetailStatus.IN_PROGRESS
                && detail.getStatus() != ParaclinicalOrderDetailStatus.PENDING_RESULT) {
            throw new AppException(ErrorCode.PARACLINICAL_SERVICE_NOT_IN_PROGRESS);
        }
        if (!detail.awaitsResultFrom(technicianAccountId)) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
        if (hasSubmittedResult(detail.getId())) {
            throw new AppException(ErrorCode.RESULT_ALREADY_SUBMITTED);
        }
    }

    // UC-66 AF-02: dich vu da co ket qua gui chua (BR-29)
    private boolean hasSubmittedResult(UUID detailId) {
        return labResultRepository.findByOrderDetailId(detailId).map(LabResult::isSubmitted).orElse(false)
                || imagingResultRepository.findByOrderDetailId(detailId).map(ImagingResult::isSubmitted).orElse(false);
    }

    // UC-66: dich vu phai dang thuc hien va do chinh KTV nay tiep nhan (BR-19)
    // dich vu phai dang thuc hien va do chinh KTV nay tiep nhan
    private static void requireInProgressBy(ParaclinicalOrderDetail detail, UUID technicianAccountId) {
        if (detail.getStatus() != ParaclinicalOrderDetailStatus.IN_PROGRESS) {
            throw new AppException(ErrorCode.PARACLINICAL_SERVICE_NOT_IN_PROGRESS);
        }
        if (!detail.isPerformedBy(technicianAccountId)) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
    }

    // UC-65 (EF-02): chi dinh phai dang cho
    private static void requireWaiting(ParaclinicalOrderDetail detail) {
        if (detail.getStatus() != ParaclinicalOrderDetailStatus.WAITING) {
            throw new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_WAITING);
        }
    }

    // UC-63 -> UC-66: quyen cua KTV dang dang nhap (BR-19)
    private QueueAccess queueAccess(UUID staffId) {
        return new QueueAccess(staffId, staffId == null ? null : staffAccountRepository.findById(staffId).orElse(null));
    }

    // UC-63 -> UC-66: kiem tra quyen KTV tren phong va chi dinh (BR-19, BR-20, BR-55)
    /**
     * Lớp nội bộ chuyên trách kiểm tra ma trận phân quyền và phạm vi thao tác của KTV trên phòng máy (QueueAccess).
     * Đảm bảo chỉ KTV đúng ca trực hôm nay mới được phép tiếp nhận, đổi trạng thái hay sửa kết quả.
     */
    private final class QueueAccess {
        private final UUID staffId;
        private final Role role;
        private final Instant now = clock.instant();
        private final Map<UUID, Map<LocalDate, List<DutySchedule>>> schedules = new HashMap<>();
        private final Map<LocalDate, DutyShiftConfigResponse> weeklyConfigs = new HashMap<>();
        private final Map<UUID, Boolean> roomPermissions = new HashMap<>();
        private final Map<UUID, List<StaffRoomAssignment>> assignments = new HashMap<>();
        private Set<UUID> assignedRoomIds;
        private Optional<UUID> fixedRoomId;

        // UC-63 -> UC-66: kiem tra quyen KTV tren phong va chi dinh (BR-19, BR-20, BR-55)
        private QueueAccess(UUID staffId, StaffAccount staff) {
            this.staffId = staffId;
            this.role = staff == null ? null : staff.getRole();
        }

        // UC-63 -> UC-66: dung vai tro KTV va dang hoat dong (BR-02)
        private boolean isTechnician() {
            return role == Role.TECHNICIAN;
        }

        // UC-63 (AF-04), UC-65 (EF-04): KTV dang truc phong trong ca (BR-19, BR-55)
        private boolean canManageRoom(UUID roomId) {
            if (roomId == null || !isTechnician()) {
                return false;
            }
            return roomPermissions.computeIfAbsent(roomId, room -> {
                LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
                Optional<DutyShift> currentShift = shiftAt(now);
                List<DutySchedule> todaySchedules = roomSchedules(room, today);
                if (!todaySchedules.isEmpty()) {
                    return currentShift.isPresent() && todaySchedules.stream()
                            .anyMatch(schedule -> schedule.getShift() == currentShift.get()
                                    && staffId.equals(schedule.getStaffAccountId()));
                }
                return (currentShift.isPresent() || dutyShiftConfigService == null)
                        && fixedRoomId().filter(room::equals).isPresent();
            });
        }

        // UC-63 (AF-04): ngoai ca van xem duoc phong minh (BR-19)
        private boolean canObserveRoom(UUID roomId) {
            if (!isTechnician() || roomId == null || canManageRoom(roomId)) {
                return false;
            }
            if (assignedRoomIds == null) {
                LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
                assignedRoomIds = dutyScheduleRepository
                        .findByStaffAccountIdAndWorkDateGreaterThanEqualOrderByWorkDateAscShiftAsc(staffId, today)
                        .stream().map(DutySchedule::getRoomId).filter(Objects::nonNull)
                        .collect(Collectors.toCollection(HashSet::new));
                fixedRoomId().ifPresent(assignedRoomIds::add);
            }
            return assignedRoomIds.contains(roomId);
        }

        // UC-63 buoc 1: phong KTV duoc phan cong (BR-05)
        private Optional<UUID> fixedRoomId() {
            if (fixedRoomId == null) {
                fixedRoomId = staffRoomAssignmentRepository.findByStaffAccountIdAndRemovedAtIsNull(staffId)
                        .map(StaffRoomAssignment::getRoomId);
            }
            return fixedRoomId;
        }

        // BR-55: gio ca cua ngay
        private DutyShiftConfigResponse shiftConfig(LocalDate date) {
            LocalDate monday = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            return weeklyConfigs.computeIfAbsent(monday, dutyShiftConfigService::getConfigForDate);
        }

        // BR-55: ca tai thoi diem
        private Optional<DutyShift> shiftAt(Instant time) {
            if (dutyShiftConfigService == null) {
                return Optional.empty();
            }
            LocalDate date = LocalDate.ofInstant(time, CLINIC_ZONE);
            return DutyShiftConfigServiceImpl.shiftAt(shiftConfig(date), LocalTime.ofInstant(time, CLINIC_ZONE));
        }

        // BR-55: lich truc cua phong trong ngay
        private List<DutySchedule> roomSchedules(UUID roomId, LocalDate date) {
            return schedules.computeIfAbsent(roomId, ignored -> new HashMap<>())
                    .computeIfAbsent(date, day -> dutyScheduleRepository
                            .findByRoomIdAndWorkDateBetweenOrderByWorkDateAscShiftAsc(roomId, day, day));
        }

        // UC-65: quyen theo ca cua chi dinh (BR-19, BR-55)
        private Optional<Boolean> orderShiftPermission(ParaclinicalOrderDetail detail) {
            UUID assigned = detail.getAssignedTechnicianAccountId();
            if (assigned != null) {
                return Optional.of(assigned.equals(staffId));
            }
            if (detail.getRoomId() == null || dutyShiftConfigService == null) {
                return Optional.empty();
            }
            Instant orderedAt = detail.getNgaychidinh();
            LocalDate date = LocalDate.ofInstant(orderedAt, CLINIC_ZONE);
            Optional<DutyShift> shift = shiftAt(orderedAt);
            if (shift.isEmpty()) {
                return Optional.empty();
            }
            List<DutySchedule> roomDay = roomSchedules(detail.getRoomId(), date);
            if (!roomDay.isEmpty()) {
                return roomDay.stream().filter(schedule -> schedule.getShift() == shift.get())
                        .findFirst().map(schedule -> staffId.equals(schedule.getStaffAccountId()));
            }
            List<StaffRoomAssignment> roomAssignments = assignments.computeIfAbsent(detail.getRoomId(),
                    staffRoomAssignmentRepository::findAllByRoomId);
            List<StaffRoomAssignment> activeAtOrderTime = roomAssignments.stream()
                    .filter(assignment -> !assignment.getAssignedAt().isAfter(orderedAt)
                            && (assignment.getRemovedAt() == null || assignment.getRemovedAt().isAfter(orderedAt)))
                    .toList();
            return activeAtOrderTime.isEmpty() ? Optional.empty() : Optional.of(activeAtOrderTime.stream()
                    .anyMatch(assignment -> staffId.equals(assignment.getStaffAccountId())));
        }

        // UC-64, UC-66: viec KTV dang lam do (BR-19, BR-20)
        private boolean hasOwnWork(ParaclinicalOrderDetail detail) {
            return isTechnician() && (detail.awaitsResultFrom(staffId)
                    || ((detail.getStatus() == ParaclinicalOrderDetailStatus.WAITING
                         || detail.getStatus() == ParaclinicalOrderDetailStatus.PENDING_PAYMENT)
                        && canReceive(detail)));
        }

        // UC-65: KTV duoc nhan chi dinh nay (BR-19)
        private boolean canReceive(ParaclinicalOrderDetail detail) {
            if (detail.getNgaychidinh().isAfter(now) || !canManageRoom(detail.getRoomId())) {
                return false;
            }
            return isFromEarlierShift(detail.getNgaychidinh()) || orderShiftPermission(detail).orElse(true);
        }

        // UC-65: chi dinh tu ca truoc (BR-55)
        private boolean isFromEarlierShift(Instant orderedAt) {
            LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
            LocalDate orderedDate = LocalDate.ofInstant(orderedAt, CLINIC_ZONE);
            if (orderedDate.isBefore(today)) {
                return true;
            }
            if (dutyShiftConfigService == null) {
                return false;
            }
            Optional<DutyShift> currentShift = shiftAt(now);
            if (currentShift.isEmpty() || currentShift.get() != DutyShift.AFTERNOON) {
                return false;
            }
            var config = shiftConfig(today);
            LocalTime afternoonStart = LocalTime.parse(config.getAfternoonStartTime());
            LocalTime orderTime = LocalTime.ofInstant(orderedAt, CLINIC_ZONE);
            return orderTime.isBefore(afternoonStart);
        }

        // UC-63, UC-64: KTV duoc xem chi dinh nay (BR-19, BR-120)
        private boolean canView(ParaclinicalOrderDetail detail) {
            if (!isTechnician()) {
                return false;
            }
            if (detail.getStatus() == ParaclinicalOrderDetailStatus.IN_PROGRESS) {
                return detail.getPerformerAccountId() != null
                        ? staffId.equals(detail.getPerformerAccountId())
                        : (canManageRoom(detail.getRoomId()) || canObserveRoom(detail.getRoomId()));
            }
            if (detail.awaitsResultFrom(staffId)) {
                return true;
            }
            return canManageRoom(detail.getRoomId()) || canObserveRoom(detail.getRoomId());
        }

        // UC-63: hien o hang cho dashboard
        private boolean canShowWaitingOnDashboard(ParaclinicalOrderDetail detail) {
            return detail.getStatus() == ParaclinicalOrderDetailStatus.WAITING
                    && (canManage(detail) || canObserveRoom(detail.getRoomId()));
        }

        // UC-64: hien o danh sach cho nhap ket qua
        private boolean canShowPendingResultOnDashboard(ParaclinicalOrderDetail detail) {
            return isTechnician() && (detail.awaitsResultFrom(staffId) || canObserveRoom(detail.getRoomId()));
        }

        // UC-65, UC-66: KTV duoc thao tac chi dinh nay (BR-19, BR-20)
        private boolean canManage(ParaclinicalOrderDetail detail) {
            if (!isTechnician()) {
                return false;
            }
            if (detail.getStatus() == ParaclinicalOrderDetailStatus.IN_PROGRESS
                    || detail.getStatus() == ParaclinicalOrderDetailStatus.PENDING_RESULT) {
                return detail.awaitsResultFrom(staffId);
            }
            return switch (detail.getStatus()) {
                case WAITING, PENDING_PAYMENT -> canReceive(detail);
                case CANCELLED -> staffId.equals(detail.getCancelledByAccountId())
                        || orderShiftPermission(detail).orElse(false);
                default -> false;
            };
        }

        // UC-65 (EF-04), UC-66: khong co quyen thi bao loi (BR-19)
        private void verify(ParaclinicalOrderDetail detail) {
            if (!canManage(detail)) {
                String message = canManageRoom(detail.getRoomId())
                        ? "Bạn không được phân công thực hiện dịch vụ này"
                        : "Bạn không được phân công phụ trách phòng máy này";
                throw new AppException(ErrorCode.TECHNICIAN_NOT_ASSIGNED_TO_ROOM, message, Map.of("roomId", message));
            }
        }
    }

    // UC-63 buoc 5: 1 dong hang cho CLS
    /**
     * Ánh xạ thực thể chỉ định CLS và các bảng liên quan trong bộ nhớ (RAM) thành DTO TechnicianQueueItemResponse:
     * - Ghép thông tin bệnh nhân (tuổi, giới tính, CCCD, BHYT).
     * - Ghép thông tin phòng khám và bác sĩ gửi chỉ định.
     * - Tính toán độ ưu tiên và các cờ hành động (canCheckIn, canAccept, canSkip, canReturn...).
     * - Nạp các dịch vụ CLS khác cùng đợt (sibling details) và chẩn đoán sơ bộ nếu yêu cầu chi tiết lâm sàng.
     */
    private TechnicianQueueItemResponse mapToItemResponse(
            ParaclinicalOrderDetail detail,
            MedicalService service,
            MedicalRecord record,
            Map<UUID, Visit> visitMap,
            Map<UUID, Patient> patientMap,
            StaffAccount doctor,
            Map<UUID, Room> roomMap,
            Map<UUID, ClinicalExamination> examMap,
            Map<UUID, List<MedicalHistory>> historiesMap,
            Map<UUID, List<ParaclinicalOrderDetail>> siblingOrdersMap,
            UUID currentRoomId,
            LocalDate today,
            QueueAccess access,
            boolean includeClinicalDetails
    ) {
        ParaclinicalOrder order = detail.getOrder();
        Visit visit = record != null ? visitMap.get(record.getVisitId()) : null;
        Patient patient = visit != null ? patientMap.get(visit.getPatientId()) : null;

        boolean isPriority = visit != null && visit.isPriority();
        String priority = isPriority ? "PRIORITY" : "NORMAL";
        String priorityLabel = isPriority ? "Ưu tiên" : "Thường";

        Integer age = 0;
        String gender = "Khác";
        if (patient != null) {
            if (patient.getNgaysinh() != null) {
                age = Period.between(patient.getNgaysinh(), today).getYears();
            }
            gender = switch (patient.getGioitinh()) {
                case 1 -> "Nam";
                case 2 -> "Nữ";
                default -> "Khác";
            };
        }

        String insuranceType = "Viện phí";
        if ((visit != null && visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT) || order.getDoituongbn() == 1) {
            insuranceType = "BHYT";
        }

        String doctorName = doctor != null ? staffDisplayName(doctor.getAcademicTitle(), doctor.getFullName()) : "—";
        String orderTime = detail.getNgaychidinh() != null ? TIME_FORMATTER.format(detail.getNgaychidinh()) : "";

        String displayStatus = detail.getStatus().name();
        if (detail.isSkipped() && detail.getStatus() == ParaclinicalOrderDetailStatus.WAITING) {
            displayStatus = "SKIPPED";
        }

        // Clinical examination data (Tra cứu O(1) từ examMap trong bộ nhớ)
        String chiefComplaint = visit != null ? visit.getLydovaovien() : "";
        String clinicalDiagnosis = order.getChandoansobo() != null ? order.getChandoansobo() : "";
        String icd10 = "";
        String physicalExam = "";

        if (record != null) {
            ClinicalExamination exam = examMap != null ? examMap.get(record.getId()) : null;
            if (exam != null) {
                if (exam.getKhambenhChandoanvaovienmaicd() != null && !exam.getKhambenhChandoanvaovienmaicd().isBlank()) {
                    icd10 = exam.getKhambenhChandoanvaovienmaicd();
                }
                StringBuilder peBuilder = new StringBuilder();
                if (exam.getKhambenhToanthan() != null && !exam.getKhambenhToanthan().isBlank()) {
                    peBuilder.append(exam.getKhambenhToanthan().strip());
                }
                if (exam.getKhambenhBophan() != null && !exam.getKhambenhBophan().isBlank()) {
                    if (!peBuilder.isEmpty()) peBuilder.append(" ");
                    peBuilder.append(exam.getKhambenhBophan().strip());
                }
                physicalExam = peBuilder.toString();
            }
        }

        // Medical history & allergies (Tra cứu O(1) từ historiesMap trong bộ nhớ)
        String medicalHistory = "Chưa ghi nhận bệnh lý đặc biệt";
        String allergies = "Không ghi nhận tiền sử dị ứng";
        boolean hasAllergyAlert = false;

        if (patient != null) {
            List<MedicalHistory> histories = historiesMap != null ? historiesMap.getOrDefault(patient.getId(), Collections.emptyList()) : Collections.emptyList();
            if (!histories.isEmpty()) {
                List<String> personalHist = histories.stream()
                        .filter(h -> h.getHistoryType() == MedicalHistoryType.PERSONAL)
                        .map(MedicalHistory::getThongtinNoidung)
                        .filter(s -> s != null && !s.isBlank())
                        .toList();
                if (!personalHist.isEmpty()) {
                    medicalHistory = String.join(", ", personalHist);
                }

                List<MedicalHistory> allergyList = histories.stream()
                        .filter(h -> h.getHistoryType() == MedicalHistoryType.DRUG_ALLERGY)
                        .toList();
                List<String> allergyItems = allergyList.stream()
                        .filter(h -> !h.isNoKnownDrugAllergy())
                        .map(h -> {
                            String drug = h.getThongtinNoidung();
                            String note = h.getThongtinGhichu();
                            return (note != null && !note.isBlank()) ? drug + " (" + note + ")" : drug;
                        })
                        .filter(s -> s != null && !s.isBlank())
                        .toList();

                if (!allergyItems.isEmpty()) {
                    allergies = "Dị ứng: " + String.join(", ", allergyItems);
                    hasAllergyAlert = true;
                }
            }
        }

        // Sibling orders in same order (Tra cứu O(1) từ siblingOrdersMap trong bộ nhớ)
        List<TechnicianSiblingOrderResponse> allOrdersToday = new ArrayList<>();
        List<ParaclinicalOrderDetail> siblings = siblingOrdersMap != null
                ? siblingOrdersMap.getOrDefault(order.getId(), Collections.emptyList())
                : Collections.emptyList();
        for (ParaclinicalOrderDetail sib : siblings) {
            Room r = sib.getRoomId() != null ? roomMap.get(sib.getRoomId()) : null;
            String rName = r != null ? "%s (%s)".formatted(r.getRoomName(), r.getRoomCode()) : "Chưa phân phòng";
            allOrdersToday.add(new TechnicianSiblingOrderResponse(
                    sib.getId(),
                    sib.getTenchidinh(),
                    rName,
                    sib.getRoomId() != null && sib.getRoomId().equals(currentRoomId),
                    sib.getStatus().name()
            ));
        }

        return new TechnicianQueueItemResponse(
                detail.getId(),
                order.getId(),
                detail.getQueueNumber(),
                detail.getMachidinh(),
                detail.getRoomId(),
                priority,
                priorityLabel,
                patient != null ? patient.getMabenhnhan() : "—",
                patient != null ? patient.getHoten() : "—",
                age,
                gender,
                insuranceType,
                visit != null ? visit.getMabhyt() : null,
                patient != null ? patient.getCccdSo() : null,
                includeClinicalDetails && patient != null ? patient.getSodienthoai() : null,
                includeClinicalDetails && patient != null ? patient.getDiachi() : null,
                detail.getTenchidinh(),
                service != null ? service.getCode() : null,
                doctorName,
                order.getNoichidinh(),
                orderTime,
                displayStatus,
                detail.isSkipped(),
                chiefComplaint,
                clinicalDiagnosis,
                icd10,
                physicalExam,
                includeClinicalDetails ? medicalHistory : null,
                includeClinicalDetails ? allergies : null,
                hasAllergyAlert,
                detail.getCancelReason(),
                allOrdersToday,
                detail.isCheckedIn(),
                detail.getCheckedInAt() != null ? TIME_FORMATTER.format(detail.getCheckedInAt()) : null,
                detail.getSkippedAt() != null ? TIME_FORMATTER.format(detail.getSkippedAt()) : null,
                detail.getSkippedAt(),
                detail.isPerformedBy(access.staffId),
                (detail.getStatus() == ParaclinicalOrderDetailStatus.WAITING
                        || detail.getStatus() == ParaclinicalOrderDetailStatus.IN_PROGRESS) && access.canManage(detail)
        );
    }

    // UC-63, UC-64: gom dich vu theo benh nhan + phieu
    // Gom nhóm theo bệnh nhân + mã phiếu gốc để thống kê đúng số lượt/bệnh nhân
    private static String groupKeyOf(String patientId, String orderCode, UUID fallbackId) {
        String baseOrderCode = orderCode == null ? "" : orderCode.replaceFirst("-\\d+$", "");
        if (patientId != null && !patientId.isBlank() && !"—".equals(patientId)) {
            return patientId + "_" + baseOrderCode;
        }
        return fallbackId != null ? fallbackId.toString() : baseOrderCode;
    }

    // UC-63 -> UC-66: ten nhan vien kem hoc ham
    // Ghép học hàm/học vị với họ tên nhân viên để hiển thị chuẩn định dạng
    private static String staffDisplayName(String academicTitle, String fullName) {
        return academicTitle == null || academicTitle.isBlank()
                ? fullName
                : academicTitle.strip() + " " + fullName;
    }
}

