# Saved

Listing yang disimpan pencari (tab **Tersimpan**, seperti wishlist). Berlaku untuk barang maupun properti. Semua endpoint butuh header `x-access-token`.

> Base URL, header `x-access-token`, format response, dan error umum ada di [README.md](README.md#informasi-umum).

Status tersimpan juga dikirim sebagai `is_saved` di [daftar listing](listing.md#get-listing) dan [detail listing](listing.md#get-listingid) saat user login.

---

## `GET /saved`

✅ Aktif · 🔒 Butuh `x-access-token`

Daftar listing yang disimpan user, terakhir disimpan dulu. Isinya [objek `listing`](listing.md#objek-listing) dengan `is_saved: true`, tanpa `owner`. Bisa berisi `category` `item` maupun `property`.

- Listing yang `inactive` atau sudah dihapus pemiliknya **tidak** muncul.
- Listing yang sudah tersewa tetap muncul, sehingga user tahu listing-nya sudah tidak tersedia.

```json
{
  "code": 200,
  "message": "Mengambil daftar tersimpan berhasil.",
  "data": [ { "id": 7, "category": "property", "title": "Ruko 2 lantai dekat pasar", "status": "active", "is_saved": true } ]
}
```

---

## `POST /listing/:id/save`

✅ Aktif · 🔒 Butuh `x-access-token`

Menyimpan listing. Tanpa body. Aman dipanggil berulang (kalau sudah tersimpan tetap 200).

```json
{
  "code": 200,
  "message": "Barang berhasil disimpan."
}
```

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 404 | Listing tidak ada, sudah dihapus, atau `inactive` | `Barang tidak ditemukan` |

---

## `DELETE /listing/:id/save`

✅ Aktif · 🔒 Butuh `x-access-token`

Menghapus dari tersimpan. Aman dipanggil berulang, juga untuk listing yang sudah dihapus pemiliknya.

```json
{
  "code": 200,
  "message": "Barang dihapus dari daftar tersimpan."
}
```

| HTTP | Kapan | `message` |
| --- | --- | --- |
| 404 | `:id` bukan angka | `Barang tidak ditemukan` |
