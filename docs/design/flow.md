# Desain: alur aplikasi

Dokumen ini adalah ikhtisar alur aplikasi, dari daftar akun sampai sewa selesai. Alur dipisah menurut peran:

- [Alur seeker (penyewa)](flow-seeker.md): mencari, menyimpan, dan mengajukan sewa.
- [Alur owner (pemilik)](flow-owner.md): memasang listing, dan mengkonfirmasi atau menolak sewa.

Payload dan response tiap endpoint ada di [kontrak API](../api/README.md). Tabel dan relasinya ada di [skema database](../database/schema.md). Keputusan desain ada di [keputusan listing barang](listing-items.md).

---

## Peran

Setiap akun punya `role`: `seeker` (pencari) atau `owner` (pemilik). `role` menentukan tampilan aplikasi: menu dan layar yang muncul untuk pencari berbeda dengan untuk pemilik. `role` **tidak** dipakai untuk izin di server. Siapa pun yang sudah login bisa menyewa dan memposting, selama memenuhi syarat masing-masing alur.

| Aksi | Syarat | Alur |
| --- | --- | --- |
| Cari, lihat, dan simpan listing | Tidak perlu | [seeker](flow-seeker.md#mencari-listing) |
| Ajukan sewa | Login. Bukan pemilik listing tersebut | [seeker](flow-seeker.md#mengajukan-sewa) |
| Pasang, ubah, hapus, dan ubah status listing | Login, nomor WhatsApp, dan persetujuan `listing-v1` | [owner](flow-owner.md#syarat-sebelum-memposting) |
| Konfirmasi atau tandai selesai sewa | Hanya pemilik listing | [owner](flow-owner.md#menerima-dan-memproses-sewa) |
| Batalkan sewa | Penyewa atau pemilik listing | [seeker](flow-seeker.md#status-booking-dari-sisi-penyewa), [owner](flow-owner.md#membatalkan) |

---

## Alur akun

### Daftar dan verifikasi email

1. Client memanggil [`POST /register`](../api/auth.md#post-register) dengan nama, email, password, dan opsional `role` (default `seeker`) dan `phone`.
2. Server menyimpan akun dengan `is_verified` = 0 dan mengirim OTP 6 digit ke email (berlaku 15 menit).
3. User memasukkan OTP. Client memanggil [`POST /verify-email`](../api/auth.md#post-verify-email).
4. Setelah berhasil, `is_verified` = 1. User lalu login.

Kalau email OTP gagal terkirim, akun tetap tersimpan. Client tidak boleh menyuruh register ulang (akan kena 409). Arahkan ke [`POST /resend-otp`](../api/auth.md#post-resend-otp).

### Login

1. Client memanggil [`POST /login`](../api/auth.md#post-login).
2. Kalau email belum diverifikasi, server mengirim ulang OTP dan menjawab 403. Client menampilkan layar input OTP.
3. Kalau berhasil, client menyimpan `session` (JWT) dan mengirimnya di header `x-access-token` untuk semua request berikutnya.

Login dibatasi 10 percobaan per 15 menit.

### Lupa password

Belum ada alurnya. Tidak ada endpoint reset password lewat email. [`POST /user/update-password`](../api/user.md#post-userupdate-password) hanya bisa dipakai saat sudah login.

### Profil dan rekening

| Data | Endpoint | Keterangan |
| --- | --- | --- |
| Nama, email, nomor WhatsApp | [`POST /user/update`](../api/user.md#post-userupdate) | Nomor boleh dikosongkan. Kosong = tidak lagi bisa memposting |
| Password | [`POST /user/update-password`](../api/user.md#post-userupdate-password) | |
| Foto profil | [`POST /user/update-photo`](../api/user.md#post-userupdate-photo) | Lewat upload `profile` |
| Rekening (`bank_name`, `bank_account_no`, `bank_account_name`) | **Belum ada endpoint.** Opsional | Tidak wajib untuk posting. Kalau diisi, tampil di booking yang sudah `confirmed`. Lihat [alur owner](flow-owner.md#syarat-sebelum-memposting) |

### Hapus akun

[`DELETE /user/delete`](../api/user.md#delete-userdelete) adalah soft delete (`status` = 0). Token langsung ditolak setelah itu. Listing owner ini tidak lagi tampil di pencarian.

---

## Aturan harga

Perkiraan harga dihitung di server, dan dikirim sebagai `estimate` dari availability dan booking:

- Setiap satuan yang ditawarkan (jam, hari, minggu, bulan, tahun) dihitung. Jumlah satuan dibulatkan ke atas.
- Satuan dengan total terkecil dipilih.
- Satuan: jam = 1 jam, hari = 24 jam, minggu = 7 hari, bulan = 30 hari, tahun = 365 hari.
- Harga yang dipakai disalin ke booking, jadi perubahan harga listing setelahnya tidak mengubah booking yang sudah ada.

Perkiraan ini bukan harga final. Harga final disepakati langsung antara owner dan penyewa.

---

## Keputusan terbuka

1. **Rekening owner.** Perlu endpoint untuk mengisi rekening (opsional), misalnya lewat `POST /user/update` atau endpoint baru. Tidak lagi memblokir posting.
2. **Syarat dan ketentuan.** Teks `listing-v1` (owner) dan `booking-v1` (penyewa) belum ditulis. Sebaiknya ditinjau konsultan hukum sebelum rilis.

## Yang tidak ada di aplikasi

- Reset password lewat email.
- Endpoint untuk mengisi rekening owner.
- Pembayaran dan pencairan dana.
- Email ke penyewa saat status booking berubah.
- Job terjadwal untuk membersihkan booking kedaluwarsa.
- Paket sewa sebagai fitur terpisah. Owner menulis paket di judul.
