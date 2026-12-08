-- Run once as an admin (e.g. root) in MySQL Workbench.
-- Creates the database and a least-privilege app user for the Node.js backend.
-- Change the password below and put the same value in backend/.env (DB_PASSWORD).

CREATE DATABASE IF NOT EXISTS smart_pantry
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

CREATE USER IF NOT EXISTS 'smart_pantry_app'@'localhost' IDENTIFIED BY 'CHANGE_ME_to_a_strong_password';

-- Data access + the DDL rights the migration runner needs. No global privileges.
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON smart_pantry.* TO 'smart_pantry_app'@'localhost';

FLUSH PRIVILEGES;
