-- One parse-only sample for every top-level DuckDB 1.5.4 statement family.
CREATE TABLE inventory (id INTEGER PRIMARY KEY, quantity INTEGER);
SELECT * FROM inventory;
SET memory_limit = '4GB';
PRAGMA threads = 4;
CALL checkpoint();
INSERT INTO inventory VALUES (1, 10);
DROP TABLE IF EXISTS old_inventory;
COPY inventory TO 'inventory.parquet' (FORMAT parquet);
EXPLAIN ANALYZE SELECT * FROM inventory;
UPDATE inventory SET quantity = quantity + 1 WHERE id = 1;
PREPARE lookup AS SELECT * FROM inventory WHERE id = $1;
EXECUTE lookup(1);
ALTER TABLE inventory ADD COLUMN note VARCHAR;
BEGIN TRANSACTION;
COMMIT;
DELETE FROM inventory WHERE id = 0;
ATTACH IF NOT EXISTS ':memory:' AS staging;
USE memory;
DETACH staging;
CHECKPOINT;
VACUUM inventory;
RESET memory_limit;
EXPORT DATABASE 'snapshot' (FORMAT parquet);
IMPORT DATABASE 'snapshot';
COMMENT ON TABLE inventory IS 'stock on hand';
DEALLOCATE lookup;
TRUNCATE TABLE inventory;
LOAD json;
INSTALL json;
UPDATE EXTENSIONS;
ANALYZE inventory;
MERGE INTO inventory AS target
USING replenishment AS source
ON target.id = source.id
WHEN MATCHED THEN UPDATE SET quantity = source.quantity
WHEN NOT MATCHED THEN INSERT (id, quantity) VALUES (source.id, source.quantity);
