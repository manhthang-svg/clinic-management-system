package clinic.backend.service.impl;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import clinic.backend.dto.response.Icd10OptionResponse;
import clinic.backend.dto.response.PrescriptionPrintResponse;
import clinic.backend.entity.ClinicFacility;
import clinic.backend.entity.Patient;
import clinic.backend.entity.Prescription;
import clinic.backend.entity.PrescriptionDetail;
import clinic.backend.entity.PrescriptionDiagnosis;
import clinic.backend.entity.StaffAccount;
import clinic.backend.entity.Visit;
import clinic.backend.enums.AuditLogAction;
import clinic.backend.enums.ErrorCode;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.ClinicFacilityRepository;
import clinic.backend.repository.PrescriptionRepository;
import clinic.backend.repository.StaffAccountRepository;
import clinic.backend.security.user.StaffPrincipal;
import clinic.backend.service.AuditLogService;
import clinic.backend.service.PrescriptionPrintService;
import clinic.backend.service.impl.ConcludingVisitGuard.Context;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// UC-60: in don thuoc (BR-33, BR-52, BR-145)
/**
 * UC-60 Print Prescription: the form of TT 26/2025 Phụ lục I (BR-59-13) for an accepted prescription, printed by the
 * Doctor of the visit once the record is closed (PO 23/11/2026), right after closing or later from the record (UC-52).
 * The first print is the original; every later one carries "Bản sao".
 */
@Service
@RequiredArgsConstructor
public class PrescriptionPrintServiceImpl implements PrescriptionPrintService {

    private static final String AUDIT_ENTITY = "prescriptions";

    private final ClosedRecordPrintGuard guard;
    private final PrescriptionServiceImpl prescriptions;
    private final PrescriptionRepository prescriptionRepository;
    private final ClinicFacilityRepository clinicFacilityRepository;
    private final StaffAccountRepository staffAccountRepository;
    private final AuditLogService auditLogService;
    private final Clock clock;

    // UC-60 buoc 2: xem truoc don thuoc (BR-145)
    @Override
    @Transactional(readOnly = true)
    public PrescriptionPrintResponse printPreview(StaffPrincipal principal, UUID prescriptionId) {
        Prescription prescription = printablePrescription(prescriptionId);
        Context context = printContext(principal, prescription);
        return form(context, prescription, prescription.getPrintedAt() != null, null, null);
    }

    // UC-60 buoc 3-4: in don, lan sau la ban sao, ghi log (BR-42, BR-145)
    @Override
    @Transactional
    public PrescriptionPrintResponse preparePrint(StaffPrincipal principal, UUID prescriptionId) {
        Prescription prescription = printablePrescription(prescriptionId);
        Context context = printContext(principal, prescription);
        Instant now = clock.instant();
        boolean reprint = prescription.getPrintedAt() != null;
        if (!reprint) {
            prescription.markPrinted(now);
            prescriptionRepository.save(prescription);
        }
        // BR-59-14: every print is audited; the first one also sets printed_at.
        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("prescriptionCode", prescription.getMadonthuoc());
        audit.put("reprint", reprint);
        auditLogService.recordBusinessChange(
                principal.accountId(), AuditLogAction.PRINT, AUDIT_ENTITY, prescription.getId(),
                context.visit().getSovaovien(), audit, now);
        return form(context, prescription, reprint, now, displayName(context.doctor()));
    }

    // UC-60: don thuoc phai ton tai
    private Prescription printablePrescription(UUID prescriptionId) {
        return prescriptionRepository.findById(prescriptionId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));
    }

    // UC-60: bac si cua luot (MSG13) -> don da gui thanh cong (EF-01, MSG90) -> ho so da dong (MSG61)
    /**
     * UC-60 EF-01 refuses a prescription not sent successfully at step 1, so MSG90 comes before the closed-record
     * check (MSG61); the Doctor of the visit is checked first so another Doctor learns nothing about it.
     */
    private Context printContext(StaffPrincipal principal, Prescription prescription) {
        Context context = guard.requireDoctorOfVisit(principal, prescriptions.visitId(prescription));
        requireAccepted(prescription);
        guard.requireClosed(context);
        return context;
    }

    // UC-60 (EF-01): chi in don da duoc chap nhan (BR-47, BR-145, MSG90)
    /** UC-60 AF-01 (MSG135): only an accepted prescription is printed. */
    private static void requireAccepted(Prescription prescription) {
        if (!prescription.isPrintable()) {
            throw new AppException(ErrorCode.PRESCRIPTION_NOT_PRINTABLE,
                    Map.of("status", prescription.getLienthongStatus().name()));
        }
    }

    // UC-60 buoc 2: noi dung phieu in (BR-145)
    /**
     * BR-59-13: the data sent to the national system (diagnoses and follow-up date copied at send time, BR-59-08).
     * The form has no digital signature (out of scope, BR-47); the Doctor signs the paper by hand (TT 26 Phụ lục I).
     */
    private PrescriptionPrintResponse form(
            Context context, Prescription prescription, boolean copy, Instant printedAt, String printedBy) {
        return new PrescriptionPrintResponse(
                prescription.getId(),
                prescription.getMadonthuoc(),
                copy,
                printedAt,
                printedBy,
                facility(),
                patient(context.patient(), context.visit()),
                prescriptions.childData(context, prescription),
                diagnoses(prescription),
                lines(prescription),
                prescription.getLuuY(),
                prescription.getLoiDan(),
                prescription.getNgayTaiKham(),
                prescription.getPrescribedAt(),
                staffAccountRepository.findById(prescription.getDoctorAccountId())
                        .map(PrescriptionPrintServiceImpl::displayName)
                        .orElse(null));
    }

    // UC-60 (EF-02): thong tin co so tren phieu (BR-48)
    private PrescriptionPrintResponse.Facility facility() {
        ClinicFacility facility = clinicFacilityRepository.findCurrent()
                .orElseThrow(() -> new AppException(ErrorCode.CLINIC_FACILITY_NOT_CONFIGURED));
        return new PrescriptionPrintResponse.Facility(
                facility.getTenCskcb(), facility.getDiachi(), facility.getSodienthoai());
    }

    // UC-60 buoc 2: thong tin nguoi benh (BR-141, BR-145)
    /** BR-59-07 and TT 26 Phụ lục I: the administrative data, read from the patient and visit. */
    private static PrescriptionPrintResponse.PatientInfo patient(Patient patient, Visit visit) {
        // Chú thích 8: the patient's phone, or the accompanying person's.
        String phone = text(patient.getSodienthoai());
        return new PrescriptionPrintResponse.PatientInfo(
                patient.getHoten(),
                patient.getNgaysinh(),
                gender(patient.getGioitinh()),
                text(PrescriptionPayloadBuilder.address(patient)),
                phone != null ? phone : text(patient.getSodienthoainguoithan()),
                text(patient.getCccdSo()),
                text(patient.getHochieuSo()),
                // The insurance number as sent (BR-59-11 ma_so_bao_hiem_y_te).
                visit.isInsuranceCovered() ? text(visit.getInsuranceSocialNumber()) : null);
    }

    // UC-60 buoc 2: o gioi tinh (BR-85)
    /** The form has boxes for Nam and Nữ only; any other value leaves both empty. */
    private static String gender(short code) {
        return switch (code) {
            case 1 -> "Nam";
            case 2 -> "Nữ";
            default -> null;
        };
    }

    // UC-60 buoc 2: chan doan tren don (BR-31)
    private static List<Icd10OptionResponse> diagnoses(Prescription prescription) {
        return prescription.getDiagnoses().stream()
                .sorted(Comparator.comparingInt(PrescriptionDiagnosis::getThuTu))
                .map(diagnosis -> new Icd10OptionResponse(diagnosis.getMaicd(), diagnosis.getTenicd()))
                .toList();
    }

    // UC-60 buoc 2: cac dong thuoc (BR-145)
    private static List<PrescriptionPrintResponse.Line> lines(Prescription prescription) {
        return prescription.getDetails().stream()
                .sorted(Comparator.comparing(PrescriptionDetail::getMachidinh))
                .map(detail -> new PrescriptionPrintResponse.Line(
                        detail.getHoatchat(), detail.getTenthuocvattu(), detail.getHamluong(), detail.getDuongdung(),
                        detail.getDonvitinh(), detail.getSoluongthuocvattu().stripTrailingZeros(),
                        detail.getLieuMoiLan(), detail.getSoLanNgay(), detail.getSoNgayDung(), detail.getCachdung(),
                        detail.getYlenhthuocvattuGhichu()))
                .toList();
    }

    // UC-60 buoc 2: ten bac si kem hoc ham (BR-145)
    /** BR-59-13: the Doctor's academic title and name. */
    private static String displayName(StaffAccount account) {
        String title = text(account.getAcademicTitle());
        return title == null ? account.getFullName() : title + " " + account.getFullName();
    }

    // UC-60: rong thanh null
    private static String text(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
