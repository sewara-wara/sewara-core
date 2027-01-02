# Booking (Permintaan Sewa)

Penyewa mengajukan permintaan sewa untuk sebuah [barang](listing.md). Owner mengkonfirmasi di aplikasi dalam 24 jam. Pembayaran dan serah terima dilakukan langsung antara owner dan penyewa, lewat WhatsApp.

Semua endpoint di halaman ini butuh header `x-access-token`.

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

## Alur status

```
pending ──► confirmed ──► completed
   │            │
   └────────────┴──► cancelled
```

- **`pending`**: diajukan penyewa. Menahan stok. Owner diberi email. Otomatis `cancelled` setelah **24 jam** jika tidak dikonfirmasi.
- **`confirmed`**: owner setuju. Menahan stok. Rekening owner tampil untuk penyewa, kalau owner sudah mengisinya.
- **`cancelled`**: dibatalkan penyewa, owner, atau kedaluwarsa. Stok dilepas.
- **`completed`**: owner menandai barang sudah kembali. Stok dilepas.

## Objek `booking`

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `id` | number | ID booking |
| `code` | string | Kode booking, contoh `SWR-7F3K2A9Q`. Disebut di WhatsApp |
| `status` | string | `pending`, `confirmed`, `cancelled`, atau `completed` |
| `listing` | object | `id` dan `title` barang |
| `quantity` | number | Jumlah unit |
| `start_at`, `end_at` | string | Waktu sewa, UTC (ISO 8601) |
| `estimate` | object | `unit`, `count`, `price`, `total`, dan `note`. Perkiraan saja |
| `deposit_type` | string | Salinan dari barang: `none`, `money`, atau `id_card` |
| `owner` | object | `id` dan `name` pemilik |
| `owner_bank` | object | Hanya untuk penyewa, dan hanya jika `confirmed` atau `completed` serta pemilik sudah mengisi rekening: `bank_name`, `bank_account_no`, `bank_account_name` |
| `renter` | object | Hanya untuk owner: `name` dan `phone` penyewa |
| `created_at` | string | Waktu diajukan, UTC |

---

## POST /booking

**Auth:** wajib. Owner boleh menyewa barang orang lain.

Ajukan permintaan sewa. Stok ditahan sampai owner mengkonfirmasi atau 24 jam berlalu.

### Request

```json
{
  "listing_id": 12,
  "quantity": 1,
  "start_at": "2026-01-12T01:00:00Z",
  "end_at": "2026-01-14T01:00:00Z",
  "terms_accepted": true,
  "terms_version": "booking-v1"
}
```

| Field | Wajib | Keterangan |
| --- | --- | --- |
| `listing_id` | Ya | ID barang |
| `quantity` | Tidak | Jumlah unit, default `1` |
| `start_at`, `end_at` | Ya | ISO 8601. Durasi 1 jam sampai 3 tahun |
| `terms_accepted`, `terms_version` | Ya | `true` dan `booking-v1` |

### Response

**200**

```json
{
  "code": 200,
  "message": "Permintaan sewa berhasil dikirim. Lanjutkan chat dengan owner lewat WhatsApp.",
  "data": {
    "id": 7,
    "code": "SWR-7F3K2A9Q",
    "status": "pending",
    "listing": { "id": 12, "title": "Kamera Canon EOS R6" },
    "quantity": 1,
    "start_at": "2026-01-12T01:00:00Z",
    "end_at": "2026-01-14T01:00:00Z",
    "estimate": { "unit": "day", "count": 2, "price": 150000, "total": 300000, "note": "Perkiraan. Harga final disepakati langsung dengan owner." },
    "deposit_type": "money",
    "owner": { "id": 3, "name": "Budi" },
    "created_at": "2026-01-10T09:00:00Z",
    "wa_url": "https://wa.me/6281234567890?text=Halo%2C%20saya%20tertarik..."
  }
}
```

`wa_url` membuka WhatsApp ke owner dengan pesan yang sudah terisi. Tampilkan sebagai tombol "Hubungi owner".

**400:** `Barang tidak valid`, `Jumlah unit tidak valid`, `Anda harus menyetujui ketentuan sewa`, `Jumlah melebihi stok (N unit)`, `Tanggal mulai sudah lewat`, `Durasi sewa minimal 1 jam`.

**403:** `Anda tidak bisa menyewa barang milik sendiri`.

**404:** `Barang tidak ditemukan atau tidak aktif`.

**409:**
- `Anda sudah punya permintaan menunggu untuk barang ini`: satu penyewa hanya boleh punya satu `pending` per barang.
- `Anda sudah punya 3 permintaan menunggu konfirmasi. Tunggu hingga diproses.`: batas 3 `pending` per penyewa.
- `Stok tidak cukup di rentang waktu tersebut`.
- `Owner belum bisa dihubungi saat ini`.

---

## GET /booking/mine

**Auth:** wajib.

Riwayat sewa milik penyewa, terbaru dulu.

### Response

**200:** `data` berisi array objek `booking`. `owner_bank` muncul hanya untuk booking `confirmed` atau `completed`, dan hanya jika pemilik sudah mengisi rekening.

---

## GET /booking/incoming

**Auth:** wajib.

Permintaan masuk untuk barang milik user yang login, terbaru dulu.

### Response

**200:** `data` berisi array objek `booking`. `renter` berisi nama dan nomor WhatsApp penyewa.

---

## POST /booking/:id/confirm

**Auth:** wajib, hanya owner barang.

Setujui permintaan. Hanya dari `pending`, dan hanya jika belum lewat 24 jam.

### Response

**200:** `Booking berhasil dikonfirmasi.` dengan `data` berisi objek `booking`.

**409:**
- `Permintaan sudah kedaluwarsa karena lewat 24 jam`: status otomatis menjadi `cancelled`.
- `Hanya booking yang menunggu konfirmasi yang bisa dikonfirmasi`.

**403:** `Anda tidak berhak mengubah booking ini`.

---

## POST /booking/:id/cancel

**Auth:** wajib, penyewa atau owner barang.

Batalkan booking dari `pending` atau `confirmed`. Stok dilepas.

### Response

**200:** `Booking berhasil dibatalkan.`

**409:** `Booking ini tidak bisa dibatalkan lagi`.

---

## POST /booking/:id/complete

**Auth:** wajib, hanya owner barang.

Tandai barang sudah kembali. Hanya dari `confirmed`.

### Response

**200:** `Booking ditandai selesai. Stok sudah dikembalikan.`

**409:** `Hanya booking yang sudah dikonfirmasi yang bisa ditandai selesai`.
