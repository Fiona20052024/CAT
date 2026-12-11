
const express = require('express');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const { Op } = require('sequelize');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { sequelize, connectDB } = require('./config/db');
const Student = require('./models/Student');
const Project = require('./models/Project');
const Option = require('./models/Option');
const ProjectProposal = require('./models/ProjectProposal');
const User = require('./models/User');
const Supervisor = require('./models/Supervisor');
const ProjectAssignment = require('./models/ProjectAssignment');
const ProjectMessage = require('./models/ProjectMessage');
const ProjectDocument = require('./models/ProjectDocument');
const ProjectProgress = require('./models/ProjectProgress');
const StudentProgram = require('./models/StudentProgram');

const app = express();

ProjectAssignment.belongsTo(ProjectProposal, { foreignKey: 'ProposalID', as: 'proposal' });
ProjectProposal.hasOne(ProjectAssignment, { foreignKey: 'ProposalID', as: 'assignment' });
ProjectProposal.belongsTo(Option, { foreignKey: 'OptionCode', as: 'option' });
ProjectAssignment.belongsTo(Student, { foreignKey: 'StudentRegNumber', as: 'student' });
ProjectAssignment.belongsTo(Supervisor, { foreignKey: 'SupervisorEmail', as: 'supervisor' });
ProjectAssignment.hasMany(ProjectMessage, { foreignKey: 'AssignmentID', as: 'messages' });
ProjectAssignment.hasMany(ProjectDocument, { foreignKey: 'AssignmentID', as: 'documents' });
ProjectAssignment.hasMany(ProjectProgress, { foreignKey: 'AssignmentID', as: 'progress' });
StudentProgram.belongsTo(Student, { foreignKey: 'StudentRegNumber', as: 'student' });

const privateUploadDirectory = path.join(__dirname, 'private_uploads');
fs.mkdirSync(privateUploadDirectory, { recursive: true });
const documentUpload = multer({
    storage: multer.diskStorage({
        destination: privateUploadDirectory,
        filename: (req, file, callback) => callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
    }),
    limits: { fileSize: 25 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        if (!['.pdf', '.docx', '.zip'].includes(extension)) return callback(new Error('Use PDF or DOCX for a dissertation, or ZIP for source code.'));
        callback(null, true);
    }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
    }
}));

app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    res.locals.portalRole = req.session.student ? 'student' : (req.session.staff?.StaffRole || '');
    res.locals.portalUser = req.session.student || req.session.staff || null;
    next();
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const getPortalOptions = () => Option.findAll({
    order: [['OptionName', 'ASC']]
});

function requireStudent(req, res, next) {
    if (!req.session.student) return res.redirect('/signin');
    next();
}

function requireProgramAdministrator(req, res, next) {
    if (!req.session.staff) return res.redirect('/staff/signin');
    if (!['admin', 'ProgramAdministrator'].includes(req.session.staff.StaffRole)) {
        return res.status(403).send('Program administrator access is required.');
    }
    next();
}

function requireCoordinator(req, res, next) {
    if (!req.session.staff) return res.redirect('/staff/signin');
    if (req.session.staff.StaffRole !== 'coordinator') return res.status(403).send('Coordinator access is required.');
    if (!req.session.staff.OptionCode) return res.status(403).send('This coordinator account is not linked to a program. Contact the administrator.');
    next();
}

async function requireSupervisor(req, res, next) {
    if (!req.session.staff) return res.redirect('/staff/signin');
    if (!['supervisor', 'Supervisor'].includes(req.session.staff.StaffRole)) return res.status(403).send('Supervisor access is required.');
    const account = await User.findByPk(req.session.staff.StaffEmail);
    if (!account || !account.IsActive) {
        req.session.destroy(() => {});
        return res.status(403).send('This supervisor account is inactive. Contact your program administrator.');
    }
    next();
}

app.get('/', async (req, res) => {
    try {
        const recentProjects = await Project.findAll({ where: { status: 'completed' }, order: [['created_at', 'DESC']], limit: 3 });
        res.render('home', { recentProjects });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load the project portal home page.');
    }
});

async function renderSignupPage(res, status = 200, error = '', values = {}) {
    const options = await getPortalOptions();
    return res.status(status).render('register', { options, error, values });
}

app.get('/signup', async (req, res) => {
    try {
        await renderSignupPage(res);
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load the sign-up page.');
    }
});
// Keep the older links working while using the requested Sign Up / Sign In names.
app.get('/register', (req, res) => res.redirect('/signup'));

app.post('/signup', async (req, res) => {
    try {
        const {
            StudentRegNumber,
            StudentFirstName,
            StudentLastName,
            StudentGender,
            StudentEmail,
            StudentPhoneNumber,
            OptionCode,
            StudentPassword,
            ConfirmPassword
        } = req.body;

        if (!StudentRegNumber || !StudentFirstName || !StudentLastName ||
            !StudentGender || !StudentEmail || !StudentPhoneNumber ||
            !StudentPassword || !ConfirmPassword) {
            return renderSignupPage(res, 400, 'Complete all required fields.', req.body);
        }

        if (!/^[A-Za-z0-9/-]{4,30}$/.test(StudentRegNumber))
            return renderSignupPage(res, 400, 'Invalid registration number.', req.body);

        if (!/^[A-Za-z ]{2,100}$/.test(StudentFirstName) ||
            !/^[A-Za-z ]{2,100}$/.test(StudentLastName))
            return renderSignupPage(res, 400, 'Enter valid first and last names.', req.body);

        if (!['Male', 'Female'].includes(StudentGender))
            return renderSignupPage(res, 400, 'Select a valid gender.', req.body);

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(StudentEmail))
            return renderSignupPage(res, 400, 'Enter a valid email address.', req.body);

        if (!/^\d{10}$/.test(StudentPhoneNumber))
            return renderSignupPage(res, 400, 'Phone number must contain exactly 10 digits.', req.body);

        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(StudentPassword))
            return renderSignupPage(res, 400, 'Password must contain uppercase, lowercase, number, and special character.', req.body);

        if (StudentPassword !== ConfirmPassword)
            return renderSignupPage(res, 400, 'Passwords do not match.', req.body);

        const selectedOptionCode = String(OptionCode || '').trim();
        const option = selectedOptionCode ? await Option.findByPk(selectedOptionCode) : null;
        if (selectedOptionCode && !option) return renderSignupPage(res, 400, 'Choose a valid program option or leave it blank.', req.body);

        const existing = await Student.findOne({
            where: {
                [Op.or]: [
                    { StudentRegNumber },
                    { StudentEmail },
                    { StudentPhoneNumber }
                ]
            }
        });

        if (existing)
            return renderSignupPage(res, 409, 'Registration number, email, or phone already exists.', req.body);

        const transaction = await sequelize.transaction();
        try {
            await Student.create({
                StudentRegNumber,
                StudentFirstName,
                StudentLastName,
                StudentGender,
                StudentEmail,
                StudentPhoneNumber,
                StudentPassword: await bcrypt.hash(StudentPassword, 10),
                OptionCode: option?.OptionCode || null
            }, { transaction });
            if (option) await StudentProgram.create({ StudentRegNumber, OptionCode: option.OptionCode }, { transaction });
            await transaction.commit();
        } catch (error) {
            await transaction.rollback();
            throw error;
        }

        res.redirect('/signin');

    } catch (error) {
        console.error(error);
        if (error.name === 'SequelizeUniqueConstraintError') {
            return renderSignupPage(res, 409, 'Registration number, email, or phone already exists.', req.body);
        }
        res.status(500).send('Sign up failed.');
    }
});

app.get('/login', (req, res) => res.render('login', {
    error: '', type: req.query.type === 'staff' ? 'staff' : 'student'
}));
app.get('/signin', (req, res) => res.redirect('/login?type=student'));
app.get('/staff/signin', (req, res) => res.redirect('/login?type=staff'));

app.post('/staff/signin', async (req, res) => {
    try {
        const email = String(req.body.StaffEmail || '').trim().toLowerCase();
        const password = String(req.body.StaffPassword || '');
        const account = await User.findByPk(email);
        if (!account || !account.IsActive || !(await bcrypt.compare(password, account.PasswordHash))) {
            return res.status(401).render('login', { error: 'Email or password is incorrect, or this account is inactive.', type: 'staff' });
        }
        req.session.regenerate(error => {
            if (error) return res.status(500).send('Staff sign in failed.');
            req.session.staff = {
                StaffEmail: account.UserEmail,
                StaffFirstName: account.FirstName,
                StaffLastName: account.LastName,
                StaffRole: account.Role,
                OptionCode: account.OptionCode
            };
            req.session.save(saveError => {
                if (saveError) return res.status(500).send('Staff sign in failed.');
                res.redirect(({ admin: '/admin', supervisor: '/supervisor', coordinator: '/coordinator' })[account.Role]);
            });
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Staff sign in failed.');
    }
});

app.post('/signin', async (req, res) => {
    try {
        const { StudentRegNumber, StudentPassword } = req.body;

        if (!StudentRegNumber || !StudentPassword)
            return res.status(400).render('login', { error: 'Enter your registration number and password.', type: 'student' });

        const student = await Student.findByPk(StudentRegNumber);

        if (!student || !(await bcrypt.compare(StudentPassword, student.StudentPassword)))
            return res.status(401).render('login', { error: 'Registration number or password is incorrect.', type: 'student' });

        req.session.regenerate(error => {
            if (error) return res.status(500).send('Sign in failed.');

            req.session.student = {
                StudentRegNumber: student.StudentRegNumber,
                StudentFirstName: student.StudentFirstName,
                StudentLastName: student.StudentLastName
            };

            req.session.save(error => {
                if (error) return res.status(500).send('Sign in failed.');
                res.redirect('/dashboard');
            });
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Sign in failed.');
    }
});

app.get('/dashboard', requireStudent, async (req, res) => {
    try {
        const studentRegNumber = req.session.student.StudentRegNumber;
        const [option, repositoryProjects] = await Promise.all([
            getStudentOption(studentRegNumber),
            Project.count({ where: { status: 'completed' } })
        ]);
        let proposalStats = null;
        let proposalTableReady = true;
        try {
            const [totalProposals, awaitingReview, approvedProposals] = await Promise.all([
                ProjectProposal.count({ where: { StudentRegNumber: studentRegNumber } }),
                ProjectProposal.count({
                    where: {
                        StudentRegNumber: studentRegNumber,
                        ProposalStatus: { [Op.in]: ['Pending', 'Under Review'] }
                    }
                }),
                ProjectProposal.count({ where: { StudentRegNumber: studentRegNumber, ProposalStatus: 'Approved' } })
            ]);
            proposalStats = { totalProposals, awaitingReview, approvedProposals };
        } catch (error) {
            if (error.original?.code !== 'ER_NO_SUCH_TABLE' && error.original?.errno !== 1146) throw error;
            proposalTableReady = false;
        }
        let workflowReady = true;
        let assignment = null;
        let unreadMessages = null;
        let latestProgress = null;
        try {
            assignment = await ProjectAssignment.findOne({
                where: { StudentRegNumber: studentRegNumber },
                include: [{ model: Supervisor, as: 'supervisor' }, { model: ProjectProposal, as: 'proposal' }],
                order: [['AssignedAt', 'DESC']]
            });
            if (assignment) {
                latestProgress = await ProjectProgress.findOne({
                    where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'DESC']]
                });
                unreadMessages = await ProjectMessage.count({
                    where: { AssignmentID: assignment.AssignmentID, SenderRole: 'Supervisor', ReadAt: null }
                });
            }
        } catch (error) {
            if (error.original?.code !== 'ER_NO_SUCH_TABLE' && error.original?.errno !== 1146) throw error;
            workflowReady = false;
        }
        res.render('dashboard', {
            student: req.session.student,
            option,
            proposalTableReady,
            workflowReady,
            assignment,
            latestProgress,
            stats: { ...proposalStats, repositoryProjects, unreadMessages }
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load your dashboard.');
    }
});

app.get('/profile', requireStudent, async (req, res) => {
    try {
        const student = await Student.findByPk(req.session.student.StudentRegNumber, {
            attributes: { exclude: ['StudentPassword'] }
        });
        if (!student) {
            req.session.destroy(() => {});
            return res.redirect('/signin');
        }
        const option = await getStudentOption(student.StudentRegNumber);
        res.render('student-profile', {
            student,
            option,
            message: req.query.updated ? 'Your profile was updated.' : '',
            error: ''
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load your profile.');
    }
});

app.post('/profile', requireStudent, async (req, res) => {
    const studentRegNumber = req.session.student.StudentRegNumber;
    const profile = {
        StudentFirstName: String(req.body.StudentFirstName || '').trim(),
        StudentLastName: String(req.body.StudentLastName || '').trim(),
        StudentGender: String(req.body.StudentGender || '').trim(),
        StudentEmail: String(req.body.StudentEmail || '').trim().toLowerCase(),
        StudentPhoneNumber: String(req.body.StudentPhoneNumber || '').trim()
    };

    const validationError =
        !/^[A-Za-z ]{2,100}$/.test(profile.StudentFirstName) || !/^[A-Za-z ]{2,100}$/.test(profile.StudentLastName)
            ? 'Enter a valid first and last name.'
            : !['Male', 'Female'].includes(profile.StudentGender)
                ? 'Select a valid gender.'
                : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.StudentEmail)
                    ? 'Enter a valid email address.'
                    : !/^\d{10}$/.test(profile.StudentPhoneNumber)
                        ? 'Phone number must contain exactly 10 digits.'
                        : '';

    try {
        const student = await Student.findByPk(studentRegNumber, {
            attributes: { exclude: ['StudentPassword'] }
        });
        if (!student) return res.status(404).send('Student account not found.');
        const option = await getStudentOption(studentRegNumber);

        if (validationError) {
            return res.status(400).render('student-profile', {
                student: { ...student.toJSON(), ...profile }, option, message: '', error: validationError
            });
        }

        const duplicate = await Student.findOne({
            where: {
                [Op.or]: [
                    { StudentEmail: profile.StudentEmail },
                    { StudentPhoneNumber: profile.StudentPhoneNumber }
                ],
                StudentRegNumber: { [Op.ne]: studentRegNumber }
            }
        });
        if (duplicate) {
            return res.status(409).render('student-profile', {
                student: { ...student.toJSON(), ...profile }, option, message: '',
                error: 'That email or phone number is already used by another account.'
            });
        }

        await student.update(profile);
        req.session.student.StudentFirstName = student.StudentFirstName;
        req.session.student.StudentLastName = student.StudentLastName;
        res.redirect('/profile?updated=1');
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not update your profile.');
    }
});

async function getStudentOption(studentRegNumber) {
    try {
        const assignment = await StudentProgram.findByPk(studentRegNumber);
        if (assignment) return Option.findByPk(assignment.OptionCode);
    } catch (error) {
        if (error.original?.code !== 'ER_NO_SUCH_TABLE' && error.original?.errno !== 1146) throw error;
    }
    const student = await Student.findByPk(studentRegNumber, { attributes: ['OptionCode'] });
    return student?.OptionCode ? Option.findByPk(student.OptionCode) : null;
}

app.get('/admin', requireProgramAdministrator, async (req, res) => {
    try {
        const optionCode = req.session.staff.OptionCode;
        const scope = optionCode ? { OptionCode: optionCode } : {};
        const [option, totalProposals, pendingProposals, approvedProposals, projects] = await Promise.all([
            optionCode ? Option.findByPk(optionCode) : null,
            ProjectProposal.count({ where: scope }),
            ProjectProposal.count({ where: { ...scope, ProposalStatus: 'Pending' } }),
            ProjectProposal.count({ where: { ...scope, ProposalStatus: 'Approved' } }),
            Project.count({ where: { ...scope, status: 'completed' } })
        ]);
        res.render('admin-dashboard', {
            staff: req.session.staff,
            option,
            stats: { totalProposals, pendingProposals, approvedProposals, projects }
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load the program administrator dashboard.');
    }
});

app.get('/admin/users', requireProgramAdministrator, async (req, res) => {
    try {
        const [users, options, allOptions] = await Promise.all([
            User.findAll({ order: [['Role', 'ASC'], ['LastName', 'ASC']] }),
            getPortalOptions(),
            Option.findAll({ order: [['OptionName', 'ASC']] })
        ]);
        const message = req.query.created ? 'Staff account created.' : req.query.updated ? 'Staff account updated.' : req.query.deleted ? 'Staff account deleted.' : '';
        const error = req.query.error === 'assigned' ? 'This account has project history or active assignments and cannot be deleted or moved.'
            : req.query.error === 'history' ? 'This supervisor is linked to a legacy completed project and cannot be removed or moved.'
                : req.query.error ? 'Check the staff details and try again.' : '';
        res.render('admin-users', { staff: req.session.staff, users, options, allOptions, error, message });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load staff accounts.');
    }
});

app.post('/admin/users', requireProgramAdministrator, async (req, res) => {
    const UserEmail = String(req.body.UserEmail || '').trim().toLowerCase();
    const FirstName = String(req.body.FirstName || '').trim();
    const LastName = String(req.body.LastName || '').trim();
    const PhoneNumber = String(req.body.PhoneNumber || '').trim();
    const Role = String(req.body.Role || '');
    const Password = String(req.body.Password || '');
    const OptionCode = String(req.body.OptionCode || '').trim() || null;
    let error = '';
    try {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(UserEmail)) error = 'Enter a valid email address.';
        else if (!/^[A-Za-z][A-Za-z '-]{1,99}$/.test(FirstName) || !/^[A-Za-z][A-Za-z '-]{1,99}$/.test(LastName)) error = 'Enter valid first and last names.';
        else if (PhoneNumber && !/^\d{10}$/.test(PhoneNumber)) error = 'Phone number must contain 10 digits.';
        else if (!['supervisor', 'coordinator'].includes(Role)) error = 'Choose Supervisor or Coordinator.';
        else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(Password)) error = 'Password must be at least 12 characters and include uppercase, lowercase, a number, and a symbol.';
        else if (!OptionCode || !(await Option.findByPk(OptionCode))) error = 'Create and select a program for this account.';
        else if (await User.findByPk(UserEmail)) error = 'An account already uses this email.';
        if (error) throw new Error(error);
        const transaction = await sequelize.transaction();
        try {
            const passwordHash = await bcrypt.hash(Password, 12);
            await User.create({ UserEmail, FirstName, LastName, PhoneNumber: PhoneNumber || null, PasswordHash: passwordHash, Role, OptionCode, IsActive: true }, { transaction });
            if (Role === 'supervisor') {
                await Supervisor.upsert({ SupervisorEmail: UserEmail, SupervisorFirstName: FirstName, SupervisorLastName: LastName, SupervisorPhoneNumber: PhoneNumber || null, PasswordHash: passwordHash }, { transaction });
            }
            await transaction.commit();
        } catch (cause) { await transaction.rollback(); throw cause; }
        return res.redirect('/admin/users?created=1');
    } catch (cause) {
        const [users, options, allOptions] = await Promise.all([
            User.findAll({ order: [['Role', 'ASC'], ['LastName', 'ASC']] }).catch(() => []),
            getPortalOptions().catch(() => []),
            Option.findAll({ order: [['OptionName', 'ASC']] }).catch(() => [])
        ]);
        res.status(error || cause.name === 'SequelizeUniqueConstraintError' ? 400 : 500).render('admin-users', {
            staff: req.session.staff, users, options, allOptions, error: error || (cause.name === 'SequelizeUniqueConstraintError' ? 'An account already uses this email.' : 'Could not create the account.'), message: ''
        });
    }
});

app.post('/admin/users/:email/status', requireProgramAdministrator, async (req, res) => {
    try {
        const email = String(req.params.email || '').trim().toLowerCase();
        const account = await User.findByPk(email);
        if (!account || account.Role === 'admin' || email === req.session.staff.StaffEmail.toLowerCase()) {
            return res.status(404).send('Managed staff account not found.');
        }
        account.IsActive = String(req.body.IsActive) === '1';
        await account.save();
        res.redirect('/admin/users?updated=1');
    } catch (error) {
        console.error(error); res.status(500).send('Could not update staff account status.');
    }
});

app.post('/admin/users/:email/edit', requireProgramAdministrator, async (req, res) => {
    const email = String(req.params.email || '').trim().toLowerCase();
    const transaction = await sequelize.transaction();
    try {
        const account = await User.findByPk(email, { transaction });
        if (!account || account.Role === 'admin') {
            await transaction.rollback(); return res.status(404).send('Managed staff account not found.');
        }
        const FirstName = String(req.body.FirstName || '').trim();
        const LastName = String(req.body.LastName || '').trim();
        const PhoneNumber = String(req.body.PhoneNumber || '').trim();
        const Role = String(req.body.Role || '');
        const OptionCode = String(req.body.OptionCode || '').trim();
        const Password = String(req.body.Password || '');
        const option = OptionCode ? await Option.findByPk(OptionCode, { transaction }) : null;
        if (!/^[A-Za-z][A-Za-z '-]{1,99}$/.test(FirstName) || !/^[A-Za-z][A-Za-z '-]{1,99}$/.test(LastName) ||
            (PhoneNumber && !/^\d{10}$/.test(PhoneNumber)) || !['supervisor', 'coordinator'].includes(Role) || !option ||
            (Password && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(Password))) {
            await transaction.rollback(); return res.redirect('/admin/users?error=invalid');
        }
        const assignmentCount = await ProjectAssignment.count({ where: { SupervisorEmail: email }, transaction });
        const supervisorRecord = await Supervisor.findByPk(email, { transaction });
        if (assignmentCount && (Role !== 'supervisor' || OptionCode !== account.OptionCode)) {
            await transaction.rollback(); return res.redirect('/admin/users?error=assigned');
        }
        const passwordHash = Password ? await bcrypt.hash(Password, 12) : account.PasswordHash;
        await account.update({
            FirstName, LastName, PhoneNumber: PhoneNumber || null, Role, OptionCode,
            ...(Password ? { PasswordHash: passwordHash } : {})
        }, { transaction });
        if (Role === 'supervisor') {
            if (supervisorRecord) await supervisorRecord.update({
                SupervisorFirstName: FirstName, SupervisorLastName: LastName,
                SupervisorPhoneNumber: PhoneNumber || null,
                ...(Password ? { PasswordHash: passwordHash } : {})
            }, { transaction });
            else await Supervisor.create({
                SupervisorEmail: email, SupervisorFirstName: FirstName, SupervisorLastName: LastName,
                SupervisorPhoneNumber: PhoneNumber || null, PasswordHash: passwordHash
            }, { transaction });
        } else if (supervisorRecord) {
            await supervisorRecord.destroy({ transaction });
        }
        await transaction.commit();
        res.redirect('/admin/users?updated=1');
    } catch (error) {
        await transaction.rollback();
        console.error(error); res.status(500).send('Could not update staff account.');
    }
});

app.post('/admin/users/:email/delete', requireProgramAdministrator, async (req, res) => {
    const email = String(req.params.email || '').trim().toLowerCase();
    const transaction = await sequelize.transaction();
    try {
        const account = await User.findByPk(email, { transaction });
        if (!account || account.Role === 'admin' || email === req.session.staff.StaffEmail.toLowerCase()) {
            await transaction.rollback(); return res.status(404).send('Managed staff account not found.');
        }
        const [assignmentCount, supervisorRecord] = await Promise.all([
            ProjectAssignment.count({ where: { SupervisorEmail: email }, transaction }),
            Supervisor.findByPk(email, { transaction })
        ]);
        if (assignmentCount) {
            await transaction.rollback(); return res.redirect('/admin/users?error=assigned');
        }
        if (supervisorRecord) await supervisorRecord.destroy({ transaction });
        await account.destroy({ transaction });
        await transaction.commit();
        res.redirect('/admin/users?deleted=1');
    } catch (error) {
        await transaction.rollback();
        console.error(error); res.status(500).send('Could not delete staff account.');
    }
});

app.post('/admin/options', requireProgramAdministrator, async (req, res) => {
    const OptionCode = String(req.body.OptionCode || '').trim().toUpperCase();
    const OptionName = String(req.body.OptionName || '').trim();
    try {
        if (!/^[A-Z0-9-]{2,20}$/.test(OptionCode) || OptionName.length < 2 || OptionName.length > 100) return res.status(400).send('Enter a valid program code and name.');
        await Option.create({ OptionCode, OptionName });
        res.redirect('/admin/users?created=1');
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') return res.status(409).send('That program code already exists.');
        console.error(error); res.status(500).send('Could not add the program.');
    }
});

app.get('/admin/projects', requireProgramAdministrator, async (req, res) => {
    try {
        const scope = req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {};
        const [projects, students, allOptions] = await Promise.all([
            Project.findAll({ where: { ...scope, status: 'completed' }, order: [['created_at', 'DESC']] }),
            Student.findAll({ attributes: ['StudentRegNumber', 'StudentFirstName', 'StudentLastName'], order: [['StudentRegNumber', 'ASC']] }),
            getPortalOptions()
        ]);
        const option = req.session.staff.OptionCode ? await Option.findByPk(req.session.staff.OptionCode) : null;
        res.render('admin-projects', {
            staff: req.session.staff, option, projects, students, allOptions, error: '',
            message: req.query.created ? 'Project added to the completed repository.' : '',
            formError: req.query.error === 'invalid' ? 'Choose a valid student and program, then complete all project details.' : ''
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load completed projects.');
    }
});

app.get('/admin/students', requireProgramAdministrator, async (req, res) => {
    try {
        const [students, mappings, options, allOptions] = await Promise.all([
            Student.findAll({ attributes: { exclude: ['StudentPassword'] }, order: [['StudentRegNumber', 'ASC']] }),
            StudentProgram.findAll({ attributes: ['StudentRegNumber', 'OptionCode'] }),
            getPortalOptions(),
            Option.findAll({ order: [['OptionName', 'ASC']] })
        ]);
        const optionNames = new Map(allOptions.map(option => [option.OptionCode, option.OptionName]));
        const mappingByStudent = new Map(students.filter(student => student.OptionCode)
            .map(student => [student.StudentRegNumber, student.OptionCode]));
        mappings.forEach(mapping => mappingByStudent.set(mapping.StudentRegNumber, mapping.OptionCode));
        const studentsWithProgram = students.map(student => ({
            ...student.toJSON(),
            OptionCode: mappingByStudent.get(student.StudentRegNumber) || null,
            OptionName: optionNames.get(mappingByStudent.get(student.StudentRegNumber)) || ''
        }));
        const message = req.query.created ? 'Student account created.' : req.query.updated ? 'Student account updated.' : req.query.deleted ? 'Student account deleted.' : '';
        const error = req.query.error === 'history' ? 'This student has proposal or assignment history, so the account cannot be deleted.'
            : req.query.error === 'duplicate' ? 'That registration number, email, or phone number is already in use.'
                : req.query.error ? 'The student account could not be changed.' : '';
        res.render('admin-students', { staff: req.session.staff, students: studentsWithProgram, options, allOptions, message, error });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load student accounts.');
    }
});

app.post('/admin/students', requireProgramAdministrator, async (req, res) => {
    const student = {
        StudentRegNumber: String(req.body.StudentRegNumber || '').trim(),
        StudentFirstName: String(req.body.StudentFirstName || '').trim(),
        StudentLastName: String(req.body.StudentLastName || '').trim(),
        StudentGender: String(req.body.StudentGender || '').trim(),
        StudentEmail: String(req.body.StudentEmail || '').trim().toLowerCase(),
        StudentPhoneNumber: String(req.body.StudentPhoneNumber || '').trim(),
        StudentPassword: String(req.body.StudentPassword || ''),
        OptionCode: String(req.body.OptionCode || '').trim()
    };
    const option = student.OptionCode ? await Option.findByPk(student.OptionCode) : null;
    if (!/^[A-Za-z0-9/-]{4,30}$/.test(student.StudentRegNumber) ||
        !/^[A-Za-z][A-Za-z '-]{1,99}$/.test(student.StudentFirstName) || !/^[A-Za-z][A-Za-z '-]{1,99}$/.test(student.StudentLastName) ||
        !['Male', 'Female'].includes(student.StudentGender) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student.StudentEmail) ||
        !/^\d{10}$/.test(student.StudentPhoneNumber) || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(student.StudentPassword) ||
        (student.OptionCode && !option)) return res.redirect('/admin/students?error=invalid');
    const transaction = await sequelize.transaction();
    try {
        await Student.create({
            StudentRegNumber: student.StudentRegNumber, StudentFirstName: student.StudentFirstName,
            StudentLastName: student.StudentLastName, StudentGender: student.StudentGender,
            StudentEmail: student.StudentEmail, StudentPhoneNumber: student.StudentPhoneNumber,
            StudentPassword: await bcrypt.hash(student.StudentPassword, 10),
            OptionCode: option?.OptionCode || null
        }, { transaction });
        if (option) await StudentProgram.create({ StudentRegNumber: student.StudentRegNumber, OptionCode: option.OptionCode }, { transaction });
        await transaction.commit();
        res.redirect('/admin/students?created=1');
    } catch (error) {
        await transaction.rollback();
        if (error.name === 'SequelizeUniqueConstraintError') return res.redirect('/admin/students?error=duplicate');
        console.error(error); res.status(500).send('Could not create student account.');
    }
});

app.post('/admin/students/:regNumber/edit', requireProgramAdministrator, async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const student = await Student.findByPk(req.params.regNumber, { transaction });
        if (!student) { await transaction.rollback(); return res.status(404).send('Student not found.'); }
        const values = {
            StudentFirstName: String(req.body.StudentFirstName || '').trim(),
            StudentLastName: String(req.body.StudentLastName || '').trim(),
            StudentGender: String(req.body.StudentGender || '').trim(),
            StudentEmail: String(req.body.StudentEmail || '').trim().toLowerCase(),
            StudentPhoneNumber: String(req.body.StudentPhoneNumber || '').trim(),
            StudentPassword: String(req.body.StudentPassword || ''),
            OptionCode: String(req.body.OptionCode || '').trim()
        };
        const option = values.OptionCode ? await Option.findByPk(values.OptionCode, { transaction }) : null;
        if (!/^[A-Za-z][A-Za-z '-]{1,99}$/.test(values.StudentFirstName) || !/^[A-Za-z][A-Za-z '-]{1,99}$/.test(values.StudentLastName) ||
            !['Male', 'Female'].includes(values.StudentGender) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.StudentEmail) ||
            !/^\d{10}$/.test(values.StudentPhoneNumber) || (values.StudentPassword && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(values.StudentPassword)) ||
            (values.OptionCode && !option)) {
            await transaction.rollback(); return res.redirect('/admin/students?error=invalid');
        }
        await student.update({
            StudentFirstName: values.StudentFirstName, StudentLastName: values.StudentLastName,
            StudentGender: values.StudentGender, StudentEmail: values.StudentEmail,
            StudentPhoneNumber: values.StudentPhoneNumber,
            OptionCode: option?.OptionCode || null,
            ...(values.StudentPassword ? { StudentPassword: await bcrypt.hash(values.StudentPassword, 10) } : {})
        }, { transaction });
        if (option) await StudentProgram.upsert({ StudentRegNumber: student.StudentRegNumber, OptionCode: option.OptionCode }, { transaction });
        else await StudentProgram.destroy({ where: { StudentRegNumber: student.StudentRegNumber }, transaction });
        await transaction.commit();
        res.redirect('/admin/students?updated=1');
    } catch (error) {
        await transaction.rollback();
        if (error.name === 'SequelizeUniqueConstraintError') return res.redirect('/admin/students?error=duplicate');
        console.error(error); res.status(500).send('Could not update student account.');
    }
});

app.post('/admin/students/:regNumber/delete', requireProgramAdministrator, async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const student = await Student.findByPk(req.params.regNumber, { transaction });
        if (!student) { await transaction.rollback(); return res.status(404).send('Student not found.'); }
        const proposalCount = await ProjectProposal.count({ where: { StudentRegNumber: student.StudentRegNumber }, transaction });
        const assignmentCount = await ProjectAssignment.count({ where: { StudentRegNumber: student.StudentRegNumber }, transaction });
        if (proposalCount || assignmentCount) {
            await transaction.rollback(); return res.redirect('/admin/students?error=history');
        }
        await StudentProgram.destroy({ where: { StudentRegNumber: student.StudentRegNumber }, transaction });
        await student.destroy({ transaction });
        await transaction.commit();
        res.redirect('/admin/students?deleted=1');
    } catch (error) {
        await transaction.rollback();
        console.error(error); res.status(500).send('Could not delete student account.');
    }
});

app.post('/admin/students/:regNumber/assign', requireProgramAdministrator, async (req, res) => {
    try {
        const student = await Student.findByPk(req.params.regNumber);
        if (!student) return res.status(404).send('Student not found.');
        const currentProgram = await getStudentOption(student.StudentRegNumber);
        if (currentProgram && currentProgram.OptionCode !== req.session.staff.OptionCode) {
            return res.status(409).send('This student is already assigned to another program.');
        }
        if (!currentProgram) {
            await student.update({ OptionCode: req.session.staff.OptionCode });
            await StudentProgram.create({
                StudentRegNumber: student.StudentRegNumber,
                OptionCode: req.session.staff.OptionCode
            });
        }
        res.redirect('/admin/students?assigned=1');
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not assign this student.');
    }
});

app.post('/admin/projects', requireProgramAdministrator, async (req, res) => {
    const project = {
        ProjectName: String(req.body.ProjectName || '').trim(),
        ProjectProblems: String(req.body.ProjectProblems || '').trim(),
        ProjectSolutions: String(req.body.ProjectSolutions || '').trim(),
        ProjectAbstract: String(req.body.ProjectAbstract || '').trim(),
        StudentRegNumber: String(req.body.StudentRegNumber || '').trim(),
        OptionCode: String(req.body.OptionCode || req.session.staff.OptionCode || '').trim()
    };
    try {
        const [student, option] = await Promise.all([
            Student.findByPk(project.StudentRegNumber),
            Option.findByPk(project.OptionCode)
        ]);
        if (!student || !option || (req.session.staff.OptionCode && project.OptionCode !== req.session.staff.OptionCode) ||
            project.ProjectName.length < 3 || project.ProjectName.length > 180 ||
            !project.ProjectProblems || !project.ProjectSolutions || !project.ProjectAbstract) {
            return res.redirect('/admin/projects?error=invalid');
        }
        await Project.create({ ...project, status: 'completed' });
        res.redirect('/admin/projects?created=1');
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not add the completed project. Check that the student and program are valid.');
    }
});

app.get('/admin/projects/:code/edit', requireProgramAdministrator, async (req, res) => {
    try {
        const project = await Project.findOne({
            where: { ProjectCode: req.params.code, ...(req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {}) }
        });
        if (!project) return res.status(404).send('Project not found in your program.');
        res.render('admin-project-edit', { staff: req.session.staff, project, error: '' });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not open this project.');
    }
});

app.post('/admin/projects/:code/edit', requireProgramAdministrator, async (req, res) => {
    try {
        const project = await Project.findOne({
            where: { ProjectCode: req.params.code, ...(req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {}) }
        });
        if (!project) return res.status(404).send('Project not found in your program.');
        const updates = {
            ProjectName: String(req.body.ProjectName || '').trim(),
            ProjectProblems: String(req.body.ProjectProblems || '').trim(),
            ProjectSolutions: String(req.body.ProjectSolutions || '').trim(),
            ProjectAbstract: String(req.body.ProjectAbstract || '').trim()
        };
        if (updates.ProjectName.length < 3 || updates.ProjectName.length > 180 || !updates.ProjectProblems || !updates.ProjectSolutions || !updates.ProjectAbstract) {
            return res.status(400).render('admin-project-edit', { staff: req.session.staff, project: { ...project.toJSON(), ...updates }, error: 'Complete all project details and use a title between 3 and 180 characters.' });
        }
        await project.update(updates);
        res.redirect('/admin/projects?updated=1');
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not update this project.');
    }
});

app.get('/admin/proposals', requireProgramAdministrator, async (req, res) => {
    try {
        const statuses = ['Pending', 'Under Review', 'Approved', 'Rejected'];
        const status = statuses.includes(req.query.status) ? req.query.status : '';
        const where = req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {};
        if (status) where.ProposalStatus = status;
        const proposals = await ProjectProposal.findAll({ where, order: [['created_at', 'DESC']] });
        res.render('admin-proposals', { staff: req.session.staff, proposals, statuses, selectedStatus: status, basePath: '/admin' });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load program proposals.');
    }
});

app.get('/coordinator', requireCoordinator, async (req, res) => {
    try {
        const where = {};
        const [total, pending, approved, rejected] = await Promise.all([
            ProjectProposal.count({ where }),
            ProjectProposal.count({ where: { ...where, ProposalStatus: 'Pending' } }),
            ProjectProposal.count({ where: { ...where, ProposalStatus: 'Approved' } }),
            ProjectProposal.count({ where: { ...where, ProposalStatus: 'Rejected' } })
        ]);
        const option = await Option.findByPk(req.session.staff.OptionCode);
        res.render('coordinator-dashboard', { staff: req.session.staff, option, stats: { total, pending, approved, rejected } });
    } catch (error) { console.error(error); res.status(500).send('Could not load the coordinator dashboard.'); }
});

app.get('/coordinator/proposals', requireCoordinator, async (req, res) => {
    try {
        const statuses = ['Pending', 'Under Review', 'Approved', 'Rejected'];
        const status = statuses.includes(req.query.status) ? req.query.status : '';
        const where = {};
        if (status) where.ProposalStatus = status;
        const proposals = await ProjectProposal.findAll({ where, include: [{ model: Option, as: 'option', attributes: ['OptionCode', 'OptionName'] }], order: [['created_at', 'DESC']] });
        res.render('admin-proposals', { staff: req.session.staff, proposals, statuses, selectedStatus: status, basePath: '/coordinator' });
    } catch (error) { console.error(error); res.status(500).send('Could not load proposals for this program.'); }
});

app.get('/coordinator/proposals/:id', requireCoordinator, async (req, res) => {
    try {
        const proposal = await ProjectProposal.findByPk(req.params.id, { include: [{ model: Option, as: 'option', attributes: ['OptionCode', 'OptionName'] }] });
        if (!proposal) return res.status(404).send('Proposal not found.');
        res.render('admin-proposal-details', { staff: req.session.staff, proposal, error: '', basePath: '/coordinator' });
    } catch (error) { console.error(error); res.status(500).send('Could not load this proposal.'); }
});

app.post('/coordinator/proposals/:id/review', requireCoordinator, async (req, res) => {
    try {
        const proposal = await ProjectProposal.findByPk(req.params.id);
        if (!proposal) return res.status(404).send('Proposal not found.');
        if (proposal.ProposalStatus === 'Approved') return res.status(403).send('Approved proposals are final.');
        const status = String(req.body.ProposalStatus || '');
        const feedback = String(req.body.ProposalFeedback || '').trim();
        if (!['Under Review', 'Approved', 'Rejected'].includes(status)) return res.status(400).render('admin-proposal-details', { staff: req.session.staff, proposal, error: 'Choose Under Review, Approved, or Rejected.', basePath: '/coordinator' });
        if (status === 'Rejected' && !feedback) return res.status(400).render('admin-proposal-details', { staff: req.session.staff, proposal, error: 'Add feedback explaining the rejection.', basePath: '/coordinator' });
        if (feedback.length > 10000) return res.status(400).render('admin-proposal-details', { staff: req.session.staff, proposal, error: 'Feedback must be 10,000 characters or fewer.', basePath: '/coordinator' });
        await proposal.update({
            ProposalStatus: status,
            ProposalFeedback: feedback || null,
            OptionCode: proposal.OptionCode || req.session.staff.OptionCode
        });
        res.redirect(`/coordinator/proposals/${proposal.ProposalID}`);
    } catch (error) { console.error(error); res.status(500).send('Could not save the proposal review.'); }
});

app.get('/admin/supervisors', requireProgramAdministrator, async (req, res) => {
    res.redirect('/admin/users');
});

app.post('/admin/supervisors', requireProgramAdministrator, async (req, res) => {
    const supervisor = {
        StaffEmail: String(req.body.StaffEmail || '').trim().toLowerCase(),
        StaffFirstName: String(req.body.StaffFirstName || '').trim(),
        StaffLastName: String(req.body.StaffLastName || '').trim(),
        StaffPhoneNumber: String(req.body.StaffPhoneNumber || '').trim(),
        Password: String(req.body.Password || '')
    };
    const validationError =
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supervisor.StaffEmail) ? 'Enter a valid supervisor email.'
            : !/^[A-Za-z][A-Za-z '-]{1,99}$/.test(supervisor.StaffFirstName) || !/^[A-Za-z][A-Za-z '-]{1,99}$/.test(supervisor.StaffLastName) ? 'Enter a valid first and last name.'
                : supervisor.StaffPhoneNumber && !/^\d{10}$/.test(supervisor.StaffPhoneNumber) ? 'Phone number must contain 10 digits.'
                    : !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(supervisor.Password) ? 'Temporary password must be at least 12 characters with uppercase, lowercase, number, and symbol.'
                        : '';

    const transaction = await sequelize.transaction();
    try {
        const optionCode = req.session.staff.OptionCode;
        const option = await Option.findByPk(optionCode, { transaction });
        if (!option) throw new Error('Your program option no longer exists.');
        if (validationError) throw new Error(validationError);
        if (await User.findByPk(supervisor.StaffEmail, { transaction })) throw new Error('An account already uses that email.');

        const passwordHash = await bcrypt.hash(supervisor.Password, 12);
        const existingSupervisor = await Supervisor.findByPk(supervisor.StaffEmail, { transaction });
        if (existingSupervisor) {
            await existingSupervisor.update({
                SupervisorFirstName: supervisor.StaffFirstName,
                SupervisorLastName: supervisor.StaffLastName,
                SupervisorPhoneNumber: supervisor.StaffPhoneNumber || null,
                PasswordHash: passwordHash
            }, { transaction });
        } else {
            await Supervisor.create({
                SupervisorEmail: supervisor.StaffEmail,
                SupervisorFirstName: supervisor.StaffFirstName,
                SupervisorLastName: supervisor.StaffLastName,
                SupervisorPhoneNumber: supervisor.StaffPhoneNumber || null,
                PasswordHash: passwordHash
            }, { transaction });
        }
        await User.create({
            UserEmail: supervisor.StaffEmail,
            FirstName: supervisor.StaffFirstName,
            LastName: supervisor.StaffLastName,
            PhoneNumber: supervisor.StaffPhoneNumber || null,
            PasswordHash: passwordHash,
            Role: 'supervisor',
            OptionCode: optionCode,
            IsActive: true
        }, { transaction });
        await transaction.commit();
        return res.redirect('/admin/supervisors');
    } catch (error) {
        await transaction.rollback();
        console.error(error);
        return res.redirect('/admin/users');
    }
});

app.post('/admin/supervisors/:email/status', requireProgramAdministrator, async (req, res) => {
    try {
        const status = String(req.body.AccountStatus || '');
        if (!['Active', 'Inactive'].includes(status)) return res.status(400).send('Choose Active or Inactive.');
        const account = await User.findOne({
            where: {
                UserEmail: String(req.params.email).toLowerCase(),
                Role: 'supervisor',
                OptionCode: req.session.staff.OptionCode
            }
        });
        if (!account) return res.status(404).send('Supervisor not found in your program.');
        await account.update({ IsActive: status === 'Active' });
        res.redirect('/admin/supervisors');
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not update supervisor account status.');
    }
});

async function showProposalAssignment(req, res) {
    try {
        const basePath = req.session.staff.StaffRole === 'coordinator' ? '/coordinator' : '/admin';
        const scope = req.session.staff.StaffRole === 'coordinator' ? {} : (req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {});
        const proposal = await ProjectProposal.findOne({
            where: { ProposalID: req.params.id, ...scope }
        });
        if (!proposal) return res.status(404).send('Proposal not found in your program.');
        if (proposal.ProposalStatus !== 'Approved') return res.status(400).send('Only approved proposals can be assigned.');
        const [supervisors, assignment] = await Promise.all([
            User.findAll({
                where: { Role: 'supervisor', OptionCode: proposal.OptionCode, IsActive: true },
                attributes: [['UserEmail', 'StaffEmail'], ['FirstName', 'StaffFirstName'], ['LastName', 'StaffLastName']],
                order: [['LastName', 'ASC']], raw: true
            }),
            ProjectAssignment.findOne({ where: { ProposalID: proposal.ProposalID }, include: [{ model: Supervisor, as: 'supervisor' }] })
        ]);
        res.render('admin-assignment', { staff: req.session.staff, proposal, supervisors, assignment, error: '', basePath });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load supervisor assignment.');
    }
}

app.get('/coordinator/proposals/:id/assign', requireCoordinator, showProposalAssignment);

async function saveProposalAssignment(req, res) {
    const transaction = await sequelize.transaction();
    try {
        const basePath = req.session.staff.StaffRole === 'coordinator' ? '/coordinator' : '/admin';
        const scope = req.session.staff.StaffRole === 'coordinator' ? {} : (req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {});
        const proposal = await ProjectProposal.findOne({
            where: { ProposalID: req.params.id, ...scope }, transaction
        });
        if (!proposal) {
            await transaction.rollback();
            return res.status(404).send('Proposal not found in your program.');
        }
        if (proposal.ProposalStatus !== 'Approved') {
            await transaction.rollback();
            return res.status(400).send('Only approved proposals can be assigned.');
        }
        const supervisorEmail = String(req.body.SupervisorEmail || '').trim().toLowerCase();
        const supervisorAccount = await User.findOne({
            where: {
                UserEmail: supervisorEmail,
                Role: 'supervisor',
                OptionCode: proposal.OptionCode,
                IsActive: true
            }, transaction
        });
        if (!supervisorAccount) {
            await transaction.rollback();
            return res.status(400).send('Choose an active supervisor from this program.');
        }
        let assignment;
        const existing = await ProjectAssignment.findOne({ where: { ProposalID: proposal.ProposalID }, transaction });
        if (existing) {
            if (existing.AssignmentStatus === 'Completed') {
                await transaction.rollback();
                return res.status(403).send('Completed project assignments cannot be changed.');
            }
            existing.SupervisorEmail = supervisorEmail;
            existing.AssignmentStatus = 'Assigned';
            existing.AssignedAt = new Date();
            await existing.save({ transaction });
            assignment = existing;
        } else {
            assignment = await ProjectAssignment.create({
                ProposalID: proposal.ProposalID,
                StudentRegNumber: proposal.StudentRegNumber,
                SupervisorEmail: supervisorEmail,
                OptionCode: proposal.OptionCode,
                AssignmentStatus: 'Assigned'
            }, { transaction });
        }
        await ProjectProgress.create({
            AssignmentID: assignment.AssignmentID,
            ProgressStage: 'Supervisor Assigned',
            ProgressNote: existing ? 'Supervisor assignment was updated.' : 'A supervisor was assigned to this project.',
            UpdatedByRole: 'Administrator',
            UpdatedByIdentifier: req.session.staff.StaffEmail
        }, { transaction });
        await transaction.commit();
        res.redirect(`${basePath}/proposals/${proposal.ProposalID}/assign`);
    } catch (error) {
        await transaction.rollback();
        console.error(error);
        res.status(500).send('Could not assign this supervisor.');
    }
}

app.post('/coordinator/proposals/:id/assign', requireCoordinator, saveProposalAssignment);

app.get('/supervisor', requireSupervisor, async (req, res) => {
    try {
        const assignments = await ProjectAssignment.findAll({
            where: { SupervisorEmail: req.session.staff.StaffEmail },
            include: [
                { model: ProjectProposal, as: 'proposal' },
                { model: Student, as: 'student', attributes: { exclude: ['StudentPassword'] } }
            ],
            order: [['AssignedAt', 'DESC']]
        });
        res.render('supervisor-dashboard', { staff: req.session.staff, assignments });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load your assigned projects.');
    }
});

app.get('/supervisor/assignments/:id', requireSupervisor, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { AssignmentID: req.params.id, SupervisorEmail: req.session.staff.StaffEmail },
            include: [
                { model: ProjectProposal, as: 'proposal' },
                { model: Student, as: 'student', attributes: { exclude: ['StudentPassword'] } }
            ]
        });
        if (!assignment) return res.status(404).send('This project is not assigned to your account.');
        const [documents, progress] = await Promise.all([
            ProjectDocument.findAll({ where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'DESC']] }),
            ProjectProgress.findAll({ where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'ASC']] })
        ]);
        res.render('supervisor-project', { staff: req.session.staff, assignment, documents, progress });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load project details.');
    }
});

app.get('/my-supervisor', requireStudent, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { StudentRegNumber: req.session.student.StudentRegNumber },
            include: [
                { model: ProjectProposal, as: 'proposal' },
                { model: Supervisor, as: 'supervisor' }
            ],
            order: [['AssignedAt', 'DESC']]
        });
        const progress = assignment
            ? await ProjectProgress.findAll({ where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'ASC']] })
            : [];
        res.render('student-supervisor', { student: req.session.student, assignment, progress, workflowReady: true });
    } catch (error) {
        if (error.original?.code === 'ER_NO_SUCH_TABLE' || error.original?.errno === 1146) {
            return res.render('student-supervisor', { student: req.session.student, assignment: null, progress: [], workflowReady: false });
        }
        console.error(error);
        res.status(500).send('Could not load supervisor details.');
    }
});

app.get('/messages', requireStudent, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { StudentRegNumber: req.session.student.StudentRegNumber },
            include: [{ model: ProjectProposal, as: 'proposal' }],
            order: [['AssignedAt', 'DESC']]
        });
        if (!assignment) return res.render('student-messages', { student: req.session.student, assignment: null, workflowReady: true });
        const messages = await ProjectMessage.findAll({ where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'ASC']] });
        await ProjectMessage.update({ ReadAt: new Date() }, {
            where: { AssignmentID: assignment.AssignmentID, SenderRole: 'Supervisor', ReadAt: null }
        });
        return res.render('message-thread', {
            assignment, messages, viewerRole: 'Student', viewerId: req.session.student.StudentRegNumber,
            otherName: 'Your supervisor', postUrl: `/messages/${assignment.AssignmentID}`
        });
    } catch (error) {
        if (error.original?.code === 'ER_NO_SUCH_TABLE' || error.original?.errno === 1146) {
            return res.render('student-messages', { student: req.session.student, assignment: null, workflowReady: false });
        }
        console.error(error);
        res.status(500).send('Could not load your messages.');
    }
});

app.post('/messages/:assignmentId', requireStudent, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { AssignmentID: req.params.assignmentId, StudentRegNumber: req.session.student.StudentRegNumber }
        });
        if (!assignment) return res.status(404).send('This assignment is not available to your account.');
        const body = String(req.body.MessageBody || '').trim();
        if (!body || body.length > 5000) return res.status(400).send('Message must contain 1 to 5,000 characters.');
        await ProjectMessage.create({
            AssignmentID: assignment.AssignmentID,
            SenderRole: 'Student',
            SenderIdentifier: req.session.student.StudentRegNumber,
            MessageBody: body
        });
        res.redirect('/messages');
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not send your message.');
    }
});

app.get('/supervisor/messages', requireSupervisor, async (req, res) => {
    try {
        const assignments = await ProjectAssignment.findAll({
            where: { SupervisorEmail: req.session.staff.StaffEmail },
            include: [
                { model: ProjectProposal, as: 'proposal' },
                { model: Student, as: 'student', attributes: { exclude: ['StudentPassword'] } }
            ],
            order: [['AssignedAt', 'DESC']]
        });
        const conversations = await Promise.all(assignments.map(async assignment => ({
            assignment,
            unread: await ProjectMessage.count({
                where: { AssignmentID: assignment.AssignmentID, SenderRole: 'Student', ReadAt: null }
            }),
            latest: await ProjectMessage.findOne({ where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'DESC']] })
        })));
        res.render('supervisor-messages', { staff: req.session.staff, conversations });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load supervisor messages.');
    }
});

app.get('/supervisor/messages/:assignmentId', requireSupervisor, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { AssignmentID: req.params.assignmentId, SupervisorEmail: req.session.staff.StaffEmail },
            include: [
                { model: ProjectProposal, as: 'proposal' },
                { model: Student, as: 'student', attributes: { exclude: ['StudentPassword'] } }
            ]
        });
        if (!assignment) return res.status(404).send('This assignment is not available to your account.');
        const messages = await ProjectMessage.findAll({ where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'ASC']] });
        await ProjectMessage.update({ ReadAt: new Date() }, {
            where: { AssignmentID: assignment.AssignmentID, SenderRole: 'Student', ReadAt: null }
        });
        res.render('message-thread', {
            assignment, messages, viewerRole: 'Supervisor', viewerId: req.session.staff.StaffEmail,
            otherName: `${assignment.student.StudentFirstName} ${assignment.student.StudentLastName}`,
            postUrl: `/supervisor/messages/${assignment.AssignmentID}`
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load this conversation.');
    }
});

app.post('/supervisor/messages/:assignmentId', requireSupervisor, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { AssignmentID: req.params.assignmentId, SupervisorEmail: req.session.staff.StaffEmail }
        });
        if (!assignment) return res.status(404).send('This assignment is not available to your account.');
        const body = String(req.body.MessageBody || '').trim();
        if (!body || body.length > 5000) return res.status(400).send('Message must contain 1 to 5,000 characters.');
        await ProjectMessage.create({
            AssignmentID: assignment.AssignmentID,
            SenderRole: 'Supervisor',
            SenderIdentifier: req.session.staff.StaffEmail,
            MessageBody: body
        });
        res.redirect(`/supervisor/messages/${assignment.AssignmentID}`);
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not send the message.');
    }
});

app.get('/documents', requireStudent, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { StudentRegNumber: req.session.student.StudentRegNumber },
            include: [{ model: ProjectProposal, as: 'proposal' }],
            order: [['AssignedAt', 'DESC']]
        });
        if (!assignment) return res.render('student-documents', { student: req.session.student, assignment: null, documents: [], workflowReady: true, uploaded: false });
        const documents = await ProjectDocument.findAll({ where: { AssignmentID: assignment.AssignmentID }, order: [['created_at', 'DESC']] });
        res.render('student-documents', {
            student: req.session.student, assignment, documents, workflowReady: true,
            uploaded: req.query.uploaded === '1', error: ''
        });
    } catch (error) {
        if (error.original?.code === 'ER_NO_SUCH_TABLE' || error.original?.errno === 1146) {
            return res.render('student-documents', { student: req.session.student, assignment: null, documents: [], workflowReady: false, uploaded: false });
        }
        console.error(error);
        res.status(500).send('Could not load your project documents.');
    }
});

app.post('/documents/:assignmentId/upload', requireStudent, (req, res, next) => {
    documentUpload.single('projectFile')(req, res, error => {
        if (error) return res.status(400).send(error.message);
        next();
    });
}, async (req, res) => {
    let storedPath = '';
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { AssignmentID: req.params.assignmentId, StudentRegNumber: req.session.student.StudentRegNumber }
        });
        if (!assignment) {
            if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
            return res.status(404).send('This assignment is not available to your account.');
        }
        if (assignment.AssignmentStatus === 'Completed') {
            if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
            return res.status(403).send('Completed projects no longer accept uploads.');
        }
        if (!req.file) return res.status(400).send('Choose a file to upload.');
        const documentType = String(req.body.DocumentType || '');
        const extension = path.extname(req.file.originalname).toLowerCase();
        if (!['Dissertation', 'SourceCode'].includes(documentType) ||
            (documentType === 'Dissertation' && !['.pdf', '.docx'].includes(extension)) ||
            (documentType === 'SourceCode' && extension !== '.zip')) {
            await fs.promises.unlink(req.file.path).catch(() => {});
            return res.status(400).send('Choose PDF/DOCX for a dissertation or ZIP for source code.');
        }
        const header = await fs.promises.open(req.file.path, 'r');
        const signature = Buffer.alloc(4);
        await header.read(signature, 0, 4, 0);
        await header.close();
        const isPdf = signature.toString('ascii').startsWith('%PDF');
        const isZip = signature[0] === 0x50 && signature[1] === 0x4b;
        if ((extension === '.pdf' && !isPdf) || (['.docx', '.zip'].includes(extension) && !isZip)) {
            await fs.promises.unlink(req.file.path).catch(() => {});
            return res.status(400).send('The file content does not match its file type.');
        }
        storedPath = path.join('private_uploads', path.basename(req.file.filename));
        await ProjectDocument.create({
            AssignmentID: assignment.AssignmentID,
            UploaderRole: 'Student',
            UploaderIdentifier: req.session.student.StudentRegNumber,
            DocumentType: documentType,
            OriginalFileName: path.basename(req.file.originalname).slice(0, 255),
            StoragePath: storedPath,
            MimeType: extension === '.pdf' ? 'application/pdf' : extension === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/zip',
            FileSize: req.file.size
        });
        res.redirect('/documents?uploaded=1');
    } catch (error) {
        if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
        console.error(error);
        res.status(500).send('Could not save this document.');
    }
});

app.get('/documents/:id/download', async (req, res) => {
    try {
        const document = await ProjectDocument.findByPk(req.params.id);
        if (!document) return res.status(404).send('Document not found.');
        let assignment;
        if (req.session.student) {
            assignment = await ProjectAssignment.findOne({
                where: { AssignmentID: document.AssignmentID, StudentRegNumber: req.session.student.StudentRegNumber }
            });
        } else if (['supervisor', 'Supervisor'].includes(req.session.staff?.StaffRole)) {
            assignment = await ProjectAssignment.findOne({
                where: { AssignmentID: document.AssignmentID, SupervisorEmail: req.session.staff.StaffEmail }
            });
        } else if (['admin', 'ProgramAdministrator', 'coordinator'].includes(req.session.staff?.StaffRole)) {
            const scope = req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {};
            assignment = await ProjectAssignment.findOne({
                where: { AssignmentID: document.AssignmentID, ...scope }
            });
        } else {
            return res.redirect('/signin');
        }
        if (!assignment) return res.status(404).send('Document not found.');
        const storedPath = path.join(privateUploadDirectory, path.basename(document.StoragePath));
        if (!fs.existsSync(storedPath)) return res.status(404).send('The stored file is missing.');
        res.download(storedPath, document.OriginalFileName);
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not download this document.');
    }
});

app.post('/supervisor/assignments/:id/progress', requireSupervisor, async (req, res) => {
    try {
        const assignment = await ProjectAssignment.findOne({
            where: { AssignmentID: req.params.id, SupervisorEmail: req.session.staff.StaffEmail }
        });
        if (!assignment) return res.status(404).send('This assignment is not available to your account.');
        if (assignment.AssignmentStatus === 'Completed') return res.status(403).send('This project is already marked completed.');
        const allowedStages = ['Development', 'Submitted for Review', 'Corrections Required', 'Completed'];
        const stage = String(req.body.ProgressStage || '');
        const note = String(req.body.ProgressNote || '').trim();
        let completedProject = null;
        if (!allowedStages.includes(stage) || !note || note.length > 5000) {
            return res.status(400).send('Choose a valid stage and provide a note of 1 to 5,000 characters.');
        }
        if (stage === 'Completed') {
            const [proposal, documents] = await Promise.all([
                ProjectProposal.findByPk(assignment.ProposalID),
                ProjectDocument.findAll({
                    where: { AssignmentID: assignment.AssignmentID },
                    order: [['created_at', 'DESC']]
                })
            ]);
            const dissertation = documents.find(document => document.DocumentType === 'Dissertation');
            const sourceCode = documents.find(document => document.DocumentType === 'SourceCode');
            if (!dissertation || !sourceCode) {
                return res.status(400).send('Upload both the dissertation and source code before confirming completion.');
            }
            if (!proposal) return res.status(404).send('The approved proposal for this assignment was not found.');
            completedProject = {
                ProjectName: proposal.ProposalTitle,
                ProjectProblems: proposal.ProposalProblems,
                ProjectSolutions: proposal.ProposalSolutions,
                ProjectAbstract: proposal.ProposalAbstract,
                ProjectDissertation: dissertation.StoragePath,
                ProjectSourceCodes: sourceCode.StoragePath,
                OptionCode: assignment.OptionCode,
                StudentRegNumber: assignment.StudentRegNumber,
                SupervisorEmail: assignment.SupervisorEmail,
                PortalAssignmentID: assignment.AssignmentID,
                status: 'completed'
            };
        }
        const transaction = await sequelize.transaction();
        try {
            if (completedProject) {
                const existingProject = await Project.findOne({
                    where: { PortalAssignmentID: assignment.AssignmentID }, transaction
                });
                if (existingProject) await existingProject.update(completedProject, { transaction });
                else await Project.create(completedProject, { transaction });
            }
            await ProjectProgress.create({
                AssignmentID: assignment.AssignmentID,
                ProgressStage: stage,
                ProgressNote: note,
                UpdatedByRole: 'Supervisor',
                UpdatedByIdentifier: req.session.staff.StaffEmail
            }, { transaction });
            assignment.AssignmentStatus = stage === 'Completed' ? 'Completed' : 'In Progress';
            await assignment.save({ transaction });
            await transaction.commit();
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
        res.redirect(`/supervisor/assignments/${assignment.AssignmentID}`);
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not update project progress.');
    }
});

app.get('/admin/proposals/:id', requireProgramAdministrator, async (req, res) => {
    try {
        const proposal = await ProjectProposal.findOne({
            where: { ProposalID: req.params.id, ...(req.session.staff.OptionCode ? { OptionCode: req.session.staff.OptionCode } : {}) }
        });
        if (!proposal) return res.status(404).send('Proposal not found in your program.');
        res.render('admin-proposal-details', { staff: req.session.staff, proposal, error: '', basePath: '/admin' });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load proposal details.');
    }
});

app.post('/staff/signout', (req, res) => {
    if (!req.session.staff) return res.redirect('/staff/signin');
    req.session.destroy(error => {
        if (error) return res.status(500).send('Staff sign out failed.');
        res.clearCookie('connect.sid');
        res.redirect('/staff/signin');
    });
});

function validateProposal(body) {
    const proposal = {
        ProposalTitle: String(body.ProposalTitle || '').trim(),
        ProposalProblems: String(body.ProposalProblems || '').trim(),
        ProposalSolutions: String(body.ProposalSolutions || '').trim(),
        ProposalAbstract: String(body.ProposalAbstract || '').trim()
    };
    if (proposal.ProposalTitle.length < 5 || proposal.ProposalTitle.length > 180) {
        return { error: 'The project title must be between 5 and 180 characters.', proposal };
    }
    if (!proposal.ProposalProblems || !proposal.ProposalSolutions || !proposal.ProposalAbstract) {
        return { error: 'Complete the problems, proposed solution, and abstract fields.', proposal };
    }
    if (proposal.ProposalProblems.length > 10000 || proposal.ProposalSolutions.length > 10000 || proposal.ProposalAbstract.length > 10000) {
        return { error: 'Each description must be 10,000 characters or fewer.', proposal };
    }
    return { proposal };
}

async function findSimilarCompletedProjects(proposal, optionCode, limit = 5) {
    const sourceText = [proposal.ProposalTitle, proposal.ProposalProblems, proposal.ProposalSolutions, proposal.ProposalAbstract].join(' ');
    const stopWords = new Set(['about', 'after', 'also', 'and', 'from', 'into', 'that', 'their', 'there', 'this', 'will', 'with', 'would', 'your', 'system']);
    const terms = [...new Set(sourceText.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= 4 && !stopWords.has(word)))].slice(0, 8);
    if (!terms.length) return [];
    const matches = terms.flatMap(term => [
        { ProjectName: { [Op.like]: `%${term}%` } },
        { ProjectProblems: { [Op.like]: `%${term}%` } },
        { ProjectSolutions: { [Op.like]: `%${term}%` } },
        { ProjectAbstract: { [Op.like]: `%${term}%` } }
    ]);
    return Project.findAll({
        where: { status: 'completed', ...(optionCode ? { OptionCode: optionCode } : {}), [Op.or]: matches },
        attributes: ['ProjectCode', 'ProjectName', 'ProjectAbstract', 'OptionCode'],
        order: [['ProjectName', 'ASC']],
        limit
    });
}

app.get('/proposals', requireStudent, async (req, res) => {
    try {
        const [option, proposals, options] = await Promise.all([
            getStudentOption(req.session.student.StudentRegNumber),
            ProjectProposal.findAll({
                where: { StudentRegNumber: req.session.student.StudentRegNumber },
                include: [{ model: ProjectAssignment, as: 'assignment', include: [{ model: Supervisor, as: 'supervisor' }] }],
                order: [['created_at', 'DESC']]
            }),
            getPortalOptions()
        ]);
        res.render('proposals', { student: req.session.student, option, proposals, options, message: req.query.message || '', error: '' });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load your proposals.');
    }
});

app.get('/proposals/new', requireStudent, async (req, res) => {
    try {
        const [option, options] = await Promise.all([
            getStudentOption(req.session.student.StudentRegNumber),
            getPortalOptions()
        ]);
        res.render('proposal-form', { student: req.session.student, option, options, proposal: null, error: '', similarProjects: [] });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not open the proposal form.');
    }
});

app.post('/proposals', requireStudent, async (req, res) => {
    try {
        const studentRegNumber = req.session.student.StudentRegNumber;
        const studentOption = await getStudentOption(studentRegNumber);
        const submittedOptionCode = String(req.body.OptionCode || '').trim();
        const option = studentOption || (submittedOptionCode ? await Option.findByPk(submittedOptionCode) : null);
        const options = await getPortalOptions();
        const { proposal, error } = validateProposal(req.body);
        if (submittedOptionCode && !option) return res.status(400).render('proposal-form', {
            student: req.session.student, option: studentOption, options, proposal,
            error: 'Choose a valid program option or leave it blank.', similarProjects: []
        });
        if (error) {
            return res.status(400).render('proposal-form', { student: req.session.student, option, options, proposal, error, similarProjects: [] });
        }
        const similarProjects = await findSimilarCompletedProjects(proposal, option?.OptionCode || null);
        if (similarProjects.length && req.body.SimilarityReviewed !== 'yes') {
            return res.status(400).render('proposal-form', {
                student: req.session.student, option, options, proposal, similarProjects,
                error: 'Review the similar completed projects, then confirm before submitting.'
            });
        }
        const transaction = await sequelize.transaction();
        try {
            if (!studentOption && option) {
                await Student.update({ OptionCode: option.OptionCode }, { where: { StudentRegNumber: studentRegNumber }, transaction });
                await StudentProgram.findOrCreate({
                    where: { StudentRegNumber: studentRegNumber },
                    defaults: { StudentRegNumber: studentRegNumber, OptionCode: option.OptionCode }, transaction
                });
            }
            await ProjectProposal.create({
                ...proposal,
                StudentRegNumber: studentRegNumber,
                OptionCode: option?.OptionCode || null,
                ProposalStatus: 'Pending'
            }, { transaction });
            await transaction.commit();
        } catch (cause) { await transaction.rollback(); throw cause; }
        res.redirect('/proposals?message=Proposal%20submitted%20successfully.');
    } catch (error) {
        console.error(error);
        res.status(500).send('Proposal submission failed.');
    }
});

app.get('/proposals/:id/edit', requireStudent, async (req, res) => {
    try {
        const proposal = await ProjectProposal.findOne({
            where: { ProposalID: req.params.id, StudentRegNumber: req.session.student.StudentRegNumber }
        });
        if (!proposal) return res.status(404).send('Proposal not found.');
        if (proposal.ProposalStatus !== 'Pending') return res.status(403).send('Only pending proposals can be edited.');
        const [option, options] = await Promise.all([
            getStudentOption(req.session.student.StudentRegNumber),
            getPortalOptions()
        ]);
        res.render('proposal-form', { student: req.session.student, option, options, proposal, error: '', similarProjects: [] });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not open this proposal.');
    }
});

app.post('/proposals/:id/edit', requireStudent, async (req, res) => {
    try {
        const proposalRecord = await ProjectProposal.findOne({
            where: { ProposalID: req.params.id, StudentRegNumber: req.session.student.StudentRegNumber }
        });
        if (!proposalRecord) return res.status(404).send('Proposal not found.');
        if (proposalRecord.ProposalStatus !== 'Pending') return res.status(403).send('Only pending proposals can be edited.');

        const { proposal, error } = validateProposal(req.body);
        const studentOption = await getStudentOption(req.session.student.StudentRegNumber);
        const submittedOptionCode = String(req.body.OptionCode || '').trim();
        const option = studentOption || (submittedOptionCode ? await Option.findByPk(submittedOptionCode) : null);
        const options = await getPortalOptions();
        if (error || (submittedOptionCode && !option)) {
            return res.status(400).render('proposal-form', {
                student: req.session.student, option, options, proposal: { ...proposalRecord.toJSON(), ...proposal },
                error: error || 'Choose a valid program option or leave it blank.', similarProjects: []
            });
        }
        const similarProjects = await findSimilarCompletedProjects(proposal, option?.OptionCode || null);
        if (similarProjects.length && req.body.SimilarityReviewed !== 'yes') {
            return res.status(400).render('proposal-form', {
                student: req.session.student, option, options, proposal: { ...proposalRecord.toJSON(), ...proposal }, similarProjects,
                error: 'Review the similar completed projects, then confirm before saving.'
            });
        }
        const transaction = await sequelize.transaction();
        try {
            if (!studentOption && option) {
                await Student.update({ OptionCode: option.OptionCode }, {
                    where: { StudentRegNumber: req.session.student.StudentRegNumber }, transaction
                });
                await StudentProgram.findOrCreate({
                    where: { StudentRegNumber: req.session.student.StudentRegNumber },
                    defaults: { StudentRegNumber: req.session.student.StudentRegNumber, OptionCode: option.OptionCode }, transaction
                });
            }
            await proposalRecord.update({ ...proposal, OptionCode: option?.OptionCode || null, ProposalStatus: 'Pending' }, { transaction });
            await transaction.commit();
        } catch (cause) { await transaction.rollback(); throw cause; }
        res.redirect('/proposals?message=Proposal%20updated%20and%20returned%20to%20Pending.');
    } catch (error) {
        console.error(error);
        res.status(500).send('Proposal update failed.');
    }
});

app.post('/proposals/:id/delete', requireStudent, async (req, res) => {
    try {
        const proposal = await ProjectProposal.findOne({
            where: { ProposalID: req.params.id, StudentRegNumber: req.session.student.StudentRegNumber }
        });
        if (!proposal) return res.status(404).send('Proposal not found.');
        if (proposal.ProposalStatus !== 'Pending') return res.status(403).send('Only pending proposals can be deleted.');
        await proposal.destroy();
        res.redirect('/proposals?message=Proposal%20deleted.');
    } catch (error) {
        console.error(error);
        res.status(500).send('Proposal deletion failed.');
    }
});

app.get('/proposals/:id', requireStudent, async (req, res) => {
    try {
        const proposal = await ProjectProposal.findOne({
            where: { ProposalID: req.params.id, StudentRegNumber: req.session.student.StudentRegNumber }
        });
        if (!proposal) return res.status(404).send('Proposal not found.');
        const option = await Option.findByPk(proposal.OptionCode);
        res.render('proposal-details', { student: req.session.student, proposal, option });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load proposal details.');
    }
});

// Search the completed-project repository. Proposals will be stored separately.
app.get('/projects', async (req, res) => {
    try {
        const options = await Project.findAll({
            attributes: ['OptionCode'],
            where: { status: 'completed' },
            group: ['OptionCode'],
            raw: true
        });
        res.render('projects', {
            student: req.session.student || null,
            options: options.map(row => row.OptionCode),
            selectedOption: String(req.query.option || ''),
            searchTerm: String(req.query.q || '')
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load the project repository.');
    }
});

app.get('/api/projects/search', async (req, res) => {
    try {
        const term = String(req.query.q || '').trim();
        const optionCode = String(req.query.option || '').trim();
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const pageSize = 10;
        const where = { status: 'completed' };

        if (term) {
            const match = { [Op.like]: `%${term}%` };
            where[Op.or] = [
                { ProjectCode: match },
                { ProjectName: match },
                { ProjectProblems: match },
                { ProjectSolutions: match },
                { ProjectAbstract: match }
            ];
        }
        if (optionCode) where.OptionCode = optionCode;

        const [total, projects] = await Promise.all([
            Project.count({ where }),
            Project.findAll({
            where,
            attributes: [
                'ProjectCode', 'ProjectName', 'ProjectProblems', 'ProjectSolutions',
                'ProjectAbstract', 'ProjectDissertation', 'ProjectSourceCodes', 'OptionCode', 'created_at'
            ],
            order: [['ProjectName', 'ASC']],
            limit: pageSize,
            offset: (page - 1) * pageSize
            })
        ]);
        res.json({ projects, total, page, pages: Math.ceil(total / pageSize) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Project search is temporarily unavailable.' });
    }
});

app.get('/api/projects/similar', async (req, res) => {
    try {
        const query = String(req.query.q || '').trim();
        const optionCode = String(req.query.option || '').trim();
        if (!query) return res.json([]);
        const suggestions = await findSimilarCompletedProjects({
            ProposalTitle: query,
            ProposalProblems: '', ProposalSolutions: '', ProposalAbstract: ''
        }, optionCode);
        res.json(suggestions);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Could not check for similar completed projects.' });
    }
});

app.get('/projects/:code', async (req, res) => {
    try {
        const project = await Project.findOne({ where: { ProjectCode: req.params.code, status: 'completed' } });
        if (!project) return res.status(404).send('Project not found.');
        res.render('project-details', { student: req.session.student || null, project });
    } catch (error) {
        console.error(error);
        res.status(500).send('Could not load project details.');
    }
});

app.post('/logout', requireStudent, (req, res) => {
    req.session.destroy(error => {
        if (error) return res.status(500).send('Sign out failed.');
        res.clearCookie('connect.sid');
        res.redirect('/signin');
    });
});

async function startServer() {
    try {
        await connectDB();
        const port = Number(process.env.PORT) || 5000;
        app.listen(port, () => {
            console.log(`Server running at http://localhost:${port}`);
        });
    } catch (error) {
        console.error(error);
        process.exitCode = 1;
    }
}

startServer();
