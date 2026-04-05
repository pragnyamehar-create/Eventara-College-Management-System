-- ============================================================
--  EVENTARA - DSCE Event Management System
--  Database Schema  |  Run this ONCE to set up everything
-- ============================================================

CREATE DATABASE IF NOT EXISTS eventara_db;
USE eventara_db;

-- ─── USERS ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  email       VARCHAR(160) UNIQUE NOT NULL,
  password    VARCHAR(255) NOT NULL,
  role        ENUM('student','organizer','admin','faculty') DEFAULT 'student',
  usn         VARCHAR(20),
  department  VARCHAR(80),
  semester    TINYINT,
  phone       VARCHAR(15),
  avatar_url  VARCHAR(255),
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ─── EVENTS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS events (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  title         VARCHAR(200) NOT NULL,
  description   TEXT NOT NULL,
  category      ENUM('tech','cultural','sports','workshop','seminar','fest') NOT NULL,
  emoji         VARCHAR(10) DEFAULT '🎉',
  banner_color  VARCHAR(20) DEFAULT '#e8f4fd',
  date          DATE NOT NULL,
  time          TIME NOT NULL,
  venue         VARCHAR(200) NOT NULL,
  max_seats     INT NOT NULL DEFAULT 100,
  fee           VARCHAR(50) DEFAULT 'Free',
  organizer_id  INT NOT NULL,
  status        ENUM('pending','approved','rejected','cancelled') DEFAULT 'pending',
  rejection_note VARCHAR(500),
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ─── REGISTRATIONS ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS registrations (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  event_id     INT NOT NULL,
  user_id      INT NOT NULL,
  status       ENUM('confirmed','waitlist','cancelled') DEFAULT 'confirmed',
  registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_reg (event_id, user_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
);

-- ─── NOTIFICATIONS ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  title      VARCHAR(200) NOT NULL,
  message    TEXT NOT NULL,
  type       ENUM('info','success','warning','error') DEFAULT 'info',
  is_read    BOOLEAN DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ─── INDEXES ────────────────────────────────────────────────
CREATE INDEX idx_events_status   ON events(status);
CREATE INDEX idx_events_category ON events(category);
CREATE INDEX idx_events_date     ON events(date);
CREATE INDEX idx_reg_user        ON registrations(user_id);
CREATE INDEX idx_reg_event       ON registrations(event_id);
CREATE INDEX idx_notif_user      ON notifications(user_id);

-- ============================================================
--  SEED DATA
-- ============================================================

-- Admin user (password: Admin@123)
INSERT INTO users (name, email, password, role, department) VALUES
('Dr. Kavitha R', 'admin@dsce.edu.in', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin', 'Computer Science');

-- Organizer (password: Org@123)
INSERT INTO users (name, email, password, role, usn, department) VALUES
('CSE Association', 'cseassoc@dsce.edu.in', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'organizer', 'ORG001', 'Computer Science'),
('AI Club DSCE',    'aiclub@dsce.edu.in',   '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'organizer', 'ORG002', 'AIML'),
('Cultural Committee', 'cultural@dsce.edu.in', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'organizer', 'ORG003', 'All Departments');

-- Students (password: Student@123)
INSERT INTO users (name, email, password, role, usn, department, semester, phone) VALUES
('Aditya Sharma',  '1ds22cs001@dsce.edu.in', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'student', '1DS22CS001', 'Computer Science', 3, '9876543210'),
('Priya Nair',     '1ds22ec022@dsce.edu.in', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'student', '1DS22EC022', 'Electronics & Communication', 3, '9876543211'),
('Rahul Mehta',    '1ds22is015@dsce.edu.in', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'student', '1DS22IS015', 'Information Science', 5, '9876543212');

-- Approved Events (organizer_id = 2 = CSE Association)
INSERT INTO events (title, description, category, emoji, banner_color, date, time, venue, max_seats, fee, organizer_id, status) VALUES
('Hackathon 36H', '36-hour coding marathon. Build real-world solutions with your team. Open to all branches.', 'tech', '💻', '#e8f4fd', '2025-03-08', '09:00:00', 'Main Auditorium', 200, 'Free', 2, 'approved'),
('Rhythmica 2025', 'Annual cultural extravaganza with dance, music, and drama competitions across all departments.', 'cultural', '🎭', '#fce8f3', '2025-02-14', '17:00:00', 'Open Air Theatre', 400, 'Free', 4, 'approved'),
('ML Bootcamp', 'Hands-on workshop on machine learning fundamentals, model training, and deployment using Python.', 'workshop', '🤖', '#fef3e8', '2025-03-22', '10:00:00', 'Lab Block 3', 60, '₹150', 3, 'approved'),
('Cricket Premier League', 'Inter-department cricket tournament. Register your department team and compete for the trophy!', 'sports', '🏏', '#e8f8ee', '2025-03-15', '07:30:00', 'Sports Ground', 150, 'Free', 2, 'approved'),
('Industry Connect', 'Talk by industry leaders from Google, Amazon and Infosys. Networking session included.', 'seminar', '🎤', '#f0e8ff', '2025-03-28', '14:00:00', 'Seminar Hall A', 300, 'Free', 2, 'approved'),
('Technotsav 2025', 'Annual technical fest with 20+ events across all engineering domains. Team and solo events.', 'fest', '🚀', '#fff0e8', '2025-04-10', '09:00:00', 'Campus Wide', 1000, '₹200', 2, 'approved'),
('Web Dev Workshop', 'Build full-stack web apps from scratch using React and Node.js. Beginner friendly.', 'workshop', '🌐', '#e8f0ff', '2025-03-25', '11:00:00', 'Computer Lab 2', 40, '₹100', 3, 'approved'),
('Debate Championship', 'College-level inter-branch debate competition. Register as a pair. Topics announced on day.', 'cultural', '🗣️', '#fde8f0', '2025-04-02', '15:00:00', 'Seminar Hall B', 80, 'Free', 4, 'approved'),
('Cloud Computing Seminar', 'Learn about AWS, Azure and GCP from certified cloud architects. Certification guidance included.', 'seminar', '☁️', '#e8f8ff', '2025-04-05', '13:00:00', 'Lecture Hall 101', 120, 'Free', 2, 'approved');

-- Pending events
INSERT INTO events (title, description, category, emoji, banner_color, date, time, venue, max_seats, fee, organizer_id, status) VALUES
('Robotics Exhibition', 'Showcase of student-built robots and automation projects. Open for all to view.', 'tech', '🦾', '#f0ffe8', '2025-04-20', '10:00:00', 'Mechanical Lab', 150, 'Free', 3, 'pending'),
('Art & Photography Fest', 'Annual photography and art exhibition. Submit your entries in advance.', 'cultural', '🎨', '#fff8e8', '2025-04-18', '11:00:00', 'Gallery Hall', 200, 'Free', 4, 'pending');

-- Sample registrations
INSERT INTO registrations (event_id, user_id, status) VALUES
(1, 5, 'confirmed'), (1, 6, 'confirmed'), (1, 7, 'confirmed'),
(2, 5, 'confirmed'), (2, 6, 'confirmed'),
(3, 7, 'confirmed'), (3, 5, 'confirmed'),
(4, 6, 'confirmed'), (5, 5, 'confirmed');

-- Sample notifications
INSERT INTO notifications (user_id, title, message, type) VALUES
(5, 'Registration Confirmed', 'You have successfully registered for Hackathon 36H on Mar 8.', 'success'),
(5, 'Event Reminder', 'ML Bootcamp starts in 3 days. Venue: Lab Block 3.', 'info'),
(5, 'New Event', 'Technotsav 2025 is now open for registration!', 'info'),
(2, 'Event Approved', 'Your event "Hackathon 36H" has been approved and is now live.', 'success'),
(1, 'Pending Approval', 'Robotics Exhibition submitted by AI Club is awaiting your approval.', 'warning');
