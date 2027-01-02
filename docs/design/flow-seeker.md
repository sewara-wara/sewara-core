# Desain: alur seeker (penyewa)

Alur untuk akun yang mencari barang atau properti, menyimpan favorit, dan mengajukan sewa. Alur bersama (daftar akun, login, profil) ada di [alur aplikasi](flow.md). Alur pemilik ada di [alur owner](flow-owner.md).

Penyewa tidak perlu syarat apa pun untuk mencari dan menyewa. Pemilik listing bisa juga menyewa barang orang lain.

Payload dan response tiap endpoint ada di [kontrak API](../api/README.md). Tabel dan relasinya ada di [skema database](../database/schema.md).

---

## Mencari listing

1. Tamu bisa membuka [daftar listing](../api/listing.md#get-listing) tanpa login. Filter yang tersedia: kategori (`item` atau `property`), kota, kecamatan, dan kata kunci.
2. Detail listing bisa dibuka tamu. Kalau user login, respons berisi `is_saved`.
3. Listing `inactive` tidak bisa dilihat siapa pun kecuali pemiliknya, dan dijawab 404.

---

## Menyimpan listing

[`POST /listing/:id/save`](../api/saved.md#post-listingidsave) menyimpan listing. Menyimpan dua kali tidak apa-apa. Daftar tersimpan ada di [`GET /saved`](../api/saved.md#get-saved).

Daftar tersimpan hanya menampilkan listing yang `active` dan belum dihapus pemiliknya. Listing yang sudah tersewa tetap tampil, supaya penyewa tahu statusnya.

Hapus dari daftar: [`DELETE /listing/:id/save`](../api/saved.md#delete-listingidsave).

---

## Mengajukan sewa

### Cek ketersediaan dan harga

1. Penyewa memilih rentang waktu dan jumlah unit.
2. Client memanggil [`GET /listing/:id/availability`](../api/listing.md#get-listingidavailability). Respons berisi `available`, `stock`, `booked`, dan `estimate`.
3. Perkiraan harga memilih satuan termurah yang tersedia. Lihat [aturan harga](flow.md#aturan-harga).

### Mengirim permintaan

[`POST /booking`](../api/booking.md#post-booking) dengan `terms_accepted` = `true` dan `terms_version` = `booking-v1`.

Server memeriksa di dalam satu transaksi, dengan kunci pada listing:

- Listing aktif, dan penyewa bukan pemilik listing.
- Pemilik listing punya nomor WhatsApp.
- Jumlah unit tidak melebihi stok. Booking `confirmed` dan `pending` yang belum kedaluwarsa dihitung sebagai unit yang ditahan.
- Penyewa belum punya 3 booking `pending`, dan belum punya `pending` untuk listing yang sama.
- Durasi minimal 1 jam dan maksimal 3 tahun. Properti juga harus memenuhi masa sewa minimal (6, 12, atau 24 bulan).

Kalau berhasil, booking dibuat `pending`, stok ditahan, dan pemilik dikirimi email.

### Setelah mengirim

Respons berisi `wa_url`. Client membuka link ini supaya penyewa bisa menghubungi pemilik lewat WhatsApp dan mengatur pembayaran serta serah terima.

Booking `pending` kedaluwarsa setelah **24 jam** kalau owner tidak mengkonfirmasi. Stok kemudian dilepas.

### Teks persetujuan (draft)

Teks di atas tombol "Ajukan & Chat Owner", dengan checkbox wajib. Teks ini masih draft dari desain dan belum final:

> Sewara hanya mempertemukan Anda dengan owner. Pembayaran dilakukan langsung ke owner, dan Sewara tidak menerima atau menyimpan uang Anda. Sebelum menyewa, periksa kondisi barang dan pastikan kesepakatan harga, durasi, deposit, dan pengembalian lewat WhatsApp. Sewara tidak bertanggung jawab atas kerugian yang timbul dari transaksi di luar aplikasi.
>
> ☐ Saya memahami dan setuju.

---

## Status booking dari sisi penyewa

```
pending ──► confirmed ──► completed
   │            │
   └────────────┴──► cancelled
```

| Status | Arti untuk penyewa | Yang bisa dilakukan penyewa |
| --- | --- | --- |
| `pending` | Menunggu pemilik | [Batalkan](../api/booking.md#post-bookingidcancel) |
| `confirmed` | Disetujui pemilik. Rekening pemilik tampil kalau sudah diisi | Batalkan, dan bayar serta ambil barang sesuai kesepakatan |
| `cancelled` | Dibatalkan, oleh penyewa, pemilik, atau karena kedaluwarsa | Tidak ada |
| `completed` | Sewa selesai | Tidak ada |

Pembatalan dari `pending` atau `confirmed` diizinkan. Setelah `completed` atau `cancelled`, status tidak berubah lagi.

Daftar booking penyewa ada di [`GET /booking/mine`](../api/booking.md#get-bookingmine). Rekening pemilik hanya ikut tampil saat booking `confirmed` atau `completed`, dan hanya kalau pemilik sudah mengisinya. Kalau belum, minta rekening lewat WhatsApp.

---

## Yang belum ada untuk penyewa

- Email ke penyewa saat status booking berubah. Saat ini hanya pemilik yang dikirimi email, dan hanya saat ada booking baru.
- Reset password lewat email. Lihat [lupa password](flow.md#lupa-password).
- Pembayaran dan pencairan dana. Pembayaran dilakukan langsung ke pemilik, di luar app.
- Job terjadwal untuk membersihkan booking `pending` yang kedaluwarsa. Saat ini hanya dibersihkan saat booking disentuh.
- Teks Syarat dan Ketentuan `booking-v1`. Versi ini sudah dikirim client, tapi isinya belum ditulis.
