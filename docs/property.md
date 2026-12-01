# Property

Listing kontrakan milik pemilik: **rumah** (`house`) dan **ruko** (`shophouse`). Masa sewa minimal 6 bulan, jadi harga disimpan **per tahun**. Semua endpoint butuh header `x-access-token`, kecuali [jelajah](#get-property) dan [detail](#get-propertyid) yang juga bisa dibuka tamu (token opsional).

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

## Objek `property`

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `id` | number | ID properti |
| `user_id` | number | ID pemilik |
| `type` | string | `house` (rumah) atau `shophouse` (ruko) |
| `title` | string | Judul, 5 sampai 150 karakter |
| `building_area` | number | Luas bangunan dalam m² |
| `floors` | number | Jumlah lantai |
| `bedrooms` | number | Jumlah kamar tidur (boleh `0` untuk ruko) |
| `bathrooms` | number | Jumlah kamar mandi |
| `vehicle_access` | string | `motorcycle` (motor saja) atau `car` (bisa masuk mobil) |
| `address` | string | Alamat lengkap |
| `province` | string | Provinsi, contoh `Jawa Barat` |
| `province_id` | string | Kode provinsi (2 digit), contoh `32` |
| `city` | string | Kab/kota, contoh `Kota Bandung` |
| `city_id` | string | Kode kab/kota (4 digit, diawali `province_id`), contoh `3273` |
| `district` | string | Kecamatan, contoh `Coblong` |
| `district_id` | string | Kode kecamatan (7 digit, diawali `city_id`), contoh `3273230` |
| `latitude`, `longitude` | number | Titik lokasi |
| `photos` | string[] | URL Cloudinary berurutan, foto pertama = cover. 1 sampai 8 foto |
| `price_per_year` | number | Harga sewa per tahun (Rupiah) |
| `min_rent_months` | number | Minimal sewa: `6`, `12`, atau `24` bulan |
| `electricity_va` | number \| null | Opsional. Daya listrik (VA) |
| `water_source` | string \| null | Opsional. `pdam` atau `well` (sumur) |
| `furnishing` | string \| null | Opsional. `unfurnished`, `semi`, atau `furnished` |
| `description` | string \| null | Opsional. Deskripsi bebas |
| `status` | string | `available` (tersedia) atau `rented` (tersewa). Default `available` |
| `owner` | object | Hanya di detail, create, update, dan status: `{ id, name, phone }` untuk tombol WhatsApp. Di detail, `phone` bernilai `null` kalau dibuka tamu |
| `is_saved` | boolean | Hanya di jelajah, detail, dan [tersimpan](saved.md) saat user login: apakah user ini menyimpan properti tersebut |
| `created_at`, `updated_at` | string (ISO 8601) | |

Nama dan kode wilayah berasal dari [api-wilayah-indonesia](https://samsuddhuha.github.io/api-wilayah-indonesia/) (kode BPS). Kirim **nama dan kode** sekaligus: nama untuk ditampilkan, kode untuk filter. Properti yang dibuat sebelum migrasi `005` bisa punya `province`, `province_id`, `city_id`, dan `district_id` bernilai `null` sampai diubah.

## Alur posting properti

1. Untuk setiap foto: minta signature dengan [`POST /upload/signature`](upload.md#post-uploadsignature) `type: "property"`, upload ke Cloudinary, simpan `secure_url`.
2. Kirim semua field + array `photos` ke [`POST /property`](#post-property).

Hanya user dengan `role = owner` **dan** sudah punya nomor WhatsApp yang bisa memposting.

---

## `POST /property`

✅ Aktif · 🔒 Butuh `x-access-token`

Membuat listing baru. Body berisi semua field di [objek `property`](#objek-property) kecuali `id`, `user_id`, `status`, `owner`, dan timestamp. Field opsional boleh dikosongkan atau tidak dikirim.

```json
{
  "type": "house",
  "title": "Rumah 2 lantai dekat pasar",
  "building_area": 72,
  "floors": 2,
  "bedrooms": 3,
  "bathrooms": 2,
  "vehicle_access": "car",
  "address": "Jl. Melati No. 1, RT 02/RW 05",
  "province": "Jawa Barat",
  "province_id": "32",
  "city": "Kota Bandung",
  "city_id": "3273",
  "district": "Coblong",
  "district_id": "3273230",
  "latitude": -6.8915,
  "longitude": 107.6107,
  "photos": [
    "https://res.cloudinary.com/<cloud_name>/image/upload/v1793854028/properties/user_12/3f9a1c2b7d4e5f60.jpg"
  ],
  "price_per_year": 30000000,
  "min_rent_months": 6,
  "electricity_va": 2200,
  "water_source": "pdam",
  "furnishing": "unfurnished",
  "description": "Dekat sekolah dan pasar."
}
```

**Response 200**: `message` `Properti berhasil diterbitkan.` dan `data` berisi objek `property` (dengan `owner`).

**Response error**

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 403 | User bukan pemilik | `Hanya pemilik kontrakan yang bisa memposting properti` |
| 400 | Pemilik belum punya nomor WhatsApp | `Lengkapi nomor WhatsApp di profil sebelum memposting properti` |
| 400 | Validasi gagal | Pesan sesuai field, misalnya `Judul wajib diisi, 5 sampai 150 karakter`, `Alamat, provinsi, kota, dan kecamatan wajib diisi`, `Kode wilayah tidak valid`, `Titik lokasi wajib dipilih`, `Foto wajib diisi, 1 sampai 8 foto`, `URL foto tidak valid`, `Minimal sewa harus 6, 12, atau 24 bulan` |

`URL foto tidak valid` muncul kalau ada URL yang bukan hasil upload user ini (folder `properties/user_<id>/` di akun Cloudinary Sewara) atau sudah diberi transformasi.

---

## `GET /property/mine`

✅ Aktif · 🔒 Butuh `x-access-token`

Daftar properti milik user yang sedang login, terbaru dulu. Item tidak menyertakan `owner`.

**Response 200**
```json
{
  "code": 200,
  "message": "Mengambil properti berhasil.",
  "data": [ { "id": 1, "title": "Rumah 2 lantai dekat pasar", "status": "available", "...": "..." } ]
}
```

---

## `GET /property`

✅ Aktif · 🔓 Token opsional · Rate limit 60 request / menit per IP

Jelajah listing untuk pencari: hanya properti `available` yang belum dihapus dan pemiliknya masih aktif, terbaru dulu. Tanpa `owner`.

| Query | Keterangan |
| --- | --- |
| `q` | Opsional. Kata kunci (maks. 100 karakter), dicari di judul, kecamatan, kota, provinsi, dan alamat |
| `type` | Opsional. `house` atau `shophouse` |
| `city_id` | Opsional. Kode kab/kota 4 digit |
| `page` | Opsional. Mulai dari `1` (default) |
| `limit` | Opsional. Default `20`, maksimal `50` |

Kalau token dikirim, setiap item punya `is_saved`. Token yang dikirim tapi tidak valid tetap dibalas **401** (`Unauthorized!`), jangan dikirim kalau user belum login.

**Response 200**

```json
{
  "code": 200,
  "message": "Mengambil properti berhasil.",
  "data": [ { "id": 7, "title": "Rumah 2 lantai dekat pasar", "is_saved": false } ],
  "meta": { "page": 1, "limit": 20, "has_more": true }
}
```

`data` berisi [objek `property`](#objek-property) (contoh di atas dipotong). Muat halaman berikutnya selama `has_more` bernilai `true`.

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 400 | `type` tidak dikenal | `Tipe properti harus house atau shophouse` |
| 400 | `city_id` bukan 4 digit | `Kode kota tidak valid` |
| 400 | `q` lebih dari 100 karakter | `Kata kunci maksimal 100 karakter` |

---

## `GET /property/cities`

✅ Aktif · 🔓 Tanpa token · Rate limit 60 request / menit per IP

Kota yang punya listing tersedia (aturan sama dengan [`GET /property`](#get-property)), terbanyak dulu, maksimal 20. Dipakai untuk pilihan kota di halaman cari: kirim `city_id`-nya ke `GET /property`. Listing lama tanpa `city_id` tidak dihitung.

```json
{
  "code": 200,
  "message": "Mengambil daftar kota berhasil.",
  "data": [
    { "city_id": "3273", "city": "Kota Bandung", "province": "Jawa Barat", "total": 12 }
  ]
}
```

---

## `GET /property/:id`

✅ Aktif · 🔓 Token opsional · Rate limit 60 request / menit per IP

Detail satu properti, termasuk `owner`. Bisa dibuka siapa saja, termasuk properti yang sudah `rented`.

- **Tamu** (tanpa token): `owner.phone` bernilai `null`. Minta user login dulu sebelum menghubungi pemilik.
- **User login**: `owner.phone` terisi, dan ada `is_saved`.

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 404 | ID tidak ada, sudah dihapus, atau pemiliknya sudah menghapus akun | `Properti tidak ditemukan` |
| 401 | Token dikirim tapi tidak valid | `Unauthorized!` |

---

## `POST /property/:id/update`

✅ Aktif · 🔒 Butuh `x-access-token`

Mengganti seluruh isi listing. Body sama dengan [`POST /property`](#post-property), dan **semua field wajib dikirim ulang** (termasuk `photos` lengkap dengan urutan barunya). Status tidak ikut berubah.

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 404 | Properti tidak ada | `Properti tidak ditemukan` |
| 403 | Bukan milik user ini | `Anda tidak memiliki akses ke properti ini` |
| 400 | Validasi gagal | Sama seperti create |

---

## `POST /property/:id/status`

✅ Aktif · 🔒 Butuh `x-access-token`

Menandai properti tersedia atau tersewa.

```json
{ "status": "rented" }
```

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 400 | `status` selain `available` / `rented` | `Status harus available atau rented` |
| 409 | `available` padahal masih ada penyewa aktif | `Akhiri sewa penyewa aktif dulu di menu Penyewa` |
| 404 / 403 | Sama seperti update | |

---

## `DELETE /property/:id`

✅ Aktif · 🔒 Butuh `x-access-token`

Menghapus properti (**soft delete**): baris tetap di database dengan `deleted_at` terisi, tapi tidak lagi muncul di endpoint mana pun (`GET /property/mine`, detail, update, status, dan pilihan properti saat menambah penyewa membalas 404 / tidak menampilkannya). Riwayat penyewanya tetap tersimpan.

**Response 200**: `message` `Properti berhasil dihapus.`

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 409 | Masih ada penyewa aktif | `Properti ini masih punya penyewa aktif. Akhiri sewa dulu di menu Penyewa.` |
| 404 / 403 | Sama seperti update | |

Foto di Cloudinary **tidak ikut terhapus**.
