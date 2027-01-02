# Desain: Listing Alat (Items)

Status: **Diimplementasi (v1), lalu diperluas.** Ini adalah keputusan awal. Kondisi terbaru ada di [alur aplikasi](flow.md) dan [skema database](../database/schema.md). Bagian 3 (skema), 7 (endpoint), dan 9 (rencana migrasi) di bawah sudah usang. Rekening owner sekarang opsional, bukan syarat posting.

Dokumen ini mendeskripsikan aturan untuk menyewakan alat dan barang (kamera, kompor, scaffolding, dan sejenisnya) di Sewara. Properti (rumah dan ruko) sekarang juga disimpan di tabel `listings`, dengan detail di `property_details`.

Prinsip utama: **app dibuat sederhana.** Sewara hanya mempertemukan owner dan penyewa. Pembayaran, serah terima, dan keterlambatan diurus langsung di antara keduanya, lewat WhatsApp.

---

## 1. Gambaran umum

Satu tabel induk `listings` menyimpan data yang sama untuk semua kategori. Data khusus setiap kategori disimpan di tabel detail, dengan relasi satu-satu ke `listings`.

```
listings (1) ──── (0..1) item_details
    │
    └──── (many) bookings
```

Kategori baru di masa depan cukup menambah tabel detail baru. Tabel `listings` tidak perlu diubah.

Alur utama:
1. Owner memposting barang dengan harga per jam, harian, mingguan, dan/atau bulanan.
2. Penyewa memilih barang, tanggal, dan jam. App menampilkan **estimasi** total.
3. Penyewa mengajukan booking. Booking berstatus `pending`, dan WhatsApp terbuka dengan pesan yang sudah terisi.
4. Owner mengkonfirmasi di app dalam 24 jam. Setelah itu, nomor rekening owner tampil di booking penyewa.
5. Pembayaran, serah terima, dan keterlambatan diatur langsung lewat WA.
6. Owner menandai booking `completed` setelah barang kembali.

---

## 2. Keputusan desain

| Topik | Keputusan | Alasan |
| --- | --- | --- |
| Satu tabel untuk semua kategori | `listings` induk + tabel detail per kategori | Pencarian, foto, favorit, dan pemilik tidak perlu logika terpisah |
| Kolom `category` | `VARCHAR(20)`, divalidasi di kode | Kategori baru tidak perlu `ALTER` di tabel induk |
| Satuan harga | Owner mengisi **jam, harian, mingguan, dan/atau bulanan** | Penyewa bisa memilih yang sesuai |
| Estimasi harga | Otomatis memilih satuan **termurah** yang tersedia | Lihat bagian 6 |
| Pembayaran | **Langsung ke owner, di luar app** | App tidak memegang uang |
| Keterlambatan | Diatur antara owner dan penyewa, di luar app | Tidak ada aturan denda di app |
| Paket | Owner memposting paket sebagai listing biasa | Menghindari komposisi stok |
| Pemilik sekaligus penyewa | **Diizinkan.** Yang dilarang: menyewa listing sendiri | Akun tidak perlu dipisah |
| Jumlah unit | `stock` per listing, default `1` | Satu listing bisa berisi banyak unit |
| Waktu booking | `DATETIME`, bukan `DATE` | Sewa per jam didukung |
| Zona waktu | Semua `DATETIME` disimpan dalam **UTC** | Konsisten dan tidak tergantung zona server |
| Ketersediaan | Dihitung dari `stock` dikurangi booking aktif yang beririsan waktunya | Tidak perlu status ketersediaan terpisah |
| Konkurensi booking | Transaksi dengan `SELECT ... FOR UPDATE` pada baris `listings` | Mencegah double booking |
| Konfirmasi booking | **Wajib di app**, oleh owner, dalam 24 jam | Satu sumber status. Tidak tergantung chat |
| Komunikasi | **WhatsApp** via `wa.me` | Kolom `users.phone` sudah ada |
| Notifikasi owner | Email, plus WA dari pesan penyewa | WA otomatis dari sistem butuh WhatsApp Business API |
| Deposit | Opsional, per listing: `none`, `money`, atau `id_card`. Hanya dicatat | Tidak dikelola app |
| Foto KTP | **Tidak disimpan** di app | Data pribadi yang dilindungi (UU PDP) |

---

## 3. Skema tabel

### 3.1 `listings`

Data induk untuk semua kategori.

| Kolom | Tipe | Null | Keterangan |
| --- | --- | --- | --- |
| `id` | INT AUTO_INCREMENT | Tidak | Primary key |
| `user_id` | INT | Tidak | Pemilik listing, FK ke `users.id` |
| `category` | VARCHAR(20) | Tidak | Contoh: `item`. Nilai valid ditentukan di kode |
| `title` | VARCHAR(150) | Tidak | Judul, boleh menyebut paket. Contoh: "Paket kamera + tripod + lampu" |
| `description` | TEXT | Ya | Deskripsi bebas, termasuk syarat pemakaian |
| `photos` | JSON | Tidak | URL Cloudinary berurutan, foto pertama = cover. 1 sampai 8 foto |
| `price_hour` | BIGINT UNSIGNED | Ya | Harga per jam per unit, dalam Rupiah |
| `price_day` | BIGINT UNSIGNED | Ya | Harga per hari per unit |
| `price_week` | BIGINT UNSIGNED | Ya | Harga per minggu per unit |
| `price_month` | BIGINT UNSIGNED | Ya | Harga per bulan per unit |
| `stock` | SMALLINT UNSIGNED | Tidak | Jumlah unit yang bisa disewa. Default `1`, minimal `1` |
| `province_id` | VARCHAR(2) | Ya | Kode BPS provinsi |
| `province` | VARCHAR(100) | Ya | Nama provinsi |
| `city_id` | VARCHAR(4) | Ya | Kode BPS kota/kabupaten |
| `city` | VARCHAR(100) | Ya | Nama kota/kabupaten |
| `district_id` | VARCHAR(7) | Ya | Kode BPS kecamatan |
| `district` | VARCHAR(100) | Ya | Nama kecamatan |
| `address` | TEXT | Ya | Alamat lokasi barang diambil atau diserahkan |
| `status` | ENUM('active', 'inactive') | Tidak | Default `active`. Owner bisa menonaktifkan sementara |
| `created_at` | DATETIME | Tidak | Default `CURRENT_TIMESTAMP` |
| `updated_at` | DATETIME | Tidak | Default `CURRENT_TIMESTAMP ON UPDATE` |
| `terms_version` | VARCHAR(20) | Ya | Versi disclaimer yang disetujui owner saat posting |
| `terms_accepted_at` | DATETIME | Ya | Waktu owner menyetujui |
| `deleted_at` | DATETIME | Ya | Soft delete |

Validasi:
- Minimal satu dari `price_hour`, `price_day`, `price_week`, `price_month` harus diisi.
- Owner wajib sudah mengisi rekening dan nomor WA (lihat bagian 9) sebelum bisa memposting.

Indeks yang diusulkan:
- `(category, status, deleted_at, city_id, created_at)` untuk halaman pencarian
- `(user_id, deleted_at)` untuk daftar listing milik owner

### 3.2 `item_details`

Data khusus alat. Satu baris per listing dengan kategori `item`.

| Kolom | Tipe | Null | Keterangan |
| --- | --- | --- | --- |
| `listing_id` | INT | Tidak | Primary key, FK ke `listings.id` ON DELETE CASCADE |
| `brand` | VARCHAR(100) | Ya | Merek |
| `model` | VARCHAR(100) | Ya | Model atau tipe |
| `item_condition` | ENUM('new', 'good', 'fair') | Tidak | Baru, baik, atau layak pakai. Diberi nama ini karena `CONDITION` adalah kata kunci SQL |
| `deposit_type` | ENUM('none', 'money', 'id_card') | Tidak | Default `none`. Hanya informasi untuk penyewa |
| `deposit_amount` | BIGINT UNSIGNED | Ya | Nominal deposit per unit, hanya jika `deposit_type = money` |
| `delivery` | ENUM('pickup', 'delivery', 'both') | Tidak | Ambil sendiri, diantar, atau keduanya |
| `notes` | TEXT | Ya | Kelengkapan, aturan pemakaian, atau catatan lain |

### 3.3 `bookings`

Satu baris per permintaan sewa.

| Kolom | Tipe | Null | Keterangan |
| --- | --- | --- | --- |
| `id` | INT AUTO_INCREMENT | Tidak | Primary key |
| `code` | VARCHAR(12) | Tidak | Kode booking yang ditampilkan ke user dan dikirim di WA. Unik |
| `listing_id` | INT | Tidak | FK ke `listings.id` |
| `user_id` | INT | Tidak | Penyewa, FK ke `users.id` |
| `quantity` | SMALLINT UNSIGNED | Tidak | Jumlah unit yang diminta. Minimal `1` |
| `start_at` | DATETIME | Tidak | Mulai sewa, UTC |
| `end_at` | DATETIME | Tidak | Selesai sewa, UTC. Harus lebih besar dari `start_at` |
| `estimate_unit` | ENUM('hour', 'day', 'week', 'month') | Tidak | Satuan yang dipakai untuk estimasi |
| `estimate_count` | SMALLINT UNSIGNED | Tidak | Jumlah satuan, hasil pembulatan ke atas |
| `estimate_price` | BIGINT UNSIGNED | Tidak | Harga per satuan saat booking dibuat |
| `estimated_total` | BIGINT UNSIGNED | Tidak | `estimate_price x estimate_count x quantity` |
| `deposit_type` | ENUM('none', 'money', 'id_card') | Tidak | Salinan dari listing saat booking dibuat |
| `status` | ENUM('pending', 'confirmed', 'cancelled', 'completed') | Tidak | Lihat bagian 5 |
| `terms_version` | VARCHAR(20) | Ya | Versi disclaimer yang disetujui penyewa |
| `terms_accepted_at` | DATETIME | Ya | Waktu penyewa menyetujui |
| `created_at` | DATETIME | Tidak | Default `CURRENT_TIMESTAMP` |
| `updated_at` | DATETIME | Tidak | Default `CURRENT_TIMESTAMP ON UPDATE` |

Indeks yang diusulkan:
- `(listing_id, status, start_at, end_at)` untuk cek ketersediaan
- `(user_id, created_at)` untuk riwayat sewa penyewa
- `(code)` unik

Rentang waktu memakai setengah terbuka: `[start_at, end_at)`.

### 3.4 Tambahan di `users`

| Kolom | Tipe | Null | Keterangan |
| --- | --- | --- | --- |
| `bank_name` | VARCHAR(50) | Ya | Nama bank |
| `bank_account_no` | VARCHAR(30) | Ya | Nomor rekening |
| `bank_account_name` | VARCHAR(100) | Ya | Nama pemilik rekening |

`users.phone` sudah ada (migrasi 003) dan dipakai untuk WA.

Nomor rekening adalah data sensitif. Hanya ditampilkan ke penyewa setelah booking miliknya `confirmed`, dan tidak pernah ikut di endpoint publik.

---

## 4. Aturan ketersediaan

Sebuah rentang `[S, E)` tersedia untuk listing `L` dengan `quantity` yang diminta jika:

```
L.stock - SUM(b.quantity WHERE b.listing_id = L.id
                            AND b.status IN ('pending', 'confirmed')
                            AND b.start_at < E
                            AND b.end_at > S)
  >= quantity
```

Booking `pending` yang sudah lebih dari 24 jam dianggap `cancelled` dan tidak dihitung (lihat bagian 5).

### Konkurensi

Saat membuat booking, server harus:
1. Memulai transaksi.
2. Mengunci baris `listings` dengan `SELECT ... FOR UPDATE`.
3. Menghitung ketersediaan seperti di atas.
4. Menyimpan booking jika cukup, lalu commit.

Implementasi harus diuji dengan dua request paralel.

### Batas booking `pending`

Untuk mencegah booking palsu yang menahan stok:
- Satu penyewa maksimal **3 booking `pending`** sekaligus.
- Satu penyewa hanya boleh punya satu `pending` untuk listing yang sama.

Angka ini usulan dan bisa diubah.

---

## 5. Alur status

```
pending ──► confirmed ──► completed
   │            │
   └────────────┴──► cancelled
```

- **`pending`**: dibuat penyewa. Menahan stok. Owner diberi email. Otomatis `cancelled` jika tidak dikonfirmasi dalam **24 jam**.
- **`confirmed`**: owner setuju di app. Menahan stok. Rekening owner tampil di booking penyewa. Pembayaran dan serah terima diatur lewat WA.
- **`cancelled`**: dibatalkan penyewa, owner, atau kedaluwarsa. Stok dilepas.
- **`completed`**: owner menandai barang sudah kembali. Stok dilepas.

Pengecekan 24 jam dilakukan saat booking baru dibuat, saat ketersediaan dicek, dan saat owner mencoba mengkonfirmasi. Scheduled function di Netlify untuk membersihkan booking kedaluwarsa **belum dibuat**, dan bisa ditambahkan nanti.

---

## 6. Estimasi harga

Estimasi hanya perkiraan untuk penyewa. Harga final disepakati langsung dengan owner.

Durasi dihitung dari `end_at - start_at`. Untuk setiap satuan yang diisi owner, jumlah satuan dibulatkan ke atas:

| Satuan | Jumlah satuan | Konversi |
| --- | --- | --- |
| `hour` | `ceil(durasi dalam jam)` | 1 jam |
| `day` | `ceil(durasi dalam jam / 24)` | 1 hari = 24 jam |
| `week` | `ceil(durasi dalam hari / 7)` | 1 minggu = 7 hari |
| `month` | `ceil(durasi dalam hari / 30)` | 1 bulan = 30 hari |

Estimasi dihitung untuk setiap satuan yang diisi owner, lalu dipilih yang **termurah**:

```
estimate = min over {hour, day, week, month} yang tidak kosong of:
             price_unit x ceil(durasi / konversi_unit) x quantity
```

Contoh, owner mengisi harian Rp 150.000 dan mingguan Rp 700.000, penyewa 3 hari:
- Harian: 3 x Rp 150.000 = Rp 450.000
- Mingguan: 1 x Rp 700.000 = Rp 700.000
- Estimasi yang ditampilkan: **Rp 450.000 (3 hari)**

Batasan v1: satuan tidak dicampur, jadi tidak ada kombinasi seperti "1 minggu + 2 hari". Kalau kebutuhannya muncul, bisa ditambahkan nanti.

Estimasi disimpan di booking (`estimate_unit`, `estimate_count`, `estimate_price`, `estimated_total`), supaya tidak berubah jika owner mengubah harga setelahnya.

---

## 7. Endpoint yang diusulkan

Semua path relatif terhadap base URL API. Belum diimplementasi.

| Method | Path | Auth | Keterangan |
| --- | --- | --- | --- |
| POST | `/listing` | Ya | Buat listing. Hanya jika rekening dan nomor WA owner sudah terisi |
| GET | `/listing` | Opsional | Daftar listing aktif. Filter: `category`, `city_id`, `district_id` |
| GET | `/listing/:id` | Opsional | Detail listing. Tidak menampilkan rekening owner |
| GET | `/listing/mine` | Ya | Daftar listing milik owner |
| POST | `/listing/:id/update` | Ya | Ubah listing. Hanya pemilik |
| POST | `/listing/:id/status` | Ya | Ubah `status` ke `active` atau `inactive` |
| DELETE | `/listing/:id` | Ya | Soft delete |
| GET | `/listing/:id/availability` | Tidak | Query: `start_at`, `end_at`, `quantity`. Mengembalikan `available`, `estimate_unit`, `estimate_count`, `estimate_price`, dan `estimated_total` |
| POST | `/booking` | Ya | Buat booking `pending`. Menolak jika `user_id` = pemilik listing atau melewati batas `pending`. Mengembalikan `code` dan `wa_url` |
| GET | `/booking/mine` | Ya | Riwayat sewa penyewa. Rekening owner hanya muncul jika `confirmed` |
| GET | `/booking/incoming` | Ya | Permintaan masuk ke listing milik owner |
| POST | `/booking/:id/confirm` | Ya | Owner menyetujui. Hanya dari `pending` |
| POST | `/booking/:id/cancel` | Ya | Penyewa atau owner membatalkan |
| POST | `/booking/:id/complete` | Ya | Owner menandai barang sudah kembali. Hanya dari `confirmed` |

### Format `wa_url`

```
https://wa.me/<phone owner>?text=<pesan terisi>
```

Pesan terisi, contoh:
> Halo, saya tertarik menyewa "Kamera Canon EOS R6" untuk 3 hari (12–14 Januari). Kode booking: SWR-7F3K2A. Mohon konfirmasinya ya.

Nomor WA owner baru terbuka setelah booking dibuat, karena penyewa yang memulai chat.

---

## 8. Disclaimer dan persetujuan

App hanya mempertemukan owner dan penyewa. Tidak ada uang yang melewati app. Karena itu, app perlu jelas menyatakan posisinya, dan meminta persetujuan dari kedua pihak.

### Saat owner memposting listing

Checkbox wajib sebelum tombol "Pasang Listing":

> ☐ Saya setuju bahwa pembayaran, serah terima, dan pengembalian barang dilakukan langsung antara saya dan penyewa. Sewara hanya menyediakan tempat untuk memasang listing dan tidak bertanggung jawab atas transaksi, kerusakan, kehilangan, atau penipuan yang terjadi di luar aplikasi.

### Saat penyewa mengajukan booking

Teks di atas tombol "Ajukan & Chat Owner":

> Sewara hanya mempertemukan Anda dengan owner. Pembayaran dilakukan langsung ke owner, dan Sewara tidak menerima atau menyimpan uang Anda. Sebelum menyewa, periksa kondisi barang dan pastikan kesepakatan harga, durasi, deposit, dan pengembalian lewat WhatsApp. Sewara tidak bertanggung jawab atas kerugian yang timbul dari transaksi di luar aplikasi.
>
> ☐ Saya memahami dan setuju.

### Saat booking dikonfirmasi owner

Tampil di halaman booking penyewa, di bawah rekening owner:

> Transfer hanya ke rekening di atas. Simpan bukti transfer dan kondisi barang saat serah terima.

### Catatan

- Disclaimer ini membantu memperjelas posisi app, tapi **tidak sepenuhnya menghilangkan tanggung jawab** jika app terbukti ikut terlibat dalam transaksi. Sebaiknya ada Syarat dan Ketentuan yang ditinjau oleh konsultan hukum sebelum rilis.
- Persetujuan disimpan dengan waktu dan versi teksnya, supaya bisa dibuktikan kemudian. Untuk itu perlu kolom tambahan di `listings` atau tabel `consents`. Ini belum dimasukkan ke skema.

---

## 9. Rencana migrasi

Migrasi baru, dijalankan lewat `npm run migrate`:

| File | Isi |
| --- | --- |
| `009_create_listings.sql` | Tabel `listings` dan indeksnya |
| `010_create_item_details.sql` | Tabel `item_details` |
| `011_create_bookings.sql` | Tabel `bookings` dan indeksnya |
| `012_add_bank_to_users.sql` | Kolom rekening di `users` |

Catatan TiDB: karena `009`–`011` memakai `CREATE TABLE`, aturan "jangan `AFTER` atau `KEY` ke kolom yang ditambahkan di statement yang sama" tidak berlaku. Untuk `012` yang memakai `ALTER TABLE`, tambahkan kolom dengan `ALTER` terpisah jika memakai `AFTER`.

Tabel `properties` tidak dipindah di tahap ini.

---

## 10. Di luar cakupan

- Pembayaran di dalam app, dan pembayaran otomatis ke owner.
- Denda keterlambatan dan deposit yang dihitung otomatis.
- Penyimpanan foto KTP.
- Chat in-app.
- Notifikasi WA otomatis dari sistem.
- Ulasan dan rating.
- Ongkos kirim atau antar.
- Komposisi paket (`package_items`).
- Kombinasi satuan dalam satu estimasi.
- Pemindahan data `properties` ke `listings`.
- Pencarian teks bebas.
- Persetujuan yang tersimpan dengan versi teks (lihat bagian 8).

---

## 11. Status dan pertanyaan terbuka

### Sudah diputuskan

- Batas booking `pending`: 3 per penyewa, dan 1 per listing.
- Persetujuan disimpan sejak v1 dengan versi dan waktu, di `listings` dan `bookings`.
- Migrasi `009`–`012` sudah dibuat dan diuji di database uji kosong.

### Belum diputuskan

1. Siapa yang menyiapkan Syarat dan Ketentuan, dan kapan ditinjau sebelum rilis?
