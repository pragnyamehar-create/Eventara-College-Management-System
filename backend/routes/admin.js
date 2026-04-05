const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { protect, restrict } = require('../middleware/auth');

// ── GET /api/admin/stats ──────────────────────────────────────
router.get('/stats', protect, restrict('admin', 'faculty'), async (req, res) => {
  try {
    const [[{ total_events }]]  = await db.query("SELECT COUNT(*) AS total_events FROM events WHERE status = 'approved'");
    const [[{ total_users }]]   = await db.query("SELECT COUNT(*) AS total_users FROM users WHERE role = 'student'");
    const [[{ total_regs }]]    = await db.query("SELECT COUNT(*) AS total_regs FROM registrations WHERE status = 'confirmed'");
    const [[{ pending }]]       = await db.query("SELECT COUNT(*) AS pending FROM events WHERE status = 'pending'");

    const [byCategory] = await db.query(
      `SELECT e.category, COUNT(r.id) AS count
       FROM events e
       LEFT JOIN registrations r ON r.event_id = e.id AND r.status = 'confirmed'
       WHERE e.status = 'approved'
       GROUP BY e.category`
    );

    const [recentActivity] = await db.query(
      `SELECT u.name, e.title, r.registered_at, r.status
       FROM registrations r
       JOIN users u ON u.id = r.user_id
       JOIN events e ON e.id = r.event_id
       ORDER BY r.registered_at DESC
       LIMIT 8`
    );

    res.json({
      success: true,
      stats: { total_events, total_users, total_regs, pending },
      byCategory,
      recentActivity
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── GET /api/admin/users ──────────────────────────────────────
router.get('/users', protect, restrict('admin'), async (req, res) => {
  try {
    const [users] = await db.query(
      'SELECT id, name, email, role, usn, department, semester, phone, is_active, created_at FROM users ORDER BY created_at DESC'
    );
    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── PATCH /api/admin/users/:id/toggle ────────────────────────
router.patch('/users/:id/toggle', protect, restrict('admin'), async (req, res) => {
  try {
    await db.query('UPDATE users SET is_active = NOT is_active WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'User status toggled.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

module.exports = router;
