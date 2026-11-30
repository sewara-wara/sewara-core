-- Soft delete: rows are hidden instead of removed, so tenant history is kept.
-- Deleting a property no longer cascades to its tenants.

ALTER TABLE properties
  ADD COLUMN deleted_at DATETIME NULL AFTER status,
  ADD KEY idx_properties_deleted (user_id, deleted_at);

ALTER TABLE tenants
  ADD COLUMN deleted_at DATETIME NULL AFTER ended_at,
  ADD KEY idx_tenants_deleted (user_id, deleted_at);
