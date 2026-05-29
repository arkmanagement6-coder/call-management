const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticateJWT } = require('../middleware/auth');

const JWT_SECRET = process.env.JWT_SECRET || 'callflow_crm_super_secure_jwt_token_secret_key_2026';

// @route   POST api/auth/login
// @desc    Authenticate user & get JWT token
router.post('/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Please provide email and password.' });
  }

  // Find user
  const user = db.findOne('users', u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) {
    return res.status(401).json({ success: false, message: 'Invalid credentials.' });
  }

  // Compare passwords
  const isMatch = bcrypt.compareSync(password, user.password);
  if (!isMatch) {
    return res.status(401).json({ success: false, message: 'Invalid credentials.' });
  }

  // Generate JWT Token
  const token = jwt.sign(
    { userId: user.id, name: user.name, role: user.role, email: user.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  // Return user info and token
  res.json({
    success: true,
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      targetCalls: user.targetCalls
    }
  });
});

// @route   POST api/auth/register
// @desc    Register a new telecaller or team leader (Self registration or admin action)
router.post('/register', (req, res) => {
  const { name, email, password, role, phone } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ success: false, message: 'Please provide name, email, and password.' });
  }

  // Check if user already exists
  const existingUser = db.findOne('users', u => u.email.toLowerCase() === email.toLowerCase());
  if (existingUser) {
    return res.status(400).json({ success: false, message: 'Email already registered.' });
  }

  // Determine role, default is candidate (telecaller)
  const userRole = role || 'candidate';

  // Securely hash password
  const salt = bcrypt.genSaltSync(10);
  const hashedPassword = bcrypt.hashSync(password, salt);

  const newUser = {
    name,
    email: email.toLowerCase(),
    password: hashedPassword,
    role: userRole,
    phone: phone || '',
    targetCalls: userRole === 'candidate' ? 40 : undefined
  };

  const createdUser = db.insert('users', newUser);

  // Auto join team if candidate and a team exists
  if (userRole === 'candidate') {
    const teams = db.getCollection('teams');
    if (teams.length > 0) {
      const team = teams[0];
      team.memberIds.push(createdUser.id);
      db.save();
    }
  }

  // Generate JWT Token
  const token = jwt.sign(
    { userId: createdUser.id, name: createdUser.name, role: createdUser.role, email: createdUser.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.status(201).json({
    success: true,
    token,
    user: {
      id: createdUser.id,
      name: createdUser.name,
      email: createdUser.email,
      role: createdUser.role,
      phone: createdUser.phone,
      targetCalls: createdUser.targetCalls
    }
  });
});

// @route   GET api/auth/me
// @desc    Get current user details
router.get('/me', authenticateJWT, (req, res) => {
  const user = db.findOne('users', u => u.id === req.user.userId);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User profile not found.' });
  }

  res.json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      targetCalls: user.targetCalls
    }
  });
});

// @route   POST api/auth/otp-send
// @desc    Mock OTP dispatch
router.post('/otp-send', (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ success: false, message: 'Email address is required.' });
  }
  res.json({ success: true, message: 'A simulated OTP [123456] was sent to your email.' });
});

// @route   POST api/auth/otp-verify
// @desc    Mock OTP verification
router.post('/otp-verify', (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return res.status(400).json({ success: false, message: 'Email and OTP are required.' });
  }
  if (otp === '123456') {
    res.json({ success: true, message: 'Simulated OTP verified successfully.' });
  } else {
    res.status(400).json({ success: false, message: 'Invalid OTP code.' });
  }
});

module.exports = router;
