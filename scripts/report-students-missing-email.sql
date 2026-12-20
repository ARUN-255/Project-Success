-- Read-only one-off report: list existing students without a linked college_email.
-- Does NOT modify any data. Run manually with psql before go-live, e.g.:
--   psql "$DATABASE_URL" -f scripts/report-students-missing-email.sql
SELECT
    s.id,
    s.college_id,
    c.name AS college_name,
    s.reg_no,
    s.name,
    s.department,
    s.year,
    s.active
FROM student s
JOIN college c ON c.id = s.college_id
WHERE s.college_email IS NULL OR TRIM(s.college_email) = ''
ORDER BY s.college_id, s.reg_no;
