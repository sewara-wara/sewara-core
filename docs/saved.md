# Saved

Properti yang disimpan pencari (tab **Tersimpan**, seperti wishlist). Semua endpoint butuh header `x-access-token`. Butuh migrasi `008_create_saved_properties.sql`.

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

Status tersimpan per properti juga dikirim sebagai `is_saved` di [jelajah](property.md#get-property) dan [detail](property.md#get-propertyid) saat user login.

---

## `GET /saved`

✅ Aktif · 🔒 Butuh `x-access-token`

Daftar properti yang disimpan user, terakhir disimpan dulu. Isinya [objek `property`](property.md#objek-property) dengan `is_saved: true`, tanpa `owner`.

- Properti yang sudah **tersewa tetap muncul** (cek `status`), supaya user tahu listing-nya sudah tidak tersedia.
- Properti yang dihapus pemilik, atau pemiliknya menghapus akun, tidak muncul.

```json
{
  "code": 200,
  "message": "Mengambil properti tersimpan berhasil.",
  "data": [ { "id": 7, "title": "Rumah 2 lantai dekat pasar", "status": "available", "is_saved": true } ]
}
```

---

## `POST /property/:id/save`

✅ Aktif · 🔒 Butuh `x-access-token`

Menyimpan properti. Tanpa body. Aman dipanggil berulang (kalau sudah tersimpan tetap 200).

```json
{
  "code": 200,
  "message": "Properti disimpan.",
  "data": { "property_id": 7, "is_saved": true }
}
```

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 404 | Properti tidak ada atau sudah dihapus | `Properti tidak ditemukan` |

---

## `DELETE /property/:id/save`

✅ Aktif · 🔒 Butuh `x-access-token`

Menghapus dari tersimpan. Aman dipanggil berulang, juga untuk properti yang sudah dihapus pemiliknya.

```json
{
  "code": 200,
  "message": "Properti dihapus dari tersimpan.",
  "data": { "property_id": 7, "is_saved": false }
}
```

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 404 | `:id` bukan angka | `Properti tidak ditemukan` |
