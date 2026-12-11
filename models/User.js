const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const User = sequelize.define('User', {
    UserEmail: { type: DataTypes.STRING(100), primaryKey: true, allowNull: false },
    FirstName: { type: DataTypes.STRING(100), allowNull: false },
    LastName: { type: DataTypes.STRING(100), allowNull: false },
    PhoneNumber: DataTypes.STRING(20),
    PasswordHash: { type: DataTypes.STRING(255), allowNull: false },
    Role: { type: DataTypes.ENUM('admin', 'supervisor', 'coordinator'), allowNull: false },
    OptionCode: { type: DataTypes.STRING(30), allowNull: true },
    IsActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
}, {
    tableName: 'user', timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at'
});

module.exports = User;
