# ExamSync CBT — Aplikasi Ujian Online Perguruan Tinggi

Aplikasi CBT web full-stack berbasis **Laravel for Go** (`go.laravel.com`), **Inertia v3 + React 19 + TypeScript + Tailwind CSS v4**, dan **PostgreSQL**, mengikuti desain visual `risalah-dprd` (*Deep Forest Teal* `#0E4D45`, kanvas `#F5F6F1`, tipografi `Plus Jakarta Sans`).

## Fitur Utama

- **RBAC 3 Peran:** `superadmin`, `dosen`, dan `mahasiswa`.
- **Manajemen Kelas & Import Mahasiswa `.xlsx`:** Unduh template resmi, pratinjau validasi (*dry-run*), deteksi NIM duplikat, dan cetak kredensial akun.
- **Bank Soal (Satuan & Massal + Gambar):** Mendukung **7 tipe soal** (*Pilihan Ganda Tunggal*, *PG Kompleks*, *Pencocokan/Matching*, *Benar/Salah*, *Isian Singkat*, *Pengurutan*, dan *Esai*), gambar di soal maupun opsi (private authorized streaming), serta bulk upload `.xlsx` maupun bundel `.zip` (`soal.xlsx` + `images/`).
- **Sistem Paket Otomatis (Paket A, Paket B, hingga Paket E):** Dosen cukup unggah **1 Bank Soal**, lalu sistem otomatis mengacak nomor soal, urutan A/B/C/D, kolom kiri & kanan Pencocokan, dan urutan awal Pengurutan per paket dengan kunci jawaban kanonis 100% akurat.
- **Waktu Fleksibel & Kunci Submit Minimal:** Tiap ujian bebas diatur durasinya (misal 120 menit / 2 jam) beserta batas minimal submit (jika belum 2 jam, mahasiswa tidak dapat submit baik di UI maupun ditolak server Go, dan otomatis *auto-submit* saat waktu habis).
- **Exam Runner dengan Navigasi Soal di Sisi Kanan:** Peta nomor soal (misal 1–50) tampil di panel kanan dengan kode warna (*Dijawab*, *Ragu-ragu*, *Kosong*) dan filter cepat agar mahasiswa mudah mengerjakan soal termudah lebih dulu.
- **Analitik Nilai Superadmin (Per Grafik & Per Individu):** Histogram distribusi nilai, perbandingan antar kelas, perbandingan kesetaraan Paket A vs Paket B, analisis butir soal lintas paket, tren ujian, tabel nilai per individu, lembar jawaban detail, koreksi esai, serta export `.xlsx`.

## Menjalankan Secara Native (Lokal / macOS)

Pastikan **PostgreSQL 16+** berjalan dan database `examsync_cbt` sudah tersedia.

```bash
cd ~/Desktop/examsync-cbt

# 1. Migrasi & isi data demo (50 soal 7 tipe + gambar + Paket A/B + nilai demo)
go run . migrate --seed

# 2. Jalankan binary produksi native
./examsync-cbt

# Atau jalankan mode development (hot-reload Go + Vite)
npm run dev
```

Buka browser ke **`http://127.0.0.1:8000`**.

### Akun Demo Bawaan Seeder (Password: `password123`)

| Peran | NIM / Username | Keterangan |
| --- | --- | --- |
| Superadmin CBT | `superadmin` | Akses penuh (Import `.xlsx`, Analitik Grafik & Individu, Semua Modul) |
| Dosen Pengampu | `dosen1` | Bank Soal, Paket A/B, Monitor Live, Koreksi Esai |
| Mahasiswa TI-2024-A | `2024010001` | Belum mulai UAS 50 soal → otomatis dapat **Paket A** |
| Mahasiswa TI-2024-A | `2024010002` | Belum mulai UAS 50 soal → otomatis dapat **Paket B** |
| Mahasiswa TI-2024-A | `2024010003` | Sudah menyelesaikan ujian (tersedia di Analitik & Koreksi Esai) |

## Pengujian Otomatis

```bash
go test -v ./...
npm run types:check
npm run build
```
