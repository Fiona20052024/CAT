const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Student = sequelize.define('Student', {
    StudentRegNumber: {
        type: DataTypes.STRING(30),
        primaryKey: true,
        allowNull: false
    },
    StudentFirstName: {
        type: DataTypes.STRING(80),
        allowNull: false
    },
    StudentLastName: {
        type: DataTypes.STRING(80),
        allowNull: false
    },
    StudentGender: {
        type: DataTypes.STRING(20),
        allowNull: false
    },
    StudentEmail: {
        type: DataTypes.STRING(160),
        unique: true,
        allowNull: false
    },
    StudentPhoneNumber: {
        type: DataTypes.STRING(30),
        unique: true,
        allowNull: false
    },
    StudentPassword: {
        type: DataTypes.STRING(128),
        allowNull: false,
        field: 'passwordHash'
    },
    // The existing FYP schema stores each student's program directly here.
    OptionCode: DataTypes.STRING(30)
}, {
    tableName: 'Student',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = Student;
