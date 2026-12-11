const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

// Maps the supervisor columns already present in the user's database.
const Supervisor = sequelize.define('Supervisor', {
    SupervisorEmail: { type: DataTypes.STRING(160), primaryKey: true, allowNull: false },
    SupervisorFirstName: DataTypes.STRING(100),
    SupervisorLastName: DataTypes.STRING(100),
    SupervisorPhoneNumber: DataTypes.STRING(30),
    PasswordHash: { type: DataTypes.STRING(128), allowNull: false, field: 'passwordHash' }
}, {
    tableName: 'supervisor',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = Supervisor;
