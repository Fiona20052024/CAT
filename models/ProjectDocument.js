const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const ProjectDocument = sequelize.define('ProjectDocument', {
    DocumentID: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    AssignmentID: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    UploaderRole: { type: DataTypes.ENUM('Student', 'Supervisor'), allowNull: false },
    UploaderIdentifier: { type: DataTypes.STRING(100), allowNull: false },
    DocumentType: { type: DataTypes.ENUM('Dissertation', 'SourceCode'), allowNull: false },
    OriginalFileName: { type: DataTypes.STRING(255), allowNull: false },
    StoragePath: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    MimeType: { type: DataTypes.STRING(100), allowNull: false },
    FileSize: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false }
}, {
    tableName: 'project_documents',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = ProjectDocument;
