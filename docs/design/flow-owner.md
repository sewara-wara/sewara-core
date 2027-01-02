# Desain: alur owner (pemilik)

Alur untuk akun yang memasang barang atau properti dan menerima permintaan sewa. Alur bersama (daftar akun, login, profil) ada di [alur aplikasi](flow.md). Alur penyewa ada di [alur seeker](flow-seeker.md).

Owner juga bisa menyewa barang orang lain. Akunnya sama, dan mode yang dipakai ditentukan `role` di tampilan aplikasi. Lihat [peran](flow.md#peran).

Payload dan response tiap endpoint ada di [kontrak API](../api/README.md). Tabel dan relasinya ada di [skema database](../database/schema.md).

---

## Syarat sebelum memposting

Berlaku untuk barang dan properti. Server mengecek urutan ini dan mengembalikan pesan pertama yang gagal:

1. Nomor WhatsApp terisi di profil.
2. Client mengirim `terms_accepted` = `true` dan `terms_version` = `listing-v1`.

Client sebaiknya menampilkan syarat pertama sebelum user mengisi form, supaya user tidak kehilangan isian di akhir.

> **Catatan:** rekening tidak wajib untuk posting. Owner yang belum mengisinya tetap bisa memposting, dan penyewa mendapat rekening lewat WhatsApp. Endpoint untuk mengisi rekening belum ada. Lihat [profil dan rekening](flow.md#profil-dan-rekening).

### Teks persetujuan (draft)

Checkbox wajib sebelum tombol "Pasang Listing". Teks ini masih draft dari desain dan belum final:

> ☐ Saya setuju bahwa pembayaran, serah terima, dan pengembalian barang dilakukan langsung antara saya dan penyewa. Sewara hanya menyediakan tempat untuk memasang listing dan tidak bertanggung jawab atas transaksi, kerusakan, kehilangan, atau penipuan yang terjadi di luar aplikasi.

---

## Alur pasang listing

1. **Upload foto.** Client meminta signature ke [`POST /upload/signature`](../api/upload.md#post-uploadsignature) dengan `type` = `listing`, lalu upload ke Cloudinary. Ulangi untuk setiap foto (1 sampai 8). Lihat [upload](../api/upload.md).
2. **Kirim data.** Pilih kategori:
   - Barang: [`POST /item`](../api/item.md#post-item). Isi `details`: merek, model, kondisi (`new`, `good`, `fair`), deposit, dan cara pengambilan (`pickup`, `delivery`, `both`).
   - Properti: [`POST /property`](../api/property.md#post-property). Isi `details`: tipe, luas, titik lokasi, akses kendaraan, dan masa sewa minimal (6, 12, atau 24 bulan).
3. **Listing aktif.** Listing baru langsung `active` dan tampil di pencarian publik.

### Harga

- Barang: owner mengisi jam, harian, mingguan, bulanan, dan/atau tahunan. Minimal satu.
- Properti: `price_year` wajib. Harga lain boleh ditambahkan.
- Stok: barang bisa lebih dari satu unit (default 1, maksimal 1000). Properti selalu 1.

Paket (beberapa barang dalam satu listing) tidak dibuat sebagai fitur. Owner memposting paket sebagai listing biasa dan menulisnya di judul.

### Deposit

Deposit bersifat opsional dan hanya dicatat: `none`, `money` (nominal per unit), atau `id_card` (penyewa menunjukkan KTP). App tidak menyimpan foto KTP dan tidak mengelola deposit. Pengaturannya dilakukan langsung antara owner dan penyewa.

---

## Kelola listing

| Aksi | Endpoint | Efek |
| --- | --- | --- |
| Ubah isi | [`/item/:id/update`](../api/item.md#post-itemidupdate) atau [`/property/:id/update`](../api/property.md#post-propertyidupdate) | Kirim seluruh field. Kategori tidak bisa diganti |
| Nonaktifkan atau aktifkan lagi | [`POST /listing/:id/status`](../api/listing.md#post-listingidstatus) | `inactive` hilang dari pencarian publik, tapi tetap ada di "Listing saya" |
| Hapus | [`DELETE /item/:id`](../api/item.md#delete-itemid) atau [`DELETE /property/:id`](../api/property.md#delete-propertyid) | Soft delete. Booking `pending` dibatalkan otomatis. Booking `confirmed` tetap ada |
| Lihat daftar sendiri | [`GET /listing/mine`](../api/listing.md#get-listingmine) | Termasuk yang `inactive` |

Endpoint ubah dan hapus memisahkan kategori. Kalau ID-nya milik kategori lain, server menjawab 404.

---

## Menerima dan memproses sewa

### Melihat permintaan masuk

[`GET /booking/incoming`](../api/booking.md#get-bookingincoming) menampilkan booking untuk semua listing milik owner, termasuk nama dan nomor WhatsApp penyewa.

Owner dikirimi email saat ada booking `pending` baru.

### Mengkonfirmasi

[`POST /booking/:id/confirm`](../api/booking.md#post-bookingidconfirm) hanya bisa dari `pending`, dan hanya dalam **24 jam** sejak booking dibuat.

- Setelah dikonfirmasi, stok tetap ditahan. Rekening owner tampil di booking penyewa, kalau owner sudah mengisinya.
- Kalau sudah lewat 24 jam, server membatalkan booking dan menjawab 409 `Permintaan sudah kedaluwarsa karena lewat 24 jam`.

Konfirmasi wajib di app. Owner tidak boleh hanya menyetujui lewat chat.

### Menandai selesai

[`POST /booking/:id/complete`](../api/booking.md#post-bookingidcomplete) hanya bisa dari `confirmed`. Setelah selesai, stok dilepas. Owner menandai saat barang sudah kembali.

### Membatalkan

[`POST /booking/:id/cancel`](../api/booking.md#post-bookingidcancel) bisa dilakukan owner dari `pending` atau `confirmed`. Stok dilepas.

### Pembayaran dan serah terima

Pembayaran dan serah terima diatur langsung dengan penyewa, lewat WhatsApp. Keterlambatan dan kerusakan juga diatur di luar app. App tidak menyimpan kesepakatan itu.

Teks yang tampil di halaman booking setelah konfirmasi (draft):

> Transfer hanya ke rekening yang tampil di aplikasi. Kalau owner mengirim rekening lewat chat, pastikan sama dengan yang tampil di aplikasi. Simpan bukti transfer dan kondisi barang saat serah terima.

---

## Yang belum ada untuk owner

- Endpoint untuk mengisi rekening (opsional, tidak memblokir posting).
- Notifikasi WhatsApp otomatis ke penyewa. Komunikasi memakai `wa.me`, jadi pesan dikirim owner sendiri.
- Teks Syarat dan Ketentuan `listing-v1`. Versi ini sudah dikirim client, tapi isinya belum ditulis.
