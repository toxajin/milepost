-- Upgrade existing demo installations without reseeding the workspace.
-- Preserve driver IDs, reviews, versions, notes, job receipts and the audit trail.
BEGIN;
CREATE TEMPORARY TABLE demo_alias (driver_id text PRIMARY KEY, old_name text, new_name text) ON COMMIT DROP;
INSERT INTO demo_alias VALUES
  ('D-105', 'Maya Chen', 'Lisa Su'),
  ('D-218', 'Alex Lee', 'Sam Altman'),
  ('D-346', 'Jon Bell', 'Jensen Huang'),
  ('D-194', 'Priya Shah', 'Grace Hopper'),
  ('D-122', 'Alex Lee', 'Sam Altman'),
  ('D-198', 'Sam Park', 'Tim Cook'),
  ('D-304', 'Emma Roy', 'Ada Lovelace'),
  ('D-210', 'Oliver King', 'Linus Torvalds'),
  ('D-148', 'Luca Costa', 'Satya Nadella');

UPDATE "Trip" AS t SET name = a.new_name
FROM demo_alias AS a JOIN "Driver" AS d ON d.id = a.driver_id AND d.name = a.old_name
WHERE t.name = a.old_name AND (
  t."driverId" = a.driver_id OR
  (t."driverId" IS NULL AND a.driver_id = 'D-218' AND t.id IN ('TR-1815', 'TR-1816'))
);
UPDATE "Driver" AS d SET name = a.new_name
FROM demo_alias AS a WHERE d.id = a.driver_id AND d.name = a.old_name;
COMMIT;
