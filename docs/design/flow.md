# Desain: alur aplikasi

Dokumen ini menjelaskan alur yang dijalankan aplikasi: dari daftar akun sampai sewa selesai. Payload dan response tiap endpoint ada di [kontrak API](../api/README.md). Tabel dan relasinya ada di [skema database](../database/schema.md).

---

## Peran

| Peran | Bisa | Tidak bisa |
| --- | --- | --- |
| `seeker` (pencari) | Cari dan lihat listing, simpan listing, ajukan sewa, batalkan sewa sendiri | Memposting listing, mengkonfirmasi sewa |
| `owner` (pemilik) | Semua di atas, plus pasang, ubah, hapus, dan ubah status listing sendiri. Konfirmasi, batalkan, dan tandai selesai sewa untuk listing sendiri | Menyewa listing sendiri |

Satu akun punya satu `role`. User bisa berganti peran lewat [`POST /user/update-role`](../api/user.md#post-userupdate-role). Peran menentukan apa yang boleh dilakukan, bukan tampilan.

---

## Alur akun

### Daftar dan verifikasi email

1. Client memanggil [`POST /register`](../api/auth.md#post-register) dengan nama, email, password, dan opsional `role` dan `phone`.
2. Server menyimpan akun dengan `is_verified` = 0 dan mengirim OTP 6 digit ke email (berlaku 15 menit).
3. User memasukkan OTP. Client memanggil [`POST /verify-email`](../api/auth.md#post-verify-email).
4. Setelah berhasil, `is_verified` = 1. User lalu login.

Kalau email OTP gagal terkirim, akun tetap tersimpan. Client tidak boleh menyuruh register ulang (akan kena 409). Arahkan ke [`POST /resend-otp`](../api/auth.md#post-resend-otp).

### Login

1. Client memanggil [`POST /login`](../api/auth.md#post-login).
2. Kalau email belum diverifikasi, server mengirim ulang OTP dan menjawab 403. Client menampilkan layar input OTP.
3. Kalau berhasil, client menyimpan `session` (JWT) dan mengirimnya di header `x-access-token` untuk semua request berikutnya.

Login dibatasi 10 percobaan per 15 menit.

### Ganti peran

Owner baru bisa memposting setelah syarat di bawah terpenuhi. Ganti peran dilakukan lewat [`POST /user/update-role`](../api/user.md#post-userupdate-role).

### Hapus akun

[`DELETE /user/delete`](../api/user.md#delete-userdelete) adalah soft delete (`status` = 0). Token langsung ditolak setelah itu. Listing owner ini tidak lagi tampil di pencarian.

---

## Syarat owner memposting

Berlaku untuk barang dan properti. Server mengecek urutan ini dan mengembalikan pesan pertama yang gagal:

1. Akun berperan `owner`. Kalau tidak: 403 `Ubah akun ke mode pemilik untuk memposting barang`.
2. Nomor WhatsApp terisi di profil.
3. Rekening (`bank_name`, `bank_account_no`, `bank_account_name`) terisi.
4. Client mengirim `terms_accepted` = `true` dan `terms_version` = `listing-v1`.

Client sebaiknya menampilkan ketiga syarat pertama sebelum user mengisi form, supaya user tidak kehilangan isian di akhir.

---

## Alur pasang listing

1. **Upload foto.** Client meminta signature ke [`POST /upload/signature`](../api/upload.md#post-uploadsignature) dengan `type` = `listing`, lalu upload ke Cloudinary. Ulangi untuk setiap foto (1 sampai 8). Lihat [upload](../api/upload.md).
2. **Kirim data.** Pilih kategori:
   - Barang: [`POST /item`](../api/item.md#post-item), dengan `details` barang (merek, kondisi, deposit, pengambilan).
   - Properti: [`POST /property`](../api/property.md#post-property), dengan `details` properti (tipe, luas, titik lokasi, masa sewa minimal).
3. **Listing aktif.** Listing baru langsung `active` dan tampil di pencarian publik.
4. **Kelola.** Owner bisa:
   - Ubah isi: [`/item/:id/update`](../api/item.md#post-itemidupdate) atau [`/property/:id/update`](../api/property.md#post-propertyidupdate). Kategori tidak bisa diganti.
   - Nonaktifkan atau aktifkan lagi: [`POST /listing/:id/status`](../api/listing.md#post-listingidstatus). Listing `inactive` hilang dari pencarian publik, tapi tetap ada di "Listing saya".
   - Hapus: [`DELETE /item/:id`](../api/item.md#delete-itemid) atau [`DELETE /property/:id`](../api/property.md#delete-propertyid). Ini soft delete. Booking `pending` untuk listing ini dibatalkan otomatis. Booking `confirmed` tetap ada.

Endpoint untuk membaca (`/listing`, `/listing/mine`, `/listing/:id`) dipakai sama untuk kedua kategori. Endpoint ubah dan hapus memisahkan kategori. Kalau ID-nya milik kategori lain, server menjawab 404.

---

## Alur jelajah

1. Tamu bisa membuka [daftar listing](../api/listing.md#get-listing) dengan filter kategori, kota, kecamatan, dan kata kunci. Tidak perlu login.
2. Detail listing bisa dibuka tamu. Kalau user login, respons berisi `is_saved`.
3. Sebelum mengajukan sewa, client memanggil [`GET /listing/:id/availability`](../api/listing.md#get-listingidavailability) dengan rentang waktu dan jumlah unit. Respons berisi ketersediaan dan perkiraan harga.

Listing `inactive` tidak bisa dilihat tamu atau penyewa, dan dijawab 404.

---

## Alur simpan (favorit)

Pencari menyimpan listing lewat [`POST /listing/:id/save`](../api/saved.md#post-listingidsave), dan melihat daftarnya di [`GET /saved`](../api/saved.md#get-saved). Listing yang sudah `inactive` atau dihapus tidak muncul di daftar ini.

---

## Alur sewa (booking)

### Mengajukan sewa

1. Penyewa memilih rentang waktu dan jumlah unit, lalu melihat perkiraan harga dari availability.
2. Penyewa mengirim [`POST /booking`](../api/booking.md#post-booking) dengan `terms_accepted` = `true` dan `terms_version` = `booking-v1`.
3. Server memeriksa, di dalam satu transaksi dengan kunci pada listing:
   - Listing aktif dan penyewa bukan owner-nya.
   - Owner punya nomor WhatsApp.
   - Jumlah unit tidak melebihi stok, dengan menghitung booking `confirmed` dan `pending` yang belum kedaluwarsa.
   - Penyewa belum punya 3 booking `pending`, dan belum punya `pending` untuk listing yang sama.
   - Durasi memenuhi aturan: minimal 1 jam, maksimal 3 tahun. Properti juga harus memenuhi masa sewa minimal (6, 12, atau 24 bulan).
4. Booking dibuat `pending`. Stok ditahan. Owner dikirimi email.
5. Respons berisi `wa_url`. Client membuka link ini supaya penyewa bisa menghubungi owner lewat WhatsApp.

Pembayaran tidak lewat aplikasi. Penyewa membayar langsung ke owner. Rekening owner hanya ditampilkan ke penyewa setelah booking `confirmed`.

### Alur booking

```
pending ──► confirmed ──► completed
   │            │
   └────────────┴──► cancelled
```

| Status | Arti | Stok ditahan | Siapa mengubah |
| --- | --- | --- | --- |
| `pending` | Diajukan, menunggu owner | Ya | Dibuat penyewa |
| `confirmed` | Owner setuju | Ya | Owner, [`/confirm`](../api/booking.md#post-bookingidconfirm) |
| `cancelled` | Dibatalkan | Tidak | Penyewa atau owner, [`/cancel`](../api/booking.md#post-bookingidcancel). Atau otomatis |
| `completed` | Barang sudah kembali atau sewa selesai | Tidak | Owner, [`/complete`](../api/booking.md#post-bookingidcomplete) |

- Pembatalan dari `pending` atau `confirmed` diizinkan. Setelah `completed` atau `cancelled`, status tidak berubah lagi.
- `pending` kedaluwarsa setelah **24 jam**. Pengecekan dilakukan saat booking disentuh (dibuat, dicek ketersediaannya, atau dikonfirmasi owner). Kalau owner mencoba mengkonfirmasi booking yang sudah kedaluwarsa, server membatalkannya dan menjawab 409.
- Belum ada job terjadwal untuk membersihkan booking kedaluwarsa. Booking yang tidak disentuh tetap `pending` di database, tapi tidak menahan stok.

### Melihat booking

- Penyewa: [`GET /booking/mine`](../api/booking.md#get-bookingmine). Rekening owner ikut tampil hanya kalau booking `confirmed` atau `completed`.
- Owner: [`GET /booking/incoming`](../api/booking.md#get-bookingincoming). Data penyewa (nama dan WhatsApp) tampil di sini.

---

## Aturan harga

Perkiraan harga dihitung di server, dan dikirim sebagai `estimate` dari availability dan booking:

- Setiap satuan yang ditawarkan (jam, hari, minggu, bulan, tahun) dihitung. Jumlah satuan dibulatkan ke atas.
- Satuan dengan total terkecil dipilih.
- Satuan: jam = 1 jam, hari = 24 jam, minggu = 7 hari, bulan = 30 hari, tahun = 365 hari.
- Harga yang dipakai disalin ke booking, jadi perubahan harga listing setelahnya tidak mengubah booking yang sudah ada.

Perkiraan ini bukan harga final. Harga final disepakati langsung antara owner dan penyewa.

---

## Yang tidak ada di aplikasi

- Pembayaran dan pencairan dana.
- Notifikasi email ke penyewa saat status booking berubah. Saat ini hanya owner yang dikirimi email saat ada booking baru.
- Job terjadwal untuk membersihkan booking kedaluwarsa.
- Teks Syarat dan Ketentuan (`listing-v1` dan `booking-v1`). Versi ini sudah dikirim client, tapi isi teksnya belum ditulis.
- Paket sewa (beberapa barang dalam satu listing). Owner menulis paket di judul.
