# Barang (`item`)

Memposting, mengubah, dan menghapus barang yang disewakan: kamera, kompor, scaffolding, dan sejenisnya. Barang tersimpan sebagai [listing](listing.md) dengan `category` = `item`, dan data khususnya di tabel `item_details`.

Semua endpoint di halaman ini butuh header `x-access-token` dan hanya bisa dipakai akun dengan `role` = `owner`. Untuk membaca, mengubah status, dan cek ketersediaan, pakai [listing](listing.md).

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

---

## Objek `details` (item)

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

## POST /item

**Auth:** wajib, `role` = `owner`.

Pasang barang baru. Syarat sebelum bisa memposting:
- Nomor WhatsApp terisi di profil.
- Rekening (`bank_name`, `bank_account_no`, `bank_account_name`) terisi.
- Persetujuan ketentuan pemasangan (`terms_accepted` = `true` dan `terms_version` = `listing-v1`).

### Request

```json
{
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
| `title` | Ya | 5 sampai 150 karakter. Boleh menyebut paket |
| `description` | Tidak | Maksimal 2000 karakter |
| `photos` | Ya | 1 sampai 8 URL. Hanya URL dari upload `listing` (lihat [upload](upload.md)) |
| `price_hour`, `price_day`, `price_week`, `price_month`, `price_year` | Minimal satu | Bilangan bulat positif, maksimal 1 miliar |
| `stock` | Tidak | Jumlah unit. Default `1`, maksimal `1000` |
| `province_id`, `city_id`, `district_id` | Ya | Kode BPS, saling berawalan |
| `province`, `city`, `district`, `address` | Ya | Nama dan alamat |
| `terms_accepted`, `terms_version` | Ya | Lihat di atas |
| `details` | Tidak | Objek [details item](#objek-details-item). Hanya field yang dikirim yang diisi |

### Response

**200**

```json
{
  "code": 200,
  "message": "Barang berhasil diterbitkan.",
  "data": { "id": 12, "category": "item", "status": "active", "...": "..." }
}
```

**400:** field tidak valid, atau `Lengkapi nomor WhatsApp di profil sebelum memposting`, `Lengkapi data rekening di profil sebelum memposting`, `Anda harus menyetujui ketentuan pemasangan barang`, `Isi minimal satu harga: per jam, harian, mingguan, bulanan, atau tahunan`.

**403:** `Ubah akun ke mode pemilik untuk memposting barang`.

---

## POST /item/:id/update

**Auth:** wajib, hanya pemilik barang.

Kirim seluruh field seperti saat posting. Kategori tidak bisa diubah: endpoint ini hanya untuk listing `item`. Listing `property` memakai [`/property/:id/update`](property.md#post-propertyidupdate).

### Response

**200:** `Barang berhasil diperbarui.` dengan `data` berisi objek `listing` terbaru.

**400:** error validasi.

**403:** `Anda tidak memiliki akses ke barang ini`.

**404:** `Barang tidak ditemukan` (juga jika ID-nya milik listing kategori lain).

---

## DELETE /item/:id

**Auth:** wajib, hanya pemilik barang.

Soft delete. Booking `pending` untuk barang ini otomatis dibatalkan. Booking `confirmed` tetap ada.

### Response

**200:** `Barang berhasil dihapus.`

**403** dan **404:** sama seperti update.
