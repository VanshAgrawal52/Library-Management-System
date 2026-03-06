const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Request = sequelize.define('Request', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  documentTitle: {
    type: DataTypes.STRING(500),
    allowNull: false
  },
  authors: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  publicationName: {
    type: DataTypes.STRING(500),
    allowNull: false
  },
  publicationYear: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  volumeNo: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  issueNo: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  pageRange: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  sourceUrl: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  publisher: {
    type: DataTypes.STRING(500),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('processing', 'arrived', 'accepted', 'rejected', 'pending'),
    defaultValue: 'pending'
  },
  pdfFileId: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  pdfData: {
    type: DataTypes.BLOB('long'),
    allowNull: true
  },
  pdfFilename: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  pdfMimetype: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  rejectReason: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'requests',
  timestamps: true
});

module.exports = Request;
