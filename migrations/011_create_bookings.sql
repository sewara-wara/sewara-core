-- Rental requests. Payment is made directly to the owner, outside the app.
-- Estimate fields are a rough guide for the renter; the final price is agreed via WhatsApp.
-- Ranges are half-open: [start_at, end_at). Stored in UTC.

CREATE TABLE IF NOT EXISTS bookings (
  id                  INT NOT NULL AUTO_INCREMENT,
  code                VARCHAR(12) NOT NULL,                       -- shown to users and sent in WhatsApp
  listing_id          INT NOT NULL,
  user_id             INT NOT NULL,                               -- renter
  quantity            SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  start_at            DATETIME NOT NULL,
  end_at              DATETIME NOT NULL,
  estimate_unit       ENUM('hour', 'day', 'week', 'month') NOT NULL,
  estimate_count      SMALLINT UNSIGNED NOT NULL,
  estimate_price      BIGINT UNSIGNED NOT NULL,                   -- price per unit at booking time
  estimated_total     BIGINT UNSIGNED NOT NULL,                   -- estimate_price x estimate_count x quantity
  deposit_type        ENUM('none', 'money', 'id_card') NOT NULL DEFAULT 'none',  -- snapshot from listing
  status              ENUM('pending', 'confirmed', 'cancelled', 'completed') NOT NULL DEFAULT 'pending',
  terms_version       VARCHAR(20) NULL,                           -- renter terms accepted
  terms_accepted_at   DATETIME NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_code (code),
  KEY idx_bookings_availability (listing_id, status, start_at, end_at),
  KEY idx_bookings_user (user_id, created_at),
  CONSTRAINT fk_bookings_listing FOREIGN KEY (listing_id) REFERENCES listings (id),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT chk_bookings_range CHECK (end_at > start_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
