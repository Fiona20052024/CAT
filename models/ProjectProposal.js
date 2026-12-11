const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const ProjectProposal = sequelize.define('ProjectProposal', {
    ProposalID: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true
    },
    StudentRegNumber: {
        type: DataTypes.STRING(30),
        allowNull: false
    },
    OptionCode: {
        type: DataTypes.STRING(30),
        allowNull: true
    },
    ProposalTitle: {
        type: DataTypes.STRING(200),
        allowNull: false
    },
    ProposalProblems: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    ProposalSolutions: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    ProposalAbstract: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    ProposalStatus: {
        type: DataTypes.ENUM('Pending', 'Under Review', 'Approved', 'Rejected'),
        allowNull: false,
        defaultValue: 'Pending'
    },
    ProposalFeedback: DataTypes.TEXT
}, {
    tableName: 'project_proposals',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = ProjectProposal;
