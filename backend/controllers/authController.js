const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, RefreshToken } = require('../models');
const { createAccessToken, createRefreshToken } = require('../utils/token');
const transporter = require('../controllers/mailControllers');

const sendRefreshTokenCookie = (res, token) => {
  console.log('Setting jid cookie:', token);
  res.cookie('jid', token, {
    httpOnly: true,
    secure: false, // Explicitly false for local testing
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
};

// REGISTER
const register = async (req, res) => {
  try {
    const { name, rollNo, department, email, password, role } = req.body;
    // Validate all required fields
    if (!name || !rollNo || !department || !email || !password) {
      return res.status(400).json({ message: 'Name, roll number, department, email, and password are required' });
    }

    // Check for existing email
    const existingEmail = await User.findOne({ where: { email: email.toLowerCase() } });
    if (existingEmail) return res.status(409).json({ message: 'Email already registered' });

    // Check for existing rollNo
    const existingRollNo = await User.findOne({ where: { rollNo } });
    if (existingRollNo) return res.status(409).json({ message: 'Roll number already registered' });

    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      rollNo: rollNo.trim(),
      department: department.trim(),
      email: email.toLowerCase(),
      password: hashed,
      role: role || 'user',
    });

    if(email.includes('b24cs1097@iitj.ac.in')) {
      user.role = 'admin';
      await user.save();
    }

    const payload = { id: user.id.toString(), email: user.email, role: user.role, name: user.name, rollNo: user.rollNo, department: user.department };
    const accessToken = createAccessToken(payload);
    const refreshToken = createRefreshToken(payload);

    // Create refresh token in separate table
    await RefreshToken.create({
      userId: user.id,
      token: refreshToken
    });

    sendRefreshTokenCookie(res, refreshToken);

    res.status(201).json({
      message: 'User registered',
      accessToken,
      user: { id: user.id, name: user.name, rollNo: user.rollNo, department: user.department, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error('register error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// LOGIN
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: 'Email and password required' });

    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = await bcrypt.hash(otp, 10);  // store hashed OTP
    user.otpExpires = new Date(Date.now() + 5 * 60 * 1000);
    await user.save();

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: user.email,
        subject: "Your OTP Code",
        text: `Your OTP is ${otp}. It will expire in 5 minutes.`
      });
    } catch (mailErr) {
      user.otp = null;
      user.otpExpires = null;
      await user.save();
      return res.status(500).json({ message: "Failed to send OTP" });
    }

    res.json({ message: "OTP sent to email" });
  } catch (err) {
    console.error('login error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// VERIFY OTP
const verify_otp = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const user = await User.findOne({ where: { email } });
    if (!user) return res.status(400).json({ message: "User not found" });

    const isOtpValid = await bcrypt.compare(otp, user.otp || "");
    if (!isOtpValid || new Date() > new Date(user.otpExpires)) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Clear OTP
    user.otp = null;
    user.otpExpires = null;
    await user.save();

    // Invalidate all refresh tokens to force re-login on other devices
    await RefreshToken.destroy({ where: { userId: user.id } });

    const payload = { id: user.id.toString(), email: user.email, role: user.role, name: user.name, rollNo: user.rollNo, department: user.department };
    const accessToken = createAccessToken(payload);
    const refreshToken = createRefreshToken(payload);

    // Create new refresh token
    await RefreshToken.create({
      userId: user.id,
      token: refreshToken
    });

    // Limit to 10 refresh tokens per user
    const tokenCount = await RefreshToken.count({ where: { userId: user.id } });
    if (tokenCount > 10) {
      const oldestTokens = await RefreshToken.findAll({
        where: { userId: user.id },
        order: [['createdAt', 'ASC']],
        limit: tokenCount - 10
      });
      for (const t of oldestTokens) {
        await t.destroy();
      }
    }

    sendRefreshTokenCookie(res, refreshToken);

    res.json({
      message: "Login successful",
      accessToken,
      user: { id: user.id, name: user.name, rollNo: user.rollNo, department: user.department, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error("verify_otp error", error);
    res.status(500).json({ message: "Server error" });
  }
};

// RESEND OTP
const resend_otp = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ where: { email } });
    if (!user) return res.status(400).json({ message: "User not found" });

    // Generate new OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Hash the OTP before storing
    const hashedOtp = await bcrypt.hash(otp, 10);
    user.otp = hashedOtp;
    user.otpExpires = new Date(Date.now() + 5 * 60 * 1000);
    await user.save();

    // Send OTP email again
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: user.email,
      subject: "Your OTP Code (Resent)",
      text: `Your new OTP is ${otp}. It will expire in 5 minutes.`
    });

    res.json({ message: "OTP resent to email" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error", error });
  }
};

// FORGOT PASSWORD
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    if (!user) return res.status(404).json({ message: "User not found" });

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = await bcrypt.hash(otp, 10);
    user.otpExpires = new Date(Date.now() + 5 * 60 * 1000);
    await user.save();

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: user.email,
        subject: "Password Reset OTP",
        text: `Your OTP for password reset is ${otp}. It will expire in 5 minutes.`
      });
    } catch (mailErr) {
      user.otp = null;
      user.otpExpires = null;
      await user.save();
      return res.status(500).json({ message: "Failed to send OTP" });
    }

    res.json({ message: "OTP sent to email for password reset" });
  } catch (error) {
    console.error("forgotPassword error", error);
    res.status(500).json({ message: "Server error" });
  }
};

// RESET PASSWORD
const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: "Email, OTP, and new password are required" });
    }

    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    if (!user) return res.status(404).json({ message: "User not found" });

    const isOtpValid = await bcrypt.compare(otp, user.otp || "");
    if (!isOtpValid || new Date() > new Date(user.otpExpires)) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    user.otp = null;
    user.otpExpires = null;
    await user.save();

    // Invalidate all refresh tokens to force re-login
    await RefreshToken.destroy({ where: { userId: user.id } });

    res.json({ message: "Password reset successful" });
  } catch (error) {
    console.error("resetPassword error", error);
    res.status(500).json({ message: "Server error" });
  }
};

// REFRESH TOKEN
const refreshToken = async (req, res) => {
  try {
    const token = req.cookies.jid;
    if (!token) return res.status(401).json({ message: 'No refresh token' });

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ message: 'Invalid refresh token' });
    }

    const user = await User.findByPk(payload.id);
    if (!user) return res.status(401).json({ message: 'User not found' });

    // Check if token exists in database
    const existingToken = await RefreshToken.findOne({
      where: { userId: user.id, token }
    });
    if (!existingToken) return res.status(401).json({ message: 'Refresh token revoked' });

    const newPayload = { id: user.id.toString(), email: user.email, role: user.role, name: user.name, rollNo: user.rollNo, department: user.department };
    const accessToken = createAccessToken(newPayload);
    const newRefreshToken = createRefreshToken(newPayload);

    // Remove old token and create new one
    await existingToken.destroy();
    await RefreshToken.create({
      userId: user.id,
      token: newRefreshToken
    });

    sendRefreshTokenCookie(res, newRefreshToken);

    res.json({ accessToken });
  } catch (err) {
    console.error('refresh-token error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// LOGOUT
const logout = async (req, res) => {
  try {
    const token = req.cookies.jid;
    if (token) {
      try {
        const payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
        // Remove the specific refresh token
        await RefreshToken.destroy({
          where: { userId: payload.id, token }
        });
      } catch {
        // ignore invalid token
      }
    }
    res.clearCookie('jid', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    res.json({ message: 'Logged out' });
  } catch (err) {
    console.error('logout error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = { register, login, refreshToken, verify_otp, resend_otp, logout, forgotPassword, resetPassword };
