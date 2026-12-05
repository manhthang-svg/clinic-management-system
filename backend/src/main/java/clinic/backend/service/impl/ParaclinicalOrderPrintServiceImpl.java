package clinic.backend.service.impl;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import clinic.backend.dto.response.ParaclinicalOrderPrintResponse;
import clinic.backend.entity.ClinicFacility;
import clinic.backend.entity.MedicalRecord;
import clinic.backend.entity.ParaclinicalOrder;
import clinic.backend.entity.ParaclinicalOrderDetail;
import clinic.backend.entity.Payment;
import clinic.backend.entity.Patient;
import clinic.backend.entity.Room;
import clinic.backend.entity.Visit;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.ParaclinicalOrderDetailStatus;
import clinic.backend.enums.ParaclinicalOrderStatus;
import clinic.backend.enums.PaymentStatus;
import clinic.backend.enums.PaymentType;
import clinic.backend.enums.VisitDoituongbnLoai;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.ClinicFacilityRepository;
import clinic.backend.repository.DepartmentRepository;
import clinic.backend.repository.MedicalRecordRepository;
import clinic.backend.repository.MedicalServiceRepository;
import clinic.backend.repository.ParaclinicalOrderRepository;
import clinic.backend.repository.PatientRepository;
import clinic.backend.repository.PaymentRepository;
import clinic.backend.repository.RoomRepository;
import clinic.backend.repository.ServiceGroupRepository;
import clinic.backend.repository.StaffAccountRepository;
import clinic.backend.repository.VisitRepository;
import clinic.backend.service.ParaclinicalOrderPrintService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// UC-50: in phieu chi dinh CLS (BR-26, BR-28, BR-120)
/**
 * UC-50: one sheet per performing room with the room and its location (BR-50-04), printed by the Doctor of the order.
 */
@Service
@RequiredArgsConstructor
public class ParaclinicalOrderPrintServiceImpl implements ParaclinicalOrderPrintService {

    private final ParaclinicalOrderRepository paraclinicalOrderRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final VisitRepository visitRepository;
    private final PatientRepository patientRepository;
    private final RoomRepository roomRepository;
    private final DepartmentRepository departmentRepository;
    private final MedicalServiceRepository medicalServiceRepository;
    private final ServiceGroupRepository serviceGroupRepository;
    private final StaffAccountRepository staffAccountRepository;
    private final ClinicFacilityRepository clinicFacilityRepository;
    private final PaymentRepository paymentRepository;
    private final Clock clock;

    // UC-50 buoc 2-5: kiem tra quyen va tao phieu in (BR-26, BR-28, BR-120)
    @Override
    @Transactional(readOnly = true)
    public ParaclinicalOrderPrintResponse preparePrint(UUID doctorAccountId, UUID orderId) {
        Instant now = clock.instant();

        // 1. The order of a visit of this Doctor (BR-50-07, EF-01, EF-02)
        ParaclinicalOrder order = paraclinicalOrderRepository.findById(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_FOUND));
        MedicalRecord medicalRecord = medicalRecordRepository.findById(order.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_FOUND));
        Visit visit = visitRepository.findById(medicalRecord.getVisitId())
                .orElseThrow(() -> new AppException(ErrorCode.VISIT_NOT_FOUND));
        if (!doctorAccountId.equals(order.getDoctorAccountId()) && !doctorAccountId.equals(visit.getDoctorAccountId())) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
        return slip(order, visit, now);
    }

    // Thu ngan in phieu chi dinh cua phieu thu CLS da thu: luc nay dich vu da duoc xep phong (BR-28).
    @Override
    @Transactional(readOnly = true)
    public ParaclinicalOrderPrintResponse preparePrintForReceipt(UUID paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new AppException(ErrorCode.PAYMENT_NOT_FOUND));
        if (payment.getType() != PaymentType.PARACLINICAL_FEE) {
            throw new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_FOUND);
        }
        if (payment.getStatus() != PaymentStatus.PAID && payment.getStatus() != PaymentStatus.FEE_EXEMPT) {
            throw new AppException(ErrorCode.PAYMENT_NOT_PAID);
        }
        ParaclinicalOrder order = paraclinicalOrderRepository.findByPaymentId(paymentId)
                .orElseThrow(() -> new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_FOUND));
        MedicalRecord medicalRecord = medicalRecordRepository.findById(order.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_FOUND));
        Visit visit = visitRepository.findById(medicalRecord.getVisitId())
                .orElseThrow(() -> new AppException(ErrorCode.VISIT_NOT_FOUND));
        return slip(order, visit, clock.instant());
    }

    private ParaclinicalOrderPrintResponse slip(ParaclinicalOrder order, Visit visit, Instant now) {

        // 2. BR-50-05: cancelled and abandoned services are left out; nothing left means nothing to print (EF-03)
        List<ParaclinicalOrderDetail> printable = order.getDetails().stream()
                .filter(detail -> detail.getStatus() != ParaclinicalOrderDetailStatus.CANCELLED
                        && detail.getStatus() != ParaclinicalOrderDetailStatus.ABANDONED)
                .sorted(Comparator.comparing(ParaclinicalOrderDetail::getMachidinh))
                .toList();
        if (order.getStatus() == ParaclinicalOrderStatus.CANCELLED || printable.isEmpty()) {
            throw new AppException(ErrorCode.PARACLINICAL_ORDER_NOT_PRINTABLE, Map.of("sophieu", order.getSophieu()));
        }

        List<ParaclinicalOrderPrintResponse.Sheet> sheets = buildSheets(printable);

        // 3. The print is not logged and every print is the same slip (no reprint mark).
        Room orderingRoom = roomRepository.findById(visit.getRoomId()).orElse(null);
        String orderingDepartment = orderingRoom == null ? null : departmentRepository
                .findById(orderingRoom.getDepartmentId())
                .map(department -> department.getDepartmentName())
                .orElse(null);
        String doctorName = staffAccountRepository.findById(order.getDoctorAccountId())
                .map(account -> displayName(account.getAcademicTitle(), account.getFullName()))
                .orElse(null);

        return new ParaclinicalOrderPrintResponse(
                order.getId(), order.getSophieu(), false, now, facility(), patient(visit),
                orderingDepartment, order.getNoichidinh(), order.getChandoansobo(), order.getMucdochidinh(),
                order.getCreatedAt(), doctorName, sheets);
    }

    // UC-50 buoc 3: gom dich vu theo phong, bo dich vu da huy (BR-28)
    /**
     * BR-50-04: one sheet per chosen room, ordered by room code. A line without a room (AF-03) is grouped by its
     * service group and printed last.
     */
    private List<ParaclinicalOrderPrintResponse.Sheet> buildSheets(List<ParaclinicalOrderDetail> printable) {
        Map<String, SheetDraft> drafts = new LinkedHashMap<>();
        for (ParaclinicalOrderDetail detail : printable) {
            Room room = detail.getRoomId() == null ? null : roomRepository.findById(detail.getRoomId()).orElse(null);
            UUID groupId = room != null ? room.getServiceGroupId() : medicalServiceRepository
                    .findById(detail.getServiceId())
                    .map(service -> service.getServiceGroupId())
                    .orElse(null);
            String key = room != null ? "room:" + room.getId() : "group:" + groupId;
            drafts.computeIfAbsent(key, ignored -> new SheetDraft(room, groupName(groupId), new ArrayList<>()))
                    .services()
                    .add(new ParaclinicalOrderPrintResponse.Service(
                            detail.getMachidinh(), detail.getTenchidinh(), detail.getSoluong()));
        }

        List<SheetDraft> ordered = drafts.values().stream()
                .sorted(Comparator
                        .comparing((SheetDraft draft) -> draft.room() == null)
                        .thenComparing(draft -> draft.room() == null ? "" : draft.room().getRoomCode())
                        .thenComparing(draft -> draft.serviceGroupName() == null ? "" : draft.serviceGroupName()))
                .toList();
        List<ParaclinicalOrderPrintResponse.Sheet> sheets = new ArrayList<>();
        for (int i = 0; i < ordered.size(); i++) {
            SheetDraft draft = ordered.get(i);
            ParaclinicalOrderPrintResponse.Room room = draft.room() == null ? null
                    : new ParaclinicalOrderPrintResponse.Room(
                            draft.room().getRoomCode(), draft.room().getRoomName(), draft.room().getLocation());
            sheets.add(new ParaclinicalOrderPrintResponse.Sheet(
                    i + 1, ordered.size(), room, draft.serviceGroupName(), List.copyOf(draft.services())));
        }
        return sheets;
    }

    // UC-50 buoc 3: 1 to phieu theo phong
    private record SheetDraft(
            Room room, String serviceGroupName, List<ParaclinicalOrderPrintResponse.Service> services) {
    }

    // UC-50 buoc 3: ten nhom dich vu khi chua co phong (BR-26)
    private String groupName(UUID groupId) {
        return groupId == null ? null : serviceGroupRepository.findById(groupId)
                .map(group -> group.getServiceGroupName())
                .orElse(null);
    }

    // UC-50 buoc 4 (EF-04): thong tin co so in tren phieu (BR-48)
    private ParaclinicalOrderPrintResponse.Facility facility() {
        ClinicFacility facility = clinicFacilityRepository.findCurrent()
                .orElseThrow(() -> new AppException(ErrorCode.CLINIC_FACILITY_NOT_CONFIGURED));
        return new ParaclinicalOrderPrintResponse.Facility(
                facility.getTenCskcb(), facility.getDiachi(), facility.getSodienthoai());
    }

    // UC-50 buoc 4: thong tin benh nhan tren phieu
    private ParaclinicalOrderPrintResponse.PatientInfo patient(Visit visit) {
        Patient patient = patientRepository.findById(visit.getPatientId())
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_NOT_FOUND));
        LocalDate birthDate = patient.getNgaysinh();
        Integer age = birthDate == null ? null : Period.between(birthDate, LocalDate.now(clock)).getYears();
        boolean insured = visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT;
        return new ParaclinicalOrderPrintResponse.PatientInfo(
                patient.getHoten(),
                birthDate == null ? null : birthDate.getYear(),
                age,
                gender(patient.getGioitinh()),
                patient.getDiachi(),
                patient.getMabenhnhan(),
                visit.getSovaovien(),
                visit.getDoituongbnLoai(),
                insured ? visit.getMabhyt() : null,
                birthDate,
                insured ? visit.getTungaybhyt() : null,
                insured ? visit.getDenngaybhyt() : null);
    }

    // UC-50 buoc 4: nhan gioi tinh (BR-85)
    private static String gender(short code) {
        return switch (code) {
            case 1 -> "Nam";
            case 2 -> "Nữ";
            default -> "Khác";
        };
    }

    // UC-50 buoc 4: ten bac si kem hoc ham
    private static String displayName(String academicTitle, String fullName) {
        return academicTitle == null || academicTitle.isBlank() ? fullName : academicTitle.strip() + " " + fullName;
    }
}
