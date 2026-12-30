-- PorterDesk schema (MySQL 8). DATETIME columns hold UTC.

CREATE TABLE units (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE departments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE roles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  privileges JSON NOT NULL,
  updated_by VARCHAR(100) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE buildings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  unit_id INT UNSIGNED NOT NULL DEFAULT 1,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(30) NOT NULL UNIQUE,
  created_by VARCHAR(100) NULL,
  updated_by VARCHAR(100) NULL,
  UNIQUE KEY uq_building (unit_id, name),
  FOREIGN KEY (unit_id) REFERENCES units (id)
);
CREATE TABLE floors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  building_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(30) NOT NULL UNIQUE,
  created_by VARCHAR(100) NULL,
  updated_by VARCHAR(100) NULL,
  UNIQUE KEY uq_floor (building_id, name),
  FOREIGN KEY (building_id) REFERENCES buildings (id)
);
CREATE TABLE areas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  floor_id INT UNSIGNED NOT NULL,
  parent_area_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(30) NOT NULL UNIQUE,
  allow_patient BOOLEAN NOT NULL DEFAULT TRUE,
  allow_generic BOOLEAN NOT NULL DEFAULT TRUE,
  is_pool BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'home location for transporters',
  min_available INT UNSIGNED NOT NULL DEFAULT 0,
  notes VARCHAR(500) NULL,
  created_by VARCHAR(100) NULL,
  updated_by VARCHAR(100) NULL,
  UNIQUE KEY uq_area (floor_id, name),
  FOREIGN KEY (floor_id) REFERENCES floors (id),
  FOREIGN KEY (parent_area_id) REFERENCES areas (id)
);

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role_id INT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NULL,
  area_id INT UNSIGNED NULL COMMENT 'the desk this user books from',
  contact VARCHAR(30) NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  token_version INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'raised to end existing sessions',
  updated_by VARCHAR(100) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (role_id) REFERENCES roles (id),
  FOREIGN KEY (department_id) REFERENCES departments (id),
  FOREIGN KEY (area_id) REFERENCES areas (id)
);

CREATE TABLE tags (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  mac_id VARCHAR(50) NOT NULL UNIQUE,
  model VARCHAR(80) NULL,
  battery TINYINT UNSIGNED NULL,
  status ENUM('in_use', 'spare', 'faulty') NOT NULL DEFAULT 'spare'
);
CREATE TABLE devices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  model VARCHAR(80) NULL,
  area_id INT UNSIGNED NULL,
  status ENUM('online', 'offline') NOT NULL DEFAULT 'offline',
  FOREIGN KEY (area_id) REFERENCES areas (id)
);

CREATE TABLE transporters (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  gender ENUM('male', 'female', 'other') NOT NULL,
  home_area_id INT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NULL,
  tag_id INT UNSIGNED NULL UNIQUE,
  mobile VARCHAR(30) NULL,
  handles_patient BOOLEAN NOT NULL DEFAULT TRUE,
  handles_generic BOOLEAN NOT NULL DEFAULT TRUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (home_area_id) REFERENCES areas (id),
  FOREIGN KEY (department_id) REFERENCES departments (id),
  FOREIGN KEY (tag_id) REFERENCES tags (id)
);
CREATE TABLE shift_types (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL
);
CREATE TABLE roster (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transporter_id INT UNSIGNED NOT NULL,
  shift_type_id INT UNSIGNED NOT NULL,
  work_date DATE NOT NULL,
  UNIQUE KEY uq_roster (transporter_id, work_date),
  KEY idx_roster_date (work_date),
  FOREIGN KEY (transporter_id) REFERENCES transporters (id) ON DELETE CASCADE,
  FOREIGN KEY (shift_type_id) REFERENCES shift_types (id)
);
CREATE TABLE duty_sessions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transporter_id INT UNSIGNED NOT NULL,
  roster_id INT UNSIGNED NULL,
  login_at DATETIME NOT NULL,
  logout_at DATETIME NULL,
  KEY idx_duty (login_at, logout_at),
  KEY idx_duty_transporter (transporter_id, logout_at),
  FOREIGN KEY (transporter_id) REFERENCES transporters (id),
  FOREIGN KEY (roster_id) REFERENCES roster (id) ON DELETE SET NULL
);
CREATE TABLE breaks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transporter_id INT UNSIGNED NOT NULL,
  status ENUM('requested', 'active', 'ended', 'cancelled') NOT NULL DEFAULT 'requested',
  requested_at DATETIME NOT NULL,
  started_at DATETIME NULL,
  ended_at DATETIME NULL,
  KEY idx_break (transporter_id, status),
  KEY idx_break_time (requested_at),
  FOREIGN KEY (transporter_id) REFERENCES transporters (id)
);

CREATE TABLE equipment_types (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  for_patients BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE equipment (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  type_id INT UNSIGNED NOT NULL,
  area_id INT UNSIGNED NULL,
  `condition` ENUM('in_service', 'maintenance', 'out_of_service') NOT NULL DEFAULT 'in_service',
  FOREIGN KEY (type_id) REFERENCES equipment_types (id),
  FOREIGN KEY (area_id) REFERENCES areas (id)
);
CREATE TABLE generic_tasks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  priority ENUM('normal', 'high') NOT NULL DEFAULT 'normal',
  weightage TINYINT UNSIGNED NOT NULL DEFAULT 1,
  equipment_type_id INT UNSIGNED NULL,
  auto_assign BOOLEAN NOT NULL DEFAULT TRUE,
  same_origin_destination BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (equipment_type_id) REFERENCES equipment_types (id)
);
CREATE TABLE reasons (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('cancel', 'postpone', 'emergency') NOT NULL,
  name VARCHAR(120) NOT NULL,
  for_desk BOOLEAN NOT NULL DEFAULT TRUE,
  for_transporter BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_reason (kind, name)
);

CREATE TABLE trips (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category ENUM('patient', 'generic') NOT NULL,
  status ENUM('booked', 'assigned', 'accepted', 'equipment_collected', 'at_pickup', 'in_transit', 'at_destination', 'completed', 'cancelled', 'postponed') NOT NULL DEFAULT 'booked',
  patient_type ENUM('IP', 'OP') NULL,
  patient_name VARCHAR(120) NULL,
  uhid VARCHAR(40) NULL,
  generic_task_id INT UNSIGNED NULL,
  origin_area_id INT UNSIGNED NOT NULL,
  destination_area_id INT UNSIGNED NOT NULL,
  equipment_type_id INT UNSIGNED NULL,
  transporters_needed TINYINT UNSIGNED NOT NULL DEFAULT 1,
  emergency_reason_id INT UNSIGNED NULL,
  appointment_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  booked_by INT UNSIGNED NULL,
  booked_at DATETIME NOT NULL,
  queued_at DATETIME NOT NULL COMMENT 'when the trip became due for assignment',
  assigned_at DATETIME NULL,
  accepted_at DATETIME NULL,
  equipment_at DATETIME NULL,
  pickup_at DATETIME NULL,
  started_at DATETIME NULL,
  arrived_at DATETIME NULL,
  completed_at DATETIME NULL,
  closed_at DATETIME NULL COMMENT 'when cancelled or postponed',
  reason_id INT UNSIGNED NULL COMMENT 'cancel or postpone reason',
  closed_by ENUM('desk', 'transporter') NULL,
  rating_origin TINYINT UNSIGNED NULL,
  rating_destination TINYINT UNSIGNED NULL,
  KEY idx_trip_list (category, booked_at),
  KEY idx_trip_booked (booked_at),
  KEY idx_trip_status (status),
  FOREIGN KEY (generic_task_id) REFERENCES generic_tasks (id),
  FOREIGN KEY (origin_area_id) REFERENCES areas (id),
  FOREIGN KEY (destination_area_id) REFERENCES areas (id),
  FOREIGN KEY (equipment_type_id) REFERENCES equipment_types (id),
  FOREIGN KEY (emergency_reason_id) REFERENCES reasons (id),
  FOREIGN KEY (reason_id) REFERENCES reasons (id),
  FOREIGN KEY (booked_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE TABLE trip_transporters (
  trip_id INT UNSIGNED NOT NULL,
  transporter_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (trip_id, transporter_id),
  KEY idx_tt_transporter (transporter_id),
  FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
  FOREIGN KEY (transporter_id) REFERENCES transporters (id)
);
CREATE TABLE notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id INT UNSIGNED NOT NULL,
  stage VARCHAR(30) NOT NULL,
  level TINYINT UNSIGNED NOT NULL COMMENT '0 = past ETA, 1-3 = escalation',
  message VARCHAR(200) NOT NULL,
  created_at DATETIME NOT NULL,
  acknowledged_by INT UNSIGNED NULL,
  acknowledged_at DATETIME NULL,
  remarks VARCHAR(300) NULL,
  UNIQUE KEY uq_notification (trip_id, stage, level),
  KEY idx_notification_time (created_at),
  FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
  FOREIGN KEY (acknowledged_by) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE settings (
  name VARCHAR(50) PRIMARY KEY,
  value JSON NOT NULL,
  updated_by VARCHAR(100) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
CREATE TABLE sla_rules (
  category ENUM('patient', 'generic') NOT NULL,
  stage VARCHAR(30) NOT NULL,
  eta INT UNSIGNED NOT NULL,
  esc1 INT UNSIGNED NOT NULL,
  esc2 INT UNSIGNED NOT NULL,
  esc3 INT UNSIGNED NOT NULL,
  PRIMARY KEY (category, stage)
);
CREATE TABLE escalation_matrix (
  category ENUM('patient', 'generic') NOT NULL,
  level TINYINT UNSIGNED NOT NULL,
  role_id INT UNSIGNED NULL,
  PRIMARY KEY (category, level),
  FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE SET NULL
);
CREATE TABLE transport_routes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  origin_area_id INT UNSIGNED NOT NULL,
  destination_area_id INT UNSIGNED NOT NULL,
  minutes INT UNSIGNED NOT NULL,
  distance_m INT UNSIGNED NULL,
  instructions VARCHAR(500) NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_route (origin_area_id, destination_area_id),
  FOREIGN KEY (origin_area_id) REFERENCES areas (id),
  FOREIGN KEY (destination_area_id) REFERENCES areas (id)
);
CREATE TABLE schedules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  generic_task_id INT UNSIGNED NOT NULL,
  origin_area_id INT UNSIGNED NOT NULL,
  destination_area_id INT UNSIGNED NOT NULL,
  run_time TIME NOT NULL,
  days VARCHAR(13) NOT NULL DEFAULT '0,1,2,3,4,5,6' COMMENT '0 = Sunday',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_date DATE NULL,
  FOREIGN KEY (generic_task_id) REFERENCES generic_tasks (id),
  FOREIGN KEY (origin_area_id) REFERENCES areas (id),
  FOREIGN KEY (destination_area_id) REFERENCES areas (id)
);
CREATE TABLE consents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  subject_type ENUM('user', 'transporter') NOT NULL,
  subject_name VARCHAR(100) NOT NULL,
  policy_version INT UNSIGNED NOT NULL,
  consented_at DATETIME NOT NULL
);
