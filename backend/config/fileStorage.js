const multer = require('multer');

// File filter for PDFs only
const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

// Memory storage - files stored in memory buffer for database storage
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB
});

// Alias for backward compatibility
const memoryUpload = upload;

// Error handler for multer
const multerErrorHandler = (err, req, res, next) => {
  console.log('Multer error:', err);
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'File too large. Maximum size is 100MB.' });
    }
    return res.status(400).json({ message: err.message });
  } else if (err.message === 'Only PDF files are allowed') {
    return res.status(400).json({ message: err.message });
  }
  next(err);
};

module.exports = {
  upload,
  memoryUpload,
  multerErrorHandler
};
