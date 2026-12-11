-- Run this once in phpMyAdmin with the `fyp` database selected.
-- This creates a separate proposal table and leaves all existing tables intact.
CREATE TABLE IF NOT EXISTS `project_proposals` (
    `ProposalID` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `StudentRegNumber` VARCHAR(30) NOT NULL,
    `OptionCode` VARCHAR(30) NULL,
    `ProposalTitle` VARCHAR(200) NOT NULL,
    `ProposalProblems` TEXT NOT NULL,
    `ProposalSolutions` TEXT NOT NULL,
    `ProposalAbstract` TEXT NOT NULL,
    `ProposalStatus` ENUM('Pending', 'Under Review', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    `ProposalFeedback` TEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ProposalID`),
    KEY `idx_proposals_student` (`StudentRegNumber`),
    KEY `idx_proposals_option_status` (`OptionCode`, `ProposalStatus`),
    CONSTRAINT `fk_proposals_student`
        FOREIGN KEY (`StudentRegNumber`) REFERENCES `student` (`StudentRegNumber`)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT `fk_proposals_option`
        FOREIGN KEY (`OptionCode`) REFERENCES `option` (`OptionCode`)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
