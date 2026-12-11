-- Shared login table for admin, supervisor, and coordinator accounts.
CREATE TABLE IF NOT EXISTS `user` (
    `UserEmail` VARCHAR(100) NOT NULL,
    `FirstName` VARCHAR(100) NOT NULL,
    `LastName` VARCHAR(100) NOT NULL,
    `PhoneNumber` VARCHAR(20) NULL,
    `PasswordHash` VARCHAR(255) NOT NULL,
    `Role` ENUM('admin', 'supervisor', 'coordinator') NOT NULL,
    `OptionCode` VARCHAR(30) NULL,
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserEmail`),
    KEY `idx_user_role_program` (`Role`, `OptionCode`, `IsActive`),
    CONSTRAINT `fk_user_option` FOREIGN KEY (`OptionCode`) REFERENCES `option` (`OptionCode`)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
