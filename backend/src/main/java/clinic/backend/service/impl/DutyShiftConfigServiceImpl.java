package clinic.backend.service.impl;

import java.nio.file.Path;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.Optional;
import java.util.UUID;

import clinic.backend.dto.request.DutyShiftConfigRequest;
import clinic.backend.dto.response.DutyShiftConfigResponse;
import clinic.backend.entity.DutyShiftConfig;
import clinic.backend.enums.DutyShift;
import clinic.backend.repository.DutyShiftConfigRepository;
import clinic.backend.service.DutyShiftConfigService;
import clinic.backend.utils.UuidV7Generator;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

// UC-85 (AF-01): gio Ca sang, Ca chieu theo tuan (BR-55)
/**
 * Triển khai dịch vụ quản lý cấu hình khung giờ ca trực (Ca Sáng & Ca Chiều) theo tuần.
 * Lưu trữ trực tiếp vào PostgreSQL (bảng {@code duty_shift_configs}) để đồng bộ giữa mọi người dùng và instance.
 */
@Slf4j
@Service
public class DutyShiftConfigServiceImpl implements DutyShiftConfigService {

    public static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final String DEFAULT_MORNING_START = "08:00";
    public static final String DEFAULT_MORNING_END = "11:30";
    public static final String DEFAULT_AFTERNOON_START = "13:00";
    public static final String DEFAULT_AFTERNOON_END = "17:30";

    private final DutyShiftConfigRepository dutyShiftConfigRepository;
    private final UuidV7Generator uuidV7Generator;
    private final Clock clock;

    // UC-85 (AF-01): gio Ca sang, Ca chieu theo tuan (BR-55)
    @Autowired
    public DutyShiftConfigServiceImpl(
            DutyShiftConfigRepository dutyShiftConfigRepository,
            UuidV7Generator uuidV7Generator,
            Clock clock) {
        this.dutyShiftConfigRepository = dutyShiftConfigRepository;
        this.uuidV7Generator = uuidV7Generator;
        this.clock = clock;
    }

    // BR-55: khoi tao dich vu gio ca
    /** Convenience constructor for unit/integration tests that only rely on default shift hours. */
    DutyShiftConfigServiceImpl(ObjectMapper ignored) {
        this(null, null, Clock.system(VIETNAM_ZONE));
    }

    // BR-55: khoi tao cho test, dung gio ca mac dinh
    /** Convenience constructor kept for legacy test callers. */
    DutyShiftConfigServiceImpl(ObjectMapper ignored, Path ignoredPath) {
        this(null, null, Clock.system(VIETNAM_ZONE));
    }

    // UC-85 buoc 2: ngay thu Hai cua tuan (BR-55)
    private LocalDate toMonday(LocalDate date) {
        if (date == null) {
            date = clock != null ? LocalDate.now(clock.withZone(VIETNAM_ZONE)) : LocalDate.now(VIETNAM_ZONE);
        }
        return date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    // UC-85 AF-01 1.3: gio bat dau va ket thuc cua moi ca la bat buoc (server kiem tra lai)
    private static String requiredTime(String value, String shiftLabel) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Vui lòng nhập đầy đủ giờ bắt đầu và giờ kết thúc cho " + shiftLabel);
        }
        return value.trim();
    }

    // UC-85 buoc 2: gio ca ap dung cho 1 ngay (BR-55)
    @Override
    @Transactional(readOnly = true)
    public DutyShiftConfigResponse getConfigForDate(LocalDate date) {
        LocalDate monday = toMonday(date);
        if (dutyShiftConfigRepository != null) {
            Optional<DutyShiftConfig> stored = dutyShiftConfigRepository.findByWeekStartDate(monday);
            if (stored.isPresent()) {
                return toResponse(stored.get());
            }
        }
        return DutyShiftConfigResponse.builder()
                .startDate(monday)
                .morningStartTime(DEFAULT_MORNING_START)
                .morningEndTime(DEFAULT_MORNING_END)
                .afternoonStartTime(DEFAULT_AFTERNOON_START)
                .afternoonEndTime(DEFAULT_AFTERNOON_END)
                .build();
    }

    // UC-85 (AF-01, EF-03): Admin doi gio ca cua tuan (BR-55)
    @Override
    @Transactional
    public DutyShiftConfigResponse updateConfig(DutyShiftConfigRequest request, UUID currentUserId) {
        LocalDate monday = toMonday(request.getStartDate());

        // UC-85 AF-01 1.3: both times of each shift must be entered; the server repeats the check, so a missing time is
        // refused instead of falling back to the default hours.
        String morningStartStr = requiredTime(request.getMorningStartTime(), "Ca Sáng");
        String morningEndStr = requiredTime(request.getMorningEndTime(), "Ca Sáng");
        String afternoonStartStr = requiredTime(request.getAfternoonStartTime(), "Ca Chiều");
        String afternoonEndStr = requiredTime(request.getAfternoonEndTime(), "Ca Chiều");

        LocalTime morningStart;
        LocalTime morningEnd;
        LocalTime afternoonStart;
        LocalTime afternoonEnd;

        try {
            morningStart = LocalTime.parse(morningStartStr);
            morningEnd = LocalTime.parse(morningEndStr);
            afternoonStart = LocalTime.parse(afternoonStartStr);
            afternoonEnd = LocalTime.parse(afternoonEndStr);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Định dạng thời gian không hợp lệ. Vui lòng sử dụng định dạng HH:mm");
        }

        LocalTime morningMin = LocalTime.of(0, 0);
        LocalTime morningMax = LocalTime.of(11, 59);
        if (morningStart.isBefore(morningMin) || morningStart.isAfter(morningMax)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Giờ bắt đầu ca sáng phải trong khoảng từ 00:00 đến 11:59");
        }
        if (morningEnd.isBefore(morningMin) || morningEnd.isAfter(morningMax)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Giờ kết thúc ca sáng phải trong khoảng từ 00:00 đến 11:59");
        }
        if (!morningStart.isBefore(morningEnd)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Giờ bắt đầu ca sáng phải trước giờ kết thúc ca sáng");
        }

        LocalTime afternoonMin = LocalTime.of(12, 0);
        LocalTime afternoonMax = LocalTime.of(23, 59);
        if (afternoonStart.isBefore(afternoonMin) || afternoonStart.isAfter(afternoonMax)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Giờ bắt đầu ca chiều phải trong khoảng từ 12:00 đến 23:59");
        }
        if (afternoonEnd.isBefore(afternoonMin) || afternoonEnd.isAfter(afternoonMax)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Giờ kết thúc ca chiều phải trong khoảng từ 12:00 đến 23:59");
        }
        if (!afternoonStart.isBefore(afternoonEnd)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Giờ bắt đầu ca chiều phải trước giờ kết thúc ca chiều");
        }

        Instant now = clock != null ? clock.instant() : Instant.now();
        DutyShiftConfig entity = dutyShiftConfigRepository.findByWeekStartDate(monday)
                .map(existing -> {
                    existing.update(morningStartStr, morningEndStr, afternoonStartStr, afternoonEndStr, currentUserId, now);
                    return existing;
                })
                .orElseGet(() -> new DutyShiftConfig(
                        uuidV7Generator.next(),
                        now,
                        monday,
                        morningStartStr,
                        morningEndStr,
                        afternoonStartStr,
                        afternoonEndStr,
                        currentUserId
                ));

        DutyShiftConfig saved = dutyShiftConfigRepository.save(entity);
        log.info("Đã cập nhật khung giờ ca trực vào DB cho tuần {} bởi tài khoản {}: Sáng [{} - {}], Chiều [{} - {}]",
                monday, currentUserId, morningStartStr, morningEndStr, afternoonStartStr, afternoonEndStr);
        return toResponse(saved);
    }

    // UC-40, UC-44, UC-65: ca lam viec tai 1 thoi diem (BR-55)
    @Override
    @Transactional(readOnly = true)
    public Optional<DutyShift> shiftAt(LocalDate date, LocalTime time) {
        return shiftAt(getConfigForDate(date), time);
    }

    // UC-40, UC-44, UC-65: ca lam viec theo cau hinh da co (BR-55)
    static Optional<DutyShift> shiftAt(DutyShiftConfigResponse config, LocalTime time) {
        if (within(time, parse(config.getMorningStartTime(), DEFAULT_MORNING_START),
                parse(config.getMorningEndTime(), DEFAULT_MORNING_END))) {
            return Optional.of(DutyShift.MORNING);
        }
        if (within(time, parse(config.getAfternoonStartTime(), DEFAULT_AFTERNOON_START),
                parse(config.getAfternoonEndTime(), DEFAULT_AFTERNOON_END))) {
            return Optional.of(DutyShift.AFTERNOON);
        }
        return Optional.empty();
    }

    // UC-40 buoc 8: ca dung de chon phong khi dang ky (BR-55, BR-96)
    @Override
    @Transactional(readOnly = true)
    public Optional<DutyShift> registrationShift(LocalDate date, LocalTime time) {
        DutyShiftConfigResponse config = getConfigForDate(date);
        if (!time.isAfter(parse(config.getMorningEndTime(), DEFAULT_MORNING_END))) {
            return Optional.of(DutyShift.MORNING);
        }
        if (!time.isAfter(parse(config.getAfternoonEndTime(), DEFAULT_AFTERNOON_END))) {
            return Optional.of(DutyShift.AFTERNOON);
        }
        return Optional.empty();
    }

    // UC-85 buoc 2: gio ca tra ve man hinh
    private static DutyShiftConfigResponse toResponse(DutyShiftConfig config) {
        return DutyShiftConfigResponse.builder()
                .startDate(config.getWeekStartDate())
                .morningStartTime(config.getMorningStartTime())
                .morningEndTime(config.getMorningEndTime())
                .afternoonStartTime(config.getAfternoonStartTime())
                .afternoonEndTime(config.getAfternoonEndTime())
                .build();
    }

    // BR-55: gio nam trong ca
    private static boolean within(LocalTime time, LocalTime start, LocalTime end) {
        return !time.isBefore(start) && !time.isAfter(end);
    }

    // UC-85 (EF-03): doc gio HH:mm (BR-55)
    private static LocalTime parse(String value, String fallback) {
        try {
            return LocalTime.parse(value == null ? fallback : value.trim());
        } catch (Exception e) {
            return LocalTime.parse(fallback);
        }
    }
}
