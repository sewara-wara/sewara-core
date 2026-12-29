# Sewara Core: Dokumentasi API

Dokumentasi endpoint REST API Sewara Core: payload yang dikirim dan bentuk response yang diterima.

## Daftar fitur

| Fitur | Dokumen | Isi |
| --- | --- | --- |
| Auth | [auth.md](auth.md) | Login, register, verifikasi email, kirim ulang OTP |
| User | [user.md](user.md) | Profil, ubah data, foto profil, tipe user, ganti password, hapus akun |
| Property | [property.md](property.md) | Posting, daftar, detail, ubah, status, dan hapus properti (rumah / ruko) |
| Saved | [saved.md](saved.md) | Simpan dan lihat properti tersimpan (favorit pencari) |
| Tenant | [tenant.md](tenant.md) | Catat penyewa, perpanjang, akhiri sewa, dan hapus |
| Listing | [listing.md](listing.md) | Pasang, ubah, dan cari barang yang disewakan (alat, kamera, dan sejenisnya) |
| Booking | [booking.md](booking.md) | Ajukan sewa, konfirmasi owner, batalkan, dan tandai selesai |
| Upload | [upload.md](upload.md) | Signature dan cara upload foto ke Cloudinary |

Baca dulu [Informasi umum](#informasi-umum) di bawah (base URL, header auth, format response, error umum) sebelum masuk ke dokumen per fitur.

## Status endpoint

Semua endpoint auth, user, property, saved, tenant, dan upload sudah aktif di [app/routers/router.js](../app/routers/router.js).

| Method | Endpoint | Auth | Status |
| --- | --- | --- | --- |
| POST | [`/login`](auth.md#post-login) | Tidak | ✅ Aktif |
| POST | [`/register`](auth.md#post-register) | Tidak | ✅ Aktif |
| POST | [`/verify-email`](auth.md#post-verify-email) | Tidak | ✅ Aktif |
| POST | [`/resend-otp`](auth.md#post-resend-otp) | Tidak | ✅ Aktif |
| GET | [`/user`](user.md#get-user) | Ya | ✅ Aktif |
| GET | [`/user/detail`](user.md#get-userdetail) | Ya | ✅ Aktif |
| POST | [`/user/update`](user.md#post-userupdate) | Ya | ✅ Aktif |
| POST | [`/user/update-password`](user.md#post-userupdate-password) | Ya | ✅ Aktif |
| POST | [`/user/update-photo`](user.md#post-userupdate-photo) | Ya | ✅ Aktif |
| POST | [`/user/update-role`](user.md#post-userupdate-role) | Ya | ✅ Aktif |
| DELETE | [`/user/delete`](user.md#delete-userdelete) | Ya | ✅ Aktif |
| POST | [`/property`](property.md#post-property) | Ya | ✅ Aktif |
| GET | [`/property/mine`](property.md#get-propertymine) | Ya | ✅ Aktif |
| GET | [`/property`](property.md#get-property) | Opsional | ✅ Aktif |
| GET | [`/property/cities`](property.md#get-propertycities) | Tidak | ✅ Aktif |
| GET | [`/property/:id`](property.md#get-propertyid) | Opsional | ✅ Aktif |
| POST | [`/property/:id/update`](property.md#post-propertyidupdate) | Ya | ✅ Aktif |
| POST | [`/property/:id/status`](property.md#post-propertyidstatus) | Ya | ✅ Aktif |
| DELETE | [`/property/:id`](property.md#delete-propertyid) | Ya | ✅ Aktif |
| GET | [`/saved`](saved.md#get-saved) | Ya | ✅ Aktif |
| POST | [`/property/:id/save`](saved.md#post-propertyidsave) | Ya | ✅ Aktif |
| DELETE | [`/property/:id/save`](saved.md#delete-propertyidsave) | Ya | ✅ Aktif |
| GET | [`/tenant`](tenant.md#get-tenant) | Ya | ✅ Aktif |
| POST | [`/tenant`](tenant.md#post-tenant) | Ya | ✅ Aktif |
| POST | [`/tenant/:id/update`](tenant.md#post-tenantidupdate) | Ya | ✅ Aktif |
| POST | [`/tenant/:id/end`](tenant.md#post-tenantidend) | Ya | ✅ Aktif |
| DELETE | [`/tenant/:id`](tenant.md#delete-tenantid) | Ya | ✅ Aktif |
| POST | [`/upload/signature`](upload.md#post-uploadsignature) | Ya | ✅ Aktif |
| GET | [`/listing`](listing.md#get-listing) | Tidak | ✅ Aktif |
| GET | [`/listing/mine`](listing.md#get-listingmine) | Ya | ✅ Aktif |
| POST | [`/listing`](listing.md#post-listing) | Ya | ✅ Aktif |
| GET | [`/listing/:id`](listing.md#get-listingid) | Opsional | ✅ Aktif |
| GET | [`/listing/:id/availability`](listing.md#get-listingidavailability) | Tidak | ✅ Aktif |
| POST | [`/listing/:id/update`](listing.md#post-listingidupdate) | Ya | ✅ Aktif |
| POST | [`/listing/:id/status`](listing.md#post-listingidstatus) | Ya | ✅ Aktif |
| DELETE | [`/listing/:id`](listing.md#delete-listingid) | Ya | ✅ Aktif |
| POST | [`/booking`](booking.md#post-booking) | Ya | ✅ Aktif |
| GET | [`/booking/mine`](booking.md#get-bookingmine) | Ya | ✅ Aktif |
| GET | [`/booking/incoming`](booking.md#get-bookingincoming) | Ya | ✅ Aktif |
| POST | [`/booking/:id/confirm`](booking.md#post-bookingidconfirm) | Ya | ✅ Aktif |
| POST | [`/booking/:id/cancel`](booking.md#post-bookingidcancel) | Ya | ✅ Aktif |
| POST | [`/booking/:id/complete`](booking.md#post-bookingidcomplete) | Ya | ✅ Aktif |

Route untuk post dan comment masih dikomentari di router. Controller post dan comment sudah dihapus dari repo (bisa dikembalikan dari git history), jadi belum didokumentasikan di sini.

---

## Informasi umum

### Base URL

| Environment | URL |
| --- | --- |
| Production | `https://<nama-site>.netlify.app/.netlify/functions/api` |
| Lokal (`npm run serve`) | `http://localhost:9999/.netlify/functions/api` |

Contoh: login di production → `POST https://<nama-site>.netlify.app/.netlify/functions/api/login`

### Request

- Body dikirim dalam format **JSON** dengan header `Content-Type: application/json`.
- Endpoint yang butuh login wajib mengirim token di header **`x-access-token`** (bukan `Authorization: Bearer`).

```http
x-access-token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Token didapat dari field `session` di response login dan berlaku **1 tahun**.

### Format response

Setiap response punya `code` (sama dengan HTTP status) dan `message`.

**Sukses**
```json
{
  "code": 200,
  "message": "Pesan sukses",
  "data": {}
}
```

**Error**
```json
{
  "code": 400,
  "message": "Pesan error"
}
```

Di luar production (`NODE_ENV` bukan `production`), response error juga menyertakan field `stack` untuk keperluan debugging.

### Error umum

Error berikut bisa muncul di endpoint mana pun yang relevan:

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 400 | Header `x-access-token` tidak dikirim | `No token provided!` |
| 400 | Body bukan JSON yang valid | `Format data tidak valid. Kirim body dalam format JSON.` |
| 401 | Token tidak valid / kedaluwarsa, **atau akun sudah dihapus** | `Unauthorized!` |
| 404 | Route tidak ada | `Route tidak ditemukan` |
| 409 | Data unik bentrok (misalnya email) | `Data sudah terdaftar.` atau pesan spesifik endpoint |
| 413 | Body terlalu besar | `Data yang dikirim terlalu besar.` |
| 429 | Kena rate limit | Lihat [Rate limit](#rate-limit) |
| 500 | Kesalahan server / database yang tidak terduga | Di production: `Terjadi kesalahan pada server. Silakan coba lagi.` (detail hanya di log server) |
| 503 | Mode maintenance aktif | Lihat [Maintenance](#maintenance) |

**Arti 401 di semua endpoint:** sesi tidak berlaku lagi. Client sebaiknya menghapus token dan mengarahkan user ke halaman login. Kesalahan input (misalnya kata sandi lama salah) memakai 400, bukan 401. Pengecualian: `POST /login` membalas 401 untuk `Password salah`.

### Rate limit

Dihitung per IP client (header `x-nf-client-connection-ip` dari Netlify). Limiter OTP dihitung per IP + email.

| Limiter | Dipakai di | Batas | Awal `message` saat terlampaui |
| --- | --- | --- | --- |
| `authLimiter` | `/login` | 10 request / 15 menit | `Terlalu banyak percobaan login.` |
| `otpVerifyLimiter` | `/verify-email` | 10 request / 15 menit | `Terlalu banyak percobaan kode OTP.` |
| `otpResendLimiter` | `/resend-otp` | 3 request / 15 menit | `Terlalu sering meminta kode OTP.` |
| `getLimiter` | `GET /user` | 20 request / menit | `Terlalu banyak permintaan.` |

Pesan 429 selalu diakhiri sisa waktu tunggu milik user tersebut, dan `retry_after` berisi sisa waktu dalam detik:

```json
{
  "code": 429,
  "message": "Terlalu banyak percobaan login. Coba lagi dalam 12 menit.",
  "retry_after": 704
}
```

Response 429 juga menyertakan header `Retry-After` (detik) dan header standar `RateLimit-*`.

### Maintenance

Set env `MAINTENANCE_MODE=true` di Netlify lalu redeploy untuk menutup API sementara. Semua endpoint membalas:

```json
{
  "code": 503,
  "message": "Server sedang dalam perbaikan. Silakan coba beberapa saat lagi.",
  "maintenance": true
}
```

Pesan bisa diganti lewat env `MAINTENANCE_MESSAGE`. Hapus / set `false` lalu redeploy untuk membuka kembali.

### Objek `user`

Data user yang dikembalikan API selalu dalam bentuk ini. Password dan token tidak pernah ikut dikirim.

| Field | Tipe | Keterangan |
| --- | --- | --- |
| `id` | number | ID user |
| `name` | string | Nama |
| `email` | string | Email |
| `phone` | string \| null | Nomor WhatsApp dalam format `628xxx`, lihat [format nomor HP](#format-nomor-hp) |
| `role` | string | `seeker` (pencari) atau `owner` (pemilik) |
| `image_profile` | string \| null | URL foto profil |
| `is_verified` | number | `1` = email sudah diverifikasi, `0` = belum |
| `created_at` | string (ISO 8601) | Waktu dibuat |
| `updated_at` | string (ISO 8601) | Waktu terakhir diubah |

### Format nomor HP

Field `phone` menerima nomor HP Indonesia dalam beberapa bentuk. Spasi, tanda `-`, titik, dan kurung boleh ada.

| Dikirim | Disimpan |
| --- | --- |
| `081234567890` | `6281234567890` |
| `+62 812-3456-7890` | `6281234567890` |
| `6281234567890` | `6281234567890` |

API selalu mengembalikan format `628xxx`, jadi bisa langsung dipakai untuk link WhatsApp: `https://wa.me/6281234567890`. Nomor telepon rumah (misalnya `021...`) dan nomor yang terlalu pendek atau terlalu panjang ditolak.

