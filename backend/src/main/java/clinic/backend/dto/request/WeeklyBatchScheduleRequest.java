package clinic.backend.dto.request;

import java.time.LocalDate;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

// UC-86: request sao chep lich tuan (BR-55, BR-56)
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
public class WeeklyBatchScheduleRequest {
    // UC-86: ngay dau tuan (BR-56)
    @NotNull(message = "Ngày bắt đầu tuần không được để trống")
    private LocalDate startDate;

    // UC-86: ngay cuoi tuan
    @NotNull(message = "Ngày kết thúc tuần không được để trống")
    private LocalDate endDate;
}
