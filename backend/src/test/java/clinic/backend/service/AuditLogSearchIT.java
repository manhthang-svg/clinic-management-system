package clinic.backend.service;

import java.util.UUID;

import clinic.backend.dto.response.AuditLogItemResponse;
import clinic.backend.support.PostgresIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;

import static org.assertj.core.api.Assertions.assertThat;

/** UC-78: the Admin finds the audit rows of a patient profile by (part of) the patient code. */
@Sql("/db/iteration1-schema-fixture.sql")
class AuditLogSearchIT extends PostgresIntegrationTest {

    @Autowired
    private AuditLogViewService service;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void findsPatientProfileRowsByPatientCode() {
        UUID patient = jdbc.queryForObject("select id from patients where mabenhnhan = 'BN00000003'", UUID.class);
        UUID row = UUID.randomUUID();
        jdbc.update("""
                insert into audit_logs (id, occurred_at, action, entity_type, entity_id, outcome)
                values (?, now(), 'CREATE', 'patients', ?, 'SUCCESS')
                """, row, patient);

        var found = service.search("bn00000003", null, null, null, null, null, 0, 100);
        var none = service.search("BN99999999", null, null, null, null, null, 0, 100);

        assertThat(found.content()).extracting(AuditLogItemResponse::id).contains(row);
        assertThat(none.content()).extracting(AuditLogItemResponse::id).doesNotContain(row);
    }

    @Test
    void findsTheTargetAccountByUsernameWithoutTreatingPercentAsAWildcard() {
        UUID target = jdbc.queryForObject("select id from staff_accounts where username = 'lt.nguyenthihong'", UUID.class);
        UUID row = UUID.randomUUID();
        jdbc.update("""
                insert into audit_logs (id, occurred_at, action, entity_type, entity_id, outcome)
                values (?, now(), 'LOCK', 'staff_accounts', ?, 'SUCCESS')
                """, row, target);
        var found = service.search("LT.NGUYENTHIHONG", clinic.backend.enums.AuditLogAction.LOCK,
                "staff_accounts", null, null, null, 0, 100);
        var none = service.search("%", null, null, null, null, null, 0, 100);
        assertThat(found.content()).extracting(AuditLogItemResponse::id).containsExactly(row);
        assertThat(none.content()).extracting(AuditLogItemResponse::id).doesNotContain(row);
    }
}
