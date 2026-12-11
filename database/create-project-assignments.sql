-- Run once in phpMyAdmin after creating project_proposals and user.
-- Existing student, option, project, and supervisor tables are preserved.
CREATE TABLE IF NOT EXISTS `project_assignments` (
    `AssignmentID` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `ProposalID` BIGINT UNSIGNED NOT NULL,
    `StudentRegNumber` VARCHAR(30) NOT NULL,
    `SupervisorEmail` VARCHAR(100) NOT NULL,
    `OptionCode` VARCHAR(30) NOT NULL,
    `AssignmentStatus` ENUM('Assigned', 'In Progress', 'Completed') NOT NULL DEFAULT 'Assigned',
    `AssignedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`AssignmentID`),
    UNIQUE KEY `uq_assignment_proposal` (`ProposalID`),
    KEY `idx_assignments_student` (`StudentRegNumber`),
    KEY `idx_assignments_supervisor` (`SupervisorEmail`),
    KEY `idx_assignments_option_status` (`OptionCode`, `AssignmentStatus`),
    CONSTRAINT `fk_assignments_proposal`
        FOREIGN KEY (`ProposalID`) REFERENCES `project_proposals` (`ProposalID`)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT `fk_assignments_student`
        FOREIGN KEY (`StudentRegNumber`) REFERENCES `student` (`StudentRegNumber`)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT `fk_assignments_supervisor`
        FOREIGN KEY (`SupervisorEmail`) REFERENCES `supervisor` (`SupervisorEmail`)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT `fk_assignments_option`
        FOREIGN KEY (`OptionCode`) REFERENCES `option` (`OptionCode`)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
