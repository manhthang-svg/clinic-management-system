-- Demo server data only; not a Flyway migration. Run through deploy/seed-duty-schedules.ps1.
--
-- Default roster (UC-85 -> UC-89): one fixed person per room, on duty in that room for both shifts (MORNING,
-- AFTERNOON) every day Monday-Sunday, from today to the end of week :weeks (week 1 = the current week, Vietnam
-- time). The roster is the same every week.
--
-- Who is the person of a room:
--   * EXAMINATION rooms take an ACTIVE Doctor, PARACLINICAL rooms an ACTIVE Technician (DutyScheduleServiceImpl).
--   * The person must be assigned to that room (staff_room_assignments, removed_at IS NULL): DoctorShiftCheck lets
--     staff work only in their assigned room. Of several assigned staff, the one assigned longest is kept.
--
-- :replace = 1 (deploy/seed-duty-schedules.ps1 -Replace) rebuilds the roster:
--   1. A room nobody is assigned to gets a spare person of the right role: first one with no room, then one who is
--      not the kept person of their room. Their old assignment is ended and a new one starts now, done in the name
--      of the first ACTIVE Admin (as UC-15 would). No audit log row is written for these moves.
--   2. Every duty entry from tomorrow to the end of the window is deleted (today is kept: shifts may be running).
--   3. The roster is filled.
-- :replace = 0 (default, the weekly task) only fills empty slots: nothing is deleted or moved, Admin edits stay.
--
-- One transaction: on any error nothing is written. Temp tables live until psql exits.

\set ON_ERROR_STOP on
\if :{?weeks}
\else
\set weeks 4
\endif
\if :{?replace}
\else
\set replace 0
\endif

BEGIN;

CREATE TEMP TABLE duty_seed_window AS
SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today,
       date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + (:weeks * 7 - 1) AS last_day;

CREATE TEMP TABLE duty_seed_room AS
SELECT r.id AS room_id,
       r.maphongkham AS room_code,
       CASE r.type WHEN 'EXAMINATION' THEN 'DOCTOR' ELSE 'TECHNICIAN' END AS role
FROM rooms r
WHERE r.status = 'ACTIVE' AND r.type IN ('EXAMINATION', 'PARACLINICAL');

-- The kept person of each room: the ACTIVE staff of the right role assigned to it longest.
CREATE VIEW pg_temp.duty_seed_primary AS
SELECT DISTINCT ON (dr.room_id) dr.room_id, s.id AS staff_id
FROM duty_seed_room dr
JOIN staff_room_assignments a ON a.room_id = dr.room_id AND a.removed_at IS NULL
JOIN staff_accounts s ON s.id = a.staff_account_id AND s.status = 'ACTIVE' AND s.role = dr.role
ORDER BY dr.room_id, a.assigned_at, s.username;

\if :replace

CREATE TEMP TABLE duty_seed_move AS
WITH uncovered AS (
    SELECT dr.room_id, dr.role, row_number() OVER (PARTITION BY dr.role ORDER BY dr.room_code) AS k
    FROM duty_seed_room dr
    WHERE NOT EXISTS (SELECT 1 FROM duty_seed_primary p WHERE p.room_id = dr.room_id)
),
spare AS (
    SELECT s.id AS staff_id,
           s.role,
           a.room_id AS old_room_id,
           row_number() OVER (PARTITION BY s.role ORDER BY (a.id IS NOT NULL), s.username) AS k
    FROM staff_accounts s
    LEFT JOIN staff_room_assignments a ON a.staff_account_id = s.id AND a.removed_at IS NULL
    WHERE s.status = 'ACTIVE' AND s.role IN ('DOCTOR', 'TECHNICIAN')
      AND NOT EXISTS (SELECT 1 FROM duty_seed_primary p WHERE p.staff_id = s.id)
)
SELECT u.room_id, sp.staff_id, sp.old_room_id
FROM uncovered u
JOIN spare sp ON sp.role = u.role AND sp.k = u.k;

CREATE TEMP TABLE duty_seed_admin AS
SELECT id FROM staff_accounts WHERE role = 'ADMIN' AND status = 'ACTIVE' ORDER BY username LIMIT 1;

-- Fails on ck_staff_room_assignments_removal (and rolls everything back) if there is no ACTIVE Admin.
UPDATE staff_room_assignments a
SET removed_at = now(),
    removed_by_account_id = (SELECT id FROM duty_seed_admin),
    version = a.version + 1
FROM duty_seed_move m
WHERE a.staff_account_id = m.staff_id AND a.removed_at IS NULL;

INSERT INTO staff_room_assignments (id, staff_account_id, room_id, assigned_at, assigned_by_account_id,
                                    removed_at, removed_by_account_id, version)
SELECT gen_random_uuid(), m.staff_id, m.room_id, now(), (SELECT id FROM duty_seed_admin), NULL, NULL, 0
FROM duty_seed_move m;

SELECT s.username, s.full_name, coalesce(o.maphongkham, '-') AS from_room, n.maphongkham AS to_room
FROM duty_seed_move m
JOIN staff_accounts s ON s.id = m.staff_id
LEFT JOIN rooms o ON o.id = m.old_room_id
JOIN rooms n ON n.id = m.room_id
ORDER BY n.maphongkham;

DELETE FROM duty_schedules ds
USING duty_seed_window w
WHERE ds.work_date > w.today AND ds.work_date <= w.last_day;

\endif

INSERT INTO duty_schedules (id, work_date, shift, staff_account_id, room_id, notes,
                            created_at, updated_at, assigned_by_account_id, version)
SELECT gen_random_uuid(), g::date, sh.shift, p.staff_id, p.room_id, NULL, now(), now(), NULL, 0
FROM duty_seed_window w
CROSS JOIN generate_series(w.today::timestamp, w.last_day::timestamp, interval '1 day') AS g
CROSS JOIN (VALUES ('MORNING'), ('AFTERNOON')) AS sh(shift)
CROSS JOIN duty_seed_primary p
ORDER BY g, sh.shift, p.room_id
ON CONFLICT DO NOTHING;

-- Report from tomorrow to the end of the window: who is assigned to each room, who is on duty, filled slots.
SELECT r.maphongkham AS room_code,
       r.phongkham AS room_name,
       (SELECT string_agg(s.username, ', ' ORDER BY s.username)
        FROM staff_room_assignments a JOIN staff_accounts s ON s.id = a.staff_account_id
        WHERE a.room_id = r.id AND a.removed_at IS NULL AND s.status = 'ACTIVE') AS assigned,
       (SELECT string_agg(DISTINCT s.username, ', ')
        FROM duty_schedules ds JOIN staff_accounts s ON s.id = ds.staff_account_id
        WHERE ds.room_id = r.id AND ds.work_date > w.today AND ds.work_date <= w.last_day) AS on_duty,
       (SELECT count(*)
        FROM duty_schedules ds
        WHERE ds.room_id = r.id AND ds.work_date > w.today AND ds.work_date <= w.last_day) AS filled,
       (w.last_day - w.today) * 2 AS slots
FROM rooms r
CROSS JOIN duty_seed_window w
WHERE r.status = 'ACTIVE' AND r.type IN ('EXAMINATION', 'PARACLINICAL')
ORDER BY r.type, r.maphongkham;

COMMIT;
