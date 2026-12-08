package clinic.backend.entity;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

// UC-67: anh ket qua noi soi, sieu am (BR-105)
/**
 * One image of an imaging or functional result (VI.2.9). Lab results have no images (V54).
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "imaging_result_images")
public class ImagingResultImage extends UuidEntity {

    @Column(name = "imaging_result_id", nullable = false, updatable = false)
    private UUID imagingResultId;

    /** CV 365 VI.2.9. */
    @Column(name = "hinhanh", nullable = false, length = 1024)
    private String hinhanh;

    @Column(name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column(name = "mime_type", nullable = false, length = 100)
    private String mimeType;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "file_sha256", nullable = false, length = 64)
    private String fileSha256;

    @Column(name = "uploaded_by_account_id", nullable = false)
    private UUID uploadedByAccountId;

    @Column(name = "uploaded_at", nullable = false)
    private Instant uploadedAt;

    /** Position on the printed slip, unique within a result (V32). */
    @Column(name = "display_order")
    private Integer displayOrder;

    /** Caption under the printed image, for example the endoscopy site (V32). */
    @Column(name = "caption", length = 255)
    private String caption;

    // UC-67: anh ket qua noi soi, sieu am (BR-105)
    private ImagingResultImage(UUID id) {
        super(id);
    }

    // UC-67: them anh (BR-105)
    /** UC-67: an image uploaded by the technician; {@code hinhanh} is its HTTPS address in the file storage. */
    public static ImagingResultImage uploaded(
            UUID id, UUID imagingResultId, String url, String fileName, String mimeType, String sha256,
            UUID uploadedByAccountId, Instant uploadedAt, int displayOrder, String caption) {
        ImagingResultImage image = new ImagingResultImage(id);
        image.imagingResultId = Objects.requireNonNull(imagingResultId, "imagingResultId");
        image.hinhanh = Objects.requireNonNull(url, "url");
        image.fileName = Objects.requireNonNull(fileName, "fileName");
        image.mimeType = Objects.requireNonNull(mimeType, "mimeType");
        image.fileSha256 = Objects.requireNonNull(sha256, "sha256");
        image.uploadedByAccountId = Objects.requireNonNull(uploadedByAccountId, "uploadedByAccountId");
        image.uploadedAt = Objects.requireNonNull(uploadedAt, "uploadedAt");
        image.displayOrder = displayOrder;
        image.caption = caption;
        return image;
    }

    // UC-67: doi chu thich anh (BR-105)
    public void changeCaption(String caption) {
        this.caption = caption;
    }
}
