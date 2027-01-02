-- Tanggal seeker naik menjadi pemilik barang. NULL untuk pemilik yang daftar langsung sebagai pemilik,
-- dan untuk semua seeker. Upgrade hanya satu arah (seeker -> owner).
ALTER TABLE users ADD COLUMN owner_upgraded_at DATETIME NULL AFTER role;
