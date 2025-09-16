# Fun Team Vibes — Mentee & Mentor

Aplikasi web ringan bernuansa hiburan untuk mengenali persona permainanmu (mentee) dan membantu mentor menyusun komposisi tim yang seimbang.

## Fitur
- Mini-game intuitif (tanpa kuisioner klasik):
  - Drag & drop untuk mengurutkan prioritas
  - Slider alokasi waktu (wajib total 100%)
  - Pilih 2 kartu skenario
- Skoring ke 5 peran: Strategist, Executor, Communicator, Analyst, Innovator.
- Indikator “Koordinator Alami” (heuristik ringan dari kombinasi peran).
- Hasil ringkasan, rincian skor, dan tips kolaborasi.
- Kode persona (base64 JSON) untuk dibagikan ke mentor; tersimpan di localStorage.
- Toggle audio dan animasi transisi halus (CSS fade-in).
- Musik latar belakang ala game (aktif jika audio dinyalakan).

## Struktur
- `index.html` — Halaman game (mentee) bernuansa hiburan.
- `mentor.html` — Halaman terpisah untuk mentor (akses hanya via URL, tidak ada tombol menu di halaman utama).
- `src/script.js` — Logika game mentee (stages, scoring, hasil, share, audio, animasi).
- `src/mentor.js` — Logika mentor (decode kode, roster, algoritma matching, hasil & share konfigurasi tim).
- `src/styles.css` — Gaya responsif, komponen UI, micro-interactions, dan animasi.

## Cara Menjalankan
Tidak butuh server khusus—cukup buka `index.html` di browser modern. Bila browser menolak akses local file, gunakan server statis sederhana.

Contoh menjalankan server lokal (opsional):

- Dengan Python 3:

```pwsh
py -m http.server 8080
```

- Dengan Node (npx serve):

```pwsh
npx serve -l 8080
```

Lalu kunjungi http://localhost:8080

## Cara Pakai

Mentee (index.html):
- Masukkan nama, lalu mainkan mini-game:
	- Urutkan prioritas (drag & drop)
	- Alokasikan waktu hingga total 100%
	- Pilih 2 kartu skenario
- Lihat hasil (peran utama/sekunder, indikator koordinator, rekomendasi)
- Salin “Kode persona” untuk mentor
- Opsional: aktifkan Audio di header untuk SFX ringan dan musik latar belakang

Mentor (mentor.html):
- Akses hanya melalui URL langsung ke `mentor.html` (tidak ada tombol menu di halaman utama)
- Tempel “Kode persona” dari para mentee (satu per baris)
- Atur parameter: jumlah tim, ukuran tim (opsional)
- Opsional: tandai “Saya akan menjadi leader…” dan isi mini-quiz kesiapan
- Klik Analisis → tampil rekomendasi pembagian tim dan leader tiap tim
- Salin “Kode konfigurasi tim” untuk arsip atau dibagikan

## Skema Skoring (ringkas)
- Tiap interaksi (rank/slider/kartu) memberi bobot ke peran.
- Persentase dihitung dari total skor → profil utama & sekunder.
- Indikator “Koordinator Alami”: Strategist ≥ 22%, Communicator ≥ 18%, Analyst ≥ 12% (heuristik awal, bisa disesuaikan).

## Matching Tim (ringkas)

- Input: daftar kode profil mentee, parameter tim (jumlah, ukuran opsional), intent mentor memimpin, skor mini-quiz mentor (opsional)
- Algoritma: greedy untuk menyeimbangkan komposisi peran per tim
	- Urutkan mentee berdasarkan “dominance” (selisih skor top1-top2) → yang paling spesialis dialokasikan dulu
	- Untuk tiap mentee, pilih tim dengan saturasi role utama paling rendah (dan mempertimbangkan kapasitas)
	- Pilih leader per tim: skor = Strategist% + Communicator% + 0.5 × Analyst%
	- Jika mentor memilih memimpin dan skor mini-quiz ≥ 3.5, tim 1 leader = Mentor

Catatan: heuristik sederhana namun efektif untuk tim kecil. Anda dapat menyesuaikan bobot/syarat sesuai kebutuhan program.

## Lisensi
Proyek contoh — sesuaikan bebas sesuai kebutuhan.
