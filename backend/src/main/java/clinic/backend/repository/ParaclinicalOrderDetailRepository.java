package clinic.backend.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

import clinic.backend.entity.ParaclinicalOrderDetail;
import clinic.backend.enums.ParaclinicalOrderDetailStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

// UC-49, UC-63 -> UC-68, UC-76: truy van dich vu chi dinh CLS (BR-25)
public interface ParaclinicalOrderDetailRepository extends JpaRepository<ParaclinicalOrderDetail, UUID> {

    // UC-52: dich vu kem phieu chi dinh cua ho so (BR-29)
    /** UC-52: every ordered service of a record with its order, in one query, oldest order first. */
    @Query("""
            select d from ParaclinicalOrderDetail d join fetch d.order o
            where o.medicalRecordId = :medicalRecordId
            order by o.createdAt, o.id, d.id
            """)
    List<ParaclinicalOrderDetail> findWithOrderByMedicalRecordId(@Param("medicalRecordId") UUID medicalRecordId);

    // UC-63, UC-64: so dich vu hoan thanh tu moc thoi gian (BR-25)
    /** Technician dashboard: services of the room whose lab or imaging result was submitted at or after {@code since}. */
    @Query("""
            select count(d) from ParaclinicalOrderDetail d
            where d.roomId = :roomId
              and d.status = clinic.backend.enums.ParaclinicalOrderDetailStatus.COMPLETED
              and (d.performerAccountId = :staffId or exists (select 1 from StaffAccount staff
                   where staff.id = :staffId and staff.role = clinic.backend.enums.Role.ADMIN))
              and (exists (select 1 from LabResult l where l.orderDetailId = d.id and l.submittedAt >= :since)
                   or exists (select 1 from ImagingResult i where i.orderDetailId = d.id and i.submittedAt >= :since))
            """)
    long countCompletedSince(@Param("roomId") UUID roomId, @Param("since") Instant since, @Param("staffId") UUID staffId);

    // UC-67, UC-68: dich vu da co ket qua cua phong trong khoang ngay (BR-25)
    /** Tab "Đã hoàn thành": completed services of a room whose result was submitted in [from, to). */
    @Query("""
            select d from ParaclinicalOrderDetail d
            join fetch d.order o
            where d.roomId = :roomId
              and d.status = clinic.backend.enums.ParaclinicalOrderDetailStatus.COMPLETED
              and (exists (select 1 from LabResult l where l.orderDetailId = d.id
                           and l.submittedAt >= :from and l.submittedAt < :to)
                   or exists (select 1 from ImagingResult i where i.orderDetailId = d.id
                           and i.submittedAt >= :from and i.submittedAt < :to))
            """)
    List<ParaclinicalOrderDetail> findCompletedByRoomSubmittedBetween(
            @Param("roomId") UUID roomId, @Param("from") Instant from, @Param("to") Instant to);

    // UC-09, UC-10, UC-87, UC-88: dem dich vu chi dinh CLS theo KTV, trang thai (BR-113)
    // đếm số lượng dịch vụ cls theo id của ktv
    long countByPerformerAccountIdAndStatus(UUID performerAccountId, ParaclinicalOrderDetailStatus status);

    // UC-49, UC-71: dem dich vu chi dinh CLS theo phong, trang thai (BR-28)
    // đếm số lượng dịch vụ theo phòng
    long countByRoomIdAndStatus(UUID roomId, ParaclinicalOrderDetailStatus status);

    // UC-49: du lieu truy van - theo phong (BR-125)
    /** Number of services per room in a status, for many rooms in one query. */
    interface RoomCount {
        UUID getRoomId();

        long getTotal();
    }

    // UC-49: so dich vu theo nhieu phong (BR-28)
    @Query("""
            select d.roomId as roomId, count(d) as total from ParaclinicalOrderDetail d
            where d.status = :status and d.roomId in :roomIds
            group by d.roomId
            """)
    List<RoomCount> countByRoomIdsAndStatus(
            @Param("roomIds") Collection<UUID> roomIds,
            @Param("status") ParaclinicalOrderDetailStatus status);

    // UC-18, UC-19: da co dich vu chi dinh CLS theo phong, trang thai (BR-07)
    // kiem tra xem phong co nhan dich vụ nao ko truoc khi xoa phong
    boolean existsByRoomIdAndStatusIn(UUID roomId, Collection<ParaclinicalOrderDetailStatus> statuses);

    // UC-12, UC-16: phong con dich vu o cac trang thai (BR-07)
    @Query("select distinct p.roomId from ParaclinicalOrderDetail p where p.roomId is not null and p.status in :statuses")
    java.util.Set<UUID> findRoomIdsWithStatusIn(@Param("statuses") Collection<ParaclinicalOrderDetailStatus> statuses);

    // UC-25: dem dich vu chi dinh CLS theo dich vu, trang thai (BR-10)
    long countByServiceIdAndStatusIn(
            UUID serviceId, Collection<ParaclinicalOrderDetailStatus> statuses);

    // BR-25: lay dich vu chi dinh CLS theo phong
    List<ParaclinicalOrderDetail> findByRoomIdOrderByQueueNumberAsc(UUID roomId);

    // BR-25: lay dich vu chi dinh CLS theo phong, ngay chi dinh
    List<ParaclinicalOrderDetail> findByRoomIdAndNgaychidinhGreaterThanEqualOrderByQueueNumberAsc(
            UUID roomId, Instant startOfDay);

    // UC-46, UC-63 -> UC-67: lay dich vu chi dinh CLS theo phieu chi dinh (BR-25)
    List<ParaclinicalOrderDetail> findByOrderId(UUID orderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select d from ParaclinicalOrderDetail d
            where d.order.id = (select target.order.id from ParaclinicalOrderDetail target where target.id = :detailId)
            order by d.id
            """)
    List<ParaclinicalOrderDetail> findOrderDetailsForUpdate(@Param("detailId") UUID detailId);

    // UC-63: lay dich vu chi dinh CLS theo phieu chi dinh (BR-25)
    List<ParaclinicalOrderDetail> findByOrderIdIn(Collection<UUID> orderIds);

    // UC-63, UC-87, UC-88: hang cho CLS cua phong (BR-25)
    @Query("""
            select d from ParaclinicalOrderDetail d
            join fetch d.order o
            where d.roomId = :roomId
              and d.status != clinic.backend.enums.ParaclinicalOrderDetailStatus.PENDING_PAYMENT
              and d.status != clinic.backend.enums.ParaclinicalOrderDetailStatus.ABANDONED
              and d.status != clinic.backend.enums.ParaclinicalOrderDetailStatus.CANCELLED
              and (d.status in (clinic.backend.enums.ParaclinicalOrderDetailStatus.WAITING, clinic.backend.enums.ParaclinicalOrderDetailStatus.IN_PROGRESS)
                   or d.ngaychidinh >= :startOfDay)
            order by d.queueNumber asc, d.ngaychidinh asc
            """)
    List<ParaclinicalOrderDetail> findQueueDetails(
            @Param("roomId") UUID roomId,
            @Param("startOfDay") Instant startOfDay);

    // UC-63, UC-64: lay dich vu chi dinh CLS theo phong, trang thai (BR-25)
    @EntityGraph(attributePaths = "order")
    List<ParaclinicalOrderDetail> findByRoomIdAndStatusInOrderByQueueNumberAscNgaychidinhAsc(
            UUID roomId, Collection<ParaclinicalOrderDetailStatus> statuses);

    // UC-64: dich vu cho nhap ket qua cua phong (BR-25)
    @Query("""
            select d from ParaclinicalOrderDetail d
            join fetch d.order o
            where d.roomId = :roomId
              and d.status = clinic.backend.enums.ParaclinicalOrderDetailStatus.PENDING_RESULT
            order by d.queueNumber asc, d.ngaychidinh asc
            """)
    List<ParaclinicalOrderDetail> findPendingResultsByRoom(@Param("roomId") UUID roomId);

    // UC-63, UC-64: viec CLS cua KTV (BR-25)
    @Query("""
            select d from ParaclinicalOrderDetail d
            where d.roomId in :roomIds
              and d.status in :statuses
              and ((d.roomId in :receivingRoomIds and (d.status = clinic.backend.enums.ParaclinicalOrderDetailStatus.WAITING
                   or (d.status = clinic.backend.enums.ParaclinicalOrderDetailStatus.PENDING_PAYMENT
                    and (d.assignedTechnicianAccountId is null or d.assignedTechnicianAccountId = :staffId))))
                   or (d.performerAccountId = :staffId and d.status in (
                        clinic.backend.enums.ParaclinicalOrderDetailStatus.IN_PROGRESS,
                        clinic.backend.enums.ParaclinicalOrderDetailStatus.PENDING_RESULT)))
            """)
    List<ParaclinicalOrderDetail> findQueueWorkForTechnician(
            @Param("roomIds") Collection<UUID> roomIds, @Param("receivingRoomIds") Collection<UUID> receivingRoomIds,
            @Param("staffId") UUID staffId,
            @Param("statuses") Collection<ParaclinicalOrderDetailStatus> statuses);
}
