# Barang (`item`)

Memposting, mengubah, dan menghapus barang yang disewakan: kamera, kompor, scaffolding, dan sejenisnya. Barang tersimpan sebagai [listing](listing.md) dengan `category` = `item`, dan data khususnya di tabel `item_details`.

Semua endpoint di halaman ini butuh header `x-access-token` dan hanya bisa dipakai akun yang sudah punya nomor WhatsApp. Untuk membaca, mengubah status, dan cek ketersediaan, pakai [listing](listing.md).

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

---

## Objek `details` (item)

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `deposit_type` | string | `none`, `money`, atau `id_card`. Hanya informasi untuk penyewa |
| `deposit_amount` | number \| null | Nominal deposit per unit. Wajib jika `deposit_type` = `money` |
| `delivery` | string | `pickup` (ambil sendiri) atau `delivery` (diantar) |
| `delivery_fee` | number \| null | Ongkos antar. Wajib jika `delivery` = `delivery`, boleh 0 (gratis). Diisi `null` jika `pickup` |
| `notes` | string \| null | Catatan, maksimal 1000 karakter |

---

## POST /item

**Auth:** wajib. Syarat posting ada di bawah.

Pasang barang baru. Hanya pemilik barang (lihat [upgrade](user.md#post-userupgrade-owner)). Syarat sebelum bisa memposting:
- Nomor WhatsApp terisi di profil.
- Persetujuan ketentuan pemasangan (`terms_accepted` = `true` dan `terms_version` = `listing-v1`). Teks lengkapnya ada di [syarat-barang.html](https://sewara-core.netlify.app/syarat-barang.html).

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
    "deposit_type": "money",
    "deposit_amount": 500000,
    "delivery": "delivery",
    "delivery_fee": 0,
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
| `latitude`, `longitude` | Ya | Titik peta pemilik, angka desimal. Latitude -90 sampai 90, longitude -180 sampai 180. Harus dikirim bersama |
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

**400:** field tidak valid, atau `Lengkapi nomor WhatsApp di profil sebelum memposting`, `Anda harus menyetujui ketentuan pemasangan barang`, `Isi minimal satu harga: per jam, harian, mingguan, bulanan, atau tahunan`.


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
