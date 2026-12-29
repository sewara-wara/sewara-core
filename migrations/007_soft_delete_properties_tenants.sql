-- Soft delete: rows are hidden instead of removed, so tenant history is kept.
-- Deleting a property no longer cascades to its tenants.

-- Each KEY is its own ALTER: TiDB rejects a KEY on a column added in the same statement.
ALTER TABLE properties
  ADD COLUMN deleted_at DATETIME NULL AFTER status;

ALTER TABLE properties
  ADD KEY idx_properties_deleted (user_id, deleted_at);

ALTER TABLE tenants
  ADD COLUMN deleted_at DATETIME NULL AFTER ended_at;

ALTER TABLE tenants
  ADD KEY idx_tenants_deleted (user_id, deleted_at);
