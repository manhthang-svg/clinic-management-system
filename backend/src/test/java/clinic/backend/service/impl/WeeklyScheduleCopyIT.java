package clinic.backend.service.impl;

import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.time.DayOfWeek;
import java.util.UUID;

import clinic.backend.dto.request.WeeklyBatchScheduleRequest;
import clinic.backend.exceptions.AppException;
import clinic.backend.service.DutyScheduleService;
import clinic.backend.support.PostgresIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Sql("/db/iteration1-schema-fixture.sql")
class WeeklyScheduleCopyIT extends PostgresIntegrationTest {
    private static final UUID DOCTOR = UUID.fromString("0192a000-0005-7000-8000-000000000001");
    private static final UUID ROOM = UUID.fromString("0192a000-0004-7000-8000-000000000004");
    private final LocalDate monday = LocalDate.now().plusWeeks(3).with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY));

    @Autowired DutyScheduleService schedules;
    @Autowired JdbcTemplate jdbc;

    private void insertSource(UUID staff, LocalDate date) {
        jdbc.update("""
                insert into duty_schedules (id, staff_account_id, room_id, work_date, shift, notes, created_at, updated_at)
                values (?, ?, ?, ?, 'MORNING', 'Trực chính', now(), now())
                """, UUID.randomUUID(), staff, ROOM, date);
    }

    @Test
    void copiesAnEmptyWeekAndRejectsASecondCopy() {
        insertSource(DOCTOR, monday.minusWeeks(1));
        var target = new WeeklyBatchScheduleRequest(monday, monday.plusDays(6));
        assertThat(schedules.batchSaveWeeklySchedule(target, DOCTOR).getItems()).singleElement().satisfies(item -> {
            assertThat(item.getWorkDate()).isEqualTo(monday);
            assertThat(item.getRoomId()).isEqualTo(ROOM);
            assertThat(item.getNotes()).isEqualTo("Trực chính");
        });
        assertThatThrownBy(() -> schedules.batchSaveWeeklySchedule(target, DOCTOR))
                .isInstanceOf(AppException.class).hasMessageContaining("đã có lịch trực");
        assertThat(schedules.getWeeklySchedule(monday, monday.plusDays(6)).getItems()).hasSize(1);
    }

    @Test
    void anUnassignedDoctorRejectsTheWholeCopy() {
        insertSource(DOCTOR, monday.minusWeeks(1));
        insertSource(UUID.fromString("0192a000-0005-7000-8000-000000000002"), monday.minusDays(6));
        var target = new WeeklyBatchScheduleRequest(monday, monday.plusDays(6));
        assertThatThrownBy(() -> schedules.batchSaveWeeklySchedule(target, DOCTOR))
                .isInstanceOf(AppException.class).hasMessageContaining("kiểm tra nhân viên và phòng");
        assertThat(schedules.getWeeklySchedule(monday, monday.plusDays(6)).getItems()).isEmpty();
    }
}
