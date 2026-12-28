BEGIN;

-- 1. Определяем зарубежные города
CREATE TEMP TABLE foreign_cities ON COMMIT DROP AS
SELECT unnest(ARRAY[
    'Варшава',
    'Вильнюс',
    'Рига',
    'Берлин',
    'Прага',
    'Вена',
    'Париж',
    'Лондон'
]) AS name;

-- 2. Определяем зарубежные отделения и склады
CREATE TEMP TABLE foreign_offices ON COMMIT DROP AS
SELECT id
FROM post_offices
WHERE city IN (SELECT name FROM foreign_cities);

-- 3. Определяем связанных сотрудников
CREATE TEMP TABLE foreign_employees ON COMMIT DROP AS
SELECT id
FROM users
WHERE office_id IN (SELECT id FROM foreign_offices)
  AND role IN ('operator', 'warehouse_operator');

-- 4. Определяем международные рейсы
CREATE TEMP TABLE foreign_flights ON COMMIT DROP AS
SELECT id
FROM contractor_flights
WHERE origin_city IN (SELECT name FROM foreign_cities)
   OR destination_city IN (SELECT name FROM foreign_cities);

-- 5. Определяем связанные почтовые отправления
CREATE TEMP TABLE foreign_items ON COMMIT DROP AS
SELECT id
FROM postal_items
WHERE origin_office_id IN (SELECT id FROM foreign_offices)
   OR destination_office_id IN (SELECT id FROM foreign_offices)
   OR current_office_id IN (SELECT id FROM foreign_offices)
   OR warehouse_office_id IN (SELECT id FROM foreign_offices)
   OR contractor_flight_id IN (SELECT id FROM foreign_flights);

-- 6. Удаляем связанные уведомления
DELETE FROM notifications
WHERE payload->>'postalItemId' IN (
    SELECT id::text FROM foreign_items
)
OR payload->>'flightId' IN (
    SELECT id::text FROM foreign_flights
);

-- 7. Удаляем историю зарубежных отправлений
DELETE FROM postal_item_events
WHERE postal_item_id IN (SELECT id FROM foreign_items);

-- 8. Удаляем зарубежные отправления
DELETE FROM postal_items
WHERE id IN (SELECT id FROM foreign_items);

-- 9. Удаляем международные рейсы
DELETE FROM contractor_flights
WHERE id IN (SELECT id FROM foreign_flights);

-- 10. Удаляем шаблоны международных рейсов
DELETE FROM regular_flight_templates
WHERE origin_city IN (SELECT name FROM foreign_cities)
   OR destination_city IN (SELECT name FROM foreign_cities);

-- 11. Удаляем международные направления перевозчиков
DELETE FROM contractor_routes
WHERE origin_city IN (SELECT name FROM foreign_cities)
   OR destination_city IN (SELECT name FROM foreign_cities);

-- 12. Удаляем сотрудников зарубежных отделений
DELETE FROM users
WHERE id IN (SELECT id FROM foreign_employees);

-- 13. Удаляем зарубежные отделения и склады
DELETE FROM post_offices
WHERE id IN (SELECT id FROM foreign_offices);

COMMIT;