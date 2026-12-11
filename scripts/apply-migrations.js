// Apply only the portal's additive, idempotent SQL files in dependency order.
// No existing tables are altered or dropped.
const fs = require('fs');
const path = require('path');
const { sequelize } = require('../config/db');
const { DataTypes } = require('sequelize');

const migrationFiles = [
    'create-student-program-assignments.sql',
    'create-project-proposals.sql',
    'create-users.sql',
    'import-legacy-admin.sql',
    'create-project-assignments.sql',
    'create-project-workflow.sql',
    'seed-portal-programs.sql'
];

async function applyMigrations() {
    await sequelize.authenticate();
    for (const fileName of migrationFiles) {
        const filePath = path.join(__dirname, '..', 'database', fileName);
        const sql = fs.readFileSync(filePath, 'utf8')
            .replace(/^\s*--.*$/gm, '')
            .split(';')
            .map(statement => statement.trim())
            .filter(Boolean);
        for (const statement of sql) await sequelize.query(statement);
        console.log(`Applied ${fileName}`);
        if (fileName === 'create-project-assignments.sql') await ensureProjectAssignmentReference();
    }
}

async function ensureProjectAssignmentReference() {
    const queryInterface = sequelize.getQueryInterface();
    const columns = await queryInterface.describeTable('project');
    if (!columns.PortalAssignmentID) {
        await queryInterface.addColumn('project', 'PortalAssignmentID', {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: true
        });
    }
    const indexes = await queryInterface.showIndex('project');
    if (!indexes.some(index => index.name === 'uq_project_portal_assignment')) {
        await queryInterface.addIndex('project', ['PortalAssignmentID'], {
            name: 'uq_project_portal_assignment', unique: true
        });
    }
    console.log('Prepared completed-project links for portal assignments.');
}

applyMigrations()
    .then(() => console.log('Database setup complete. Existing tables and records were preserved.'))
    .catch(error => {
        console.error(`Database setup stopped: ${error.message}`);
        process.exitCode = 1;
    })
    .finally(() => sequelize.close());
