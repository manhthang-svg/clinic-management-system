
package clinic.backend.repository;

import clinic.backend.entity.Patient;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

// UC-35, UC-37, UC-38: truy van benh nhan (BR-12)
public interface PatientRepository extends JpaRepository<Patient, UUID> {

    // BR-12: lay benh nhan theo ma benh nhan
    Optional<Patient> findByMabenhnhan(String mabenhnhan);

    // UC-37, UC-38: lay benh nhan theo CCCD (BR-12, BR-83)
    Optional<Patient> findByCccdSo(String cccdSo);

    // BR-12: lay benh nhan theo SDT
    Optional<Patient> findBySodienthoai(String sodienthoai);

    // UC-37: da co benh nhan theo ma benh nhan (BR-53)
    boolean existsByMabenhnhan(String mabenhnhan);

    // BR-12, BR-83: da co benh nhan theo CCCD
    boolean existsByCccdSo(String cccdSo);

    // BR-12, BR-83: da co benh nhan theo CCCD (tru ban ghi dang sua)
    boolean existsByCccdSoAndIdNot(String cccdSo, UUID id);

    // UC-37, UC-38: lay benh nhan theo ho chieu (BR-12, BR-83)
    Optional<Patient> findFirstByHochieuSoIgnoreCase(String hochieuSo);

    // UC-37: ho so trung = cung ho ten (khong phan biet hoa thuong) + cung ngay sinh
    @Query("""
            select p from Patient p
            where lower(trim(p.hoten)) = lower(trim(cast(:name as String))) and p.ngaysinh = :birthDate
            order by p.mabenhnhan
            """)
    List<Patient> findPossibleDuplicates(@Param("name") String name, @Param("birthDate") LocalDate birthDate);

    // UC-35 tim theo loai: CCCD, ho chieu khop dung; ma BN, SDT khop 1 phan
    Page<Patient> findAllByCccdSo(String cccdSo, Pageable pageable);

    // UC-35: lay benh nhan theo ho chieu (BR-12)
    Page<Patient> findAllByHochieuSoIgnoreCase(String hochieuSo, Pageable pageable);

    // UC-35: lay benh nhan theo ma benh nhan (BR-12)
    Page<Patient> findAllByMabenhnhanIgnoreCase(String mabenhnhan, Pageable pageable);

    // UC-35: lay benh nhan theo SDT (BR-12)
    Page<Patient> findAllBySodienthoai(String sodienthoai, Pageable pageable);

    // UC-35: tim theo the BHYT da dung (BR-110)
    // tim benh nhan theo the BHYT da dung o cac lan kham truoc (khop dung)
    @Query("""
            select p from Patient p
            where exists (
                select v.id from Visit v
                where v.patientId = p.id and upper(v.mabhyt) = upper(cast(:card as String))
            )
            """)
    Page<Patient> searchByInsuranceCard(
            @Param("card") String card,
            Pageable pageable
    );

    // UC-35: tim theo ho ten khong dau (BR-110)
    // tim theo ho ten, khong phan biet hoa thuong va dau
    @Query("""
            select p from Patient p
            where lower(function('unaccent', p.hoten))
                  like lower(function('unaccent', concat('%', cast(:name as String), '%')))
            """)
    Page<Patient> searchByName(
            @Param("name") String name,
            Pageable pageable
    );

    // UC-35: tim theo tu khoa (BR-110)
    // tim tu do o Tong quan le tan: ma BN, ho ten, SDT khop 1 phan; CCCD phai nhap du (khop dung)
    @Query("""
            select p from Patient p
            where lower(p.mabenhnhan) like lower(concat('%', cast(:keyword as String), '%'))
               or lower(function('unaccent', p.hoten))
                  like lower(function('unaccent', concat('%', cast(:keyword as String), '%')))
               or p.cccdSo = cast(:keyword as String)
               or lower(coalesce(p.sodienthoai, '')) like lower(concat('%', cast(:keyword as String), '%'))
            """)
    Page<Patient> search(
            @Param("keyword") String keyword,
            Pageable pageable
    );
}
