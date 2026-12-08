package clinic.backend.dto.request;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// UC-67: request luu ket qua CLS (BR-102 -> BR-105)
/**
 * UC-67 steps 3 and 5: the result form as the technician filled it, for a draft or a submission.
 * Lab results use {@code receivedAt}, {@code values} (lab parameter code → value as typed) and {@code conclusion}
 * ("Nhận xét"). Imaging and functional results use the descriptive fields. Fields of the other kind are ignored.
 * ASSUMPTION: the length limits follow BR-99 free-text limits until the SRS states them for UC-67.
 */
public record SaveParaclinicalResultRequest(
        // UC-67: gio lay / nhan mau (BR-104)
        Instant receivedAt,

        // UC-67: gia tri chi so (BR-103, BR-134)
        @Size(max = 200, message = "Tối đa 200 chỉ số")
        Map<@NotBlank @Size(max = 50) String, @Size(max = 255, message = "Kết quả không được vượt quá 255 ký tự") String> values,

        // UC-67: ket luan (BR-102)
        @Size(max = 2000, message = "Kết luận không được vượt quá 2.000 ký tự")
        String conclusion,

        // UC-67: ky thuat (BR-102)
        @Size(max = 4000, message = "Kỹ thuật không được vượt quá 4.000 ký tự")
        String technique,

        // UC-67: mo ta (BR-102)
        // mo ta ket qua: 1 o tu do, khong gioi han ky tu (cot kqcls_mota la TEXT)
        String description,

        // UC-67: cac phan mo ta (BR-102)
        @Size(max = 50, message = "Tối đa 50 mục mô tả")
        Map<@NotBlank @Size(max = 50) String, @Size(max = 2000, message = "Mỗi mục mô tả không được vượt quá 2.000 ký tự") String> sections,

        // UC-67: bac si doc ket qua (BR-102)
        @Size(max = 255, message = "Tên bác sĩ đọc kết quả không được vượt quá 255 ký tự")
        String readingDoctor,

        // UC-67: chu thich anh (BR-105)
        // chu thich anh: id anh -> chu thich (anh da tai len rieng qua /images)
        @Size(max = 10, message = "Tối đa 10 ảnh")
        Map<UUID, @Size(max = 255, message = "Chú thích ảnh không được vượt quá 255 ký tự") String> imageCaptions
) {
}
