const express  = require('express');
const router   = express.Router();
const db       = require('../config/db');
const { protect, restrict } = require('../middleware/auth');

// ── GET /api/events  (public - list approved events) ─────────
router.get('/', async (req, res) => {
  try {
    const { category, search, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let where = ["e.status = 'approved'"];
    const params = [];

    if (category && category !== 'all') {
      where.push('e.category = ?');
      params.push(category);
    }
    if (search) {
      where.push('(e.title LIKE ? OR e.description LIKE ? OR e.venue LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const whereStr = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const [events] = await db.query(
      `SELECT e.*,
              u.name AS organizer_name,
              COUNT(r.id) AS registered_count
       FROM   events e
       LEFT JOIN users u         ON u.id = e.organizer_id
       LEFT JOIN registrations r ON r.event_id = e.id AND r.status != 'cancelled'
       ${whereStr}
       GROUP BY e.id
       ORDER BY e.date ASC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), parseInt(offset)]
    );

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM events e ${whereStr}`,
      params
    );

    res.json({ success: true, events, total, page: +page, pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error fetching events.' });
  }
});

// ── GET /api/events/all  (admin - all statuses) ──────────────
router.get('/all', protect, restrict('admin', 'faculty'), async (req, res) => {
  try {
    const [events] = await db.query(
      `SELECT e.*, u.name AS organizer_name, COUNT(r.id) AS registered_count
       FROM   events e
       LEFT JOIN users u ON u.id = e.organizer_id
       LEFT JOIN registrations r ON r.event_id = e.id AND r.status != 'cancelled'
       GROUP BY e.id ORDER BY e.created_at DESC`
    );
    res.json({ success: true, events });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── GET /api/events/my  (organizer - their events) ────────────
router.get('/my', protect, restrict('organizer', 'admin'), async (req, res) => {
  try {
    const orgId = req.user.role === 'admin' ? null : req.user.id;
    const [events] = await db.query(
      `SELECT e.*, COUNT(r.id) AS registered_count
       FROM   events e
       LEFT JOIN registrations r ON r.event_id = e.id AND r.status != 'cancelled'
       WHERE  e.organizer_id = ${orgId ? '?' : 'e.organizer_id'}
       GROUP BY e.id ORDER BY e.created_at DESC`,
      orgId ? [orgId] : []
    );
    res.json({ success: true, events });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── GET /api/events/:id ──────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT e.*, u.name AS organizer_name, COUNT(r.id) AS registered_count
       FROM   events e
       LEFT JOIN users u ON u.id = e.organizer_id
       LEFT JOIN registrations r ON r.event_id = e.id AND r.status != 'cancelled'
       WHERE e.id = ?
       GROUP BY e.id`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Event not found.' });
    res.json({ success: true, event: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── POST /api/events  (organizer/admin creates event) ────────
router.post('/', protect, restrict('organizer', 'admin'), async (req, res) => {
  try {
    const {
      title, description, category, emoji = '🎉', banner_color = '#e8f4fd',
      date, time, venue, max_seats, fee = 'Free'
    } = req.body;

    if (!title || !description || !category || !date || !time || !venue || !max_seats)
      return res.status(400).json({ success: false, message: 'All required fields must be filled.' });

    const status = req.user.role === 'admin' ? 'approved' : 'pending';

    const [result] = await db.query(
      `INSERT INTO events
         (title, description, category, emoji, banner_color, date, time, venue, max_seats, fee, organizer_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, description, category, emoji, banner_color, date, time, venue, max_seats, fee, req.user.id, status]
    );

    // Notify admins if organizer submits
    if (status === 'pending') {
      const [admins] = await db.query("SELECT id FROM users WHERE role = 'admin'");
      for (const admin of admins) {
        await db.query(
          `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'warning')`,
          [admin.id, 'New Event Pending Approval', `"${title}" submitted by ${req.user.name} awaits your review.`]
        );
      }
    }

    res.status(201).json({ success: true, eventId: result.insertId, status, message: status === 'approved' ? 'Event published!' : 'Event submitted for approval.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error creating event.' });
  }
});

// ── PUT /api/events/:id  (organizer edits their event) ────────
router.put('/:id', protect, restrict('organizer', 'admin'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM events WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Event not found.' });

    const ev = rows[0];
    if (req.user.role !== 'admin' && ev.organizer_id !== req.user.id)
      return res.status(403).json({ success: false, message: 'You can only edit your own events.' });

    const {
      title, description, category, emoji, banner_color,
      date, time, venue, max_seats, fee
    } = req.body;

    await db.query(
      `UPDATE events SET title=?, description=?, category=?, emoji=?, banner_color=?,
       date=?, time=?, venue=?, max_seats=?, fee=?, status='pending', updated_at=NOW()
       WHERE id=?`,
      [title, description, category, emoji, banner_color, date, time, venue, max_seats, fee, req.params.id]
    );

    res.json({ success: true, message: 'Event updated and re-submitted for approval.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── PATCH /api/events/:id/status  (admin approve/reject) ─────
router.patch('/:id/status', protect, restrict('admin'), async (req, res) => {
  try {
    const { status, rejection_note } = req.body;
    if (!['approved', 'rejected', 'cancelled'].includes(status))
      return res.status(400).json({ success: false, message: 'Invalid status.' });

    const [rows] = await db.query('SELECT * FROM events WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Event not found.' });

    await db.query(
      'UPDATE events SET status=?, rejection_note=? WHERE id=?',
      [status, rejection_note || null, req.params.id]
    );

    // Notify organizer
    const ev = rows[0];
    const msg = status === 'approved'
      ? `Your event "${ev.title}" has been approved and is now live!`
      : `Your event "${ev.title}" was ${status}. ${rejection_note || ''}`;
    await db.query(
      `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)`,
      [ev.organizer_id, `Event ${status}`, msg, status === 'approved' ? 'success' : 'error']
    );

    res.json({ success: true, message: `Event ${status} successfully.` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── DELETE /api/events/:id ───────────────────────────────────
router.delete('/:id', protect, restrict('admin', 'organizer'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM events WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Event not found.' });
    if (req.user.role !== 'admin' && rows[0].organizer_id !== req.user.id)
      return res.status(403).json({ success: false, message: 'Not your event.' });

    await db.query('DELETE FROM events WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Event deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

module.exports = router;
