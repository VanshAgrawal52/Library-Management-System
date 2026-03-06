const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

// Junction table for Library-Request many-to-many relationship
const LibraryRequest = sequelize.define('LibraryRequest', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  libraryId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'libraries',
      key: 'id'
    }
  },
  requestId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'requests',
      key: 'id'
    }
  }
}, {
  tableName: 'library_requests',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['libraryId', 'requestId']
    }
  ]
});

module.exports = LibraryRequest;
