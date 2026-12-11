// Bootstrap the first global administrator. The generated password is printed once.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { sequelize } = require('../config/db');
const User = require('../models/User');

async function createAdmin() {
    await sequelize.authenticate();
    const existing = await User.findOne({ where: { Role: 'admin' } });
    if (existing) {
        console.log(`An administrator already exists: ${existing.UserEmail}`);
        console.log('Sign in at http://localhost:5000/staff/signin. If you need to reset the password, update it through your database administrator.');
        return;
    }
    const email = 'admin@rpfyp.local';
    const password = `RPfyp-${crypto.randomBytes(12).toString('base64url')}!`;
    await User.create({
        UserEmail: email,
        FirstName: 'Portal',
        LastName: 'Administrator',
        PasswordHash: await bcrypt.hash(password, 12),
        Role: 'admin',
        OptionCode: null,
        IsActive: true
    });
    console.log('Administrator account created. Save this one-time password now:');
    console.log(`Email: ${email}`);
    console.log(`Password: ${password}`);
    console.log('Sign in at http://localhost:5000/staff/signin');
}

createAdmin()
    .catch(error => { console.error(`Could not create administrator: ${error.message}`); process.exitCode = 1; })
    .finally(() => sequelize.close());
