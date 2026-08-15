-- Core query syntax and Friendly SQL
WITH regional_sales AS MATERIALIZED (
  SELECT region, product, amount
  FROM read_parquet('sales/*.parquet')
)
SELECT
  * EXCLUDE (amount) REPLACE (round(amount, 2) AS amount),
  row_number() OVER (PARTITION BY region ORDER BY amount DESC) AS rank
FROM regional_sales
WHERE amount > 0
QUALIFY rank <= 3
ORDER BY region, rank;

FROM range(10) AS t(i)
SELECT i, i ** 2 AS squared
WHERE i % 2 = 0;

SELECT [x * 2 FOR x IN range(5) IF x > 1] AS doubled,
       {'name': 'duck', 'facts': [1, 2, 3]} AS nested,
       $tag$dollar ' quoted' text$tag$ AS source_text;

PIVOT cities
ON year
USING sum(population)
GROUP BY country;

SELECT * FROM trades AS t
ASOF LEFT JOIN prices AS p
ON t.symbol = p.symbol AND t.when >= p.when;

-- Data definition and manipulation
CREATE TABLE IF NOT EXISTS events (
  id BIGINT PRIMARY KEY,
  happened_at TIMESTAMPTZ NOT NULL,
  payload STRUCT(name VARCHAR, values INTEGER[]),
  score DECIMAL(18, 4) DEFAULT 0,
  CHECK (score >= 0)
);

INSERT INTO events BY NAME
VALUES (1, now(), {'name': 'one', 'values': [1]}, 2.5)
ON CONFLICT (id) DO UPDATE SET score = excluded.score
RETURNING *;

UPDATE events SET score = score + 1 WHERE id = 1 RETURNING id, score;
DELETE FROM events WHERE id = 2 RETURNING *;

MERGE INTO events AS target
USING updates AS source
ON target.id = source.id
WHEN MATCHED THEN UPDATE SET score = source.score
WHEN NOT MATCHED THEN INSERT (id, score) VALUES (source.id, source.score);

CREATE OR REPLACE MACRO add_one(x) AS x + 1;
CREATE TYPE mood AS ENUM ('sad', 'ok', 'happy');
CREATE SEQUENCE IF NOT EXISTS serial START 1 INCREMENT BY 1;
CREATE SECRET IF NOT EXISTS cloud (TYPE s3, PROVIDER credential_chain);

ALTER TABLE events ADD COLUMN IF NOT EXISTS labels VARCHAR[];
COPY events TO 'events.parquet' (FORMAT parquet, COMPRESSION zstd);
ATTACH IF NOT EXISTS 'warehouse.db' AS warehouse (READ_ONLY);
EXPORT DATABASE 'snapshot' (FORMAT parquet);

/* outer comment /* nested comment */ still outer */
BEGIN TRANSACTION;
SET memory_limit = '4GB';
CHECKPOINT;
COMMIT;
