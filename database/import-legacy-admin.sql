-- Keep existing administrator logins when their password is already a bcrypt hash.
INSERT IGNORE INTO `user` (`UserEmail`, `FirstName`, `LastName`, `PasswordHash`, `Role`, `OptionCode`, `IsActive`)
SELECT `email`, `firstName`, `lastName`, `passwordHash`, 'admin', NULL, 1
FROM `admin`
WHERE LEFT(`passwordHash`, 4) IN ('$2a$', '$2b$', '$2y$');
