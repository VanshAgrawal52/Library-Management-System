const { sequelize } = require('../config/db');
const User = require('./user');
const Request = require('./request');
const Library = require('./library');
const RefreshToken = require('./refreshToken');
const LibraryRequest = require('./libraryRequest');

// User - RefreshToken: One-to-Many
User.hasMany(RefreshToken, {
  foreignKey: 'userId',
  as: 'refreshTokens',
  onDelete: 'CASCADE'
});
RefreshToken.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

// User - Request: One-to-Many
User.hasMany(Request, {
  foreignKey: 'userId',
  as: 'requests',
  onDelete: 'CASCADE'
});
Request.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

// Library - Request: Many-to-Many through LibraryRequest
Library.belongsToMany(Request, {
  through: LibraryRequest,
  foreignKey: 'libraryId',
  otherKey: 'requestId',
  as: 'requests'
});
Request.belongsToMany(Library, {
  through: LibraryRequest,
  foreignKey: 'requestId',
  otherKey: 'libraryId',
  as: 'libraries'
});

module.exports = {
  sequelize,
  User,
  Request,
  Library,
  RefreshToken,
  LibraryRequest
};
