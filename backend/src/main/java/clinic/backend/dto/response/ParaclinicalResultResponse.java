package clinic.backend.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import clinic.backend.enums.ResultForm;
import com.fasterxml.jackson.annotation.JsonProperty;

// UC-55, UC-67, UC-68: response phieu ket qua CLS (BR-29, BR-102, BR-103)
/**
 * UC-67 step 2: an ordered paraclinical service with its result form, as the result page reads it.
 *
 * @param id           the ordered service (paraclinical order detail)
 * @param kind         LAB, IMAGING or FUNCTIONAL
 * @param status       IN_PROGRESS, PERFORMED (waiting for its result) or COMPLETED
 * @param isPerformer  true when the signed-in technician performed the service and may edit its result (EF-03)
 * @param parameters   lab parameters of the service, empty for descriptive results
 * @param result       the saved draft or submitted result, null before the first save
 * @param registrationCode visit registration code printed on the slip (UC-68 step 2)
 * @param clinic       header of the printed slip (UC-77); null while the clinic facility is not configured
 */
public record ParaclinicalResultResponse(
        UUID id,
        String orderCode,
        ResultForm printForm,
        String kind,
        String section,
        String serviceCode,
        String serviceName,
        String orderingDoctor,
        String orderingRoom,
        String department,
        String performingDepartment,
        String priority,
        Patient patient,
        String diagnosis,
        String clinicalNote,
        String symptoms,
        Screening screening,
        Instant orderedAt,
        Instant performedAt,
        String status,
        Performer performer,
        @JsonProperty("isPerformer") boolean isPerformer,
        List<Parameter> parameters,
        Result result,
        int printCount,
        String registrationCode,
        Clinic clinic,
        List<SiblingService> siblingServices
) {

    // UC-55, UC-67, UC-68: dich vu khac cung phieu
    public record SiblingService(
            UUID id,
            String orderCode,
            String serviceName,
            String serviceCode,
            ResultForm printForm,
            String status,
            UUID roomId,
            boolean isCurrentRoom
    ) {}

    // UC-55, UC-67, UC-68: co so in tren phieu (BR-48)
    /** TBD: the parent agency ("Sở Y tế …") is not a facility field yet, so it is not printed. */
    public record Clinic(String name, String address, String phone) {
    }

    // UC-55, UC-67, UC-68: benh nhan
    public record Patient(String code, String name, Integer age, String gender, short sex, String address,
                          String coverage, String insuranceNumber, String ethnicity, String phone) {
    }

    // UC-55, UC-67, UC-68: sang loc truoc chup MRI
    public record Screening(String metalImplant, String priorResults) {
    }

    // UC-55, UC-67, UC-68: KTV thuc hien (BR-29)
    public record Performer(UUID id, String name) {
    }

    // UC-55, UC-67, UC-68: 1 chi so (BR-103)
    /**
     * A lab parameter with its reference range in force; {@code ref} is null when no range applies.
     * {@code allowedValues} are the codes a QUALITATIVE result may take, empty for other value types.
     */
    public record Parameter(String code, String name, String unit, String valueType, String group, boolean required,
                            Reference ref, List<String> allowedValues) {
    }

    // UC-55, UC-67, UC-68: khoang tham chieu (BR-133)
    /** RANGE (low–high), UPPER (normal below high), LOWER (normal above low), QUALITATIVE or TEXT. */
    public record Reference(String type, BigDecimal low, BigDecimal high, List<String> normal, String text) {
    }

    // UC-55, UC-67, UC-68: ket qua (BR-29)
    public record Result(
            String status,
            Instant savedAt,
            Instant submittedAt,
            Instant receivedAt,
            Map<String, String> values,
            Map<String, String> interpretations,
            String conclusion,
            String technique,
            String description,
            Map<String, String> sections,
            String readingDoctor,
            List<ResultFile> files
    ) {
    }

    // UC-55, UC-67, UC-68: 1 anh ket qua (BR-105)
    /** UC-67: an image attached to an imaging or functional result. */
    public record ResultFile(UUID id, String name, String type, Long size, String url, String caption) {
    }
}
