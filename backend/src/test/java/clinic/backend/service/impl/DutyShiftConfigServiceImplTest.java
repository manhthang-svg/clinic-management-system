package clinic.backend.service.impl;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import clinic.backend.dto.request.DutyShiftConfigRequest;
import clinic.backend.dto.response.DutyShiftConfigResponse;
import clinic.backend.entity.DutyShiftConfig;
import clinic.backend.enums.DutyShift;
import clinic.backend.repository.DutyShiftConfigRepository;
import clinic.backend.utils.UuidV7Generator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

class DutyShiftConfigServiceImplTest {

    private Map<LocalDate, DutyShiftConfig> dbStore;
    private DutyShiftConfigRepository repository;
    private DutyShiftConfigServiceImpl service;

    @BeforeEach
    void setUp() {
        dbStore = new HashMap<>();
        repository = Mockito.mock(DutyShiftConfigRepository.class);
        when(repository.findByWeekStartDate(any(LocalDate.class)))
                .thenAnswer(inv -> Optional.ofNullable(dbStore.get(inv.getArgument(0))));
        when(repository.save(any(DutyShiftConfig.class)))
                .thenAnswer(inv -> {
                    DutyShiftConfig entity = inv.getArgument(0);
                    dbStore.put(entity.getWeekStartDate(), entity);
                    return entity;
                });
        service = newService();
    }

    private DutyShiftConfigServiceImpl newService() {
        Clock clock = Clock.fixed(Instant.parse("2026-11-06T03:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
        return new DutyShiftConfigServiceImpl(repository, new UuidV7Generator(clock, new SecureRandom()), clock);
    }

    @Test
    @DisplayName("Returns default configuration when no custom config exists")
    void testGetDefaultConfig() {
        LocalDate date = LocalDate.of(2026, 11, 6); // Friday
        DutyShiftConfigResponse config = service.getConfigForDate(date);

        assertThat(config.getStartDate()).isEqualTo(LocalDate.of(2026, 11, 2)); // Monday of that week
        assertThat(config.getMorningStartTime()).isEqualTo("08:00");
        assertThat(config.getMorningEndTime()).isEqualTo("11:30");
        assertThat(config.getAfternoonStartTime()).isEqualTo("13:00");
        assertThat(config.getAfternoonEndTime()).isEqualTo("17:30");
    }

    @Test
    @DisplayName("Updates valid shift config successfully in repository")
    void testUpdateValidConfig() {
        DutyShiftConfigRequest request = DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2026, 11, 6))
                .morningStartTime("07:00")
                .morningEndTime("11:45")
                .afternoonStartTime("13:15")
                .afternoonEndTime("18:00")
                .build();

        DutyShiftConfigResponse result = service.updateConfig(request, UUID.randomUUID());

        assertThat(result.getMorningStartTime()).isEqualTo("07:00");
        assertThat(result.getMorningEndTime()).isEqualTo("11:45");
        assertThat(result.getAfternoonStartTime()).isEqualTo("13:15");
        assertThat(result.getAfternoonEndTime()).isEqualTo("18:00");
        assertThat(dbStore).containsKey(LocalDate.of(2026, 11, 2));

        DutyShiftConfigResponse fetched = service.getConfigForDate(LocalDate.of(2026, 11, 5));
        assertThat(fetched.getMorningStartTime()).isEqualTo("07:00");
    }

    @Test
    @DisplayName("Rejects morning time after 11:59")
    void testRejectMorningAfterLimit() {
        DutyShiftConfigRequest request = DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2026, 11, 2))
                .morningStartTime("08:00")
                .morningEndTime("12:30")
                .afternoonStartTime("13:00")
                .afternoonEndTime("17:30")
                .build();

        assertThatThrownBy(() -> service.updateConfig(request, UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("00:00 đến 11:59");
    }

    @Test
    @DisplayName("Rejects a shift without its end time instead of saving the default hours")
    void testRejectMissingTime() {
        DutyShiftConfigRequest request = DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2026, 11, 2))
                .morningStartTime("08:00")
                .afternoonStartTime("13:00")
                .afternoonEndTime("17:30")
                .build();

        assertThatThrownBy(() -> service.updateConfig(request, UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Vui lòng nhập đầy đủ giờ bắt đầu và giờ kết thúc cho Ca Sáng");
        assertThat(service.getConfigForDate(LocalDate.of(2026, 11, 2)).getMorningEndTime()).isEqualTo("11:30");
    }

    @Test
    @DisplayName("Rejects morning start time >= end time")
    void testRejectMorningStartAfterEnd() {
        DutyShiftConfigRequest request = DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2026, 11, 2))
                .morningStartTime("10:00")
                .morningEndTime("09:00")
                .afternoonStartTime("13:00")
                .afternoonEndTime("17:30")
                .build();

        assertThatThrownBy(() -> service.updateConfig(request, UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Giờ bắt đầu ca sáng phải trước giờ kết thúc");
    }

    @Test
    @DisplayName("Rejects afternoon start before 12:00")
    void testRejectAfternoonBeforeLimit() {
        DutyShiftConfigRequest request = DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2026, 11, 2))
                .morningStartTime("08:00")
                .morningEndTime("11:30")
                .afternoonStartTime("11:45")
                .afternoonEndTime("17:30")
                .build();

        assertThatThrownBy(() -> service.updateConfig(request, UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("12:00 đến 23:59");
    }

    @Test
    @DisplayName("Rejects afternoon start time >= end time")
    void testRejectAfternoonStartAfterEnd() {
        DutyShiftConfigRequest request = DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2026, 11, 2))
                .morningStartTime("08:00")
                .morningEndTime("11:30")
                .afternoonStartTime("18:00")
                .afternoonEndTime("17:30")
                .build();

        assertThatThrownBy(() -> service.updateConfig(request, UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Giờ bắt đầu ca chiều phải trước giờ kết thúc");
    }

    @Test
    @DisplayName("Finds the shift in progress using the default hours, bounds inclusive")
    void testShiftAtDefaultHours() {
        LocalDate date = LocalDate.of(2026, 11, 6);

        assertThat(service.shiftAt(date, LocalTime.of(7, 59))).isEmpty();
        assertThat(service.shiftAt(date, LocalTime.of(8, 0))).contains(DutyShift.MORNING);
        assertThat(service.shiftAt(date, LocalTime.of(11, 30))).contains(DutyShift.MORNING);
        assertThat(service.shiftAt(date, LocalTime.of(12, 0))).isEmpty();
        assertThat(service.shiftAt(date, LocalTime.of(13, 0))).contains(DutyShift.AFTERNOON);
        assertThat(service.shiftAt(date, LocalTime.of(17, 30))).contains(DutyShift.AFTERNOON);
        assertThat(service.shiftAt(date, LocalTime.of(17, 31))).isEmpty();
    }

    @Test
    @DisplayName("Finds the shift in progress and the registration shift using that week's configured hours")
    void testShiftsFollowConfiguredHours() {
        service.updateConfig(DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2099, 1, 5))
                .morningStartTime("07:00")
                .morningEndTime("11:45")
                .afternoonStartTime("13:15")
                .afternoonEndTime("18:00")
                .build(), UUID.randomUUID());
        LocalDate date = LocalDate.of(2099, 1, 9);

        assertThat(service.shiftAt(date, LocalTime.of(7, 0))).contains(DutyShift.MORNING);
        assertThat(service.shiftAt(date, LocalTime.of(11, 40))).contains(DutyShift.MORNING);
        assertThat(service.shiftAt(date, LocalTime.of(13, 0))).isEmpty();
        assertThat(service.shiftAt(date, LocalTime.of(17, 45))).contains(DutyShift.AFTERNOON);
        assertThat(service.registrationShift(date, LocalTime.of(11, 45))).contains(DutyShift.MORNING);
        assertThat(service.registrationShift(date, LocalTime.of(18, 0))).contains(DutyShift.AFTERNOON);
        assertThat(service.registrationShift(date, LocalTime.of(18, 1))).isEmpty();
        // Another week keeps the default hours.
        assertThat(service.shiftAt(LocalDate.of(2099, 1, 12), LocalTime.of(7, 0))).isEmpty();
    }

    @Test
    @DisplayName("Picks the shift a registration is for using the default hours")
    void testRegistrationShiftDefaultHours() {
        LocalDate date = LocalDate.of(2026, 11, 6);

        assertThat(service.registrationShift(date, LocalTime.of(7, 30))).contains(DutyShift.MORNING);
        assertThat(service.registrationShift(date, LocalTime.of(11, 30))).contains(DutyShift.MORNING);
        assertThat(service.registrationShift(date, LocalTime.of(12, 15))).contains(DutyShift.AFTERNOON);
        assertThat(service.registrationShift(date, LocalTime.of(17, 30))).contains(DutyShift.AFTERNOON);
        assertThat(service.registrationShift(date, LocalTime.of(18, 0))).isEmpty();
    }

    @Test
    @DisplayName("Persists an updated config in DB so another service instance reads the same hours")
    void testPersistsAndReloadsConfig() {
        service.updateConfig(DutyShiftConfigRequest.builder()
                .startDate(LocalDate.of(2026, 11, 2))
                .morningStartTime("07:00")
                .morningEndTime("11:45")
                .afternoonStartTime("13:15")
                .afternoonEndTime("18:00")
                .build(), UUID.randomUUID());

        DutyShiftConfigServiceImpl otherInstance = newService();

        assertThat(otherInstance.getConfigForDate(LocalDate.of(2026, 11, 6)).getMorningStartTime()).isEqualTo("07:00");
        assertThat(otherInstance.shiftAt(LocalDate.of(2026, 11, 6), LocalTime.of(7, 0))).contains(DutyShift.MORNING);
    }
}
