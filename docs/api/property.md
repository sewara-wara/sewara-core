# Properti (`property`)

Memposting, mengubah, dan menghapus properti yang disewakan: rumah dan ruko. Properti tersimpan sebagai [listing](listing.md) dengan `category` = `property`, dan data khususnya di tabel `property_details`.

Semua endpoint di halaman ini butuh header `x-access-token` dan hanya bisa dipakai akun dengan `role` = `owner`. Untuk membaca, mengubah status, dan cek ketersediaan, pakai [listing](listing.md).

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

Properti disewa dengan masa minimal sewa (6, 12, atau 24 bulan). Sewa lebih pendek dari itu ditolak saat booking, dengan pesan `Minimal sewa N bulan`.

---

## Objek `details` (property)

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `type` | string | Wajib. `house` (rumah) atau `shophouse` (ruko) |
| `building_area` | number \| null | Luas bangunan dalam m² |
| `floors` | number | Jumlah lantai. Default `1` |
| `bedrooms` | number | Jumlah kamar tidur. Default `0` |
| `bathrooms` | number | Jumlah kamar mandi. Default `0` |
| `vehicle_access` | string | Wajib. `motorcycle` (motor) atau `car` (mobil) |
| `latitude`, `longitude` | number | Wajib. Titik lokasi di peta |
| `min_rent_months` | number | `6`, `12`, atau `24`. Default `6` |
| `electricity_va` | number \| null | Daya listrik dalam VA |
| `water_source` | string \| null | `pdam` atau `well` |
| `furnishing` | string \| null | `unfurnished`, `semi`, atau `furnished` |

---

## POST /property

**Auth:** wajib, `role` = `owner`.

Pasang properti baru. Syarat sama seperti [posting barang](item.md#post-item): nomor WhatsApp, rekening, dan persetujuan `listing-v1`.

Aturan khusus properti:
- `price_year` wajib diisi. Harga bulanan dan harian boleh ditambahkan.
- `stock` harus `1`, atau dikosongkan.

### Request

```json
{
  "title": "Ruko 2 lantai dekat pasar",
  "description": "Cocok untuk toko kelontong.",
  "photos": ["https://res.cloudinary.com/<cloud>/image/upload/listings/user_12/9f8e7d6c5b4a3210.jpg"],
  "price_month": 3500000,
  "price_year": 32000000,
  "province_id": "32", "province": "Jawa Barat",
  "city_id": "3273", "city": "Kota Bandung",
  "district_id": "3273010", "district": "Coblong",
  "address": "Jl. Contoh No. 2",
  "terms_accepted": true,
  "terms_version": "listing-v1",
  "details": {
    "type": "shophouse",
    "building_area": 90,
    "floors": 2,
    "bedrooms": 1,
    "bathrooms": 1,
    "vehicle_access": "car",
    "latitude": -6.8915,
    "longitude": 107.6107,
    "min_rent_months": 12,
    "electricity_va": 2200,
    "water_source": "pdam",
    "furnishing": "unfurnished"
  }
}
```

| Field | Wajib | Keterangan |
| --- | --- | --- |
| `title` | Ya | 5 sampai 150 karakter |
| `description` | Tidak | Maksimal 2000 karakter |
| `photos` | Ya | 1 sampai 8 URL. Hanya URL dari upload `listing` (lihat [upload](upload.md)) |
| `price_year` | Ya | Harga sewa per tahun |
| `price_hour`, `price_day`, `price_week`, `price_month` | Tidak | Bilangan bulat positif, maksimal 1 miliar |
| `province_id`, `city_id`, `district_id` | Ya | Kode BPS, saling berawalan |
| `province`, `city`, `district`, `address` | Ya | Nama dan alamat |
| `terms_accepted`, `terms_version` | Ya | Lihat di atas |
| `details` | Ya | Objek [details property](#objek-details-property) |

### Response

**200**

```json
{
  "code": 200,
  "message": "Properti berhasil diterbitkan.",
  "data": { "id": 15, "category": "property", "status": "active", "...": "..." }
}
```

**400:** field tidak valid, atau `Harga sewa per tahun wajib diisi`, `Properti hanya bisa disewa satu unit`, `Titik lokasi wajib dipilih`, `Minimal sewa harus 6, 12, atau 24 bulan`, serta pesan syarat posting yang sama dengan [barang](item.md#post-item).

**403:** `Ubah akun ke mode pemilik untuk memposting properti`.

---

## POST /property/:id/update

**Auth:** wajib, hanya pemilik properti.

Kirim seluruh field seperti saat posting. Endpoint ini hanya untuk listing `property`. Listing `item` memakai [`/item/:id/update`](item.md#post-itemidupdate).

### Response

**200:** `Properti berhasil diperbarui.` dengan `data` berisi objek `listing` terbaru.

**400:** error validasi.

**403:** `Anda tidak memiliki akses ke barang ini`.

**404:** `Barang tidak ditemukan` (juga jika ID-nya milik listing kategori lain).

---

## DELETE /property/:id

**Auth:** wajib, hanya pemilik properti.

Soft delete. Booking `pending` untuk properti ini otomatis dibatalkan. Booking `confirmed` tetap ada.

### Response

**200:** `Properti berhasil dihapus.`

**403** dan **404:** sama seperti update.
