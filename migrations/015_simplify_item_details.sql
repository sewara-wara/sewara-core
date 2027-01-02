-- Menyederhanakan form barang:
-- - brand, model, item_condition dihapus (masuk ke deskripsi barang)
-- - delivery hanya 'pickup' (ambil sendiri) atau 'delivery' (diantar)
-- - delivery_fee: ongkir untuk barang yang diantar; 0 berarti gratis

ALTER TABLE item_details DROP COLUMN brand;
ALTER TABLE item_details DROP COLUMN model;
ALTER TABLE item_details DROP COLUMN item_condition;

-- Data lama 'both' dipetakan ke 'pickup' sebelum enum dipersempit
UPDATE item_details SET delivery = 'pickup' WHERE delivery = 'both';

ALTER TABLE item_details ADD COLUMN delivery_fee BIGINT UNSIGNED NULL AFTER delivery;

ALTER TABLE item_details MODIFY COLUMN delivery ENUM('pickup', 'delivery') NOT NULL;
