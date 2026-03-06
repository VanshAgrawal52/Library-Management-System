const express = require('express');
const router = express.Router();
const { verifyAccessToken } = require('../middlewares/auth');
const { analytics } = require('../controllers/analyticsController');

// GET user analytics
router.get('/analytics', verifyAccessToken, analytics);

module.exports = router;
