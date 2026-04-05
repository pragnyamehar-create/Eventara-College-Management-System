/* ── Eventara App Logic ──────────────────────────────────── */
'use strict';

// ── State ─────────────────────────────────────────────────
let currentFilter = 'all';
let searchTimeout = null;
let currentOrgEventId = null;
let myRegisteredIds = new Set();

// ── Navigation ────────────────────────────────────────────
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  window.scrollTo(0, 0);

  if (page === 'events')    loadEventsPage();
  if (page === 'landing')   loadLandingStats();
  if (page === 'student')   initStudent();
  if (page === 'admin')     initAdmin();
  if (page === 'organizer') initOrganizer();
}

function logout() {
  session.clear();
  navigate('landing');
  toast('Logged out successfully');
}

// ── Toast ─────────────────────────────────────────────────
function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = isError ? 'error-toast show' : 'show';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3200);
}

// ── Confirm Dialog ────────────────────────────────────────
function confirm(title, msg, onOk) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-msg').textContent = msg;
  const btn = document.getElementById('confirm-ok');
  btn.onclick = () => { onOk(); closeConfirm(); };
  document.getElementById('confirmOverlay').classList.add('open');
}
function closeConfirm() { document.getElementById('confirmOverlay').classList.remove('open'); }

// ── Landing stats ─────────────────────────────────────────
async function loadLandingStats() {
  try {
    const data = await api.events.list({ limit: 1 });
    document.getElementById('stat-events').textContent = data.total || '—';
    const adm = await api.admin.stats().catch(() => null);
    if (adm) {
      document.getElementById('stat-regs').textContent = adm.stats.total_regs.toLocaleString();
    }
  } catch (_) {}
}

// ── AUTH ──────────────────────────────────────────────────
async function doLogin() {
  const email = document.getElementById('l-email').value.trim();
  const pass  = document.getElementById('l-pass').value;
  const errEl = document.getElementById('l-err');
  const btn   = document.getElementById('l-btn');
  errEl.textContent = '';

  if (!email || !pass) { errEl.textContent = 'Email and password are required.'; return; }

  btn.innerHTML = '<span class="spinner"></span>';
  btn.disabled = true;

  try {
    const data = await api.auth.login({ email, password: pass });
    session.save(data.token, data.user);
    toast('Welcome back, ' + data.user.name.split(' ')[0] + '! 👋');
    routeByRole(data.user.role);
  } catch (err) {
    errEl.textContent = err.message || 'Login failed. Check your credentials.';
  } finally {
    btn.innerHTML = 'Sign In';
    btn.disabled = false;
  }
}

async function doRegister() {
  const errEl = document.getElementById('r-err');
  const btn   = document.getElementById('r-btn');
  const isOrg = document.getElementById('reg-organizer').style.display !== 'none';
  errEl.textContent = '';

  let payload;
  if (isOrg) {
    payload = {
      name:       document.getElementById('ro-name').value.trim(),
      email:      document.getElementById('ro-email').value.trim(),
      password:   document.getElementById('ro-pass').value,
      role:       'organizer',
      department: document.getElementById('ro-dept').value.trim(),
    };
  } else {
    payload = {
      name:       document.getElementById('rs-name').value.trim(),
      email:      document.getElementById('rs-email').value.trim(),
      password:   document.getElementById('rs-pass').value,
      role:       'student',
      usn:        document.getElementById('rs-usn').value.trim(),
      department: document.getElementById('rs-dept').value,
      semester:   document.getElementById('rs-sem').value,
      phone:      document.getElementById('rs-phone').value.trim(),
    };
  }

  if (!payload.name || !payload.email || !payload.password) {
    errEl.textContent = 'Please fill all required fields.'; return;
  }
  if (payload.password.length < 6) {
    errEl.textContent = 'Password must be at least 6 characters.'; return;
  }

  btn.innerHTML = '<span class="spinner"></span>';
  btn.disabled = true;

  try {
    const data = await api.auth.register(payload);
    session.save(data.token, data.user);
    toast('Account created! Welcome to Eventara 🎉');
    routeByRole(data.user.role);
  } catch (err) {
    errEl.textContent = err.message || 'Registration failed.';
  } finally {
    btn.innerHTML = 'Create Account';
    btn.disabled = false;
  }
}

function regTab(tab, el) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('on'));
  el.classList.add('on');
  document.getElementById('reg-student').style.display   = tab === 'student'   ? 'block' : 'none';
  document.getElementById('reg-organizer').style.display = tab === 'organizer' ? 'block' : 'none';
}

function routeByRole(role) {
  if (role === 'admin' || role === 'faculty') navigate('admin');
  else if (role === 'organizer') navigate('organizer');
  else navigate('student');
}

// ── EVENTS PAGE ───────────────────────────────────────────
async function loadEventsPage() {
  // Update nav if logged in
  const user = session.user();
  const navRight = document.getElementById('events-nav-right');
  if (user && navRight) {
    navRight.innerHTML = `<span style="font-size:0.83rem;color:var(--muted)">Hi, <strong>${user.name.split(' ')[0]}</strong></span>
      <button class="btn btn-outline btn-sm" onclick="routeByRole('${user.role}')">Dashboard</button>
      <button class="btn btn-ghost btn-sm" onclick="logout()">Logout</button>`;
  }
  if (user) await loadMyRegistrationIds();
  await fetchAndRenderEvents();
}

async function loadMyRegistrationIds() {
  try {
    const data = await api.registrations.mine();
    myRegisteredIds = new Set(
      data.registrations
        .filter(r => r.status !== 'cancelled')
        .map(r => r.event_id)
    );
  } catch (_) {}
}

async function fetchAndRenderEvents() {
  const grid = document.getElementById('eventsGrid');
  grid.innerHTML = '<div class="skeleton" style="height:260px;border-radius:14px"></div>'.repeat(6);

  try {
    const params = { category: currentFilter === 'all' ? '' : currentFilter };
    const q = document.getElementById('searchBox')?.value?.trim();
    if (q) params.search = q;

    const data = await api.events.list(params);
    renderEventsGrid(data.events, 'eventsGrid');
  } catch (err) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><div class="empty-icon">⚠️</div><p>${err.message || 'Failed to load events. Is the backend running?'}</p></div>`;
  }
}

function renderEventsGrid(events, gridId) {
  const grid = document.getElementById(gridId);
  if (!events || !events.length) {
    grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="empty-icon">🗓️</div><p>No events found.</p></div>';
    return;
  }
  const user = session.user();
  grid.innerHTML = events.map((e, i) => {
    const filled = parseInt(e.registered_count) || 0;
    const pct    = Math.min(100, Math.round(filled / e.max_seats * 100));
    const fillColor = pct > 85 ? 'var(--accent)' : pct > 60 ? 'var(--gold)' : 'var(--success)';
    const isReg = myRegisteredIds.has(e.id);
    const btnHTML = user
      ? isReg
        ? `<button class="btn btn-outline btn-sm" onclick="event.stopPropagation();cancelReg(${e.id})">Registered ✓</button>`
        : pct >= 100
          ? `<button class="btn btn-outline btn-sm" disabled>Full</button>`
          : `<button class="btn btn-primary btn-sm" onclick="event.stopPropagation();doRegister2(${e.id})">Register</button>`
      : `<button class="btn btn-primary btn-sm" onclick="event.stopPropagation();navigate('login')">Register</button>`;

    return `<div class="event-card" style="animation-delay:${i * 0.05}s" onclick="openEventModal(${e.id})">
      <div class="event-card-banner" style="background:${e.banner_color}">${e.emoji}</div>
      <div class="event-card-body">
        <span class="tag tag-${e.category}">${e.category}</span>
        <div class="event-card-title">${e.title}</div>
        <div class="event-card-desc">${(e.description || '').substring(0, 80)}…</div>
        <div class="event-card-meta">
          <span>📅 ${fmtDate(e.date)}</span>
          <span>📍 ${e.venue.split(' ').slice(0, 3).join(' ')}</span>
        </div>
        <div class="event-card-footer">
          <div class="seats-wrap">
            <div class="seats-label">${filled}/${e.max_seats} seats</div>
            <div class="seats-track"><div class="seats-fill" style="width:${pct}%;background:${fillColor}"></div></div>
          </div>
          ${btnHTML}
        </div>
      </div>
    </div>`;
  }).join('');
}

function setFilter(f, el) {
  currentFilter = f;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('on'));
  el.classList.add('on');
  fetchAndRenderEvents();
}

function debouncedSearch() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(fetchAndRenderEvents, 350);
}

// ── EVENT MODAL ───────────────────────────────────────────
async function openEventModal(id) {
  try {
    const { event: e } = await api.events.get(id);
    const filled = parseInt(e.registered_count) || 0;
    const pct = Math.min(100, Math.round(filled / e.max_seats * 100));
    const user = session.user();
    const isReg = myRegisteredIds.has(e.id);

    document.getElementById('ev-modal-tag').innerHTML = `<span class="tag tag-${e.category}">${e.category}</span>`;
    document.getElementById('ev-modal-body').innerHTML = `
      <div class="modal-banner" style="background:${e.banner_color}">${e.emoji}</div>
      <h2 style="font-family:Syne;font-size:1.35rem;font-weight:800;margin-bottom:6px">${e.title}</h2>
      <p style="color:var(--muted);font-size:0.88rem;margin-bottom:1rem">${e.description}</p>
      <div class="info-grid">
        <div class="info-item"><div class="info-label">Date & Time</div><div class="info-val">${fmtDate(e.date)} · ${fmtTime(e.time)}</div></div>
        <div class="info-item"><div class="info-label">Venue</div><div class="info-val">${e.venue}</div></div>
        <div class="info-item"><div class="info-label">Organizer</div><div class="info-val">${e.organizer_name}</div></div>
        <div class="info-item"><div class="info-label">Registration Fee</div><div class="info-val">${e.fee}</div></div>
      </div>
      <div style="margin:1rem 0">
        <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--muted);margin-bottom:5px">
          <span>Seats filled</span><span>${filled}/${e.max_seats} (${pct}%)</span>
        </div>
        <div style="height:6px;background:var(--cream);border-radius:3px;overflow:hidden">
          <div style="height:100%;width:${pct}%;background:${pct>85?'var(--accent)':'var(--accent2)'};border-radius:3px"></div>
        </div>
      </div>
      <div style="display:flex;gap:10px">
        ${user
          ? isReg
            ? `<button class="btn btn-outline btn-md" style="flex:1;justify-content:center" onclick="cancelReg(${e.id});closeEventModal()">Cancel Registration</button>`
            : pct >= 100
              ? `<button class="btn btn-secondary btn-md" style="flex:1;justify-content:center" onclick="doRegister2(${e.id});closeEventModal()">Join Waitlist</button>`
              : `<button class="btn btn-primary btn-md" style="flex:1;justify-content:center" onclick="doRegister2(${e.id});closeEventModal()">Register Now</button>`
          : `<button class="btn btn-primary btn-md" style="flex:1;justify-content:center" onclick="navigate('login');closeEventModal()">Sign In to Register</button>`
        }
        <button class="btn btn-outline btn-md" onclick="closeEventModal()">Close</button>
      </div>`;
    document.getElementById('eventOverlay').classList.add('open');
  } catch (err) {
    toast(err.message, true);
  }
}
function closeEventModal() { document.getElementById('eventOverlay').classList.remove('open'); }

async function doRegister2(eventId) {
  if (!session.loggedIn()) { navigate('login'); return; }
  try {
    const data = await api.registrations.register(eventId);
    myRegisteredIds.add(eventId);
    toast(data.message);
    fetchAndRenderEvents();
    if (session.user()?.role === 'student') loadStudentRegs();
  } catch (err) {
    toast(err.message, true);
  }
}

async function cancelReg(eventId) {
  confirm('Cancel Registration', 'Are you sure you want to cancel your registration?', async () => {
    try {
      await api.registrations.cancel(eventId);
      myRegisteredIds.delete(eventId);
      toast('Registration cancelled.');
      fetchAndRenderEvents();
      if (session.user()?.role === 'student') loadStudentRegs();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// ── STUDENT DASHBOARD ─────────────────────────────────────
async function initStudent() {
  const user = session.user();
  if (!user) { navigate('login'); return; }
  document.getElementById('st-uname').textContent = user.name.split(' ')[0];
  await loadMyRegistrationIds();
  await loadStudentOverview();
  loadNotifBadge('st-notif-dot');
}

function stab(tab, el) {
  ['overview','myregs','profile'].forEach(t => {
    const el2 = document.getElementById('st-' + t);
    if (el2) el2.style.display = 'none';
  });
  document.querySelectorAll('#page-student .sb-item').forEach(b => b.classList.remove('on'));
  document.getElementById('st-' + tab).style.display = 'block';
  if (el) el.classList.add('on');
  if (tab === 'myregs')  loadStudentRegs();
  if (tab === 'profile') loadStudentProfile();
}

async function loadStudentOverview() {
  try {
    const data = await api.registrations.mine();
    const regs = data.registrations;
    const now = new Date();
    const upcoming = regs.filter(r => r.status !== 'cancelled' && new Date(r.date) >= now);
    const past     = regs.filter(r => r.status !== 'cancelled' && new Date(r.date) <  now);
    document.getElementById('st-kpi-regs').textContent     = regs.filter(r => r.status !== 'cancelled').length;
    document.getElementById('st-kpi-upcoming').textContent = upcoming.length;
    document.getElementById('st-kpi-attended').textContent = past.length;
  } catch (_) {}

  // Load upcoming events
  try {
    const data = await api.events.list({ limit: 6 });
    renderEventsGrid(data.events, 'st-rec-events');
  } catch (_) {}
}

async function loadStudentRegs() {
  const el = document.getElementById('st-regs-list');
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const data = await api.registrations.mine();
    if (!data.registrations.length) {
      el.innerHTML = '<div class="empty"><div class="empty-icon">📋</div><p>No registrations yet. <a href="#" onclick="navigate(\'events\')" style="color:var(--accent)">Browse events</a></p></div>';
      return;
    }
    el.innerHTML = data.registrations.map(r => `
      <div class="reg-card">
        <div class="reg-icon" style="background:${r.banner_color}">${r.emoji}</div>
        <div class="reg-info">
          <div class="reg-name">${r.title}</div>
          <div class="reg-meta">📅 ${fmtDate(r.date)} · 📍 ${r.venue}</div>
          <div class="reg-meta" style="margin-top:2px">Fee: ${r.fee}</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
          <span class="badge badge-${r.status}">${r.status}</span>
          ${r.status === 'cancelled' ? '' : `<button class="btn btn-ghost btn-sm" style="font-size:0.75rem;color:var(--danger)" onclick="cancelReg(${r.event_id})">Cancel</button>`}
        </div>
      </div>`).join('');
  } catch (err) {
    el.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
  }
}

async function loadStudentProfile() {
  try {
    const { user } = await api.auth.me();
    document.getElementById('st-avatar').textContent = user.name.charAt(0).toUpperCase();
    document.getElementById('st-pname').textContent = user.name;
    document.getElementById('st-pmeta').textContent = `${user.usn || ''} · ${user.department || ''} · Sem ${user.semester || ''}`;
    document.getElementById('p-name').value  = user.name  || '';
    document.getElementById('p-phone').value = user.phone || '';
    document.getElementById('p-dept').value  = user.department || '';
  } catch (_) {}
}

async function saveProfile() {
  try {
    await api.auth.update({
      name:       document.getElementById('p-name').value,
      phone:      document.getElementById('p-phone').value,
      department: document.getElementById('p-dept').value,
    });
    toast('Profile updated!');
    const user = session.user();
    user.name = document.getElementById('p-name').value;
    session.save(session.token(), user);
    document.getElementById('st-uname').textContent = user.name.split(' ')[0];
  } catch (err) {
    toast(err.message, true);
  }
}

// ── ADMIN DASHBOARD ───────────────────────────────────────
async function initAdmin() {
  const user = session.user();
  if (!user) { navigate('login'); return; }
  document.getElementById('ad-uname').textContent = user.name;
  await loadAdminStats();
  loadNotifBadge('ad-notif-dot');
}

function atab(tab, el) {
  ['overview','approvals','allevents','users','createevent'].forEach(t => {
    const d = document.getElementById('ad-' + t);
    if (d) d.style.display = 'none';
  });
  document.querySelectorAll('#page-admin .sb-item').forEach(b => b.classList.remove('on'));
  document.getElementById('ad-' + tab).style.display = 'block';
  if (el) el.classList.add('on');
  if (tab === 'approvals')   loadAdminApprovals();
  if (tab === 'allevents')   loadAdminAllEvents();
  if (tab === 'users')       loadAdminUsers();
  if (tab === 'createevent') renderCreateEventForm();
}

async function loadAdminStats() {
  try {
    const { stats, byCategory, recentActivity } = await api.admin.stats();
    document.getElementById('ad-k-events').textContent   = stats.total_events;
    document.getElementById('ad-k-students').textContent = stats.total_users;
    document.getElementById('ad-k-regs').textContent     = stats.total_regs.toLocaleString();
    document.getElementById('ad-k-pending').textContent  = stats.pending;
    document.getElementById('sb-pending-count').textContent = stats.pending;

    // Bar chart
    const colors = { tech:'#e84c1e', cultural:'#1e6fe8', sports:'#1a7a4a', workshop:'#c9952a', seminar:'#7c3aed', fest:'#c0392b' };
    const maxV = Math.max(...byCategory.map(c => c.count), 1);
    document.getElementById('ad-bar-chart').innerHTML = byCategory.map(c => `
      <div class="bar-col">
        <div class="bar-fill" style="height:${Math.round(c.count / maxV * 90)}px;background:${colors[c.category] || '#888'}"></div>
        <div class="bar-lbl">${c.category}</div>
      </div>`).join('');

    // Activity
    const colors2 = ['#e84c1e','#1e6fe8','#1a7a4a','#c9952a','#7c3aed'];
    document.getElementById('ad-activity').innerHTML = recentActivity.map((a, i) => `
      <div class="act-item">
        <div class="act-av" style="background:${colors2[i % 5]}">${(a.name || '?').charAt(0).toUpperCase()}</div>
        <div>
          <div class="act-txt"><strong>${a.name}</strong> registered for ${a.title}</div>
          <div class="act-time">${timeAgo(a.registered_at)}</div>
        </div>
      </div>`).join('') || '<p style="color:var(--muted);font-size:0.85rem">No recent activity</p>';
  } catch (err) {
    toast(err.message, true);
  }
}

async function loadAdminApprovals() {
  const el = document.getElementById('ad-approvals-list');
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const { events } = await api.events.all();
    const pending = events.filter(e => e.status === 'pending');
    if (!pending.length) {
      el.innerHTML = '<div class="empty"><div class="empty-icon">✅</div><p>No pending approvals.</p></div>';
      return;
    }
    el.innerHTML = pending.map(e => `
      <div class="appr-item" id="appr-${e.id}">
        <div class="appr-emoji">${e.emoji}</div>
        <div class="appr-info">
          <div class="appr-name">${e.title}</div>
          <div class="appr-sub">${e.organizer_name} · ${fmtDate(e.date)} · ${e.venue}</div>
          <div class="appr-desc">${(e.description || '').substring(0, 120)}</div>
          <div class="appr-btns">
            <button class="btn btn-success btn-sm" onclick="approveEvent(${e.id})">✓ Approve</button>
            <button class="btn btn-danger btn-sm"  onclick="rejectEvent(${e.id})">✕ Reject</button>
          </div>
        </div>
        <span class="badge badge-pending">Pending</span>
      </div>`).join('');
  } catch (err) {
    el.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
  }
}

async function approveEvent(id) {
  try {
    await api.events.setStatus(id, { status: 'approved' });
    document.getElementById('appr-' + id)?.remove();
    toast('Event approved and published! ✓');
    loadAdminStats();
  } catch (err) { toast(err.message, true); }
}

async function rejectEvent(id) {
  const note = window.prompt('Reason for rejection (optional):') || '';
  try {
    await api.events.setStatus(id, { status: 'rejected', rejection_note: note });
    document.getElementById('appr-' + id)?.remove();
    toast('Event rejected.');
    loadAdminStats();
  } catch (err) { toast(err.message, true); }
}

async function loadAdminAllEvents() {
  const el = document.getElementById('ad-events-list');
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const { events } = await api.events.all();
    el.innerHTML = `
      <table class="data-table">
        <thead><tr><th>Event</th><th>Category</th><th>Date</th><th>Registrations</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${events.map(e => `
          <tr>
            <td><span style="margin-right:6px">${e.emoji}</span>${e.title}</td>
            <td><span class="tag tag-${e.category}">${e.category}</span></td>
            <td style="color:var(--muted)">${fmtDate(e.date)}</td>
            <td>${e.registered_count || 0}/${e.max_seats}</td>
            <td><span class="badge badge-${e.status}">${e.status}</span></td>
            <td>
              ${e.status === 'pending' ? `<button class="btn btn-success btn-sm" onclick="approveEvent(${e.id});loadAdminAllEvents()">Approve</button>` : ''}
              <button class="btn btn-danger btn-sm" onclick="deleteEventAdmin(${e.id})" style="margin-left:4px">Delete</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (err) {
    el.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
  }
}

async function deleteEventAdmin(id) {
  confirm('Delete Event', 'This will permanently delete the event and all its registrations.', async () => {
    try {
      await api.events.delete(id);
      toast('Event deleted.');
      loadAdminAllEvents();
      loadAdminStats();
    } catch (err) { toast(err.message, true); }
  });
}

async function loadAdminUsers() {
  const el = document.getElementById('ad-users-list');
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const { users } = await api.admin.users();
    el.innerHTML = `
      <table class="data-table">
        <thead><tr><th>Name</th><th>USN / ID</th><th>Dept</th><th>Role</th><th>Email</th><th>Status</th><th></th></tr></thead>
        <tbody>${users.map(u => `
          <tr>
            <td style="font-weight:500">${u.name}</td>
            <td style="font-family:monospace;font-size:0.78rem;color:var(--muted)">${u.usn || '—'}</td>
            <td>${u.department || '—'}</td>
            <td><span class="badge badge-${u.role === 'admin' ? 'live' : u.role === 'organizer' ? 'waitlist' : 'approved'}">${u.role}</span></td>
            <td style="color:var(--accent2);font-size:0.78rem">${u.email}</td>
            <td><span class="badge badge-${u.is_active ? 'approved' : 'cancelled'}">${u.is_active ? 'Active' : 'Disabled'}</span></td>
            <td><button class="btn btn-ghost btn-sm" onclick="toggleUser(${u.id})">${u.is_active ? 'Disable' : 'Enable'}</button></td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (err) {
    el.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
  }
}

async function toggleUser(id) {
  try {
    await api.admin.toggleUser(id);
    toast('User status updated.');
    loadAdminUsers();
  } catch (err) { toast(err.message, true); }
}

function renderCreateEventForm() {
  document.getElementById('create-event-form').innerHTML = eventFormHTML('admin');
}

function eventFormHTML(role) {
  const btnLabel = role === 'admin' ? 'Publish Event' : 'Submit for Approval';
  const btnFn   = role === 'admin' ? 'submitCreateEvent()' : 'submitOrgEvent()';
  return `
    <div class="frow">
      <div class="fg"><label>Event Title *</label><input type="text" id="ev-title" placeholder="e.g. Hackathon 2025"></div>
      <div class="fg"><label>Category *</label>
        <select id="ev-cat"><option value="tech">Tech</option><option value="cultural">Cultural</option><option value="sports">Sports</option><option value="workshop">Workshop</option><option value="seminar">Seminar</option><option value="fest">Fest</option></select>
      </div>
    </div>
    <div class="fg"><label>Description *</label><textarea id="ev-desc" placeholder="Describe the event in detail…"></textarea></div>
    <div class="frow">
      <div class="fg"><label>Date *</label><input type="date" id="ev-date"></div>
      <div class="fg"><label>Time *</label><input type="time" id="ev-time"></div>
    </div>
    <div class="frow">
      <div class="fg"><label>Venue *</label><input type="text" id="ev-venue" placeholder="Main Auditorium"></div>
      <div class="fg"><label>Max Seats *</label><input type="number" id="ev-seats" placeholder="200"></div>
    </div>
    <div class="frow">
      <div class="fg"><label>Emoji Icon</label><input type="text" id="ev-emoji" placeholder="🎉" maxlength="4"></div>
      <div class="fg"><label>Registration Fee</label><input type="text" id="ev-fee" placeholder="Free / ₹100"></div>
    </div>
    <div class="fg"><label>Banner Color</label>
      <select id="ev-color">
        <option value="#e8f4fd">Blue (Tech)</option>
        <option value="#fce8f3">Pink (Cultural)</option>
        <option value="#e8f8ee">Green (Sports)</option>
        <option value="#fef3e8">Yellow (Workshop)</option>
        <option value="#f0e8ff">Purple (Seminar)</option>
        <option value="#fff0e8">Orange (Fest)</option>
      </select>
    </div>
    <button class="btn btn-primary btn-md" onclick="${btnFn}">${btnLabel}</button>`;
}

function getEventFormData() {
  return {
    title:        document.getElementById('ev-title')?.value?.trim(),
    description:  document.getElementById('ev-desc')?.value?.trim(),
    category:     document.getElementById('ev-cat')?.value,
    date:         document.getElementById('ev-date')?.value,
    time:         document.getElementById('ev-time')?.value,
    venue:        document.getElementById('ev-venue')?.value?.trim(),
    max_seats:    parseInt(document.getElementById('ev-seats')?.value),
    emoji:        document.getElementById('ev-emoji')?.value?.trim() || '🎉',
    fee:          document.getElementById('ev-fee')?.value?.trim() || 'Free',
    banner_color: document.getElementById('ev-color')?.value || '#e8f4fd',
  };
}

async function submitCreateEvent() {
  const data = getEventFormData();
  if (!data.title || !data.description || !data.date || !data.venue || !data.max_seats) {
    toast('Please fill all required fields.', true); return;
  }
  try {
    await api.events.create(data);
    toast('Event published successfully! 🎉');
    document.getElementById('create-event-form').innerHTML = eventFormHTML('admin');
    loadAdminStats();
  } catch (err) { toast(err.message, true); }
}

// ── ORGANIZER DASHBOARD ───────────────────────────────────
async function initOrganizer() {
  const user = session.user();
  if (!user) { navigate('login'); return; }
  document.getElementById('og-uname').textContent = user.name;
  await loadOrgEvents();
  loadNotifBadge('og-notif-dot');
}

function otab(tab, el) {
  ['myevents','submit','participants'].forEach(t => {
    const d = document.getElementById('og-' + t);
    if (d) d.style.display = 'none';
  });
  document.querySelectorAll('#page-organizer .sb-item').forEach(b => b.classList.remove('on'));
  document.getElementById('og-' + tab).style.display = 'block';
  if (el) el.classList.add('on');
  if (tab === 'submit')       renderOrgSubmitForm();
  if (tab === 'participants') loadOrgParticipantSelect();
}

async function loadOrgEvents() {
  const el = document.getElementById('og-events-list');
  if (!el) return;
  try {
    const { events } = await api.events.mine();
    if (!events.length) {
      el.innerHTML = '<div class="empty"><div class="empty-icon">📭</div><p>No events yet. <a href="#" onclick="otab(\'submit\',null)" style="color:var(--accent)">Submit your first event</a></p></div>';
      return;
    }
    el.innerHTML = events.map(e => `
      <div class="reg-card">
        <div class="reg-icon" style="background:${e.banner_color}">${e.emoji}</div>
        <div class="reg-info">
          <div class="reg-name">${e.title}</div>
          <div class="reg-meta">📅 ${fmtDate(e.date)} · 📍 ${e.venue}</div>
          <div class="reg-meta">${e.registered_count || 0}/${e.max_seats} registered</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
          <span class="badge badge-${e.status}">${e.status === 'approved' ? 'Live' : e.status}</span>
          ${e.status === 'rejected' && e.rejection_note ? `<span style="font-size:0.72rem;color:var(--danger);max-width:120px;text-align:right">${e.rejection_note}</span>` : ''}
        </div>
      </div>`).join('');
  } catch (err) {
    el.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
  }
}

function renderOrgSubmitForm() {
  document.getElementById('submit-event-form').innerHTML = eventFormHTML('organizer');
}

async function submitOrgEvent() {
  const data = getEventFormData();
  if (!data.title || !data.description || !data.date || !data.venue || !data.max_seats) {
    toast('Please fill all required fields.', true); return;
  }
  try {
    await api.events.create(data);
    toast('Event submitted for admin approval! ✅');
    document.getElementById('submit-event-form').innerHTML = eventFormHTML('organizer');
    loadOrgEvents();
  } catch (err) { toast(err.message, true); }
}

async function loadOrgParticipantSelect() {
  try {
    const { events } = await api.events.mine();
    const approved = events.filter(e => e.status === 'approved');
    const sel = document.getElementById('og-event-select');
    sel.innerHTML = approved.length
      ? approved.map(e => `<option value="${e.id}">${e.title}</option>`).join('')
      : '<option>No approved events</option>';
    if (approved.length) loadParticipants(approved[0].id);
  } catch (_) {}
}

async function loadParticipants(eventId) {
  currentOrgEventId = eventId;
  const el = document.getElementById('og-participant-table');
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const { participants } = await api.registrations.participants(eventId);
    if (!participants.length) {
      el.innerHTML = '<div class="empty"><div class="empty-icon">👥</div><p>No registrations yet.</p></div>';
      return;
    }
    el.innerHTML = `
      <table class="data-table">
        <thead><tr><th>#</th><th>Name</th><th>USN</th><th>Department</th><th>Phone</th><th>Status</th></tr></thead>
        <tbody>${participants.map((p, i) => `
          <tr>
            <td style="color:var(--muted)">${i + 1}</td>
            <td style="font-weight:500">${p.name}</td>
            <td style="font-family:monospace;font-size:0.78rem">${p.usn || '—'}</td>
            <td>${p.department || '—'}</td>
            <td style="color:var(--muted)">${p.phone || '—'}</td>
            <td><span class="badge badge-${p.status}">${p.status}</span></td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (err) {
    el.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
  }
}

async function exportCSV() {
  if (!currentOrgEventId) return;
  try {
    const { participants, event } = await api.registrations.participants(currentOrgEventId);
    const rows = [
      ['#', 'Name', 'USN', 'Email', 'Department', 'Semester', 'Phone', 'Status', 'Registered At'],
      ...participants.map((p, i) => [i+1, p.name, p.usn||'', p.email, p.department||'', p.semester||'', p.phone||'', p.status, p.registered_at])
    ];
    const csv = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `${event.title.replace(/\s+/g,'_')}_participants.csv`;
    a.click();
    toast('CSV exported!');
  } catch (err) { toast(err.message, true); }
}

// ── NOTIFICATIONS ─────────────────────────────────────────
async function openNotif() {
  document.getElementById('notifOverlay').classList.add('open');
  const el = document.getElementById('notifContent');
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const { notifications } = await api.notifications.list();
    if (!notifications.length) {
      el.innerHTML = '<div class="empty"><div class="empty-icon">🔔</div><p>No notifications yet.</p></div>';
      return;
    }
    el.innerHTML = notifications.map(n => `
      <div class="notif-item">
        <div class="n-dot" style="background:${n.is_read ? 'var(--border)' : 'var(--accent2)'}"></div>
        <div>
          <div style="font-weight:${n.is_read ? '400' : '600'};font-size:0.83rem">${n.title}</div>
          <div class="n-txt">${n.message}</div>
          <div class="n-time">${timeAgo(n.created_at)}</div>
        </div>
      </div>`).join('');
    // clear badge
    ['st-notif-dot','ad-notif-dot','og-notif-dot'].forEach(id => {
      const el2 = document.getElementById(id);
      if (el2) el2.style.display = 'none';
    });
  } catch (err) {
    el.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
  }
}

function closeNotif() { document.getElementById('notifOverlay').classList.remove('open'); }

async function markAllRead() {
  await api.notifications.readAll().catch(() => {});
  openNotif();
}

async function loadNotifBadge(dotId) {
  try {
    const { unread } = await api.notifications.list();
    const dot = document.getElementById(dotId);
    if (dot) {
      if (unread > 0) { dot.textContent = unread; dot.style.display = 'flex'; }
      else dot.style.display = 'none';
    }
  } catch (_) {}
}

// ── UTILS ─────────────────────────────────────────────────
function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':');
  const hour = parseInt(h);
  return `${hour > 12 ? hour - 12 : hour}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 2)  return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)} days ago`;
}

// ── INIT ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const user = session.user();
  if (user && session.token()) {
    // Auto-restore session
    routeByRole(user.role);
  } else {
    loadLandingStats();
  }
});
