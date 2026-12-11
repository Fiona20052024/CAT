const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const ProjectMessage = sequelize.define('ProjectMessage', {
    MessageID: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    AssignmentID: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    SenderRole: { type: DataTypes.ENUM('Student', 'Supervisor'), allowNull: false },
    SenderIdentifier: { type: DataTypes.STRING(100), allowNull: false },
    MessageBody: { type: DataTypes.TEXT, allowNull: false },
    ReadAt: DataTypes.DATE
}, {
    tableName: 'project_messages',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = ProjectMessage;
