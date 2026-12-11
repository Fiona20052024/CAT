const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const ProjectProgress = sequelize.define('ProjectProgress', {
    ProgressID: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    AssignmentID: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    ProgressStage: {
        type: DataTypes.ENUM('Supervisor Assigned', 'Development', 'Submitted for Review', 'Corrections Required', 'Completed'),
        allowNull: false
    },
    ProgressNote: { type: DataTypes.TEXT, allowNull: false },
    UpdatedByRole: { type: DataTypes.ENUM('Administrator', 'Supervisor'), allowNull: false },
    UpdatedByIdentifier: { type: DataTypes.STRING(100), allowNull: false }
}, {
    tableName: 'project_progress',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = ProjectProgress;
