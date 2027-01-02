# Listing

Semua yang disewakan (barang dan properti) disimpan di satu tabel `listings`. Kategorinya `item` (barang: kamera, kompor, scaffolding) atau `property` (rumah / ruko). Data khusus tiap kategori ada di tabel detail.

- Untuk **memposting, mengubah, dan menghapus**, pakai endpoint kategori:
  - [Barang (`item`)](item.md): `POST /item`, `POST /item/:id/update`, `DELETE /item/:id`
  - [Properti (`property`)](property.md): `POST /property`, `POST /property/:id/update`, `DELETE /property/:id`
- Endpoint di halaman ini untuk **membaca**, mengubah status, dan cek ketersediaan. Berlaku untuk kedua kategori.

Semua endpoint butuh header `x-access-token`, kecuali [daftar](#get-listing), [detail](#get-listingid), dan [ketersediaan](#get-listingidavailability) yang bisa dibuka tamu.

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

Pembayaran dilakukan langsung ke owner, di luar aplikasi. App hanya mencatat permintaan dan memberi perkiraan harga.

## Objek `listing`

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `id` | number | ID listing |
| `user_id` | number | ID pemilik |
| `category` | string | `item` atau `property` |
| `title` | string | Judul, 5 sampai 150 karakter |
| `description` | string \| null | Deskripsi, maksimal 2000 karakter |
| `photos` | string[] | URL Cloudinary berurutan, foto pertama = cover. 1 sampai 8 foto |
| `prices` | object | Harga per unit: `hour`, `day`, `week`, `month`, `year`. `null` = tidak ditawarkan |
| `stock` | number | Jumlah unit. Barang: default `1`, maksimal `1000`. Properti: selalu `1` |
| `location` | object | `province`, `province_id`, `city`, `city_id`, `district`, `district_id`, `address`, `latitude`, `longitude` (titik peta, `null` untuk data lama) |
| `status` | string | `active` atau `inactive` |
| `details` | object \| null | Data khusus kategori, lihat [item](item.md#objek-details-item) dan [property](property.md#objek-details-property) |
| `owner` | object | `id` dan `name`. Hanya di daftar dan detail |
| `is_saved` | boolean | Hanya jika user login. Apakah sudah disimpan |
| `created_at`, `updated_at` | string | Waktu dibuat dan diubah |

Nomor WhatsApp dan rekening owner **tidak** pernah muncul di objek ini.

---

## GET /listing

**Auth:** tidak perlu. **Limit:** 60 request per menit per IP.

Daftar listing yang aktif, terbaru dulu.

### Query

| Param | Keterangan |
| --- | --- |
| `category` | `item` atau `property` |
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
  "data": [ { "id": 12, "category": "item", "title": "Kamera Canon EOS R6", "prices": { "hour": null, "day": 150000, "week": 700000, "month": null, "year": null }, "...": "..." } ],
  "meta": { "page": 1, "limit": 20, "has_more": false }
}
```

**400:** `Kategori tidak valid`, `Kode kota tidak valid`, `Kode kecamatan tidak valid`, `Kata kunci maksimal 100 karakter`.

---

## GET /listing/mine

**Auth:** wajib.

Semua listing milik user yang login, termasuk yang `inactive`.

### Response

**200:** `data` berisi array objek `listing`.

---

## GET /listing/:id

**Auth:** opsional. Listing `inactive` hanya terlihat oleh pemiliknya.

### Response

**200:** `data` berisi objek `listing`.

**404:** `Barang tidak ditemukan`.

---

## POST /listing/:id/status

**Auth:** wajib, hanya pemilik. Berlaku untuk kedua kategori.

### Request

```json
{ "status": "inactive" }
```

Nilai: `active` atau `inactive`. Listing `inactive` hilang dari daftar publik.

### Response

**200:** `Status barang berhasil diubah.`

---

## GET /listing/:id/availability

**Auth:** tidak perlu.

Cek apakah jumlah unit tertentu tersedia di rentang waktu, dan berapa perkiraan harganya.

### Query

| Param | Wajib | Keterangan |
| --- | --- | --- |
| `start_at` | Ya | Mulai sewa, format ISO 8601, contoh `2026-01-12T01:00:00Z` |
| `end_at` | Ya | Selesai sewa. Harus lebih dari 1 jam setelah `start_at`, maksimal 3 tahun |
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

`estimate` bernilai `null` jika listing tidak punya harga. Perkiraan dihitung dengan membulatkan ke atas tiap satuan, lalu memilih yang paling murah. Satuan: jam = 1 jam, hari = 24 jam, minggu = 7 hari, bulan = 30 hari, tahun = 365 hari.

**400:** `Durasi sewa minimal 1 jam`, `Durasi sewa maksimal 3 tahun`, `Tanggal mulai sudah lewat`, `Jumlah harus antara 1 dan N`.

**404:** `Barang tidak ditemukan` (juga jika `inactive`).
