const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    dialect: 'mariadb',
    logging: false, // Set to console.log to see SQL queries
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000
    },
    define: {
      timestamps: true,
      underscored: false
    }
  }
);

const connectDB = async () => {
  try {
    await sequelize.authenticate();
    console.log('Connected to MariaDB');

    // Sync all models (creates tables if they don't exist)
    // Use { alter: true } in development to update tables, { force: true } to drop and recreate
    await sequelize.sync({ alter: true });
    console.log('Database synchronized');
  } catch (err) {
    console.error('MariaDB connection error:', err.message);
    process.exit(1);
  }
};

module.exports = { sequelize, connectDB };
