-- Add the portal's human-readable program choices without changing legacy codes.
INSERT IGNORE INTO `option` (`OptionCode`, `OptionName`) VALUES
    ('IT', 'Information Technology'),
    ('IDT', 'Information Design Technology'),
    ('ECO', 'Economics'),
    ('ELEC', 'Electrical'),
    ('FOODPROC', 'Food Processing')
