-- Unifies properties into listings. Property-specific fields move to property_details.
-- The old properties, saved_properties, and tenants tables are dropped (no production data yet).

-- Yearly price for properties (and any listing that rents by year)
ALTER TABLE listings
  ADD COLUMN price_year BIGINT UNSIGNED NULL AFTER price_month;

ALTER TABLE bookings
  MODIFY COLUMN estimate_unit ENUM('hour', 'day', 'week', 'month', 'year') NOT NULL;

CREATE TABLE IF NOT EXISTS property_details (
  listing_id       INT NOT NULL,
  type             ENUM('house', 'shophouse') NOT NULL,              -- rumah / ruko
  building_area    SMALLINT UNSIGNED NOT NULL,                       -- m2
  floors           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  bedrooms         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  bathrooms        TINYINT UNSIGNED NOT NULL DEFAULT 0,
  vehicle_access   ENUM('motorcycle', 'car') NOT NULL,
  latitude         DECIMAL(10, 7) NOT NULL,
  longitude        DECIMAL(10, 7) NOT NULL,
  min_rent_months  TINYINT UNSIGNED NOT NULL DEFAULT 6,              -- 6, 12, or 24
  electricity_va   MEDIUMINT UNSIGNED NULL,
  water_source     ENUM('pdam', 'well') NULL,
  furnishing       ENUM('unfurnished', 'semi', 'furnished') NULL,
  PRIMARY KEY (listing_id),
  CONSTRAINT fk_property_details_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS saved_listings (
  user_id     INT NOT NULL,
  listing_id  INT NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, listing_id),
  KEY idx_saved_listings_listing (listing_id),
  CONSTRAINT fk_saved_listings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_listings_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Old property flow, replaced by listings + bookings
DROP TABLE IF EXISTS saved_properties;
DROP TABLE IF EXISTS tenants;
DROP TABLE IF EXISTS properties;
