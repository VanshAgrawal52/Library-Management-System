// Re-export from fileStorage for backward compatibility
// Files are now stored in the database as BLOB

const {
  upload,
  memoryUpload,
  multerErrorHandler
} = require('./fileStorage');

module.exports = {
  upload,
  memoryUpload,
  multerErrorHandler,
  // Legacy export (gfs was GridFS bucket, now null as we use database storage)
  gfs: null
};
