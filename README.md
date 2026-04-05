# ◈ Eventara — DSCE College Event Management System
### Full-Stack: Node.js + Express + MySQL + Vanilla JS

---

## 📁 Project Structure

```
eventara/
├── backend/
│   ├── config/
│   │   ├── db.js           ← MySQL connection pool
│   │   └── schema.sql      ← Database setup + seed data
│   ├── middleware/
│   │   └── auth.js         ← JWT protect + role restrict
│   ├── routes/
│   │   ├── auth.js         ← Register, Login, Profile
│   │   ├── events.js       ← CRUD + Approval workflow
│   │   ├── registrations.js← Register/Cancel + Waitlist
│   │   ├── notifications.js← Get + Mark read
│   │   └── admin.js        ← Stats + User management
│   ├── server.js           ← Express app entry point
│   ├── package.json
│   └── .env.example
│
└── frontend/
    ├── public/
    │   ├── index.html      ← Single-page app (all pages)
    │   ├── css/style.css   ← Complete design system
    │   └── js/
    │       ├── api.js      ← Backend API client
    │       └── app.js      ← All frontend logic
    ├── server.js           ← Static file server
    └── package.json
```

---

## ⚙️ Setup Instructions

### Step 1 — Install MySQL
Make sure MySQL 8.x is installed and running on your machine.
- Windows: Download from https://dev.mysql.com/downloads/
- Mac: `brew install mysql && brew services start mysql`
- Ubuntu: `sudo apt install mysql-server && sudo systemctl start mysql`

### Step 2 — Create the Database
Open your MySQL terminal or MySQL Workbench and run:
```sql
source /path/to/eventara/backend/config/schema.sql
```
This creates the `eventara_db` database, all tables, and seeds demo data.

### Step 3 — Configure Environment
```bash
cd eventara/backend
cp .env.example .env
```
Edit `.env` and set your MySQL password:
```
DB_PASSWORD=your_actual_mysql_password
JWT_SECRET=any_long_random_string_here
```

### Step 4 — Install & Start Backend
```bash
cd eventara/backend
npm install
npm start
```
You should see:
```
✅  MySQL connected: eventara_db
🎉  Eventara backend running on http://localhost:5000
```

### Step 5 — Install & Start Frontend
Open a second terminal:
```bash
cd eventara/frontend
npm install
npm start
```
You should see:
```
🌐  Eventara frontend: http://localhost:3000
```

### Step 6 — Open in Browser
Go to **http://localhost:3000**

---

## 🔑 Test Accounts

| Role      | Email                        | Password    |
|-----------|------------------------------|-------------|
| Admin     | admin@dsce.edu.in            | Admin@123   |
| Organizer | cseassoc@dsce.edu.in         | Org@123     |
| Student   | 1ds22cs001@dsce.edu.in       | Student@123 |

> ⚠️ The seeded passwords above are the bcrypt hash of `password` (Laravel convention).
> For your own testing, register a new account with any password — bcrypt hashing is done properly on registration.

---

## 🌐 API Endpoints

### Auth
| Method | Endpoint            | Auth     | Description         |
|--------|---------------------|----------|---------------------|
| POST   | /api/auth/register  | Public   | Create account      |
| POST   | /api/auth/login     | Public   | Login               |
| GET    | /api/auth/me        | Any user | Get own profile     |
| PUT    | /api/auth/profile   | Any user | Update profile      |

### Events
| Method | Endpoint                  | Auth            | Description             |
|--------|---------------------------|-----------------|-------------------------|
| GET    | /api/events               | Public          | List approved events    |
| GET    | /api/events/all           | Admin/Faculty   | All events any status   |
| GET    | /api/events/my            | Organizer       | My submitted events     |
| GET    | /api/events/:id           | Public          | Single event detail     |
| POST   | /api/events               | Organizer/Admin | Create event            |
| PUT    | /api/events/:id           | Organizer/Admin | Edit event              |
| PATCH  | /api/events/:id/status    | Admin           | Approve / Reject        |
| DELETE | /api/events/:id           | Organizer/Admin | Delete event            |

### Registrations
| Method | Endpoint                          | Auth       | Description          |
|--------|-----------------------------------|------------|----------------------|
| POST   | /api/registrations/:eventId       | Student    | Register for event   |
| DELETE | /api/registrations/:eventId       | Student    | Cancel registration  |
| GET    | /api/registrations/my/list        | Student    | My registrations     |
| GET    | /api/registrations/:eventId/participants | Organizer/Admin | Participant list |

### Admin
| Method | Endpoint                    | Auth  | Description        |
|--------|-----------------------------|-------|--------------------|
| GET    | /api/admin/stats            | Admin | Dashboard KPIs     |
| GET    | /api/admin/users            | Admin | All users          |
| PATCH  | /api/admin/users/:id/toggle | Admin | Enable/Disable user|

---

## 🎭 User Roles & What They Can Do

### Student
- Browse and search all approved events
- Register for events (auto-waitlist when full)
- Cancel registrations
- View all their registrations
- Receive notifications
- Edit their own profile

### Organizer
- Submit new events (goes to admin for approval)
- View status of their submitted events
- View full participant list for approved events
- Export participant list as CSV
- Receive approval/rejection notifications

### Admin
- View dashboard with live stats and activity feed
- Approve or reject pending events (with optional rejection note)
- Create events directly (published immediately)
- View and manage all events
- View all users, enable/disable accounts
- Access all analytics

---

## 🗃️ Database Schema

```
users           → id, name, email, password, role, usn, department, semester, phone
events          → id, title, description, category, emoji, date, time, venue, max_seats, fee, organizer_id, status
registrations   → id, event_id, user_id, status (confirmed/waitlist/cancelled)
notifications   → id, user_id, title, message, type, is_read
```

---

## 🚀 Deploying to Production

### Option A — Railway (Free, Easiest)
1. Push code to GitHub
2. Go to railway.app → New Project → Deploy from GitHub
3. Add MySQL plugin
4. Set environment variables from `.env`
5. Deploy both backend and frontend services

### Option B — VPS / College Server
```bash
# Install PM2 for process management
npm install -g pm2

# Start backend
cd eventara/backend && pm2 start server.js --name eventara-api

# Start frontend
cd eventara/frontend && pm2 start server.js --name eventara-web

pm2 save
pm2 startup
```

### Option C — Combined (backend serves frontend)
Set `NODE_ENV=production` in `.env`, copy `frontend/public` into `backend/public`,
then the Express server serves both API and frontend from port 5000.
