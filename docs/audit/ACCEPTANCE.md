# Matriks penerimaan dan status audit

Developer: Rama Armytha (Rama-X2). GPLv3. Tanggal: 21 November 2026.

## 2.3.7 desktop selection and drag behavior

- [DONE] In Studio and Quick Control, mouse selection and Ctrl+A over display text leave the document selection empty. Native drag starts are canceled. Ctrl+A selects the preset name inside its input. Gain keyboard adjustments and moving EQ points with the mouse still work. Tested with an isolated profile.
- [DONE] Repeated the cross-chart drag in the packaged x64 executable. Both the portable and installed builds passed offline acceptance. NSIS upgrade, reinstall and uninstall passed. The staged release files match the rebuilt packages.

## 2.3.7 profile switching and USB notifications

- [DONE] On a physical DAC reporting JadeAudio JA11, Quick Control selected USER2 through USER5 and the device reported flat bands for each new profile. Editing USER2 to -2 dB in Studio reached the DAC and survived switching away and back. Returning to USER1 restored the five original filters and the 12 dB preamp, verified by hardware readback.
- [DONE] Withdrawing and restoring HID device visibility exercised both connection notifications. The test kept the physical cable plugged in.
- [DONE] The portable ZIP and extracted installer payload passed offline startup, restart, Quick Control, simulator, worker and DPAPI checks. Git object integrity, both artifacts' hashes and the checksums of all 9,122 bundled curve records passed.
- [DONE] NSIS upgraded a seeded 2.3.6 profile to 2.3.7, installed both shortcuts and passed installed offline smoke, same-version reinstall and uninstall.

## 2.3.7 dropdown alignment

- [DONE] Electron layout checks passed at 800 x 580, 960 x 700, 1240 x 800, maximized and full screen. Checked both Studio themes, the compact band pager, keyboard format selection, restoration of the native high-contrast indicator, Settings, Account and Quick Control. Inspected rendered crops of Choose profile and FiiO JSON.
- [DONE] Typecheck, 42 unit tests and source hygiene passed. Both release hashes and the upload copies matched. Extracted portable and installed offline tests passed with disposable profiles. NSIS upgrade from 2.3.6, shortcuts, reinstall and uninstall passed.

## 2.3.6 factory preset removal

- [DONE] tests/persistence.test.ts exercised individual and bulk removal, storage reload and restoration. A personal profile named Neutral retained its five bands and its favorite entry. The selected hardware preset and gain remained intact.
- [DONE] scripts/quick-dismiss-qa.mjs and scripts/packaged-smoke.mjs exercised the new controls in the unpacked x64 app. A factory preset removed in Quick Control disappeared in Studio. Studio restored it, removed it again and the choice persisted after restart. Bulk removal kept the personal preset visible and restoration brought the factory collection back.
- [DONE] Typecheck, source hygiene, all 42 unit tests and Electron layout QA passed.
- [DONE] The fresh portable ZIP and installed app passed shared preset removal, restore and offline restart. The NSIS upgrade from v2.3.5 preserved the seeded preset. Reinstall, uninstall, x64 architecture, offline curve checksums and the upload folder SHA-256 checks passed.

## 2.3.5 preset cleanup, navigation and account privacy

- [DONE] The Quick Control test cleared the picker, restored one personal preset and restored the full library. The dispatcher regression checked that clearing the list preserved the saved library and the active DAC preset. The Studio test filtered out factory cards and cancelled a named deletion.
- [DONE] Typecheck, source hygiene and 41 unit tests passed. The Electron layout check passed from 800 x 580 through 1920 x 1080.
- [DONE] Fresh Windows x64 portable and installed profiles started signed out with only factory presets. Both passed offline restart and DPAPI checks. The ZIP inventory and the installed files were checked for personal data. The NSIS upgrade from v2.3.4, reinstall and uninstall passed. Both upload copies matched the SHA-256 release manifest.
- [WAITING_USER_LIVE_LOGIN] The distribution checks use fresh Windows app profiles. A live FiiO sign-in and cross-laptop session test were outside this run.

## 2.3.4 Quick Control library and wallpaper removal

- [DONE] Fresh Windows x64 portable ZIP passed offline startup and restart. Quick Control created a named copy of the Studio EQ and a flat five-band preset. The UI tests exercised cancelling and confirming deletion, updating the Studio preview, and hiding and restoring a factory preset.
- [DONE] The two-window test imported a real PNG and verified that clearing Studio removed the background in both linked windows. With independent themes, clearing Quick Control preserved the Studio background. The cleared settings and personal library survived restart.
- [DONE] All 40 unit tests, typecheck and layout tests passed. The release verifier checked AMD64, both artifact checksums and 9,122 source curve checksums. Hardware controls in this run used the simulator.
- [DONE] The per-user NSIS installer preserved a seeded v2.3.3 profile on upgrade. Installed Quick Control and wallpaper tests passed, followed by restart, same-version reinstall and uninstall. The installer test checked shortcut targets and cleanup.

## 2.3.3 profile controls

- [DONE] The dispatcher regression covers a saved USER2 to USER1 round trip with the original five bands, an empty profile, offline selection, queued selections and a failed write. The packaged Studio and Quick Control tests exercise copying to a different profile, switching from each window and matching the selected preset.
- [DONE] Electron layout checks passed from 800 x 580 to fullscreen. Devices had zero horizontal overflow at the minimum and fullscreen sizes.
- [DONE] Fresh portable ZIP and installed x64 builds passed offline startup, restart, Quick Control synchronization, fitting and DPAPI. NSIS passed upgrade from 2.3.2, reinstall and uninstall. Both SHA-256 hashes matched the release manifest.
- [WAITING_USER_HARDWARE_TEST] The JM12/JA11 was absent from the Windows device list during this run. On the physical DAC, switch between two saved profiles, return to USER1, and compare preamp and all five bands with a fresh read. Select an empty profile and check that the playing EQ stays the same.

Tabel berikut mempertahankan bukti awal dan kriteria yang disetujui pada audit 21 November. Hasil pengujian rebuild dicatat setelah tabel.

| Area | Bukti saat ini | Uji penerimaan sebelum dinyatakan selesai |
| --- | --- | --- |
| Backup | Branch legacy dan branch kerja sudah diverifikasi | Backup tetap menunjuk 9a6b421; main tidak ditulis ulang. |
| Startup offline | Snapshot web portabel lengkap, tetapi mempunyai 7 PNG salah isi | First run dan restart tanpa jaringan, no-DAC; shell segera tampil, tidak blank/loading tak berujung/toast koneksi. |
| Device identity | Vendor filters, nama produk, report IDs; Usage belum diketahui | Capture VID/PID/interface/Usage/length/firmware; negatif untuk USB non-FiiO, bootloader, audio-only collection, nama generik. |
| Auto-connect | Legacy mempunyai false-positive paths | Ready hanya setelah open/probe; unplug saat read/write membatalkan sesi; tidak ada query saat absent; dua DAC tidak tertukar. |
| PEQ/GEQ | Generic frame, filter enum, model ranges dan serial 31-band ditemukan | Fixture encode/decode, malformed CRC/length, range/NaN, band count, filter type, bypass dan readback per model. |
| Global gain | Generic command 0x17; K17/K19 mempunyai batas berbeda | +/-12 hanya jika capability mengizinkan; test signed encoding, readback dan persistence. |
| Anti-clipping | Kebijakan host; paritas hardware belum terbukti | Uji stacked filters, sample rates, response peaks, headroom dan batas preamp; tidak merusak preset asli. |
| DAC filter | Generic 0x04 dan enum Android berbeda antar model | Enum per chip/firmware, ACK/readback dan unavailable state. |
| Gain Low/Mid/High/Ultra | Label/setting Android; mapping per model belum lengkap | Command/capability per model, jangan memberi mode yang tidak didukung hardware. |
| UAC 1.0/2.0 | Android UI/resource evidence | Re-enumeration dan permission recovery; audio kembali; preset tidak hilang; firmware-specific behavior. |
| Balance | Generic 0x07; encoding L/R ditemukan | Left/right/center, signed values dan readback per model. |
| Max volume / steps | Max volume 0x01; step mapping belum lengkap | Batas per model dan interaksi mute/current volume; jangan samakan volume Windows dengan DAC. |
| DRE / Class AB-H | Resource dan keluarga kontrol berbeda | Telusuri call graph/bytes, test supported firmware, state round-trip. |
| SPDIF / car mode | Resource Android tersedia | Model/transport-specific command dan readback; bukan sekadar UI toggle. |
| LED / screen | Brightness 0x06, orientation 0x10, juga schema khusus model | Batas nilai per perangkat, tema tidak memengaruhi hardware setting. |
| Button / inline control | Android UI dan controller model-specific | Pemetaan per model, rollback/readback, reconnect. |
| Device info / firmware check | Generic 0x0B dan katalog firmware terenkripsi | Identity/model/version valid, offline cached metadata, tidak pernah flash saat check. |
| Auth | Grant/captcha/user-info statis; tidak ada akun yang digunakan | Login akun nyata dengan captcha server; restart online/offline; expired/revoked token; logout menghapus token dan memisahkan cache akun. |
| Secret persistence | Legacy localStorage, belum ada vault yang diverifikasi | Token terenkripsi DPAPI, tidak ada token/password di renderer/log/installer. |
| Community / official | Endpoint dan encryption call-sites ditemukan | Pagination/search/download ke lokal; exact schema per device; offline cache tampil. |
| Cloud writes | Endpoint add/update/delete ditemukan, tidak dipanggil | Akun uji dengan preset disposable; duplicate timeout/retry, konflik, delete eksplisit, server readback. |
| Auto-EQ catalogue | GET 200: 4.544 measurement, 4.578 target | List/detail completeness, missing curve, checksum, restart/resume, stale refresh. |
| Auto-EQ offline | Cache detail belum lengkap, solver lokal belum ada | Fitting fixture dibanding hasil resmi, kurva/preamp/error tercatat, tidak pernah synthetic success. |
| Preset formats | Belum diaudit round-trip lengkap | Golden samples semua format; parameter/unit/bypass/preamp; reject malformed/unsupported; approximate conversion diberi label. |
| Hotkeys | Legacy hanya mendaftarkan satu global hotkey pada jalur utama | Favorites 1..9, next/prev, EQ, mute, gain, flyout/Studio; collision/customization; minimized dan aplikasi/game foreground. |
| Quick Control | Legacy UI terpisah dan state belum authoritative | State sama dengan Studio; theme/accent independen; DPI/multi-monitor/taskbar; no-DAC controls. |
| Wallpaper / appearance | Legacy injection | Light/dark di semua komponen; wallpaper/blur/accent tersimpan; input tetap bisa diseleksi; logo/avatar/image fallback valid. |
| Bahasa / zero emoji | Legacy vendor masih cn | Seluruh authored runtime string en/id, default en, tidak ada emoji; error server dipetakan; immutable forensic files tidak dibundel. |
| x64 / ia32 portable | Skrip lama ada, build baru belum dibuat | Clean runtime download/checksum, kedua EXE benar arsitektur, folder/ZIP bisa jalan offline, data survive restart. |
| x64 / ia32 NSIS | Konfigurasi lama ada, installer baru belum dibuat | Install standard user, shortcuts/startup, upgrade, uninstall behavior, offline startup pada masing-masing arsitektur. |
| Attribution / Git | Atribusi saat ini dipertahankan | Package/About/footer/README/LICENSE sesuai; perubahan terstruktur di branch baru, backup tidak disentuh. |

## Pemeriksaan yang sudah dijalankan

- Membaca status, histori dan tree Git lokal; mengambil remote main tanpa merge.
- Membuat/memeriksa backup `backup/legacy-local-9a6b421` dan branch kerja.
- Menghitung hash seluruh file portabel; 104/104 file web sama dengan commit `2e08d80`.
- Memvalidasi magic PNG portabel dan menemukan tujuh file HTML.
- Mengekstrak inventory/hash APK, DEX string tables, string libapp dan resource Android.
- Dekompilasi DEX parsial dengan JADX; log mencatat 42 error. Ekspor resource selesai.
- Mengumpulkan 58 nama katalog Android, 40 nilai enum web, filter USB dan kandidat endpoint beserta provenance.
- Memeriksa 256 entri tabel CRC melawan implementasi bitwise independen dan check vector `123456789`.
- GET publik homepage, measurement simple-list dan target simple-list; semuanya HTTP 200.
- Enumerasi PnP read-only Windows: nol kandidat yang cocok. Tidak membuka handle atau mengirim command DAC.
- Menyiapkan manifest 177 file gambar kandidat perangkat, dengan hash dan dimensi asli.

## Hasil rebuild 2.0.0 pada 22 November 2026

| Area | Status dan bukti |
| --- | --- |
| Build dan sumber | [DONE] Vue/TypeScript lulus. Seluruh 21 tes Node lulus. Pemeriksaan emoji dan string CJK pada sumber runtime lulus. |
| Protokol dan sesi | [DONE] Fixture HID/serial, CRC, pembatalan, timeout, dua perangkat, identitas ambigu, kuantisasi K17, framing BT11 dan readback simulator lulus. |
| Penyimpanan, cloud dan akun | [DONE] Pemulihan data lokal, pemisahan cache akun, operasi cloud dengan hasil tidak pasti dan penolakan captcha offline diuji. Captcha resmi dan daftar PEQ publik terenkripsi telah diakses. Round-trip DPAPI diuji pada Windows. |
| Auto-EQ dan preset | [DONE] Snapshot berisi 4.544 measurement dan 4.578 target. Pada satu fixture resmi, RMS lokal 0,336 dB dan RMS hasil server 1,283 dB. JSON/APO/Peace/Squiglink, fitting GraphicEQ dan penolakan input invalid diuji. |
| Desktop | [DONE] Studio, Quick Control, pengaturan tema terpisah, Bahasa Indonesia, restart, isolasi renderer, shortcut Windows dan konflik hotkey diuji. Perilaku hotkey di game eksklusif dan penempatan tray lintas-monitor belum diuji pada konfigurasi nyata. |
| Portable x64 | [DONE] ZIP diekstrak ke direktori baru. Electron x64 menjalankan simulator, gain, optimizer, katalog dan DPAPI serta membaca kembali preset setelah restart. |
| Portable ia32 | [DONE] ZIP diekstrak ke profil baru. Proses Electron ia32 berjalan di Windows x64, membaca 4.578 target, menjalankan fitting lokal dan DPAPI, serta memulihkan preset setelah restart. |
| NSIS x64 dan ia32 | [DONE] Kedua installer diuji per-user di Windows x64. Shortcut Desktop/Start Menu menunjuk ke EXE yang terpasang. Aplikasi lulus uji offline dengan profil QA, instal ulang versi sama berhasil, dan uninstall membersihkan registrasi dan shortcut uji. Kedua shortcut pengguna sebelumnya dipulihkan dan hash-nya diperiksa. Upgrade 2.1.4 ke 2.1.5 lulus pada kedua arsitektur. Windows 32-bit native masih menunggu pengujian. |
| Integritas distribusi | [DONE] SHA-256 keempat artefak cocok dengan [manifest rilis 2.0.0](release-manifest-2.0.0.json). PE, versi Electron 43.8.12, atribusi GPL, ASAR, worker unpacked dan seluruh shard kurva diperiksa pada dua arsitektur. Installer lokal tidak ditandatangani. |
| DAC fisik | [WAITING_USER_HARDWARE_TEST] Belum ada profil descriptor/probe fisik terverifikasi. Registry produksi belum mengaktifkan model fisik. Kendali khusus perangkat, termasuk mute/volume, serta adapter yang belum lengkap tercatat di [ADAPTER_STATUS.md](ADAPTER_STATUS.md). |
| Akun langsung | [WAITING_USER_LIVE_LOGIN] Login dengan akun nyata, sesi setelah restart dan readback create/update/delete preset disposable memerlukan akun uji. |

Setiap model yang ditawarkan sebagai "supported" harus mempunyai evidence dan uji transport/command. Model dengan command belum terbukti ditampilkan sebagai unsupported/unverified. Setiap fitur dalam lingkup yang belum teruji harus tercatat pada release matrix, bukan disembunyikan dengan fallback palsu. Klaim "paritas penuh" baru sah setelah seluruh fitur yang memang didukung hardware/firmware terkait lulus matriks.


## Perbaikan 2.0.1

- [DONE] JA11 fisik dikenali otomatis pada Windows dan menjawab probe firmware. Studio membaca preamp dan lima band, termasuk indeks, jenis filter, frekuensi, gain dan Q. Detail dan batas dukungan tersedia di [JA11.md](JA11.md).
- [DONE] Indikator layanan FiiO menjadi online setelah HTTPS berhasil, berubah saat akses layanan terputus, lalu pulih saat akses kembali. Sesi JA11 tetap aktif selama perubahan jaringan tersebut.
- [DONE] Profil baru menggunakan merah. Tema terang/gelap, indigo dan warna aksen kustom tersedia secara independen untuk Studio dan Quick Control.
- [WAITING_USER_HARDWARE_TEST] Penulisan fisik dan profil firmware/perangkat lain memerlukan validasi tambahan. Login akun nyata masih [WAITING_USER_LIVE_LOGIN].
- [DONE] Portable x64 dan ia32 lulus uji fisik JA11 dan uji ZIP offline. Kedua installer lulus install/reinstall/uninstall per-user. Keempat SHA-256 cocok dengan [manifest 2.0.1](release-manifest-2.0.1.json).

## Studio desktop 2.1.0

| Area | Hasil pengujian |
| --- | --- |
| Studio dan Quick Control | [DONE] Uji Electron memeriksa drag titik EQ, perubahan gain, pembatalan edit, penyimpanan lokal, simulator dan Quick Control. Pengujian tampilan dan restart lulus pada tema terang, gelap, aksen terpisah dan Bahasa Indonesia. |
| JA11 | [DONE] Pada unit yang terhubung, Studio memuat lima band dan membaca slot USER1. [WAITING_USER_HARDWARE_TEST] Penggantian slot pada DAC fisik belum diuji. Fixture mengonfirmasi kegagalan saat nilai baca balik berbeda. Penulisan kurva buatan pengguna ke JA11 belum diaktifkan. |
| Pustaka | [DONE] Profil bersih menampilkan 12 preset lokal, termasuk sembilan profil v1. Pencarian Handpicked menemukan KZ EDC Pro - BassCurve V2 dari Renka-X2. Server Official mengembalikan nol rekomendasi untuk JA11 saat pengujian. Jumlah kartu sesuai dengan respons yang tersimpan di cache. |
| Auto-EQ | [DONE] Optimizer memproses measurement 4 dan target 2, menampilkan tiga kurva dan membuka hasil lima band di editor. Uji unit juga mencakup respons shelf, tilt dan parameter invalid. |
| Sumber | [DONE] Typecheck, 28 tes otomatis dan pemeriksaan emoji/CJK lulus. |
| Distribusi | [DONE] Empat SHA-256 cocok dengan [manifest 2.1.0](release-manifest-2.1.0.json). ZIP x64 dan ia32 lulus ekstraksi baru, startup offline, simulator, penyimpanan, restart, optimizer dan DPAPI. Kedua installer lulus instal per-user, pemeriksaan shortcut, uji offline, instal ulang versi sama dan pencopotan pada Windows x64. |
| Akun | [WAITING_USER_LIVE_LOGIN] Pengujian siklus preset akun pribadi memerlukan login pengguna. |

## Tampilan 2.1.1

- [DONE] Studio menampilkan seluruh tombol pada ukuran konten 800x580, 960x700 dan 1240x800, saat dimaksimalkan pada 1920x1032 dan saat layar penuh pada 1920x1080. Tidak ditemukan luapan horizontal pada ukuran yang diuji.
- [DONE] Profil baru membuka Studio dan Quick Control dalam tema putih. Pemeriksaan tema terpisah, warna kustom serta pengaturan setelah restart lulus. Daftar preset panjang dapat digulir dengan keyboard tanpa scrollbar jendela.
- [DONE] Pergantian kelompok band, pemilihan melalui grafik, drag dan pembatalan edit lulus. Pembacaan JA11 fisik memberikan slot USER1. Skenario ini hanya membaca DAC.
- [DONE] Dua ZIP portable dan dua installer NSIS cocok dengan [manifest 2.1.1](release-manifest-2.1.1.json). Uji ZIP offline serta instal, instal ulang dan pencopotan installer berhasil untuk x64 dan ia32 di Windows x64.
- [WAITING_USER_LIVE_LOGIN] Pengujian siklus preset akun pribadi memerlukan login pengguna.

## Pustaka publik dan kontrol perangkat 2.1.2

- [DONE] Pencarian publik tanpa DAC atau login mengembalikan tujuh preset untuk `renka`, termasuk KZ EDC Pro - BassCurve V2. Pencarian dengan kata yang tidak cocok menampilkan hasil kosong.
- [DONE] Pemutusan akses ke layanan melalui proksi khusus aplikasi mengubah indikator dan menampilkan salinan tersimpan untuk pencarian sebelumnya. Pencarian baru menjelaskan cache yang belum tersedia. Sinyal jaringan offline tetap berlaku melewati satu interval pemeriksaan dan pencarian kembali berfungsi sesudah akses dipulihkan. Pengujian ini dilakukan tanpa mengubah pengaturan Wi-Fi PC.
- [DONE] Dari 78 model, 64 memiliki foto dari laman dukungan resmi dan empat dari APK. Sepuluh model memakai ikon pengganti. Aplikasi memuat foto KA17 serta mengambil versi katalog JA11. Instalasi driver dan firmware dilakukan pengguna melalui alat resmi FiiO.
- [DONE] Quick Control membuka preset Gentle bass di Studio tanpa DAC. Uji tata letak pada 800x580 hingga 1920x1080, tema, simulator, typecheck, 28 tes unit dan pemeriksaan sumber lulus.
- [WAITING_USER_HARDWARE_TEST] Penulisan slot dan kurva pada perangkat fisik serta pengujian pada Windows 32-bit asli. [WAITING_USER_LIVE_LOGIN] Sinkronisasi dua arah preset akun pribadi.
- [DONE] Aplikasi x64 dan ia32 membaca lima band dan slot aktif USER1 dari JA11 fisik, menemukan Renka-X2 di Handpicked, serta membuka hasil Auto-EQ di Studio. Tab Official menerima nol rekomendasi untuk JA11 dari server.
- [DONE] Kedua ZIP lulus ekstraksi baru, startup offline, restart, simulator, DPAPI dan optimizer. Dua installer NSIS lulus instalasi, pemeriksaan shortcut, instal ulang versi sama dan pencopotan pada Windows x64. Semua SHA-256 sesuai [manifest 2.1.2](release-manifest-2.1.2.json).

## EQ langsung pada JA11 dan rilis 2.1.3

- [DONE] Build x64 dan ia32 pada Windows x64 mengubah gain master dan band, frekuensi, Q, tipe filter dan titik grafik lewat Studio. Uji membaca nilai kembali dari unit JA11. Seluruh slot Vocal, Classic, Bass, USER1 dan Bypass dapat dipilih tanpa Sync now.
- [DONE] Pencarian Handpicked menemukan KZ EDC Pro - BassCurve V2 dari Renka-X2. Cancel mempertahankan nilai di DAC. Confirm menerapkan gain serta lima band ke USER1. Uji membandingkan frekuensi, gain, Q dan tipe setiap band dengan Studio, lalu memulihkan dan memeriksa kembali USER1 dan slot awal.
- [DONE] Jendela FiiO Web memakai sesi terisolasi. Kedua build mengakses halaman EQ resmi lewat Connect device, USB, Connect dan pemilih JA11. Saat jendela ditutup, Studio mengenali kembali DAC.
- [DONE] Typecheck, 31 tes unit, pemeriksaan sumber, simulator, tema dan uji tata letak berhasil. Dua ZIP lulus ekstraksi baru, startup offline, restart, simulator, DPAPI dan optimizer. Empat checksum SHA-256 sesuai [manifest 2.1.3](release-manifest-2.1.3.json).
- [WAITING_USER_HARDWARE_TEST] Adaptor native model lain dan Windows 32-bit asli. [WAITING_USER_LIVE_LOGIN] Siklus preset pribadi dengan akun FiiO.
- [DONE] NSIS x64 dan ia32 lulus instalasi per pengguna, pemeriksaan shortcut, startup offline, restart, instal ulang versi sama dan pencopotan di Windows x64.

## Quick Control dan Auto-EQ 2.1.4

- [DONE] Pada JA11 fisik, pemilih menyaring preset 10 band. Cancel mempertahankan kurva asli. Confirm menerapkan Bass Boost (+3dB) ke USER1, lalu pembacaan perangkat cocok untuk frekuensi, Q, tipe, gain kelima band serta preamp. Perubahan preamp dan pemilihan Vocal juga cocok dengan pembacaan ulang. Pengujian memulihkan kurva dan slot awal. Tombol footer terlihat setelah Apply.
- [DONE] Auto-EQ menghasilkan lima filter dari katalog lokal dan dari impor CSV. Pengujian memeriksa pengeditan band, penyimpanan dan lima jejak grafik termasuk pembacaan JA11. Uji unit membatasi kemiringan per oktaf dan memeriksa transisi treble.
- [DONE] Build x64 dan ia32 sama-sama menerapkan hasil Auto-EQ ke USER1. Frekuensi, tipe, Q, gain lima band dan preamp sesuai dengan pembacaan dari JA11. Kedua build juga lolos alur Quick Control dan memulihkan USER1 serta slot semula.
- [DONE] 33 tes unit, typecheck, pemeriksaan sumber, tata letak, tema dan Bahasa Indonesia lulus. Pencarian publik renka menghasilkan tujuh hasil dan pulih setelah simulasi putus koneksi.
- [DONE] Kedua ZIP 2.1.4 lolos ekstraksi baru, startup offline, restart, simulator, optimizer dan DPAPI. Kedua installer NSIS lolos instalasi, pemeriksaan shortcut, instal ulang versi sama dan pencopotan pada Windows x64. Keempat SHA-256 dan checksum kurva cocok dengan [manifest 2.1.4](release-manifest-2.1.4.json).
- [WAITING_USER_HARDWARE_TEST] Pengujian pada Windows 32-bit asli dan DAC fisik selain JA11. [WAITING_USER_LIVE_LOGIN] Sinkronisasi privat dengan akun FiiO.

## 2.1.5 USER1 setelah sambung ulang

- [DONE] Uji regresi membedakan nilai register tersimpan dari filter yang berjalan. Apply eksplisit mengirim lima band dan global gain walau semua nilai register cocok. Edit satu fader tetap hanya mengirim field yang berubah.
- [DONE] Dua Apply berturut-turut pada perangkat fisik yang dikenali sebagai JA11 menghasilkan enam payload USB yang sesuai per Apply. Pembacaan ulang lima band, preamp dan USER1 cocok. Slot semula dipulihkan.
- [DONE] Build x64 menerapkan preset Handpicked SubBass Overdrive, build ia32 menerapkan preset Quick Control dan Auto-EQ. Kedua build memulihkan USER1 dan slot 3. Kedua ZIP lolos ekstraksi dan restart offline. Instalasi, instal ulang dan pencopotan kedua installer lolos pada Windows x64. Hash empat paket sudah diverifikasi dalam [manifest 2.1.5](release-manifest-2.1.5.json).
- [DONE] Pengguna melaporkan bahwa penerapan ulang SubBass Overdrive berhasil dalam uji dengar pada JM12 dengan firmware JA11. Kesetaraan respons analog dengan FiiO Web belum diukur.
- [DONE] Pada Windows x64, NSIS x64 dan ia32 masing-masing meng-upgrade instalasi 2.1.4 ke 2.1.5. Aplikasi lama menyimpan preset di profil uji. Saat pertama dibuka, aplikasi baru membaca kembali objek preset identik dengan versi lama. Startup offline, restart, instal ulang dan pencopotan juga lulus.

## 2.2.0 sinkronisasi sambungan USB, lima profil lokal, dan Windows x64

- [DONE] Aplikasi x64 membaca slot, preamp, dan lima band dari JA11 fisik ketika dibuka. Uji menghilangkan lalu menampilkan kembali antarmuka di daftar HID tanpa mengirim event sambungan. Devices menampilkan slot aktif dan Studio menampilkan preamp dan lima band setelah pemulihan. Tidak ada perintah tulis EQ selama siklus ini.
- [DONE] Lima profil disimpan lewat Studio dengan gain yang berbeda. Sesudah restart, kelimanya tetap terpisah. Penerapan profil memakai slot fisik USER1.
- [DONE] ZIP x64 lulus ekstraksi, startup offline, restart, penyimpanan, simulator, optimizer, dan DPAPI. Installer x64 lulus instalasi, upgrade dari 2.1.5 dengan preset utuh, instal ulang dan pencopotan. Dua checksum cocok dengan [manifest 2.2.0](release-manifest-2.2.0.json).
- [WAITING_USER_HARDWARE_TEST] Cabut-pasang kabel JM12 secara fisik dengan versi 2.2.0 dan periksa pemulihan slot serta kelima band secara otomatis.

## 2.2.1 Quick Control dan distribusi Windows

- [DONE] Pada keempat paket, panel dapat ditutup dan dibuka ulang. Esc menutup pemilih preset terlebih dahulu, kemudian panel. Membuka kembali panel setelah menyembunyikannya saat pemilih terbuka menampilkan kontrol utama. Tombol tutup dan footer tetap terlihat saat perangkat simulator tersambung atau terputus.
- [DONE] Proses aplikasi portable dan terpasang masing-masing menjalankan arsitektur yang sesuai dengan nama berkas. Upgrade instalasi ia32 2.1.5 ke x64 2.2.1 pada Windows x64 memulihkan preset yang identik. Kedua installer lulus instal ulang dan pencopotan. Startup offline, penyimpanan, restart, optimizer, simulator dan DPAPI lulus pada kedua arsitektur.
- [DONE] Checksum empat paket, tipe mesin PE, aset kurva dan locale en-US serta id telah diverifikasi. Lihat [manifest 2.2.1](release-manifest-2.2.1.json).
- [WAITING_USER_HARDWARE_TEST] Build ia32 sudah diuji di Windows x64. Pengujian pada OS Windows 32-bit asli dan pengulangan uji DAC fisik untuk versi ini masih terbuka.

## 2.3.0 Quick Control dan Studio

- [DONE] Keempat paket lulus uji dua jendela. Memilih USER1 sampai USER5 di Quick Control mengganti profil di Studio. Mengubah nama, preamp dan gain band di Studio memperbarui pratinjau Quick Control sebelum disimpan. Uji menyimpan profil, berpindah profil, lalu membuka kembali profil tersebut dengan nilai yang sama.
- [DONE] Tema dan aksen mengikuti Studio secara bawaan. Opsi tema terpisah, pemilih preset, tombol tutup, Esc dan buka ulang lulus uji. Pada simulator, Apply dan perubahan gain di Quick Control tampil di Studio.
- [DONE] Portable x64 dan ia32 lulus startup offline, restart, simulator, optimizer dan DPAPI pada Windows x64. Kedua installer mempertahankan preset setelah upgrade dari 2.2.1 serta lulus instal ulang dan pencopotan. Empat SHA-256 cocok dengan [manifest 2.3.0](release-manifest-2.3.0.json).
- [WAITING_USER_HARDWARE_TEST] Penerapan dari Quick Control 2.3.0 ke JM12/JA11 fisik dan pengujian pada Windows 32-bit asli masih menunggu perangkat.

## 2.3.1 kembali ke USER1

- [DONE] Uji pembanding pada v2.3.0 mereproduksi laporan pengguna pada DAC yang sama. Sesudah memilih USER2 lalu USER1, panel menampilkan 0 dB meskipun preamp yang dibaca dari DAC adalah 12 dB.
- [DONE] Dengan slot USER1 aktif pada JA11 fisik dan profil aplikasi kosong, uji x64 memilih USER2 lalu USER1, kemudian USER5 lalu USER1. Quick Control dan Studio kembali menampilkan preamp 12 dB. Kelima band di preset bersama cocok dengan pembacaan awal DAC. Slot tetap USER1 dan jumlah perintah tulis USB selama pengujian adalah nol. Uji dapat diulang dengan scripts/quick-user1-readback-qa.mjs dan lokasi executable x64.
- [DONE] Uji dispatcher mencakup prioritas profil lokal tersimpan, slot fisik lain, kegagalan baca dan pemuatan profil kosong. Semua 37 uji unit, pemeriksaan tipe dan pemeriksaan sumber lulus.
- [DONE] Build ia32 juga lulus pada DAC yang sama. Kedua arsitektur membuka USER1 dengan nilai asli melalui Devices > Edit in Studio. Kedua ZIP lulus ekstraksi baru dan restart offline. Upgrade dari 2.3.0, pemulihan preset, instal ulang dan pencopotan kedua installer lulus pada Windows x64. Semua checksum cocok dengan [manifest 2.3.1](release-manifest-2.3.1.json).
- [WAITING_USER_HARDWARE_TEST] Pengujian ia32 pada Windows 32-bit asli masih terbuka.

## 2.3.2 preset komunitas dan paket Windows x64

- [DONE] Dengan profil kosong tanpa login, v2.3.1 memperoleh tujuh hasil untuk renka. Pada v2.3.2 halaman publik pertama berisi 20 preset. Pencarian semua perangkat dan permintaan berfilter model JadeAudio JA11 masing-masing memperoleh tujuh hasil. Salah satunya adalah KZ EDC Pro - BassCurve V2. Uji pemutusan jaringan, tampilan cache dan pemulihan layanan juga lulus. Filter JA11 diuji melalui permintaan aplikasi. DAC fisik sedang tidak terhubung.
- [DONE] Seluruh 4.544 rekaman pengukuran dan 4.578 rekaman target dari paket x64 cocok dengan checksum rekaman asli setelah pemuatan kembali kurva. Katalog offline turun dari 27.056.252 menjadi 13.862.233 byte. Semua 37 tes unit, typecheck dan pemeriksaan sumber lulus.
- [DONE] Verifikasi arsitektur PE dan SHA-256 kedua berkas rilis lulus. Installer berukuran 112.191.809 byte dan ZIP portable berukuran 151.956.004 byte. Lihat [manifest 2.3.2](release-manifest.json).
- [DONE] ZIP dari ekstraksi baru dan aplikasi terpasang lulus uji offline, restart, Quick Control, simulator, DPAPI dan optimizer. Installer mempertahankan preset saat upgrade dari 2.3.1, kemudian lulus instal ulang dan pencopotan.
