-- Listings for all rental categories (items now, properties later).
-- Category-specific fields live in detail tables (e.g. item_details).
-- Price per unit is optional per unit; at least one must be set (checked in the API).

CREATE TABLE IF NOT EXISTS listings (
  id                  INT NOT NULL AUTO_INCREMENT,
  user_id             INT NOT NULL,                                   -- owner
  category            VARCHAR(20) NOT NULL,                           -- e.g. "item"; valid values are set in code
  title               VARCHAR(150) NOT NULL,
  description         TEXT NULL,
  photos              JSON NOT NULL,                                  -- ordered Cloudinary URLs, first = cover, 1 to 8
  price_hour          BIGINT UNSIGNED NULL,                           -- Rupiah per unit per hour
  price_day           BIGINT UNSIGNED NULL,                           -- Rupiah per unit per day
  price_week          BIGINT UNSIGNED NULL,                           -- Rupiah per unit per week
  price_month         BIGINT UNSIGNED NULL,                           -- Rupiah per unit per month
  stock               SMALLINT UNSIGNED NOT NULL DEFAULT 1,           -- units available to rent
  province_id         VARCHAR(2) NULL,
  province            VARCHAR(100) NULL,
  city_id             VARCHAR(4) NULL,
  city                VARCHAR(100) NULL,
  district_id         VARCHAR(7) NULL,
  district            VARCHAR(100) NULL,
  address             TEXT NULL,                                      -- where the item is picked up or handed over
  status              ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  terms_version       VARCHAR(20) NULL,                               -- version of the owner terms accepted
  terms_accepted_at   DATETIME NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at          DATETIME NULL,                                  -- soft delete
  PRIMARY KEY (id),
  KEY idx_listings_explore (category, status, deleted_at, city_id, created_at),
  KEY idx_listings_user (user_id, deleted_at),
  CONSTRAINT fk_listings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
