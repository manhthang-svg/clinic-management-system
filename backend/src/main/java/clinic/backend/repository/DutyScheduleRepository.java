package clinic.backend.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import clinic.backend.entity.DutySchedule;
import clinic.backend.enums.DutyShift;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

// UC-85 -> UC-89: truy van ca truc (BR-55)
@Repository
public interface DutyScheduleRepository extends JpaRepository<DutySchedule, UUID> {

    // Serialize the empty-week check with concurrent roster writes.
    @Modifying
    @Query(value = "lock table duty_schedules in share row exclusive mode", nativeQuery = true)
    void lockForWeeklyCopy();

    boolean existsByWorkDateBetween(LocalDate startDate, LocalDate endDate);

    @Query("""
            select s.id from DutySchedule s, StaffRoomAssignment a, StaffAccount staff, Room r
            where s.workDate between :start and :end
              and a.staffAccountId = s.staffAccountId and a.roomId = s.roomId and a.removedAt is null
              and staff.id = s.staffAccountId and staff.status = clinic.backend.enums.AccountStatus.ACTIVE
              and r.id = s.roomId and r.status = clinic.backend.enums.ActivationStatus.ACTIVE
              and ((staff.role = clinic.backend.enums.Role.DOCTOR and r.type = clinic.backend.enums.RoomType.EXAMINATION)
                or (staff.role = clinic.backend.enums.Role.TECHNICIAN and r.type = clinic.backend.enums.RoomType.PARACLINICAL))
            """)
    Set<UUID> findEligibleCopySourceIds(@Param("start") LocalDate start, @Param("end") LocalDate end);

    // UC-12, UC-16, UC-63, UC-64, UC-85, UC-86: lay ca truc theo ngay (BR-55)
    // lich theo tuan
    List<DutySchedule> findByWorkDateBetweenOrderByWorkDateAscShiftAsc(LocalDate startDate, LocalDate endDate);

    // UC-16, UC-18, UC-19, UC-85: lay ca truc theo phong, ngay (BR-55)
    // lay lich theo phong de xac ding ktv phong hien tai
    List<DutySchedule> findByRoomIdAndWorkDateBetweenOrderByWorkDateAscShiftAsc(UUID roomId, LocalDate startDate, LocalDate endDate);

    // BR-55: lay ca truc theo nhan vien, ngay
    // lay lich cua nhan vien theo ngay
    List<DutySchedule> findByStaffAccountIdAndWorkDate(UUID staffAccountId, LocalDate workDate);

    // UC-89: lay ca truc theo nhan vien, ngay (BR-55)
    List<DutySchedule> findByStaffAccountIdAndWorkDateBetweenOrderByWorkDateAscShiftAsc(
            UUID staffAccountId, LocalDate startDate, LocalDate endDate);

    // UC-63, UC-64: lay ca truc theo nhan vien, ngay (BR-55)
    List<DutySchedule> findByStaffAccountIdAndWorkDateGreaterThanEqualOrderByWorkDateAscShiftAsc(
            UUID staffAccountId, LocalDate startDate);

    // UC-43, UC-44, UC-47, UC-48, UC-56, UC-59, UC-61, UC-86, UC-87: lay ca truc theo ngay, ca, nhan vien (BR-55)
    // kiem tra trung lich
    Optional<DutySchedule> findByWorkDateAndShiftAndStaffAccountId(LocalDate workDate, DutyShift shift, UUID staffAccountId);

    // UC-40, UC-42, UC-86, UC-87: lay ca truc theo phong, ngay, ca (BR-55)
    // kiem tra 1 phong chi 1 nguoi truc
    Optional<DutySchedule> findByRoomIdAndWorkDateAndShift(UUID roomId, LocalDate workDate, DutyShift shift);

    // UC-42, UC-49, UC-71: lay ca truc theo ngay, ca (BR-55)
    // Lịch trực của mọi phòng trong một ca (một truy vấn thay vì một truy vấn mỗi phòng)
    List<DutySchedule> findByWorkDateAndShift(LocalDate workDate, DutyShift shift);

    // UC-86, UC-87: da co ca truc theo ngay, ca, nhan vien (tru ban ghi dang sua) (BR-55)
    // Kiểm tra trùng lịch nhân viên
    boolean existsByWorkDateAndShiftAndStaffAccountIdAndIdNot(LocalDate workDate, DutyShift shift, UUID staffAccountId, UUID id);

    // UC-86, UC-87: da co ca truc theo phong, ngay, ca (tru ban ghi dang sua) (BR-55)
    // Kiểm tra phòng đã có người trực chưa
    boolean existsByRoomIdAndWorkDateAndShiftAndIdNot(UUID roomId, LocalDate workDate, DutyShift shift, UUID id);

    // UC-18, UC-19: da co ca truc theo phong, ngay (BR-07, BR-56)
    // Kiểm tra phòng có ca trực nào trong tương lai (sau ngày chỉ định)
    boolean existsByRoomIdAndWorkDateAfter(UUID roomId, LocalDate workDate);

    // UC-15: dem ca truc theo nhan vien, ngay (BR-55)
    /** The staff member's duty shifts on or after the given date; while there are any, their room cannot change. */
    long countByStaffAccountIdAndWorkDateGreaterThanEqual(UUID staffAccountId, LocalDate workDate);

    // UC-12, UC-16: phong con ca truc o ngay toi (BR-07, BR-56)
    @org.springframework.data.jpa.repository.Query("SELECT DISTINCT d.roomId FROM DutySchedule d WHERE d.roomId IS NOT NULL AND d.workDate > :workDate")
    java.util.Set<UUID> findRoomIdsWithDutyScheduleAfter(@org.springframework.data.repository.query.Param("workDate") LocalDate workDate);
}
