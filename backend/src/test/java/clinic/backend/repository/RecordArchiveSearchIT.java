package clinic.backend.repository;

import java.time.LocalDate;

import clinic.backend.enums.RecordArchiveRetentionCategory;
import clinic.backend.support.PostgresIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.jdbc.Sql;

import static org.assertj.core.api.Assertions.assertThat;

/** UC-79: optional expiry dates must bind as PostgreSQL dates, including null bounds (SQLSTATE 42P18). */
@Sql("/db/iteration1-schema-fixture.sql")
class RecordArchiveSearchIT extends PostgresIntegrationTest {

    @Autowired
    private RecordArchiveRepository repository;

    @Test
    void acceptsAbsentAndPresentExpiryBoundsWithoutSqlTypeErrors() {
        LocalDate from = LocalDate.of(2036, 12, 30);
        LocalDate to = LocalDate.of(2037, 1, 1);
        var page = PageRequest.of(0, 20);

        assertThat(repository.searchArchives(null, null, null, null, page).getContent()).isEmpty();
        assertThat(repository.searchArchives(RecordArchiveRetentionCategory.STANDARD, from, null, null, page)
                .getContent()).isEmpty();
        assertThat(repository.searchArchives(null, null, to, "not-found", page).getContent()).isEmpty();
        assertThat(repository.searchArchives(RecordArchiveRetentionCategory.STANDARD, from, to, "not-found", page)
                .getContent()).isEmpty();
    }
}
