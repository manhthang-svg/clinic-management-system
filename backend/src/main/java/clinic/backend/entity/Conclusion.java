package clinic.backend.entity;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import java.util.UUID;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

// UC-56, UC-58: ket luan kham (BR-31, BR-106)
/**
 * The conclusion of a medical record (export group III).
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "conclusions", uniqueConstraints = {
        @UniqueConstraint(name = "uq_conclusions_medical_record_id", columnNames = "medical_record_id")
})
public class Conclusion extends VersionedEntity {

    @Column(name = "medical_record_id", nullable = false)
    private UUID medicalRecordId;

    @Column(name = "doctor_account_id", nullable = false)
    private UUID doctorAccountId;

    /** CV 365 III.13. */
    @Column(name = "chandoan", nullable = false)
    private String chandoan;

    /**
     * CV 365 III.14: the main code then the secondary codes in order, separated by ";" (e.g. "J02.0;B87.0").
     * Kept in step with {@link #maicd} and the secondary diagnoses; never entered by hand.
     */
    @Column(name = "chandoan_ma", length = 255)
    private String chandoanMa;

    /** CV 365 III.19. */
    @Column(name = "maicd", nullable = false, length = 10)
    private String maicd;

    /** CV 365 III.20. */
    @Column(name = "tenicd", nullable = false, length = 255)
    private String tenicd;

    /** CV 365 III.28. */
    @Column(name = "huongdieutri", nullable = false)
    private String huongdieutri;

    /** CV 365 III.25. */
    @Column(name = "tomtat")
    private String tomtat;

    /** CV 365 III.31.1: optional free text (V63); rows before V63 hold the former labels Khỏi, Đỡ, …. */
    @Column(name = "ketquadieutri")
    private String ketquadieutri;

    /** CV 365 III.31.2. */
    @Column(name = "loidanbacsi", nullable = false)
    private String loidanbacsi;

    /** CV 365 III.11, III.31.4. */
    @Column(name = "ngayravien")
    private LocalDate ngayravien;

    /** CV 365 III.23. */
    @Column(name = "ghichu")
    private String ghichu;

    @Column(name = "concluded_at", nullable = false)
    private Instant concludedAt;

    @Getter(AccessLevel.NONE)
    @OneToMany(mappedBy = "conclusion", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ConclusionSecondaryDiagnosis> secondaryDiagnoses = new ArrayList<>();

    // UC-56: benh kem theo (BR-31, BR-106)
    public List<ConclusionSecondaryDiagnosis> getSecondaryDiagnoses() {
        return Collections.unmodifiableList(secondaryDiagnoses);
    }

    // UC-56, UC-58: ket luan kham (BR-31, BR-106)
    public Conclusion(UUID id, Instant createdAt, UUID medicalRecordId) {
        super(id, createdAt);
        this.medicalRecordId = medicalRecordId;
    }

    // UC-56 buoc 7: luu noi dung ket luan (BR-31, BR-106)
    /** UC-56 step 7: the conclusion as the Doctor saved it; the record stays open. */
    public void record(
            UUID doctorAccountId, String chandoan, String maicd, String tenicd, String huongdieutri,
            String ketquadieutri, String loidanbacsi, String tomtat, String ghichu, Instant now) {
        this.doctorAccountId = doctorAccountId;
        this.chandoan = chandoan;
        this.maicd = maicd;
        this.tenicd = tenicd;
        this.huongdieutri = huongdieutri;
        this.ketquadieutri = ketquadieutri;
        this.loidanbacsi = loidanbacsi;
        this.tomtat = tomtat;
        this.ghichu = ghichu;
        this.concludedAt = now;
        refreshDiagnosisCodes();
        touch(now);
    }

    // UC-58 buoc 5: ghi thoi diem ra vien khi dong ho so (BR-32)
    /** UC-58 BR-58-05: the outpatient visit ends when the record is closed (CV 365 III.31.4). */
    public void discharge(LocalDate ngayravien, Instant now) {
        this.ngayravien = ngayravien;
        touch(now);
    }

    // UC-56 buoc 7: thay benh kem theo (BR-31, BR-106)
    /** Replaces the secondary diagnoses, in the order given (thu_tu from 1). */
    public void replaceSecondaryDiagnoses(List<ConclusionSecondaryDiagnosis> values) {
        secondaryDiagnoses.clear();
        secondaryDiagnoses.addAll(values);
        refreshDiagnosisCodes();
    }

    // UC-56 buoc 7: ghep ma chinh;ma phu (BR-106)
    //ghep cac ma lai ngan cach nhau boi dau ";"
    /** CV 365 III.14 from III.19 and the secondary codes (12 codes at most, so it fits the 255 characters). */
    private void refreshDiagnosisCodes() {
        if (maicd == null) {
            chandoanMa = null;
            return;
        }
        chandoanMa = Stream.concat(Stream.of(maicd), secondaryDiagnoses.stream()
                        .sorted(Comparator.comparingInt(ConclusionSecondaryDiagnosis::getThuTu))
                        .map(ConclusionSecondaryDiagnosis::getMaicd))
                .collect(Collectors.joining(";"));
    }
}
