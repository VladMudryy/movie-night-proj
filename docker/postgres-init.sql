-- Runs once on first start of the local Postgres container.
-- The main database (movienight) is created via POSTGRES_DB; this adds an isolated test DB.
CREATE DATABASE movienight_test;
