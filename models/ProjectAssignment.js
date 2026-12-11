const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const ProjectAssignment = sequelize.define('ProjectAssignment', {
    AssignmentID: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    ProposalID: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
    StudentRegNumber: { type: DataTypes.STRING(30), allowNull: false },
    SupervisorEmail: { type: DataTypes.STRING(100), allowNull: false },
    OptionCode: { type: DataTypes.STRING(30), allowNull: false },
    AssignmentStatus: {
        type: DataTypes.ENUM('Assigned', 'In Progress', 'Completed'),
        allowNull: false,
        defaultValue: 'Assigned'
    },
    AssignedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
    tableName: 'project_assignments',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = ProjectAssignment;
