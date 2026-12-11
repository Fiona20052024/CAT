-- Run once after create-project-assignments.sql.
-- These tables hold private conversations, safe file metadata, and progress history.
CREATE TABLE IF NOT EXISTS `project_messages` (
    `MessageID` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `AssignmentID` BIGINT UNSIGNED NOT NULL,
    `SenderRole` ENUM('Student', 'Supervisor') NOT NULL,
    `SenderIdentifier` VARCHAR(100) NOT NULL,
    `MessageBody` TEXT NOT NULL,
    `ReadAt` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`MessageID`),
    KEY `idx_messages_assignment_created` (`AssignmentID`, `created_at`),
    KEY `idx_messages_assignment_read` (`AssignmentID`, `SenderRole`, `ReadAt`),
    CONSTRAINT `fk_messages_assignment` FOREIGN KEY (`AssignmentID`) REFERENCES `project_assignments` (`AssignmentID`)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `project_documents` (
    `DocumentID` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `AssignmentID` BIGINT UNSIGNED NOT NULL,
    `UploaderRole` ENUM('Student', 'Supervisor') NOT NULL,
    `UploaderIdentifier` VARCHAR(100) NOT NULL,
    `DocumentType` ENUM('Dissertation', 'SourceCode') NOT NULL,
    `OriginalFileName` VARCHAR(255) NOT NULL,
    `StoragePath` VARCHAR(255) NOT NULL,
    `MimeType` VARCHAR(100) NOT NULL,
    `FileSize` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`DocumentID`),
    UNIQUE KEY `uq_documents_storage_path` (`StoragePath`),
    KEY `idx_documents_assignment` (`AssignmentID`),
    CONSTRAINT `fk_documents_assignment` FOREIGN KEY (`AssignmentID`) REFERENCES `project_assignments` (`AssignmentID`)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `project_progress` (
    `ProgressID` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `AssignmentID` BIGINT UNSIGNED NOT NULL,
    `ProgressStage` ENUM('Supervisor Assigned', 'Development', 'Submitted for Review', 'Corrections Required', 'Completed') NOT NULL,
    `ProgressNote` TEXT NOT NULL,
    `UpdatedByRole` ENUM('Administrator', 'Supervisor') NOT NULL,
    `UpdatedByIdentifier` VARCHAR(100) NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ProgressID`),
    KEY `idx_progress_assignment_created` (`AssignmentID`, `created_at`),
    CONSTRAINT `fk_progress_assignment` FOREIGN KEY (`AssignmentID`) REFERENCES `project_assignments` (`AssignmentID`)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
