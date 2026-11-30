-- Tenants (penyewa) recorded by owners for their properties.
-- While a tenant is active the property is marked as rented.

CREATE TABLE IF NOT EXISTS tenants (
  id               INT NOT NULL AUTO_INCREMENT,
  user_id          INT NOT NULL,                                -- owner who recorded it
  property_id      INT NOT NULL,
  name             VARCHAR(100) NOT NULL,
  phone            VARCHAR(20) NOT NULL,                        -- WhatsApp, normalized 62xxx
  start_date       DATE NOT NULL,
  duration_months  TINYINT UNSIGNED NOT NULL,                   -- 6, 12, 24, 36, 48 or 60
  end_date         DATE NOT NULL,                               -- start_date + duration_months
  status           ENUM('active', 'ended') NOT NULL DEFAULT 'active',
  ended_at         DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tenants_owner (user_id, status, end_date),
  KEY idx_tenants_property (property_id, status),
  CONSTRAINT fk_tenants_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_tenants_property FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
