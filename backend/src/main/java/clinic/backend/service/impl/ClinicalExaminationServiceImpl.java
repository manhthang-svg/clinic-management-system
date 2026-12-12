package clinic.backend.service.impl;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import clinic.backend.dto.request.MedicalHistoryItemRequest;
import clinic.backend.dto.request.SaveClinicalExaminationRequest;
import clinic.backend.dto.request.VitalSignRequest;
import clinic.backend.dto.response.ClinicalExaminationResponse;
import clinic.backend.dto.response.Icd10OptionResponse;
import clinic.backend.dto.response.MedicalHistoryItemResponse;
import clinic.backend.dto.response.VitalSignResponse;
import clinic.backend.entity.ClinicalExamination;
import clinic.backend.entity.ClinicalExaminationDiagnosis;
import clinic.backend.entity.DutySchedule;
import clinic.backend.entity.Icd10;
import clinic.backend.entity.MedicalHistory;
import clinic.backend.entity.MedicalRecord;
import clinic.backend.entity.Patient;
import clinic.backend.entity.Room;
import clinic.backend.entity.StaffAccount;
import clinic.backend.entity.StaffRoomAssignment;
import clinic.backend.entity.Visit;
import clinic.backend.entity.VitalSign;
import clinic.backend.enums.AccountStatus;
import clinic.backend.enums.ActivationStatus;
import clinic.backend.enums.AuditLogAction;
import clinic.backend.enums.ClinicalExaminationNextStep;
import clinic.backend.enums.ClinicalExaminationSaveMode;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.MedicalRecordStatus;
import clinic.backend.enums.Role;
import clinic.backend.enums.RoomType;
import clinic.backend.enums.VisitStatus;
import clinic.backend.exceptions.AppException;
import clinic.backend.mapper.ClinicalExaminationMapper;
import clinic.backend.repository.ClinicalExaminationRepository;
import clinic.backend.repository.DutyScheduleRepository;
import clinic.backend.repository.Icd10Repository;
import clinic.backend.repository.MedicalHistoryRepository;
import clinic.backend.repository.MedicalRecordRepository;
import clinic.backend.repository.PatientRepository;
import clinic.backend.repository.RoomRepository;
import clinic.backend.repository.StaffAccountRepository;
import clinic.backend.repository.StaffRoomAssignmentRepository;
import clinic.backend.repository.VisitRepository;
import clinic.backend.repository.VitalSignRepository;
import clinic.backend.security.user.StaffPrincipal;
import clinic.backend.service.AuditLogService;
import clinic.backend.service.ClinicalExaminationService;
import clinic.backend.service.DutyShiftConfigService;
import clinic.backend.service.InsuranceCoverageService;
import clinic.backend.utils.UuidV7Generator;
import clinic.backend.utils.VietnameseText;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// UC-47, UC-39: kham lam sang (BR-19, BR-23, BR-31, BR-98 -> BR-100)
@Slf4j
@Service
@RequiredArgsConstructor
public class ClinicalExaminationServiceImpl implements ClinicalExaminationService {

    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String EXAMINATION_AUDIT_ENTITY = "clinical_examinations";
    private static final String HISTORY_AUDIT_ENTITY = "medical_histories";

    private final VisitRepository visitRepository;
    private final PatientRepository patientRepository;
    private final RoomRepository roomRepository;
    private final StaffAccountRepository staffAccountRepository;
    private final StaffRoomAssignmentRepository assignmentRepository;
    private final DutyScheduleRepository dutyScheduleRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final ClinicalExaminationRepository examinationRepository;
    private final VitalSignRepository vitalSignRepository;
    private final MedicalHistoryRepository historyRepository;
    private final Icd10Repository icd10Repository;
    private final Icd10SearchCache icd10SearchCache;
    private final AuditLogService auditLogService;
    private final ClinicalExaminationMapper mapper;
    private final UuidV7Generator ids;
    private final DutyShiftConfigService dutyShiftConfigService;
    private final InsuranceCoverageService insuranceCoverageService;
    private final clinic.backend.repository.ConclusionRepository conclusionRepository;
    private final Clock clock;

    // UC-47 buoc 1-3: mo man kham, lan dau tao ho so benh an (BR-19, BR-32)
    @Override
    @Transactional
    public ClinicalExaminationResponse open(StaffPrincipal principal, UUID visitId) {
        log.debug("Opening clinical examination [visitId={}, accountId={}]", visitId, principal.accountId());
        AccessContext context = requireViewableVisit(principal, visitId);
        Instant now = clock.instant();
        MedicalRecord record = medicalRecordRepository.findByVisitId(visitId)
                .orElseGet(() -> medicalRecordRepository.save(new MedicalRecord(
                        ids.next(), now, visitId, "BA-" + context.visit().getSovaovien(), "NGOAITRU",
                        MedicalRecordStatus.OPEN, now, principal.accountId())));
        requireOpen(record);
        ClinicalExamination examination = examinationRepository.findByMedicalRecordId(record.getId())
                .orElseGet(() -> examinationRepository.saveAndFlush(new ClinicalExamination(
                        ids.next(), now, record.getId(), "KB-" + context.visit().getSovaovien(),
                        principal.accountId())));
        auditLogService.recordBusinessChange(
                principal.accountId(), AuditLogAction.VIEW_RECORD, EXAMINATION_AUDIT_ENTITY,
                examination.getId(), context.visit().getSovaovien(), Map.of("visitId", visitId), now);
        return toResponse(context, record, examination);
    }

    // UC-47 bước 5–7: lưu khám lâm sàng (BR-31, BR-98 → BR-100, BR-119, BR-129).
    @Override
    @Transactional
    public ClinicalExaminationResponse save(
            StaffPrincipal principal, UUID visitId, SaveClinicalExaminationRequest request) {
        // Kiểm tra quyền sửa lượt đang khám và lấy hồ sơ bệnh án, phiếu khám đã mở.
        AccessContext context = requireEditableVisit(principal, visitId);
        MedicalRecord record = medicalRecordRepository.findByVisitId(visitId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        requireOpen(record);
        ClinicalExamination examination = examinationRepository.findByMedicalRecordId(record.getId())
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        // Nếu client gửi phiên bản cũ, yêu cầu tải lại hồ sơ để tránh ghi đè thay đổi mới hơn.
        if (request.version() != null && !request.version().equals(examination.getVersion())) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }

        // Kiểm tra dữ liệu theo chế độ lưu nháp hoặc lưu và tiếp tục.
        // Chẩn đoán của nơi giới thiệu chỉ áp dụng cho lượt do cơ sở y tế giới thiệu.
        validateRequest(request);
        String referralDiagnosis = referralDiagnosisFor(context.visit(), request.referralDiagnosis());
        Instant now = clock.instant();

        // Ưu tiên danh sách mã ICD-10. Nếu chỉ gửi trường mã đơn, dùng mã đó làm danh sách một phần tử.
        List<String> requestedCodes = request.preliminaryDiagnosisIcd10Codes() == null
                ? List.of()
                : request.preliminaryDiagnosisIcd10Codes();
        if (requestedCodes.isEmpty() && request.preliminaryDiagnosisIcd10Code() != null) {
            requestedCodes = List.of(request.preliminaryDiagnosisIcd10Code());
        }

        // Tra mã theo ngày khám, kiểm tra hiệu lực, mức chi tiết và giới tính áp dụng, rồi loại mã trùng.
        LocalDate examinationDay = LocalDate.ofInstant(now, CLINIC_ZONE);
        List<Icd10> diagnoses = requestedCodes.stream()
                .map(code -> resolveIcd10(code, context.patient(), examinationDay))
                .distinct()
                .toList();
        requireIcd10Diagnosis(request, diagnoses, examinationDay);
        // Mã đầu tiên được lưu ở trường ICD-10 đại diện. Danh sách đầy đủ được lưu ở các dòng con.
        Icd10 icd10 = diagnoses.isEmpty() ? null : diagnoses.getFirst();

        // Chụp lại dữ liệu trước khi sửa để audit có thể đối chiếu giá trị cũ với giá trị mới.
        VitalSign previousVital = vitalSignRepository.findByMedicalRecordIdAndIsInitialTrue(record.getId())
                .orElse(null);
        Map<String, Object> oldValues = auditValues(context.visit(), examination, previousVital);

        // Cập nhật lý do khám trên lượt khám và nội dung khám trên phiếu khám lâm sàng.
        context.visit().updateReasonForVisit(normalize(request.reasonForVisit()), now);
        context.visit().updateReferralDiagnosis(referralDiagnosis, now);
        examination.updateClinicalData(
                principal.accountId(), normalize(request.presentIllness()), normalize(request.generalFinding()),
                normalize(request.organFinding()),
                normalize(request.preliminaryDiagnosis()), icd10 == null ? null : icd10.getMaicd(),
                icd10 == null ? null : icd10.getTenicd(), normalize(request.treatmentCarePerformed()),
                now);

        // Xóa và flush các dòng ICD-10 cũ trước khi thêm danh sách mới để tránh lỗi trùng mã trong cùng phiếu.
        // Ghi thứ tự từ 1 theo vị trí mã trong danh sách đã kiểm tra.
        examination.replaceDiagnoses(List.of());
        examinationRepository.flush();
        examination.replaceDiagnoses(java.util.stream.IntStream.range(0, diagnoses.size())
                .mapToObj(index -> new ClinicalExaminationDiagnosis(
                        ids.next(), now, examination, diagnoses.get(index).getMaicd(),
                        diagnoses.get(index).getTenicd(), (short) (index + 1)))
                .toList());

        // Thay bản ghi sinh hiệu ban đầu của hồ sơ bằng dữ liệu vừa gửi.
        VitalSign savedVital = replaceInitialVitalSign(record, principal.accountId(), request.vitalSigns(), now);

        // Lưu lượt khám và flush phiếu khám để lấy phiên bản mới trước khi ghi audit và dựng response.
        visitRepository.save(context.visit());
        ClinicalExamination saved = examinationRepository.saveAndFlush(examination);
        auditLogService.recordEntityChange(
                principal.accountId(), saved.getId(), AuditLogAction.UPDATE, EXAMINATION_AUDIT_ENTITY,
                oldValues, auditValues(context.visit(), saved, savedVital), now);
        // Trả hồ sơ đã lưu để frontend điền lại form và dùng phiên bản mới cho lần lưu kế tiếp.
        return toResponse(context, record, saved);
    }

    // UC-47 buoc 4: tim ma ICD-10 con hieu luc (BR-46, BR-51)
    @Override
    public List<Icd10OptionResponse> searchActiveIcd10(String keyword, int limit) {
        String query = keyword == null ? "" : keyword.strip();
        if (query.length() < 2) return List.of();
        // Served from memory (Icd10SearchCache): no database round trip per keystroke.
        LocalDate today = LocalDate.ofInstant(clock.instant(), CLINIC_ZONE);
        return icd10SearchCache.search(query, today, Math.min(Math.max(limit, 1), 30)).stream()
                .map(entry -> new Icd10OptionResponse(entry.code(), entry.name()))
                .toList();
    }

    // UC-39, UC-47 (AF-01): them tien su / di ung (BR-23, BR-93)
    @Override
    @Transactional
    public List<MedicalHistoryItemResponse> addMedicalHistory(
            StaffPrincipal principal, UUID visitId, MedicalHistoryItemRequest request) {
        AccessContext context = requireEditableVisit(principal, visitId);
        MedicalRecord record = requireOpenRecord(visitId);
        Instant now = clock.instant();
        MedicalHistory history = historyRepository.saveAndFlush(new MedicalHistory(
                ids.next(), now, context.patient().getId(), record.getId(), request.type(),
                request.content().strip(), normalize(request.notes()), principal.accountId()));
        auditLogService.recordEntityChange(
                principal.accountId(), history.getId(), AuditLogAction.CREATE, HISTORY_AUDIT_ENTITY,
                Map.of(), historyAuditValues(history), now);
        return historyOf(context.patient());
    }

    // UC-39, UC-47 (AF-01): sua tien su / di ung (BR-23, BR-93, BR-119)
    @Override
    @Transactional
    public List<MedicalHistoryItemResponse> updateMedicalHistory(
            StaffPrincipal principal, UUID visitId, UUID historyId, MedicalHistoryItemRequest request) {
        AccessContext context = requireEditableVisit(principal, visitId);
        MedicalRecord record = requireOpenRecord(visitId);
        MedicalHistory history = historyRepository.findById(historyId)
                .filter(item -> item.getPatientId().equals(context.patient().getId()))
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        if (request.version() != null && !request.version().equals(history.getVersion())) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }
        Instant now = clock.instant();
        Map<String, Object> oldValues = historyAuditValues(history);
        history.update(request.type(), request.content().strip(), normalize(request.notes()), record.getId(),
                principal.accountId(), now);
        MedicalHistory saved = historyRepository.saveAndFlush(history);
        auditLogService.recordEntityChange(
                principal.accountId(), saved.getId(), AuditLogAction.UPDATE, HISTORY_AUDIT_ENTITY,
                oldValues, historyAuditValues(saved), now);
        return historyOf(context.patient());
    }

    // UC-39: ho so benh an phai con mo (BR-32)
    private MedicalRecord requireOpenRecord(UUID visitId) {
        MedicalRecord record = medicalRecordRepository.findByVisitId(visitId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
        requireOpen(record);
        return record;
    }

    // UC-47 buoc 3: tien su, di ung cua benh nhan (BR-23)
    private List<MedicalHistoryItemResponse> historyOf(Patient patient) {
        return historyRepository.findAllByPatientIdOrderByCreatedAtAsc(patient.getId()).stream()
                .map(mapper::toHistoryResponse).toList();
    }

    // UC-39: gia tri tien su de ghi log (BR-42)
    private static Map<String, Object> historyAuditValues(MedicalHistory history) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("type", history.getHistoryType());
        values.put("content", history.getThongtinNoidung());
        values.put("notes", history.getThongtinGhichu());
        return values;
    }

    // UC-47 buoc 2: luot dang kham moi duoc sua (BR-19, BR-32)
    /** Editing is allowed only while the patient is in the examination room. */
    private AccessContext requireEditableVisit(StaffPrincipal principal, UUID visitId) {
        return requireVisitInStatus(principal, visitId, Set.of(VisitStatus.IN_EXAMINATION));
    }

    // UC-47 (AF-03): cho CLS / cho ket luan chi duoc xem (BR-32)
    /**
     * While the patient is away for paraclinical services, or back for the conclusion (UC-56), the Doctor may still
     * read the examination.
     */
    private AccessContext requireViewableVisit(StaffPrincipal principal, UUID visitId) {
        return requireVisitInStatus(principal, visitId, Set.of(
                VisitStatus.IN_EXAMINATION, VisitStatus.WAITING_PARACLINICAL, VisitStatus.WAITING_CONCLUSION));
    }

    // UC-47 buoc 2 (EF-04): kiem tra bac si, phong, ca, trang thai luot (BR-02, BR-05, BR-19, BR-20, BR-55)
    private AccessContext requireVisitInStatus(
            StaffPrincipal principal, UUID visitId, Set<VisitStatus> allowedStatuses) {
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
        LocalTime time = LocalTime.ofInstant(now, CLINIC_ZONE);
        StaffAccount doctor = staffAccountRepository.findById(principal.accountId())
                .filter(account -> account.getRole() == Role.DOCTOR)
                .filter(account -> account.getStatus() == AccountStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.ACCESS_DENIED));
        StaffRoomAssignment assignment = assignmentRepository.findByStaffAccountIdAndRemovedAtIsNull(doctor.getId())
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_ASSIGNMENT_REQUIRED));
        Room room = roomRepository.findById(assignment.getRoomId())
                .filter(value -> value.getType() == RoomType.EXAMINATION)
                .filter(value -> value.getStatus() == ActivationStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.ROOM_ASSIGNMENT_REQUIRED));
        Visit visit = visitRepository.findById(visitId)
                .orElseThrow(() -> new AppException(ErrorCode.VISIT_NOT_FOUND));
        // BR-19, BR-20: outside the shift the Doctor still finishes today's visit they called in.
        if (!isOnDuty(doctor.getId(), room.getId(), today, time)
                && !DoctorShiftCheck.isOwnVisitOfToday(visit, doctor.getId(), today)) {
            throw new AppException(ErrorCode.DOCTOR_OFF_DUTY);
        }
        if (!room.getId().equals(visit.getRoomId()) || !doctor.getId().equals(visit.getDoctorAccountId())) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
        medicalRecordRepository.findByVisitId(visitId).ifPresent(ClinicalExaminationServiceImpl::requireOpen);
        if (visit.isSkipped() || !allowedStatuses.contains(visit.getStatus())) {
            throw new AppException(ErrorCode.VISIT_NOT_IN_EXAMINATION);
        }
        Patient patient = patientRepository.findById(visit.getPatientId())
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_NOT_FOUND));
        return new AccessContext(visit, patient, room, doctor);
    }

    // UC-47 buoc 2: bac si dang trong ca (BR-55)
    private boolean isOnDuty(UUID doctorId, UUID roomId, LocalDate date, LocalTime time) {
        return dutyShiftConfigService.shiftAt(date, time)
                .flatMap(shift -> dutyScheduleRepository.findByWorkDateAndShiftAndStaffAccountId(date, shift, doctorId))
                .map(DutySchedule::getRoomId).filter(roomId::equals).isPresent();
    }

    // UC-47: ho so da dong thi khong sua (BR-32, MSG68)
    private static void requireOpen(MedicalRecord record) {
        if (record.getStatus() != MedicalRecordStatus.OPEN) {
            throw new AppException(ErrorCode.MEDICAL_RECORD_CLOSED);
        }
    }

    // UC-47 buoc 5 (EF-01): kiem tra du lieu nhap (BR-95, BR-99, BR-100)
    private void validateRequest(SaveClinicalExaminationRequest request) {
        if (request.reasonForVisit() == null || request.reasonForVisit().strip().length() < 2) {
            throw new AppException(ErrorCode.CLINICAL_EXAMINATION_INVALID);
        }
        // kham bo phan khong bat buoc, nhung da nhap thi tu 2 ky tu (giong FE; DTO da chan toi da 2000)
        String organFinding = normalize(request.organFinding());
        if (organFinding != null && organFinding.length() < 2) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("organFinding", "TOO_SHORT"));
        }
        validateVitalSigns(request.vitalSigns());
        if (request.mode() == ClinicalExaminationSaveMode.CONTINUE) {
            String diagnosis = normalize(request.preliminaryDiagnosis());
            if (request.nextStep() == null || diagnosis == null || diagnosis.length() < 2) {
                throw new AppException(ErrorCode.PRELIMINARY_DIAGNOSIS_REQUIRED);
            }
        }
    }

    // UC-47 buoc 7 (EF-02): phai co chan doan ban dau ma ICD-10 (BR-31, BR-100)
    /**
     * Continuing needs at least one ICD-10 code, and the diagnosis text, when given, must name ICD-10 diseases:
     * the names of the selected codes as the form sends them ("name; name"), or any code or name of the catalog.
     */
    private void requireIcd10Diagnosis(SaveClinicalExaminationRequest request, List<Icd10> diagnoses, LocalDate day) {
        if (request.mode() == ClinicalExaminationSaveMode.CONTINUE && diagnoses.isEmpty()) {
            throw new AppException(ErrorCode.PRELIMINARY_DIAGNOSIS_REQUIRED);
        }
        String text = normalize(request.preliminaryDiagnosis());
        if (text == null) return;
        String selectedNames = String.join("; ", diagnoses.stream().map(Icd10::getTenicd).toList());
        boolean namesSelected = !diagnoses.isEmpty()
                && VietnameseText.fold(text).equals(VietnameseText.fold(selectedNames));
        if (!namesSelected && !icd10SearchCache.namesIcd10Diseases(text, day)) {
            throw new AppException(ErrorCode.PRELIMINARY_DIAGNOSIS_NOT_ICD10, Map.of("field", "preliminaryDiagnosis"));
        }
    }

    // UC-47: chan doan noi gioi thieu (BR-129)
    /** BR-129: required with 2–1.000 characters when referred by a health facility; dropped otherwise. */
    private static String referralDiagnosisFor(Visit visit, String diagnosis) {
        if (!visit.isReferredByHealthFacility()) return null;
        String value = normalize(diagnosis);
        if (value == null || value.length() < 2 || value.length() > 1000) {
            throw new AppException(ErrorCode.REFERRAL_DIAGNOSIS_REQUIRED);
        }
        return value;
    }

    // UC-47 buoc 5 (EF-01): kiem tra sinh hieu (BR-98)
    // Nguon khoang: ricu concept dictionary (Bennett et al., GigaScience 2023, doi:10.1093/gigascience/giad041)
    private static void validateVitalSigns(VitalSignRequest value) {
        if (value == null || !hasVitalValue(value)) throw new AppException(ErrorCode.VITAL_SIGNS_REQUIRED);
        if (!between(value.pulse(), 0, 300)
                || !between(value.temperature(), new BigDecimal("32.0"), new BigDecimal("42.0"))
                || !between(value.respiratoryRate(), 0, 120)
                || !between(value.systolicBloodPressure(), 0, 300)
                || !between(value.diastolicBloodPressure(), 0, 200)
                || !between(value.weight(), new BigDecimal("1"), new BigDecimal("500"))
                || !between(value.height(), new BigDecimal("10"), new BigDecimal("230"))
                || !between(value.spo2(), 50, 100)
                || (value.systolicBloodPressure() != null && value.diastolicBloodPressure() != null
                    && value.diastolicBloodPressure() >= value.systolicBloodPressure())) {
            throw new AppException(ErrorCode.VITAL_SIGNS_INVALID);
        }
    }

    // UC-47 (EF-03): ma ICD-10 con hieu luc, chi tiet nhat, dung gioi tinh (BR-51, BR-100, MSG110, MSG111)
    /**
     * The code must be usable on the visit day, be the most detailed level (TT 06/2026 column 26) and fit the
     * patient's sex (columns 28, 29). Main-diagnosis rules (columns 24, 25, 27) belong to the conclusion (UC-50).
     */
    private Icd10 resolveIcd10(String code, Patient patient, LocalDate day) {
        String normalized = normalize(code);
        if (normalized == null) return null;
        Icd10 icd10 = icd10Repository.findById(normalized.toUpperCase(Locale.ROOT))
                .filter(item -> item.isUsableOn(day))
                .orElseThrow(() -> new AppException(ErrorCode.ICD10_INVALID));
        if (icd10.isCoMaChiTietHon()) {
            throw new AppException(ErrorCode.ICD10_NOT_DETAILED);
        }
        if (!icd10.appliesToSex(patient.getGioitinh())) {
            throw new AppException(ErrorCode.ICD10_SEX_MISMATCH);
        }
        return icd10;
    }

    // UC-47 buoc 5: luu sinh hieu lan dau (BR-98)
    private VitalSign replaceInitialVitalSign(
            MedicalRecord record, UUID doctorId, VitalSignRequest value, Instant now) {
        vitalSignRepository.findByMedicalRecordIdAndIsInitialTrue(record.getId())
                .ifPresent(vitalSignRepository::delete);
        vitalSignRepository.flush();
        return vitalSignRepository.save(new VitalSign(
                ids.next(), now, record.getId(), true, value.pulse(), value.temperature(),
                value.respiratoryRate(), value.systolicBloodPressure(), value.diastolicBloodPressure(),
                value.weight(), value.height(), value.spo2(), value.measuredAt() == null ? now : value.measuredAt(),
                doctorId));
    }

    // UC-47 buoc 3: du lieu man kham
    private ClinicalExaminationResponse toResponse(
            AccessContext context, MedicalRecord record, ClinicalExamination examination) {
        VitalSign vital = vitalSignRepository.findByMedicalRecordIdAndIsInitialTrue(record.getId()).orElse(null);
        String measurer = vital == null ? null : staffAccountRepository.findById(vital.getMeasuredByAccountId())
                .map(StaffAccount::getFullName).orElse(null);
        VitalSignResponse vitalResponse = mapper.toVitalSignResponse(vital, measurer);
        Icd10 icd10 = examination.getKhambenhChandoanvaovienmaicd() == null ? null
                : icd10Repository.findById(examination.getKhambenhChandoanvaovienmaicd()).orElse(null);
        Patient patient = context.patient();
        Visit visit = context.visit();
        Room room = context.room();
        return new ClinicalExaminationResponse(
                visit.getId(), record.getId(), examination.getId(), examination.getVersion(), visit.getSovaovien(),
                visit.getQueueNumber(), visit.getStatus(), visit.getThoigianvaovien(), visit.getDenkhambenhluc(),
                visit.getDoituongbnLoai(), visit.getMabhyt(), visit.getInsuranceCoverageRate(),
                visit.isInsuranceCovered() ? insuranceCoverageService.scopeTotal(visit.getId()) : null,
                visit.isInsuranceCovered() ? insuranceCoverageService.coPaymentExemptionThreshold() : null,
                patient.getId(), patient.getMabenhnhan(),
                patient.getHoten(), patient.getNgaysinh(), patientGender(patient), patient.getNghenghiep(),
                patient.getDantoc(), patient.getDiachi(), room.getId(), room.getRoomCode(), room.getRoomName(),
                context.doctor().getId(), context.doctor().getFullName(), visit.getNoigioithieuLoai(),
                visit.getChandoancuanoigioithieu(), visit.getLydovaovien(),
                examination.getQuatrinhbenhly(), examination.getKhambenhToanthan(), vitalResponse,
                examination.getKhambenhBophan(),
                examination.getChandoansobo(), mapper.toIcd10Option(icd10),
                examination.getDiagnoses().stream()
                        .sorted(java.util.Comparator.comparingInt(ClinicalExaminationDiagnosis::getThuTu))
                        .map(item -> new Icd10OptionResponse(item.getMaicd(), item.getTenicd()))
                        .toList(),
                examination.getTreatmentCarePerformed(),
                historyOf(patient),
                visitRepository.findDoctorVisitHistory(patient.getId(), visit.getId()).stream()
                        .map(item -> new ClinicalExaminationResponse.VisitHistoryItem(
                                item.getVisitId(), item.getVisitedAt(), item.getReasonForVisit(), item.getDiagnosis()))
                        .toList(),
                // Da luu ket luan thi khong chi dinh them CLS nua (quyet dinh 06/12/2026).
                conclusionRepository.findByMedicalRecordId(record.getId()).isPresent()
                        ? List.of(ClinicalExaminationNextStep.CONCLUSION)
                        : List.of(ClinicalExaminationNextStep.PARACLINICAL, ClinicalExaminationNextStep.CONCLUSION),
                examination.getUpdatedAt());
    }

    // UC-47 buoc 5: gia tri de ghi log (BR-42)
    private static Map<String, Object> auditValues(Visit visit, ClinicalExamination examination, VitalSign vital) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("reasonForVisit", visit.getLydovaovien());
        values.put("referralDiagnosis", visit.getChandoancuanoigioithieu());
        values.put("presentIllness", examination.getQuatrinhbenhly());
        values.put("generalFinding", examination.getKhambenhToanthan());
        values.put("organFinding", examination.getKhambenhBophan());
        values.put("preliminaryDiagnosis", examination.getChandoansobo());
        values.put("preliminaryDiagnosisIcd10Code", examination.getKhambenhChandoanvaovienmaicd());
        values.put("treatmentCarePerformed", examination.getTreatmentCarePerformed());
        values.put("pulse", vital == null ? null : vital.getMach());
        values.put("temperature", vital == null ? null : vital.getNhietdo());
        values.put("respiratoryRate", vital == null ? null : vital.getNhiptho());
        values.put("systolicBloodPressure", vital == null ? null : vital.getHuyetapTamthu());
        values.put("diastolicBloodPressure", vital == null ? null : vital.getHuyetapTamtruong());
        values.put("weight", vital == null ? null : vital.getCannang());
        values.put("height", vital == null ? null : vital.getChieucao());
        values.put("spo2", vital == null ? null : vital.getSpo2());
        return values;
    }

    // UC-47: co it nhat 1 sinh hieu (BR-98)
    private static boolean hasVitalValue(VitalSignRequest value) {
        return value.pulse() != null || value.temperature() != null || value.respiratoryRate() != null
                || value.systolicBloodPressure() != null || value.diastolicBloodPressure() != null
                || value.weight() != null || value.height() != null || value.spo2() != null;
    }

    // UC-47: so nam trong khoang cho phep (BR-98)
    private static boolean between(Short value, int minimum, int maximum) {
        return value == null || value >= minimum && value <= maximum;
    }

    // UC-47: so thap phan nam trong khoang cho phep (BR-98)
    private static boolean between(BigDecimal value, BigDecimal minimum, BigDecimal maximum) {
        return value == null || value.compareTo(minimum) >= 0 && value.compareTo(maximum) <= 0;
    }

    // UC-47: bo khoang trang, rong thanh null
    private static String normalize(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    // UC-47 buoc 3: doi ma gioi tinh benh nhan (BR-85)
    private static String patientGender(Patient patient) {
        return switch (patient.getGioitinh()) {
            case 1 -> "Nam";
            case 2 -> "Nữ";
            default -> "Không xác định";
        };
    }

    // UC-47 buoc 2: bac si, luot kham, benh nhan da kiem tra quyen (BR-19)
    private record AccessContext(Visit visit, Patient patient, Room room, StaffAccount doctor) {
    }
}
