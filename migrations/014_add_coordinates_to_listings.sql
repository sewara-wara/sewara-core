-- Map pin for every listing (owner marks the location on the map).
-- Nullable so listings created before this migration stay valid. Items require it in the API.
-- TiDB: a column cannot be placed AFTER a column added in the same statement, so use two ALTERs.
ALTER TABLE listings
  ADD COLUMN latitude DECIMAL(10, 7) NULL AFTER address;

ALTER TABLE listings
  ADD COLUMN longitude DECIMAL(10, 7) NULL AFTER latitude;
