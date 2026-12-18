package clinic.backend.service.impl;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

import clinic.backend.dto.request.InsuranceVerificationRequest;
import clinic.backend.dto.response.InsuranceVerificationResponse;
import clinic.backend.entity.Patient;
import clinic.backend.service.HealthInsurancePortal;
import clinic.backend.enums.ErrorCode;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.PatientRepository;
import clinic.backend.service.InsuranceVerificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// UC-74: xac minh the BHYT (BR-13, BR-50)
@Service
@RequiredArgsConstructor
public class InsuranceVerificationServiceImpl implements InsuranceVerificationService {

    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final HealthInsurancePortal portal;
    private final PatientRepository patientRepository;
    private final Clock clock;

    // UC-74: Tra cứu thẻ và đối chiếu chủ thẻ trong transaction chỉ đọc.
    @Override
    @Transactional(readOnly = true)
    public InsuranceVerificationResponse verify(InsuranceVerificationRequest request) {
        // Dùng patientId để lấy hồ sơ bệnh nhân làm căn cứ đối chiếu với dữ liệu trên thẻ.
        Patient patient = patientRepository.findById(request.patientId())
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_NOT_FOUND));
        // Chuẩn hóa mã đã nhập rồi lấy mã BHXH 10 chữ số dùng để tra cổng BHYT.
        String submittedCode = request.insuranceCode().strip().toUpperCase();
        String socialInsuranceNumber = socialInsuranceNumberOf(submittedCode);
        // Tìm thẻ theo mã BHXH. Nếu không tìm thấy, trả INVALID với lý do NOT_FOUND.
        HealthInsurancePortal.Result card = portal.lookup(socialInsuranceNumber).orElse(null);
        if (card == null) {
            return invalidResponse(submittedCode, socialInsuranceNumber);
        }

        // Kiểm tra mã phản hồi, trạng thái thẻ và hạn thẻ theo ngày của phòng khám.
        // Ngày bắt đầu và ngày kết thúc đều nằm trong khoảng hiệu lực.
        LocalDate today = LocalDate.now(clock.withZone(CLINIC_ZONE));
        if (!"00".equals(card.resultCode()) || card.status() != 1
                || today.isBefore(card.validFrom()) || today.isAfter(card.validTo())) {
            return toResponse("INVALID", submittedCode, card, null, false);
        }

        // Cả hai cách đối chiếu đều yêu cầu họ tên và ngày sinh khớp.
        // Ngày sinh được so theo độ chi tiết cổng cung cấp: đủ ngày, chỉ năm hoặc năm và tháng.
        boolean compareByIdentity = hasText(card.identityNumber()) && hasText(patient.getCccdSo());
        boolean nameMatches = normalizeName(card.fullName()).equalsIgnoreCase(normalizeName(patient.getHoten()));
        boolean dateOfBirthMatches = dateOfBirthMatches(card, patient.getNgaysinh());
        boolean ownerMatches;
        String verificationMethod;
        // Có CCCD ở cả hai nguồn ho so va bhxh thì so thêm CCCD. Nếu thiếu ở một bên thì so thêm giới tính.
        if (compareByIdentity) {
            verificationMethod = "IDENTITY";
            ownerMatches = card.identityNumber().equals(patient.getCccdSo())
                    && nameMatches && dateOfBirthMatches;
        } else {
            verificationMethod = "DEMOGRAPHIC";
            ownerMatches = nameMatches && dateOfBirthMatches && card.gender() == patient.getGioitinh();
        }

        // Thẻ còn hiệu lực nhưng thông tin chủ thẻ khác hồ sơ bệnh nhân thì trả MISMATCH.
        if (!ownerMatches) {
            return toResponse("MISMATCH", submittedCode, card, verificationMethod,
                    "DEMOGRAPHIC".equals(verificationMethod));
        }

        // Trả thông tin thẻ hợp lệ. Đối chiếu theo thông tin nhân khẩu cần lễ tân kiểm tra trực tiếp.
        return toResponse("VALID", submittedCode, card, verificationMethod,
                "DEMOGRAPHIC".equals(verificationMethod));
    }

    // UC-74 buoc 2-3 (EF-01): lay ma so BHXH 10 so tu ma the (BR-50)
    public static String socialInsuranceNumberOf(String insuranceCode) {
        String normalized = insuranceCode == null ? "" : insuranceCode.strip().toUpperCase();
        if (normalized.matches("[0-9]{10}")) {
            return normalized;
        }
        if (normalized.matches("[A-Z]{2}[0-9]{13}")) {
            return normalized.substring(5);
        }
        throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED);
    }

    // UC-74 buoc 6: so ngay sinh tren the voi ho so (BR-13)
    private static boolean dateOfBirthMatches(HealthInsurancePortal.Result card, LocalDate patientDate) {
        String value = card.dateOfBirth();
        if (patientDate == null || value == null || !value.matches("[0-9]{8}")) {
            return false;
        }
        String patient = patientDate.toString().replace("-", "");
        return switch (card.dateOfBirthType()) {
            case 0 -> value.equals(patient);
            case 1 -> value.substring(0, 4).equals(patient.substring(0, 4));
            case 2 -> value.substring(0, 6).equals(patient.substring(0, 6));
            default -> false;
        };
    }

    // UC-74 buoc 6: chuan hoa ho ten de so sanh (BR-13)
    private static String normalizeName(String value) {
        return value == null ? "" : value.strip().replaceAll("\\s+", " ");
    }

    // UC-74: chuoi co noi dung
    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    // UC-74 (EF-02, EF-04): the khong hop le / cong khong tra loi (BR-13)
    private static InsuranceVerificationResponse invalidResponse(String submittedCode, String socialNumber) {
        return new InsuranceVerificationResponse(
                "INVALID", submittedCode, socialNumber, "NOT_FOUND", false, null, null,
                null, false, null, null, null, null, null, null, null, null, null);
    }

    // UC-74 buoc 7: ket qua xac minh tra ve man hinh
    private static InsuranceVerificationResponse toResponse(
            String verificationStatus, String submittedCode, HealthInsurancePortal.Result card,
            String verificationMethod, boolean manualReviewRequired) {
        return new InsuranceVerificationResponse(
                verificationStatus, submittedCode, card.socialInsuranceNumber(), card.resultCode(), card.status() == 1,
                card.cardNumber(), card.identityNumber(), verificationMethod, manualReviewRequired, card.fullName(),
                displayDateOfBirth(card.dateOfBirth(), card.dateOfBirthType()),
                card.dateOfBirthType(), card.gender(), card.coverageRate(), card.validFrom(), card.validTo(),
                card.primaryCareFacilityCode(), card.primaryCareFacilityName());
    }

    // UC-74 buoc 4: ngay sinh theo loai cong tra ve
    private static String displayDateOfBirth(String value, short type) {
        if (value == null || !value.matches("[0-9]{8}")) return value;
        return switch (type) {
            case 0 -> value.substring(0, 4) + "-" + value.substring(4, 6) + "-" + value.substring(6, 8);
            case 1 -> value.substring(0, 4);
            case 2 -> value.substring(0, 4) + "-" + value.substring(4, 6);
            default -> value;
        };
    }
}
