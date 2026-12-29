-- Province + region codes from api-wilayah-indonesia (BPS codes), so listings
-- can be filtered by province / city / district without matching on names.
-- Nullable because rows created before this migration have no codes;
-- the API requires them for every new or updated listing.

-- Split into separate ALTERs: TiDB rejects "AFTER x" / KEY on a column added in the same statement.
ALTER TABLE properties
  ADD COLUMN province     VARCHAR(100) NULL AFTER address;

ALTER TABLE properties
  ADD COLUMN province_id  VARCHAR(2)   NULL AFTER province,     -- e.g. "32"
  ADD COLUMN city_id      VARCHAR(4)   NULL AFTER city,         -- e.g. "3273"
  ADD COLUMN district_id  VARCHAR(7)   NULL AFTER district;

ALTER TABLE properties
  ADD KEY idx_properties_region (province_id, city_id, district_id);
