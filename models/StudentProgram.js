const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

// Supports portal program assignments while retaining the existing Student.OptionCode field.
const StudentProgram = sequelize.define('StudentProgram', {
    StudentRegNumber: { type: DataTypes.STRING(30), primaryKey: true, allowNull: false },
    OptionCode: { type: DataTypes.STRING(30), allowNull: false }
}, {
    tableName: 'student_program_assignments',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = StudentProgram;
