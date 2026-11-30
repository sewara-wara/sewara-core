# Tenant

Data penyewa yang dicatat pemilik untuk propertinya. Selama penyewa **aktif**, properti otomatis berstatus `rented` (tersewa). Semua endpoint butuh header `x-access-token`.

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

## Objek `tenant`

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `id` | number | ID penyewa |
| `property_id` | number | ID properti yang disewa |
| `name` | string | Nama penyewa |
| `phone` | string | Nomor WhatsApp format `628xxx`, siap dipakai di `https://wa.me/<phone>` |
| `start_date` | string | Tanggal mulai sewa, `YYYY-MM-DD` |
| `duration_months` | number | Lama sewa: `6`, `12`, `24`, `36`, `48`, atau `60` |
| `end_date` | string | Tanggal berakhir, `YYYY-MM-DD`. Dihitung server: `start_date` + `duration_months` (tanggal yang tidak ada di bulan tujuan dibulatkan ke akhir bulan, misalnya 31 Jan + 1 bulan = 28/29 Feb) |
| `status` | string | `active` atau `ended` |
| `ended_at` | string \| null | Waktu sewa diakhiri |
| `property` | object | `{ id, title, type, city, district, cover_photo, status }` |
| `created_at`, `updated_at` | string (ISO 8601) | |

## Aturan status properti

| Aksi | Status properti |
| --- | --- |
| [`POST /tenant`](#post-tenant) | Jadi `rented` |
| [`POST /tenant/:id/end`](#post-tenantidend) | Jadi `available` |
| [`DELETE /tenant/:id`](#delete-tenantid) penyewa aktif | Jadi `available` |
| [`DELETE /property/:id`](property.md#delete-propertyid) saat masih ada penyewa aktif | Ditolak `409` |
| [`POST /property/:id/status`](property.md#post-propertyidstatus) `available` saat masih ada penyewa aktif | Ditolak `409` |

Satu properti hanya bisa punya **satu** penyewa aktif.

---

## `GET /tenant`

✅ Aktif · 🔒 Butuh `x-access-token`

Daftar penyewa milik pemilik yang login, urut dari `end_date` paling dekat.

| Query | Nilai | Default |
| --- | --- | --- |
| `status` | `active`, `ended`, atau `all` | `active` |

**Response 200**: `message` `Mengambil data penyewa berhasil.` dan `data` berisi array objek `tenant`.

---

## `POST /tenant`

✅ Aktif · 🔒 Butuh `x-access-token`

```json
{
  "property_id": 1,
  "name": "Budi",
  "phone": "0812-3456-7890",
  "start_date": "2026-12-01",
  "duration_months": 12
}
```

**Response 200**: `message` `Penyewa berhasil ditambahkan.` dan `data` berisi objek `tenant` (`end_date` = `2027-12-01`).

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 400 | `property_id` kosong | `Properti wajib dipilih` |
| 400 | Validasi gagal | `Nama penyewa wajib diisi, maksimal 100 karakter`, `Nomor WhatsApp penyewa tidak valid`, `Tanggal mulai sewa tidak valid, gunakan format YYYY-MM-DD`, `Lama sewa harus 6, 12, 24, 36, 48, atau 60 bulan` |
| 404 | Properti tidak ada | `Properti tidak ditemukan` |
| 403 | Properti milik orang lain | `Anda tidak memiliki akses ke properti ini` |
| 409 | Properti masih punya penyewa aktif | `Properti ini masih punya penyewa aktif` |

---

## `POST /tenant/:id/update`

✅ Aktif · 🔒 Butuh `x-access-token`

Mengubah `name`, `phone`, `start_date`, dan `duration_months` (semua wajib dikirim). Properti tidak bisa dipindah; akhiri sewa lalu buat penyewa baru. Dipakai juga untuk **perpanjang sewa** (ubah `duration_months`).

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 404 | Penyewa tidak ada | `Penyewa tidak ditemukan` |
| 403 | Penyewa milik pemilik lain | `Anda tidak memiliki akses ke penyewa ini` |
| 400 | Validasi gagal | Sama seperti create |

---

## `POST /tenant/:id/end`

✅ Aktif · 🔒 Butuh `x-access-token`

Mengakhiri sewa: `status` jadi `ended` dan properti kembali `available`. Data penyewa tetap tersimpan (lihat dengan `GET /tenant?status=ended`).

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 409 | Sudah berakhir | `Sewa penyewa ini sudah berakhir` |
| 404 / 403 | Sama seperti update | |

---

## `DELETE /tenant/:id`

✅ Aktif · 🔒 Butuh `x-access-token`

Menghapus data penyewa (**soft delete**): baris tetap di database dengan `deleted_at` terisi, tapi tidak lagi muncul di `GET /tenant` (termasuk `?status=all`) dan endpoint lain membalas 404. Kalau penyewa masih aktif, sewanya sekaligus diakhiri (`status = ended`) dan properti kembali `available`.

Untuk alur normal gunakan [`POST /tenant/:id/end`](#post-tenantidend); hapus ditujukan untuk data yang salah input.

**Response 200**: `message` `Data penyewa berhasil dihapus.`
