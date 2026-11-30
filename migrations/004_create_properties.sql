-- Rental listings posted by owners: houses (rumah) and shophouses (ruko).
-- Minimum rent period is 6 months, so price is stored per year.

CREATE TABLE IF NOT EXISTS properties (
  id               INT NOT NULL AUTO_INCREMENT,
  user_id          INT NOT NULL,                                     -- owner
  type             ENUM('house', 'shophouse') NOT NULL,              -- rumah / ruko
  title            VARCHAR(150) NOT NULL,
  building_area    SMALLINT UNSIGNED NOT NULL,                       -- m2
  floors           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  bedrooms         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  bathrooms        TINYINT UNSIGNED NOT NULL DEFAULT 0,
  vehicle_access   ENUM('motorcycle', 'car') NOT NULL,               -- largest vehicle that can reach it
  address          TEXT NOT NULL,
  city             VARCHAR(100) NOT NULL,
  district         VARCHAR(100) NOT NULL,                            -- kecamatan
  latitude         DECIMAL(10, 7) NOT NULL,
  longitude        DECIMAL(10, 7) NOT NULL,
  photos           JSON NOT NULL,                                    -- ordered Cloudinary URLs, first = cover
  price_per_year   BIGINT UNSIGNED NOT NULL,                         -- Rupiah
  min_rent_months  TINYINT UNSIGNED NOT NULL DEFAULT 6,              -- 6, 12 or 24
  electricity_va   MEDIUMINT UNSIGNED NULL,                          -- VA, optional
  water_source     ENUM('pdam', 'well') NULL,                        -- optional
  furnishing       ENUM('unfurnished', 'semi', 'furnished') NULL,    -- optional
  description      TEXT NULL,                                        -- optional
  status           ENUM('available', 'rented') NOT NULL DEFAULT 'available',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_properties_user (user_id),
  KEY idx_properties_city_district (city, district),
  CONSTRAINT fk_properties_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
