const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { protect, restrict } = require('../middleware/auth');

// ── POST /api/registrations/:eventId  (student registers) ────
router.post('/:eventId', protect, async (req, res) => {
  try {
    const eventId = req.params.eventId;
    const userId  = req.user.id;

    // Check event exists and is approved
    const [evRows] = await db.query(
      `SELECT e.*, COUNT(r.id) AS registered_count
       FROM events e
       LEFT JOIN registrations r ON r.event_id = e.id AND r.status != 'cancelled'
       WHERE e.id = ?
       GROUP BY e.id`,
      [eventId]
    );
    if (!evRows.length)
      return res.status(404).json({ success: false, message: 'Event not found.' });

    const ev = evRows[0];
    if (ev.status !== 'approved')
      return res.status(400).json({ success: false, message: 'This event is not open for registration.' });

    // Check already registered
    const [existing] = await db.query(
      'SELECT id, status FROM registrations WHERE event_id = ? AND user_id = ?',
      [eventId, userId]
    );
    if (existing.length && existing[0].status !== 'cancelled')
      return res.status(409).json({ success: false, message: 'You are already registered for this event.' });

    // Determine seat availability
    const filled   = parseInt(ev.registered_count) || 0;
    const regStatus = filled < ev.max_seats ? 'confirmed' : 'waitlist';

    if (existing.length) {
      // Re-register (was cancelled)
      await db.query(
        'UPDATE registrations SET status = ?, registered_at = NOW() WHERE id = ?',
        [regStatus, existing[0].id]
      );
    } else {
      await db.query(
        'INSERT INTO registrations (event_id, user_id, status) VALUES (?, ?, ?)',
        [eventId, userId, regStatus]
      );
    }

    // Send notification to student
    const notifMsg = regStatus === 'confirmed'
      ? `You are confirmed for "${ev.title}" on ${ev.date}.`
      : `You are on the waitlist for "${ev.title}". We'll notify you if a seat opens.`;
    await db.query(
      `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)`,
      [userId, regStatus === 'confirmed' ? 'Registration Confirmed' : 'Added to Waitlist', notifMsg, 'success']
    );

    res.status(201).json({
      success: true,
      status: regStatus,
      message: regStatus === 'confirmed'
        ? `Successfully registered for "${ev.title}"!`
        : `Added to waitlist for "${ev.title}".`
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error during registration.' });
  }
});

// ── DELETE /api/registrations/:eventId  (cancel registration) ─
router.delete('/:eventId', protect, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM registrations WHERE event_id = ? AND user_id = ?',
      [req.params.eventId, req.user.id]
    );
    if (!rows.length)
      return res.status(404).json({ success: false, message: 'Registration not found.' });

    await db.query(
      'UPDATE registrations SET status = ? WHERE event_id = ? AND user_id = ?',
      ['cancelled', req.params.eventId, req.user.id]
    );

    // Promote waitlist
    const [waitlist] = await db.query(
      `SELECT r.*, u.name FROM registrations r
       JOIN users u ON u.id = r.user_id
       WHERE r.event_id = ? AND r.status = 'waitlist'
       ORDER BY r.registered_at ASC LIMIT 1`,
      [req.params.eventId]
    );
    if (waitlist.length) {
      await db.query('UPDATE registrations SET status = ? WHERE id = ?', ['confirmed', waitlist[0].id]);
      await db.query(
        `INSERT INTO notifications (user_id, title, message, type) VALUES (?, 'Seat Confirmed!', ?, 'success')`,
        [waitlist[0].user_id, `Great news! A seat opened up for the event. You are now confirmed.`]
      );
    }

    res.json({ success: true, message: 'Registration cancelled.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── GET /api/registrations/my  (student's registrations) ─────
router.get('/my/list', protect, async (req, res) => {
  try {
    const [regs] = await db.query(
      `SELECT r.*, e.title, e.description, e.category, e.emoji, e.banner_color,
              e.date, e.time, e.venue, e.fee, e.status AS event_status
       FROM   registrations r
       JOIN   events e ON e.id = r.event_id
       WHERE  r.user_id = ?
       ORDER BY r.registered_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, registrations: regs });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── GET /api/registrations/:eventId/participants  (organizer/admin) ─
router.get('/:eventId/participants', protect, restrict('organizer', 'admin', 'faculty'), async (req, res) => {
  try {
    const [ev] = await db.query('SELECT * FROM events WHERE id = ?', [req.params.eventId]);
    if (!ev.length) return res.status(404).json({ success: false, message: 'Event not found.' });
    if (req.user.role === 'organizer' && ev[0].organizer_id !== req.user.id)
      return res.status(403).json({ success: false, message: 'Access denied.' });

    const [participants] = await db.query(
      `SELECT u.id, u.name, u.email, u.usn, u.department, u.semester, u.phone,
              r.status, r.registered_at
       FROM   registrations r
       JOIN   users u ON u.id = r.user_id
       WHERE  r.event_id = ?
       ORDER BY r.registered_at ASC`,
      [req.params.eventId]
    );
    res.json({ success: true, participants, event: ev[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

module.exports = router;
