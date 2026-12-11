-- Run once after selecting the `fyp` database.
-- Preserves the existing Option table and supports many students in one program.
CREATE TABLE IF NOT EXISTS `student_program_assignments` (
    `StudentRegNumber` VARCHAR(30) NOT NULL,
    `OptionCode` VARCHAR(30) NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`StudentRegNumber`),
    KEY `idx_student_program_option` (`OptionCode`),
    CONSTRAINT `fk_student_program_student`
        FOREIGN KEY (`StudentRegNumber`) REFERENCES `student` (`StudentRegNumber`)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT `fk_student_program_option`
        FOREIGN KEY (`OptionCode`) REFERENCES `option` (`OptionCode`)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

