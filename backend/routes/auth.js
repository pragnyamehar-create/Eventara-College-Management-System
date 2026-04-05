const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const db      = require('../config/db');

const signToken = (user) =>
  jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

// ── POST /api/auth/register ──────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role = 'student', usn, department, semester, phone } = req.body;

    if (!name || !email || !password)
      return res.status(400).json({ success: false, message: 'Name, email and password are required.' });

    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length)
      return res.status(409).json({ success: false, message: 'Email already registered.' });

    const hashed = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      `INSERT INTO users (name, email, password, role, usn, department, semester, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, email, hashed, role, usn || null, department || null, semester || null, phone || null]
    );

    const user = { id: result.insertId, name, email, role };

    // Welcome notification
    await db.query(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES (?, 'Welcome to Eventara!', ?, 'success')`,
      [user.id, `Hi ${name}! Your account has been created. Start exploring events.`]
    );

    res.status(201).json({ success: true, token: signToken(user), user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, message: 'Server error during registration.' });
  }
});

// ── POST /api/auth/login ─────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email and password are required.' });

    const [rows] = await db.query(
      'SELECT id, name, email, password, role, usn, department, semester, phone FROM users WHERE email = ? AND is_active = 1',
      [email]
    );
    if (!rows.length)
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    const { password: _, ...safeUser } = user;
    res.json({ success: true, token: signToken(safeUser), user: safeUser });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Server error during login.' });
  }
});

// ── GET /api/auth/me ─────────────────────────────────────────
router.get('/me', require('../middleware/auth').protect, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, name, email, role, usn, department, semester, phone, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'User not found.' });
    res.json({ success: true, user: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── PUT /api/auth/profile ────────────────────────────────────
router.put('/profile', require('../middleware/auth').protect, async (req, res) => {
  try {
    const { name, phone, department, semester } = req.body;
    await db.query(
      'UPDATE users SET name=?, phone=?, department=?, semester=? WHERE id=?',
      [name, phone, department, semester, req.user.id]
    );
    res.json({ success: true, message: 'Profile updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

module.exports = router;
