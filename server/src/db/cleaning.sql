-- Room QR codes and the cleaning checklist. Safe to run repeatedly.
CREATE TABLE IF NOT EXISTS room_qr (
  area_id INT UNSIGNED NOT NULL PRIMARY KEY,
  token VARCHAR(40) NOT NULL UNIQUE,
  created_by VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (area_id) REFERENCES areas (id)
);
-- Where each room is, saved by an administrator standing in the room. A scan must come from near this point.
CREATE TABLE IF NOT EXISTS room_location (
  area_id INT UNSIGNED NOT NULL PRIMARY KEY,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  accuracy_m FLOAT NULL,
  set_by VARCHAR(100) NULL,
  set_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (area_id) REFERENCES areas (id)
);
-- The strongest Wi-Fi access points seen inside the room. They differ from floor to floor, which GPS cannot tell.
CREATE TABLE IF NOT EXISTS room_wifi (
  area_id INT UNSIGNED NOT NULL PRIMARY KEY,
  access_points JSON NOT NULL,
  set_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (area_id) REFERENCES areas (id)
);
CREATE TABLE IF NOT EXISTS cleaning_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  label VARCHAR(200) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS cleaning_checks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  area_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  scanned_at DATETIME NOT NULL,
  submitted_at DATETIME NOT NULL,
  notes VARCHAR(500) NULL,
  INDEX ix_check_time (submitted_at),
  FOREIGN KEY (area_id) REFERENCES areas (id),
  FOREIGN KEY (user_id) REFERENCES users (id)
);
CREATE TABLE IF NOT EXISTS cleaning_check_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  check_id INT UNSIGNED NOT NULL,
  label VARCHAR(200) NOT NULL,
  done BOOLEAN NOT NULL,
  remarks VARCHAR(300) NULL,
  FOREIGN KEY (check_id) REFERENCES cleaning_checks (id) ON DELETE CASCADE
);
