CREATE DATABASE IF NOT EXISTS medsutra CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'medsutra'@'localhost' IDENTIFIED BY 'medsutra';
GRANT ALL PRIVILEGES ON medsutra.* TO 'medsutra'@'localhost';
FLUSH PRIVILEGES;
