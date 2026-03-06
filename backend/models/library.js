const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Library = sequelize.define('Library', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      isEmail: true
    }
  },
  contactPersonName: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  contactPhoneNo: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  contactAddress: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  remarks: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'libraries',
  timestamps: true
});

module.exports = Library;
