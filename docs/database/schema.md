# Skema database

Database: **TiDB** (kompatibel MySQL), nama database `sewara`. Semua waktu disimpan dalam UTC (`DATETIME`). Mata uang disimpan sebagai bilangan bulat rupiah (tanpa desimal).

Skema ini adalah kondisi saat ini. Perubahan dilakukan langsung di database (belum ada tabel pencatat migrasi), jadi dokumen ini harus ikut diperbarui setiap kali tabel atau kolom berubah.

---

## Daftar tabel

| Tabel | Isi | Jumlah baris (dev) |
| --- | --- | --- |
| `users` | Akun user: pencari dan owner | 0 |
| `user_otps` | Kode OTP verifikasi email | 0 |
| `listings` | Semua yang disewakan: barang dan properti (induk) | 0 |
| `item_details` | Detail khusus barang, satu baris per listing `item` | 0 |
| `property_details` | Detail khusus properti, satu baris per listing `property` | 0 |
| `bookings` | Permintaan sewa | 0 |
| `saved_listings` | Listing yang disimpan user (favorit) | 0 |

---

## Relasi

```
users ──< listings ──1:1── item_details
  │          │    └──1:1── property_details
  │          │
  │          ├──< bookings >── users (penyewa)
  │          │
  ├──< user_otps
  │
  └──< saved_listings >── listings
```

| Dari | Kolom | Ke | Kolom | Aturan hapus |
| --- | --- | --- | --- | --- |
| `user_otps` | `user_id` | `users` | `id` | default |
| `listings` | `user_id` | `users` | `id` | default (owner) |
| `item_details` | `listing_id` | `listings` | `id` | `ON DELETE CASCADE` |
| `property_details` | `listing_id` | `listings` | `id` | `ON DELETE CASCADE` |
| `bookings` | `listing_id` | `listings` | `id` | default |
| `bookings` | `user_id` | `users` | `id` | default (penyewa) |
| `saved_listings` | `user_id` | `users` | `id` | `ON DELETE CASCADE` |
| `saved_listings` | `listing_id` | `listings` | `id` | `ON DELETE CASCADE` |

Hapus listing dilakukan sebagai **soft delete** (kolom `deleted_at`), jadi baris tidak benar-benar hilang. Hapus akun user juga soft delete (`users.status` = 0).

---

## `users`

| Kolom | Tipe | Null | Default | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | INT | Tidak | auto increment | PK |
| `name` | VARCHAR(100) | Tidak | | |
| `email` | VARCHAR(100) | Tidak | | Unik |
| `phone` | VARCHAR(20) | Ya | | Nomor WhatsApp, format 62xxx |
| `image_profile` | TEXT | Ya | | URL foto profil Cloudinary |
| `password` | VARCHAR(255) | Tidak | | Hash bcrypt |
| `role` | ENUM('seeker','owner') | Tidak | `seeker` | Peran akun. Seeker bisa naik jadi owner satu arah lewat `POST /user/upgrade-owner`. Dipakai untuk izin pasang barang |
| `owner_upgraded_at` | DATETIME | Ya | | Kapan seeker naik jadi owner. Null jika daftar langsung sebagai owner atau masih seeker |
| `token` | VARCHAR(255) | Ya | | |
| `fcm` | TEXT | Ya | | Token push notification |
| `is_verified` | TINYINT(1) | Tidak | 0 | Sudah verifikasi email |
| `status` | INT | Tidak | 1 | 1 = aktif, 0 = dihapus (soft delete) |
| `created_at` | DATETIME | Tidak | now | |
| `updated_at` | DATETIME | Tidak | now | |
| `bank_name` | VARCHAR(50) | Ya | | Rekening untuk pembayaran, wajib sebelum posting |
| `bank_account_no` | VARCHAR(30) | Ya | | |
| `bank_account_name` | VARCHAR(100) | Ya | | |

Catatan: data rekening hanya ditampilkan ke penyewa setelah booking `confirmed` atau `completed`.

---

## `user_otps`

| Kolom | Tipe | Null | Default | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | INT | Tidak | auto increment | PK |
| `user_id` | INT | Tidak | | FK ke `users.id` |
| `otp` | CHAR(6) | Tidak | | Kode 6 digit |
| `otp_expired_at` | DATETIME | Tidak | | Berlaku 15 menit |
| `is_used` | TINYINT(1) | Tidak | 0 | 1 setelah dipakai |
| `created_at` | DATETIME | Tidak | now | Yang terbaru dipakai untuk verifikasi |

---

## `listings`

Induk untuk semua yang disewakan. Kolom umum ada di sini, kolom khusus ada di tabel detail.

| Kolom | Tipe | Null | Default | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | INT | Tidak | auto increment | PK |
| `user_id` | INT | Tidak | | FK ke `users.id`, owner |
| `category` | VARCHAR(20) | Tidak | | `item` atau `property` |
| `title` | VARCHAR(150) | Tidak | | |
| `description` | TEXT | Ya | | |
| `photos` | JSON | Tidak | | Array URL Cloudinary, foto pertama = cover |
| `price_hour` | BIGINT UNSIGNED | Ya | | `NULL` = tidak ditawarkan |
| `price_day` | BIGINT UNSIGNED | Ya | | |
| `price_week` | BIGINT UNSIGNED | Ya | | |
| `price_month` | BIGINT UNSIGNED | Ya | | |
| `price_year` | BIGINT UNSIGNED | Ya | | Wajib untuk `property` |
| `stock` | SMALLINT UNSIGNED | Tidak | 1 | Jumlah unit. Properti selalu 1 |
| `province_id` | VARCHAR(2) | Ya | | Kode BPS |
| `province` | VARCHAR(100) | Ya | | |
| `city_id` | VARCHAR(4) | Ya | | Kode BPS kab/kota |
| `city` | VARCHAR(100) | Ya | | |
| `district_id` | VARCHAR(7) | Ya | | Kode BPS kecamatan |
| `district` | VARCHAR(100) | Ya | | |
| `address` | TEXT | Ya | | |
| `latitude` | DECIMAL(10,7) | Ya | | Titik peta owner. Wajib untuk `item` (lewat API). Data lama boleh `NULL` |
| `longitude` | DECIMAL(10,7) | Ya | | Pasangan dari `latitude` |
| `status` | ENUM('active','inactive') | Tidak | active | `inactive` hilang dari pencarian publik |
| `terms_version` | VARCHAR(20) | Ya | | Versi ketentuan yang disetujui, `listing-v1` |
| `terms_accepted_at` | DATETIME | Ya | | |
| `created_at` | DATETIME | Tidak | now | |
| `updated_at` | DATETIME | Tidak | now | |
| `deleted_at` | DATETIME | Ya | | Soft delete. Terisi = dihapus |

---

## `item_details`

Satu baris untuk setiap listing `category` = `item`. PK sekaligus FK ke `listings.id`.

| Kolom | Tipe | Null | Default | Keterangan |
| --- | --- | --- | --- | --- |
| `listing_id` | INT | Tidak | | PK, FK ke `listings.id` (cascade) |
| `deposit_type` | ENUM('none','money','id_card') | Tidak | none | Informasi untuk penyewa |
| `deposit_amount` | BIGINT UNSIGNED | Ya | | Wajib jika `deposit_type` = `money` |
| `delivery` | ENUM('pickup','delivery') | Tidak | | Ambil sendiri atau diantar |
| `delivery_fee` | BIGINT UNSIGNED | Ya | | Ongkos antar. Wajib jika `delivery` = `delivery`, 0 berarti gratis. Null jika `pickup` |
| `notes` | TEXT | Ya | | |

---

## `property_details`

Satu baris untuk setiap listing `category` = `property`. PK sekaligus FK ke `listings.id`.

| Kolom | Tipe | Null | Default | Keterangan |
| --- | --- | --- | --- | --- |
| `listing_id` | INT | Tidak | | PK, FK ke `listings.id` (cascade) |
| `type` | ENUM('house','shophouse') | Tidak | | Rumah atau ruko |
| `building_area` | SMALLINT UNSIGNED | Tidak | | Luas bangunan, m² |
| `floors` | TINYINT UNSIGNED | Tidak | 1 | Jumlah lantai |
| `bedrooms` | TINYINT UNSIGNED | Tidak | 0 | |
| `bathrooms` | TINYINT UNSIGNED | Tidak | 0 | |
| `vehicle_access` | ENUM('motorcycle','car') | Tidak | | Akses kendaraan |
| `latitude` | DECIMAL(10,7) | Tidak | | |
| `longitude` | DECIMAL(10,7) | Tidak | | |
| `min_rent_months` | TINYINT UNSIGNED | Tidak | 6 | Masa sewa minimal, 6 / 12 / 24 bulan |
| `electricity_va` | MEDIUMINT UNSIGNED | Ya | | Daya listrik, VA |
| `water_source` | ENUM('pdam','well') | Ya | | |
| `furnishing` | ENUM('unfurnished','semi','furnished') | Ya | | |

---

## `bookings`

| Kolom | Tipe | Null | Default | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | INT | Tidak | auto increment | PK |
| `code` | VARCHAR(12) | Tidak | | Kode booking `SWR-XXXXXXXX`, unik |
| `listing_id` | INT | Tidak | | FK ke `listings.id` |
| `user_id` | INT | Tidak | | FK ke `users.id`, penyewa |
| `quantity` | SMALLINT UNSIGNED | Tidak | 1 | Jumlah unit |
| `start_at` | DATETIME | Tidak | | UTC |
| `end_at` | DATETIME | Tidak | | UTC |
| `estimate_unit` | ENUM('hour','day','week','month','year') | Tidak | | Satuan harga yang dipakai |
| `estimate_count` | SMALLINT UNSIGNED | Tidak | | Jumlah satuan (dibulatkan ke atas) |
| `estimate_price` | BIGINT UNSIGNED | Tidak | | Harga per satuan saat booking dibuat |
| `estimated_total` | BIGINT UNSIGNED | Tidak | | Perkiraan total |
| `deposit_type` | ENUM('none','money','id_card') | Tidak | none | Salinan saat booking dibuat |
| `status` | ENUM('pending','confirmed','cancelled','completed') | Tidak | pending | Lihat [alur status](../design/flow-seeker.md#status-booking-dari-sisi-penyewa) |
| `terms_version` | VARCHAR(20) | Ya | | `booking-v1` |
| `terms_accepted_at` | DATETIME | Ya | | |
| `created_at` | DATETIME | Tidak | now | |
| `updated_at` | DATETIME | Tidak | now | |

Harga disalin ke booking, jadi perubahan harga listing tidak mengubah booking yang sudah ada.

---

## `saved_listings`

| Kolom | Tipe | Null | Default | Keterangan |
| --- | --- | --- | --- | --- |
| `user_id` | INT | Tidak | | PK (gabungan), FK ke `users.id` (cascade) |
| `listing_id` | INT | Tidak | | PK (gabungan), FK ke `listings.id` (cascade) |
| `created_at` | DATETIME | Tidak | now | Dipakai untuk urutan terakhir disimpan |

---

## Aturan yang dijaga kode (bukan oleh database)

- Satu listing hanya punya satu detail: `item_details` untuk `item`, `property_details` untuk `property`. Ini dijaga di `listingService`.
- Stok booking dihitung dari booking `confirmed` dan `pending` yang belum lewat 24 jam. Pengecekan dilakukan dalam transaksi dengan `SELECT ... FOR UPDATE` pada listing.
- Booking `pending` kedaluwarsa setelah 24 jam. Saat ini dilakukan secara lazy (saat booking disentuh atau dibuat), belum ada job terjadwal.
