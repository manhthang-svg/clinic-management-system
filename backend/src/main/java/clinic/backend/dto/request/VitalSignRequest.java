package clinic.backend.dto.request;

import java.math.BigDecimal;
import java.time.Instant;

// UC-47: request sinh hieu (BR-98)
public record VitalSignRequest(
        // UC-47: mach 0-300 lan/phut (BR-98, ricu)
        Short pulse,
        // UC-47: nhiet do 32-42 do C (BR-98, ricu)
        BigDecimal temperature,
        // UC-47: nhip tho 0-120 lan/phut (BR-98, ricu)
        Short respiratoryRate,
        // UC-47: huyet ap tam thu 0-300 mmHg (BR-98, ricu)
        Short systolicBloodPressure,
        // UC-47: huyet ap tam truong 0-200 mmHg (BR-98, ricu)
        Short diastolicBloodPressure,
        // UC-47: can nang 1-500 kg (BR-98, ricu)
        BigDecimal weight,
        // UC-47: chieu cao 10-230 cm (BR-98, ricu)
        BigDecimal height,
        // UC-47: SpO2 50-100 % (BR-98, ricu)
        Short spo2,
        // UC-47: thoi diem do
        Instant measuredAt) {
}
