package clinic.backend.service.impl;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import clinic.backend.config.properties.FollowUpProperties;
import clinic.backend.config.properties.InsuranceBillingProperties;
import clinic.backend.dto.response.DoctorQueueResponse;
import clinic.backend.entity.DutySchedule;
import clinic.backend.entity.Patient;
import clinic.backend.entity.Room;
import clinic.backend.entity.StaffAccount;
import clinic.backend.entity.StaffRoomAssignment;
import clinic.backend.entity.Visit;
import clinic.backend.enums.AccountStatus;
import clinic.backend.enums.ActivationStatus;
import clinic.backend.enums.DoctorQueueTab;
import clinic.backend.enums.DutyShift;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.Role;
import clinic.backend.enums.RoomType;
import clinic.backend.enums.VisitDoituongbnLoai;
import clinic.backend.enums.VisitStatus;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.ClinicFacilityRepository;
import clinic.backend.repository.DepartmentRepository;
import clinic.backend.repository.DutyScheduleRepository;
import clinic.backend.repository.FollowUpAppointmentRepository;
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
import clinic.backend.service.InsuranceVerificationService;
import clinic.backend.utils.UuidV7Generator;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** UC-54 View Patients Pending Conclusion: the "Chờ kết luận" tab of the Doctor's room list. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PendingConclusionQueueTest {

    // 09:00 in Vietnam on 30/10/2026 (morning shift).
    private static final Instant NOW = Instant.parse("2026-10-30T02:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2026, 10, 30);
    private static final UUID ROOM_ID = UUID.randomUUID();
    private static final UUID DOCTOR_ID = UUID.randomUUID();
    private static final StaffPrincipal DOCTOR = new StaffPrincipal(DOCTOR_ID, UUID.randomUUID());

    @Mock MedicalServiceRepository medicalServiceRepository;
    @Mock PaymentRepository paymentRepository;
    @Mock PatientRepository patientRepository;
    @Mock RoomRepository roomRepository;
    @Mock DepartmentRepository departmentRepository;
    @Mock VisitRepository visitRepository;
    @Mock VisitTransferRepository visitTransferRepository;
    @Mock StaffRoomAssignmentRepository staffRoomAssignmentRepository;
    @Mock DutyScheduleRepository dutyScheduleRepository;
    @Mock StaffAccountRepository staffAccountRepository;
    @Mock ClinicFacilityRepository clinicFacilityRepository;
    @Mock UuidV7Generator uuidV7Generator;
    @Mock FollowUpAppointmentRepository followUpAppointmentRepository;
    @Mock InsuranceVerificationService insuranceVerificationService;
    @Mock RoomQueueCounterRepository roomQueueCounterRepository;
    @Mock AuditLogService auditLogService;
    @Mock ExaminationRoomDuty examinationRoomDuty;

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private VisitServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new VisitServiceImpl(medicalServiceRepository, paymentRepository, patientRepository, roomRepository,
                departmentRepository, visitRepository, visitTransferRepository, staffRoomAssignmentRepository,
                dutyScheduleRepository, staffAccountRepository, clinicFacilityRepository,
                followUpAppointmentRepository, insuranceVerificationService, roomQueueCounterRepository,
                auditLogService, uuidV7Generator, examinationRoomDuty,
                new DutyShiftConfigServiceImpl(new ObjectMapper().findAndRegisterModules()),
                new InsuranceCoverageServiceImpl(
                        new InsuranceBillingProperties(BigDecimal.valueOf(2_340_000), BigDecimal.valueOf(15)),
                        paymentRepository, null, auditLogService, clock),
                new FollowUpValidity(new FollowUpProperties(10)),
                clock);
        doctorOnDutyInRoom();
        when(visitTransferRepository.findAllByVisitIdInAndToRoomIdOrderByTransferredAtDesc(any(), eq(ROOM_ID)))
                .thenReturn(List.of());
    }

    @Test
    void listsOnlyVisitsWaitingForConclusionThatAreNotSkipped() {
        Visit conclusion = visit(10, VisitStatus.WAITING_CONCLUSION, false);
        Visit waiting = visit(20, VisitStatus.WAITING, false);
        Visit paraclinical = visit(30, VisitStatus.WAITING_PARACLINICAL, false);
        Visit skippedConclusion = visit(40, VisitStatus.WAITING_CONCLUSION, true);
        queue(List.of(conclusion, "Chờ kết luận"), List.of(waiting, "Chờ khám"),
                List.of(paraclinical, "Chờ CLS"), List.of(skippedConclusion, "Gọi nhỡ"));

        DoctorQueueResponse response = service.getDoctorQueue(
                DOCTOR, DoctorQueueTab.WAITING_CONCLUSION, null, null, null, null, 0, 20);

        assertThat(response.waitingConclusionCount()).isEqualTo(1);
        assertThat(response.visits().content()).extracting("patientName").containsExactly("Chờ kết luận");
        assertThat(response.visits().page().totalElements()).isEqualTo(1);
    }

    @Test
    void emptyListWhenNoPatientWaitsForConclusion() {
        queue(List.of(visit(10, VisitStatus.WAITING, false), "Chờ khám"));

        DoctorQueueResponse response = service.getDoctorQueue(
                DOCTOR, DoctorQueueTab.WAITING_CONCLUSION, null, null, null, null, 0, 20);

        assertThat(response.waitingConclusionCount()).isZero();
        assertThat(response.visits().content()).isEmpty();
        assertThat(response.visits().page().totalPages()).isZero();
    }

    @Test
    void searchesPendingConclusionByPatientNameOrCodeIgnoringCase() {
        queue(List.of(visit(10, VisitStatus.WAITING_CONCLUSION, false), "Nguyễn Văn An"),
                List.of(visit(20, VisitStatus.WAITING_CONCLUSION, false), "Trần Thị Bình"));

        DoctorQueueResponse byName = service.getDoctorQueue(
                DOCTOR, DoctorQueueTab.WAITING_CONCLUSION, "  trần ", null, null, null, 0, 20);
        DoctorQueueResponse byCode = service.getDoctorQueue(
                DOCTOR, DoctorQueueTab.WAITING_CONCLUSION, "bn-nguyễn", null, null, null, 0, 20);

        assertThat(byName.visits().content()).extracting("patientName").containsExactly("Trần Thị Bình");
        assertThat(byCode.visits().content()).extracting("patientName").containsExactly("Nguyễn Văn An");
        // The tab count is not narrowed by the search.
        assertThat(byName.waitingConclusionCount()).isEqualTo(2);
    }

    @Test
    void pagesThePendingConclusionList() {
        queue(List.of(visit(10, VisitStatus.WAITING_CONCLUSION, false), "BN 1"),
                List.of(visit(20, VisitStatus.WAITING_CONCLUSION, false), "BN 2"),
                List.of(visit(30, VisitStatus.WAITING_CONCLUSION, false), "BN 3"));

        DoctorQueueResponse secondPage = service.getDoctorQueue(
                DOCTOR, DoctorQueueTab.WAITING_CONCLUSION, null, null, null, null, 1, 2);

        assertThat(secondPage.visits().content()).hasSize(1);
        assertThat(secondPage.visits().page().totalElements()).isEqualTo(3);
        assertThat(secondPage.visits().page().totalPages()).isEqualTo(2);
    }

    @Test
    void doctorWithoutAnExaminationRoomCannotSeeTheList() {
        when(staffRoomAssignmentRepository.findByStaffAccountIdAndRemovedAtIsNull(DOCTOR_ID))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getDoctorQueue(
                DOCTOR, DoctorQueueTab.WAITING_CONCLUSION, null, null, null, null, 0, 20))
                .isInstanceOfSatisfying(AppException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.ROOM_ASSIGNMENT_REQUIRED));
    }

    @Test
    void accountThatIsNotADoctorIsDenied() {
        StaffAccount cashier = StaffAccount.builder().id(DOCTOR_ID).fullName("Thu Ngân")
                .role(Role.CASHIER).status(AccountStatus.ACTIVE).build();
        when(staffAccountRepository.findById(DOCTOR_ID)).thenReturn(Optional.of(cashier));

        assertThatThrownBy(() -> service.getDoctorQueue(
                DOCTOR, DoctorQueueTab.WAITING_CONCLUSION, null, null, null, null, 0, 20))
                .isInstanceOfSatisfying(AppException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.ACCESS_DENIED));
    }

    @SafeVarargs
    private void queue(List<Object>... visitAndName) {
        List<Visit> visits = java.util.Arrays.stream(visitAndName).map(pair -> (Visit) pair.get(0)).toList();
        List<Patient> patients = java.util.Arrays.stream(visitAndName)
                .map(pair -> patient(((Visit) pair.get(0)).getPatientId(), (String) pair.get(1))).toList();
        when(visitRepository.findAllByRoomIdAndQueueDateAndStatusIn(ROOM_ID, TODAY, List.of(
                VisitStatus.WAITING, VisitStatus.IN_EXAMINATION, VisitStatus.WAITING_PARACLINICAL,
                VisitStatus.WAITING_CONCLUSION))).thenReturn(visits);
        when(patientRepository.findAllById(any())).thenReturn(patients);
    }

    private void doctorOnDutyInRoom() {
        Room room = new Room(ROOM_ID, NOW, UUID.randomUUID(), null, "PK01", "Phòng PK01", "Tầng 1",
                RoomType.EXAMINATION, ActivationStatus.ACTIVE);
        StaffAccount doctor = StaffAccount.builder().id(DOCTOR_ID).fullName("Nguyễn Văn Bác")
                .role(Role.DOCTOR).status(AccountStatus.ACTIVE).build();
        DutySchedule schedule = mock(DutySchedule.class);
        when(schedule.getRoomId()).thenReturn(ROOM_ID);
        when(staffAccountRepository.findById(DOCTOR_ID)).thenReturn(Optional.of(doctor));
        when(staffRoomAssignmentRepository.findByStaffAccountIdAndRemovedAtIsNull(DOCTOR_ID)).thenReturn(Optional.of(
                new StaffRoomAssignment(UUID.randomUUID(), DOCTOR_ID, ROOM_ID, NOW, null, null, null, 0L)));
        when(roomRepository.findById(ROOM_ID)).thenReturn(Optional.of(room));
        when(dutyScheduleRepository.findByWorkDateAndShiftAndStaffAccountId(TODAY, DutyShift.MORNING, DOCTOR_ID))
                .thenReturn(Optional.of(schedule));
    }

    private static Visit visit(int queueNumber, VisitStatus status, boolean skipped) {
        Visit visit = mock(Visit.class);
        when(visit.getId()).thenReturn(UUID.randomUUID());
        when(visit.getPatientId()).thenReturn(UUID.randomUUID());
        when(visit.getQueueNumber()).thenReturn(queueNumber);
        when(visit.getDoituongbnLoai()).thenReturn(VisitDoituongbnLoai.DV);
        when(visit.getLydovaovien()).thenReturn("Đau đầu");
        when(visit.getThoigianvaovien()).thenReturn(NOW.minusSeconds(3_600 - queueNumber));
        when(visit.getStatus()).thenReturn(status);
        when(visit.isSkipped()).thenReturn(skipped);
        when(visit.getSkippedAt()).thenReturn(skipped ? NOW.minusSeconds(60) : null);
        when(visit.getDoctorAccountId()).thenReturn(DOCTOR_ID);
        return visit;
    }

    private static Patient patient(UUID id, String name) {
        Patient patient = mock(Patient.class);
        when(patient.getId()).thenReturn(id);
        when(patient.getHoten()).thenReturn(name);
        when(patient.getMabenhnhan()).thenReturn("BN-" + name);
        when(patient.getNgaysinh()).thenReturn(LocalDate.of(1990, 1, 1));
        when(patient.getGioitinh()).thenReturn((short) 1);
        return patient;
    }
}
