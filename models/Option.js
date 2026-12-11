const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

// Student-to-program membership lives in StudentProgram. Keep this model aligned
// with the shared OptionCode/OptionName table used by the existing database.
const Option = sequelize.define('Option', {
    OptionCode: {
        type: DataTypes.STRING(30),
        primaryKey: true,
        allowNull: false
    },
    OptionName: {
        type: DataTypes.STRING(120),
        allowNull: false
    }
}, {
    tableName: 'option',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = Option;
