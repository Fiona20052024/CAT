
const { Sequelize } = require('sequelize');
require('dotenv').config();

const sequelize = new Sequelize(
    process.env.DB_NAME || 'fyp',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || '',
    {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    dialect: 'mysql',
    logging: false
    }
);

const connectDB = async () => {
    try {
        await sequelize.authenticate();
        console.log('FYP Database connected successfully!');
    } catch (error) {
        console.error('Database connection failed:', error.message);
        throw error;
    }
};

module.exports = { sequelize, connectDB };
