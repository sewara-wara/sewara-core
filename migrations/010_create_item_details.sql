-- Item-specific details (category "item"). One row per listing.

CREATE TABLE IF NOT EXISTS item_details (
  listing_id      INT NOT NULL,
  brand           VARCHAR(100) NULL,
  model           VARCHAR(100) NULL,
  item_condition  ENUM('new', 'good', 'fair') NOT NULL,           -- not "condition": that is an SQL keyword
  deposit_type    ENUM('none', 'money', 'id_card') NOT NULL DEFAULT 'none',  -- informational only, not handled by the app
  deposit_amount  BIGINT UNSIGNED NULL,                           -- per unit, only when deposit_type = money
  delivery        ENUM('pickup', 'delivery', 'both') NOT NULL,
  notes           TEXT NULL,
  PRIMARY KEY (listing_id),
  CONSTRAINT fk_item_details_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
