# Listing (Barang)

Barang yang disewakan: kamera, kompor, scaffolding, dan sejenisnya. Kategori saat ini: `item`. Desain lengkap ada di [design/listing-items.md](design/listing-items.md).

Semua endpoint butuh header `x-access-token`, kecuali [daftar](#get-listing), [detail](#get-listingid), dan [ketersediaan](#get-listingidavailability) yang bisa dibuka tamu.

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

Pembayaran dilakukan langsung ke owner, di luar aplikasi. App hanya mencatat permintaan dan memberi perkiraan harga.

## Objek `listing`

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `id` | number | ID barang |
| `user_id` | number | ID pemilik |
| `category` | string | Kategori. Saat ini `item` |
| `title` | string | Judul, 5 sampai 150 karakter. Boleh menyebut paket |
| `description` | string \| null | Deskripsi, maksimal 2000 karakter |
| `photos` | string[] | URL Cloudinary berurutan, foto pertama = cover. 1 sampai 8 foto |
| `prices` | object | Harga per unit: `hour`, `day`, `week`, `month`. Isi minimal satu. `null` = tidak ditawarkan |
| `stock` | number | Jumlah unit yang bisa disewa. Default `1`, maksimal `1000` |
| `location` | object | `province`, `province_id`, `city`, `city_id`, `district`, `district_id`, `address` |
| `status` | string | `active` atau `inactive` |
| `details` | object \| null | Data khusus kategori. Untuk `item`, lihat di bawah |
| `owner` | object | `id` dan `name`. Hanya di daftar dan detail |
| `created_at`, `updated_at` | string | Waktu dibuat dan diubah |

Nomor WhatsApp dan rekening owner **tidak** pernah muncul di objek ini.

### Details kategori `item`

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `brand` | string \| null | Merek, maksimal 100 karakter |
| `model` | string \| null | Model, maksimal 100 karakter |
| `item_condition` | string | `new` (baru), `good` (baik), atau `fair` (layak pakai) |
| `deposit_type` | string | `none`, `money`, atau `id_card`. Hanya informasi untuk penyewa |
| `deposit_amount` | number \| null | Nominal deposit per unit. Wajib jika `deposit_type` = `money` |
| `delivery` | string | `pickup` (ambil sendiri), `delivery` (diantar), atau `both` |
| `notes` | string \| null | Catatan, maksimal 1000 karakter |

---

## GET /listing

**Auth:** tidak perlu. **Limit:** 60 request per menit per IP.

Daftar barang yang aktif, terbaru dulu.

### Query

| Param | Keterangan |
| --- | --- |
| `category` | Filter kategori, contoh `item` |
| `city_id` | Kode kab/kota 4 digit |
| `district_id` | Kode kecamatan 7 digit |
| `q` | Cari di judul, kecamatan, kab/kota, atau provinsi. Maksimal 100 karakter |
| `page` | Halaman, mulai dari 1. Default `1` |
| `limit` | Jumlah per halaman. Default `20`, maksimal `50` |

### Response

**200**

```json
{
  "code": 200,
  "message": "Mengambil barang berhasil.",
  "data": [ { "id": 12, "category": "item", "title": "Kamera Canon EOS R6", "prices": { "hour": null, "day": 150000, "week": 700000, "month": null }, "...": "..." } ],
  "meta": { "page": 1, "limit": 20, "has_more": false }
}
```

**400:** `Kategori tidak valid`, `Kode kota tidak valid`, `Kode kecamatan tidak valid`, `Kata kunci maksimal 100 karakter`.

---

## GET /listing/mine

**Auth:** wajib.

Semua barang milik user yang login, termasuk yang `inactive`.

### Response

**200:** `data` berisi array objek `listing`.

---

## POST /listing

**Auth:** wajib. Hanya akun dengan `role` = `owner`.

Pasang barang baru. Syarat sebelum bisa memposting:
- Nomor WhatsApp terisi di profil.
- Rekening (`bank_name`, `bank_account_no`, `bank_account_name`) terisi.
- Persetujuan ketentuan pemasangan (`terms_accepted` = `true` dan `terms_version` = `listing-v1`).

### Request

```json
{
  "category": "item",
  "title": "Kamera Canon EOS R6",
  "description": "Lengkap dengan 2 baterai dan tas.",
  "photos": ["https://res.cloudinary.com/<cloud>/image/upload/listings/user_12/0a1b2c3d4e5f6a7b.jpg"],
  "price_day": 150000,
  "price_week": 700000,
  "stock": 2,
  "province_id": "32", "province": "Jawa Barat",
  "city_id": "3273", "city": "Kota Bandung",
  "district_id": "3273010", "district": "Coblong",
  "address": "Jl. Contoh No. 1",
  "terms_accepted": true,
  "terms_version": "listing-v1",
  "details": {
    "brand": "Canon",
    "model": "EOS R6",
    "item_condition": "good",
    "deposit_type": "money",
    "deposit_amount": 500000,
    "delivery": "pickup",
    "notes": "Tidak termasuk lensa"
  }
}
```

| Field | Wajib | Keterangan |
| --- | --- | --- |
| `category` | Ya | Saat ini `item` |
| `title` | Ya | 5 sampai 150 karakter |
| `photos` | Ya | 1 sampai 8 URL. Hanya URL dari upload `listing` (lihat [upload](upload.md)) |
| `price_hour`, `price_day`, `price_week`, `price_month` | Minimal satu | Bilangan bulat positif, maksimal 1 miliar |
| `stock` | Tidak | Default `1` |
| `province_id`, `city_id`, `district_id` | Ya | Kode BPS, saling berawalan |
| `province`, `city`, `district`, `address` | Ya | Nama dan alamat |
| `terms_accepted`, `terms_version` | Ya | Lihat di atas |
| `details` | Ya | Sesuai kategori |

### Response

**200**

```json
{
  "code": 200,
  "message": "Barang berhasil diterbitkan.",
  "data": { "id": 12, "status": "active", "...": "..." }
}
```

**400:** field tidak valid, atau `Lengkapi nomor WhatsApp di profil sebelum memposting`, `Lengkapi data rekening di profil sebelum memposting`, `Anda harus menyetujui ketentuan pemasangan barang`, `Isi minimal satu harga: per jam, harian, mingguan, atau bulanan`.

**403:** `Ubah akun ke mode pemilik untuk memposting barang`.

---

## GET /listing/:id

**Auth:** opsional. Barang `inactive` hanya terlihat oleh pemiliknya.

### Response

**200:** `data` berisi objek `listing`.

**404:** `Barang tidak ditemukan`.

---

## POST /listing/:id/update

**Auth:** wajib, hanya pemilik.

Kirim seluruh field seperti saat posting. `category` tidak bisa diubah.

### Response

**200:** `Barang berhasil diperbarui.` dengan `data` berisi objek `listing` terbaru.

**400:** `Kategori barang tidak bisa diubah`, atau error validasi.

**403:** `Anda tidak memiliki akses ke barang ini`.

---

## POST /listing/:id/status

**Auth:** wajib, hanya pemilik.

### Request

```json
{ "status": "inactive" }
```

Nilai: `active` atau `inactive`. Barang `inactive` hilang dari daftar publik.

### Response

**200:** `Status barang berhasil diubah.`

---

## DELETE /listing/:id

**Auth:** wajib, hanya pemilik.

Soft delete. Booking `pending` untuk barang ini otomatis dibatalkan. Booking `confirmed` tetap ada, karena penyewa sudah menyetujuinya.

### Response

**200:** `Barang berhasil dihapus.`

---

## GET /listing/:id/availability

**Auth:** tidak perlu.

Cek apakah jumlah unit tertentu tersedia di rentang waktu, dan berapa perkiraan harganya.

### Query

| Param | Wajib | Keterangan |
| --- | --- | --- |
| `start_at` | Ya | Mulai sewa, format ISO 8601, contoh `2026-01-12T01:00:00Z` |
| `end_at` | Ya | Selesai sewa. Harus lebih dari 1 jam setelah `start_at`, maksimal 365 hari |
| `quantity` | Tidak | Jumlah unit. Default `1` |

### Response

**200**

```json
{
  "code": 200,
  "message": "Ketersediaan berhasil dicek.",
  "data": {
    "available": true,
    "stock": 2,
    "booked": 0,
    "quantity": 1,
    "estimate": {
      "unit": "day",
      "count": 3,
      "price": 150000,
      "total": 450000,
      "note": "Perkiraan. Harga final disepakati langsung dengan owner."
    }
  }
}
```

`estimate` bernilai `null` jika barang tidak punya harga. Perkiraan dihitung dengan membulatkan ke atas tiap satuan, lalu memilih yang paling murah. Satuan: jam = 1 jam, hari = 24 jam, minggu = 7 hari, bulan = 30 hari.

**400:** `Durasi sewa minimal 1 jam`, `Durasi sewa maksimal 365 hari`, `Tanggal mulai sudah lewat`, `Jumlah harus antara 1 dan N`.

**404:** `Barang tidak ditemukan` (juga jika `inactive`).
