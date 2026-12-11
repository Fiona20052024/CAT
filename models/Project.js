
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Project = sequelize.define('Project', {
    ProjectCode: {
        type: DataTypes.INTEGER.UNSIGNED,
        primaryKey: true,
        allowNull: false,
        autoIncrement: true
    },
    ProjectName: {
        type: DataTypes.STRING(180),
        allowNull: false
    },
    ProjectProblems: { type: DataTypes.TEXT, allowNull: false },
    ProjectSolutions: { type: DataTypes.TEXT, allowNull: false },
    ProjectAbstract: { type: DataTypes.TEXT, allowNull: false },
    ProjectDissertation: DataTypes.STRING(500),
    ProjectSourceCodes: DataTypes.STRING(500),
    status: { type: DataTypes.ENUM('draft', 'submitted', 'approved', 'rejected', 'completed'), allowNull: false },
    OptionCode: { type: DataTypes.STRING(30), allowNull: false },
    StudentRegNumber: { type: DataTypes.STRING(30), allowNull: false },
    SupervisorEmail: DataTypes.STRING(160),
    ProposalCode: DataTypes.INTEGER.UNSIGNED,
    PortalAssignmentID: { type: DataTypes.BIGINT.UNSIGNED, unique: true }
}, {
    tableName: 'project',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = Project;
