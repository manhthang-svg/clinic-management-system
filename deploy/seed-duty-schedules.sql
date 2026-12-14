-- Demo server data only; not a Flyway migration. Run through deploy/seed-duty-schedules.ps1.
--
-- Fills the duty schedule (UC-85 -> UC-89) from Monday of the current week (Vietnam time) for :weeks weeks:
-- every day Monday-Sunday, both shifts (MORNING, AFTERNOON), every ACTIVE room gets exactly one staff member.
-- The pattern depends only on the weekday and the shift, so every week repeats the same roster.
--
-- Who is put in a room (the rules of DutyScheduleServiceImpl):
--   * EXAMINATION rooms take an ACTIVE Doctor, PARACLINICAL rooms an ACTIVE Technician.
--   * First choice: the staff currently assigned to that room (staff_room_assignments, removed_at IS NULL), so
--     DoctorShiftCheck lets them work (it needs duty room = assigned room). Several assigned staff take turns
--     slot by slot (Mon morning, Mon afternoon, Tue morning, ...).
--   * A room nobody is assigned to takes an ACTIVE Doctor/Technician who has no room assignment, round-robin.
--     They show as on duty (registration finds the room's doctor) but cannot call patients until an Admin
--     assigns them the room (UC-15). The report at the end lists these rooms.
--
-- Only empty slots are filled: an existing schedule entry (made by an Admin or a previous run) is never changed
-- or deleted, and the unique constraints (one person per room and shift, one shift per person) are respected by
-- ON CONFLICT DO NOTHING. Running it again is safe. One transaction: on any error nothing is written.

\set ON_ERROR_STOP on
\if :{?weeks}
\else
\set weeks 4
\endif

BEGIN;

CREATE TEMP TABLE duty_seed_plan ON COMMIT DROP AS
WITH first_day AS (
    SELECT date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d
),
days AS (
    SELECT g::date AS work_date, extract(isodow FROM g)::int - 1 AS day_idx
    FROM first_day,
         generate_series(first_day.d::timestamp, (first_day.d + (:weeks * 7 - 1))::timestamp, interval '1 day') AS g
),
shifts AS (
    SELECT * FROM (VALUES ('MORNING', 0), ('AFTERNOON', 1)) AS s(shift, shift_idx)
),
duty_rooms AS (
    SELECT r.id AS room_id,
           r.maphongkham AS room_code,
           CASE r.type WHEN 'EXAMINATION' THEN 'DOCTOR' ELSE 'TECHNICIAN' END AS role
    FROM rooms r
    WHERE r.status = 'ACTIVE' AND r.type IN ('EXAMINATION', 'PARACLINICAL')
),
assigned AS (
    SELECT dr.room_id,
           s.id AS staff_id,
           row_number() OVER (PARTITION BY dr.room_id ORDER BY s.username) - 1 AS idx,
           count(*) OVER (PARTITION BY dr.room_id) AS n
    FROM duty_rooms dr
    JOIN staff_room_assignments a ON a.room_id = dr.room_id AND a.removed_at IS NULL
    JOIN staff_accounts s ON s.id = a.staff_account_id AND s.status = 'ACTIVE' AND s.role = dr.role
),
uncovered AS (
    SELECT dr.room_id,
           dr.role,
           row_number() OVER (PARTITION BY dr.role ORDER BY dr.room_code) - 1 AS j
    FROM duty_rooms dr
    WHERE NOT EXISTS (SELECT 1 FROM assigned a WHERE a.room_id = dr.room_id)
),
floaters AS (
    SELECT s.id AS staff_id,
           s.role,
           row_number() OVER (PARTITION BY s.role ORDER BY s.username) - 1 AS idx,
           count(*) OVER (PARTITION BY s.role) AS m
    FROM staff_accounts s
    WHERE s.status = 'ACTIVE' AND s.role IN ('DOCTOR', 'TECHNICIAN')
      AND NOT EXISTS (SELECT 1 FROM staff_room_assignments a
                      WHERE a.staff_account_id = s.id AND a.removed_at IS NULL)
)
SELECT d.work_date, sh.shift, a.room_id, a.staff_id, false AS floater
FROM days d
CROSS JOIN shifts sh
JOIN assigned a ON a.idx = (d.day_idx * 2 + sh.shift_idx) % a.n
UNION ALL
-- Uncovered room j takes floater (j + slot) mod m: distinct rooms get distinct floaters in the same slot.
SELECT d.work_date, sh.shift, u.room_id, f.staff_id, true AS floater
FROM days d
CROSS JOIN shifts sh
JOIN uncovered u ON true
JOIN floaters f ON f.role = u.role AND u.j < f.m AND f.idx = (u.j + d.day_idx * 2 + sh.shift_idx) % f.m;

INSERT INTO duty_schedules (id, work_date, shift, staff_account_id, room_id, notes,
                            created_at, updated_at, assigned_by_account_id, version)
SELECT gen_random_uuid(), p.work_date, p.shift, p.staff_id, p.room_id, NULL, now(), now(), NULL, 0
FROM duty_seed_plan p
ORDER BY p.work_date, p.shift, p.room_id
ON CONFLICT DO NOTHING;

-- Report: per room, filled slots out of (7 days x 2 shifts x weeks) and who is on duty.
SELECT r.maphongkham AS room_code,
       r.phongkham AS room_name,
       r.type,
       count(ds.id) AS filled,
       :weeks * 14 AS slots,
       coalesce(string_agg(DISTINCT s.full_name, ', '), '-') AS staff,
       CASE WHEN bool_or(p.floater) THEN 'not assigned to this room (UC-15)' ELSE '' END AS warning
FROM rooms r
LEFT JOIN duty_schedules ds
       ON ds.room_id = r.id
      AND ds.work_date BETWEEN date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                           AND date_trunc('week', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + (:weeks * 7 - 1)
LEFT JOIN staff_accounts s ON s.id = ds.staff_account_id
LEFT JOIN duty_seed_plan p
       ON p.room_id = ds.room_id AND p.work_date = ds.work_date AND p.shift = ds.shift
      AND p.staff_id = ds.staff_account_id
WHERE r.status = 'ACTIVE' AND r.type IN ('EXAMINATION', 'PARACLINICAL')
GROUP BY r.maphongkham, r.phongkham, r.type
ORDER BY r.type, r.maphongkham;

COMMIT;
