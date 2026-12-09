# Audit awal FiiO Control Desktop

Tanggal: 21 November 2026, Asia/Jakarta. Developer: Rama Armytha (Rama-X2).
Repository: https://github.com/Rama-X2/fiio-control-desktop. Lisensi proyek: GNU GPLv3 (`GPL-3.0-or-later` pada package saat ini).

Laporan ini memenuhi langkah awal sebelum penulisan ulang: pengamanan Git, perbandingan referensi, inspeksi APK, batas bukti protokol, dan rancangan pengganti. Aplikasi belum ditulis ulang atau dinyatakan memiliki paritas Android. Tidak ada login pengguna, upload cloud, perubahan pengaturan DAC, atau flash firmware yang dilakukan dalam audit.

## 1. Backup dan sumber acuan

Branch `backup/legacy-local-9a6b421` telah dibuat dan diverifikasi pada commit `9a6b421269c00bc5ee20ee7e95a62529afc7c1ee`. Branch kerja adalah `codex/clean-desktop-rebuild`. Branch `main` tetap pada commit semula. Saat mulai, tidak ada perubahan tracked yang belum di-commit; hanya folder portabel yang untracked. Branch backup melindungi isi tracked, bukan APK, `config/`, `node_modules/`, atau folder portabel yang tidak masuk Git. Seluruh referensi tersebut tetap di tempat semula dan tidak diubah.

GitHub diambil melalui `git fetch`, tanpa merge. HEAD remote terverifikasi adalah `dda37647824752fa2f856b1ea9d18a0215f00b5b`, dengan histori `57d1765 -> f180f49 -> dda3764`. Tidak ditemukan common ancestor antara histori remote ini dan histori lokal. Karena itu, reset atau merge otomatis ke remote akan menjadi langkah yang salah.

| Referensi | Temuan |
| --- | --- |
| Lokal `ee933a9` | Implementasi awal; belum mencakup perbaikan kelengkapan aset di commit berikutnya. |
| Lokal `2e08d80` | Referensi snapshot web yang lebih lengkap; belum memuat atribusi/lisensi terbaru. |
| Portabel `resources/app` | 128 berkas; seluruh 104 berkas `web_offline` identik byte demi byte dengan `2e08d80`. |
| GitHub `dda3764` | Semua tujuh berkas `src/` cocok dengan portabel. Tidak ada `web_offline` dalam tree remote. Clone remote saja belum cukup untuk startup offline. |
| Lokal `9a6b421` | Tambalan UI, cache, proxy, dan pengaturan tambahan; dipertahankan sebagai referensi bug, bukan fondasi runtime. |

Perbandingan ukuran Git blob, dalam byte; ukuran fisik Windows bisa lebih besar karena CRLF:

| Berkas | `2e08d80` | Portabel / GitHub | `9a6b421` |
| --- | ---: | ---: | ---: |
| `src/auto_connect.js` | 4.491 | 4.484 | 69.876 |
| `src/custom_theme.css` | tidak ada | tidak ada | 62.989 |
| `src/local_server.js` | 5.961 | 5.961 | 35.573 |
| `src/main.js` | 13.972 | 13.965 | 20.575 |
| `src/quick_control.js` | 4.491 | 4.484 | 19.214 |

Ukuran aktual file kerja `auto_connect.js` adalah 71.322 byte. Baseline portabel sendiri tetap menggunakan `MutationObserver`, pencarian tombol, dan deteksi nama perangkat dari teks header. Istilah "clean baseline" berarti snapshot pembanding yang tidak terkena tambalan berikutnya; bukan jaminan bahwa arsitekturnya sudah bersih atau bebas bug.

Keputusan baseline: gunakan `2e08d80` dan portabel sebagai referensi byte protokol/aset, pertahankan author/repository/GPL dari state terbaru, dan bangun ulang shell/UI dari source terstruktur. Jangan mengembalikan lisensi awal atau menyalin deteksi DOM portabel.

## 2. Identitas dan cakupan APK

- File: `fioo-control.apk`, 159.188.177 byte, 2.591 entri ZIP.
- SHA-256: `67884f915a1995e3ae9c344f5d476114a6d03141c7aae65e81649857ad6ce068`.
- Manifest: package `com.fiio.control`, versionName `4.0.0`, versionCode `90`, minSdk `24`, targetSdk `35`.
- `classes.dex`: 6.413.624 byte; `classes2.dex`: 5.158.408 byte.
- Flutter AOT `libapp.so`: ARM64 13.042.592 byte; ARMv7 14.778.964 byte; x86_64 13.108.128 byte. Tidak ditemukan `lib/x86/libapp.so`.
- Ekstraksi lama `apk_extracted/` hanya berisi `assets/` dan `res/`; belum menyertakan DEX dan native libraries.

Audit membaca string tables DEX dengan indeks/offset, string ASCII di ketiga libapp, manifest/resource table, Java hasil dekompilasi, dan kode web portabel. JADX 1.5.7 selesai mengekspor resource; dekompilasi source mencatat 42 error dan masih mengandung metode yang tidak pulih sepenuhnya. Flutter AOT belum direkonstruksi menjadi Dart source/control flow lengkap. String atau ikon bukan bukti bahwa sebuah fitur sudah berfungsi pada Windows.

Hash binari dan metadata alat tersedia di [provenance.json](provenance.json). Artefak mentah berada di `build/audit/`, sengaja dikecualikan dari Git dan paket aplikasi.

## 3. Daftar perangkat

Katalog native Android `hg/f.java` memuat 58 nama dalam tiga kelompok:

| Kelompok katalog | Nama |
| --- | --- |
| Amplifier / Bluetooth | BTR3, BTR3K, BTR5, BTR5 2021, BTR7, BTR15, LC-BT1, LC-BT2, UTWS3, UTWS5, BTR13, UTWS5 2025, BT11, BTR17, RETRO NANO, Air Link |
| DAC / desktop | K19, K9, K9 AKM, K9 Pro, K9 Pro ESS, K7, BTA30, BTA30 Pro, BR13, Q5, Q5s, Q5s-TC, Q7, Q15, KA1, KA2, KA3, Q11, KA5, KA13, KA11, KA17, JadeAudio JA11, KA15, FP3, FX17, QX13, JadeAudio JIEZI, FIIO DSP Audio, SNOWSKY MELODY, SNOWSKY TINY A, SNOWSKY TINY B, K13 R2R, BR15 R2R |
| Earphone / speaker | EH3 NC, FW5, FW3, SP3 BT, SA1, SP5, EH11, EH13 |

Ini katalog yang ditemukan, bukan inventaris kompatibilitas USB Windows. APK juga mempunyai string/aset untuk perangkat lain, termasuk K17 dan UTWS17, di luar array ini.

Web enum berisi 40 nilai, termasuk tiga placeholder `UNKNOWN`, `USB20`, dan `CDC HID FS 2.0`. Nama perangkatnya: BTR13, BTR15, KA17, JA11, KA15, BTR17, BTR19, BTR25, GAME ENGINE, FP3, FX17, FX25, QX13, SNOWSKY Melody, SNOWSKY MAGE, JIEZI, Trustblu, K17, K17 R2R, K15, K19, RETRO NANO, K13 R2R, SNOWSKY TINY A/B, BT11, Air Link, BR15 R2R, FG3, JD1 GAMING, K13, KG13, JK13, LS-TC2, OAK NANO, QX11, AIR AMP.

KA11, KA13, dan BTR7 muncul pada Android tetapi tidak dalam enum kontrol web ini. K11 belum memiliki jalur kontrol yang terbukti pada referensi yang diperiksa. Kehadiran K13, K13 R2R, K17, dan K17 R2R harus diperlakukan sebagai model berbeda. `FIIO DSP Audio` dipetakan ke LS-TC2 oleh web; Android juga mengelompokkan nama FP3/LS-TC2 pada salah satu detektor. Ini membutuhkan aturan identifikasi yang diuji per firmware, bukan substring umum.

Daftar nama persis, field asal, dan nilai yang masih unknown tersedia di [devices.json](devices.json).

## 4. VID/PID, UsagePage/Usage, dan transport

Filter HID yang benar-benar ditemukan pada web core:

| VID | PID | Arti bukti |
| --- | --- | --- |
| `0x2972` (10610) | tidak dibatasi | Filter vendor; tidak membuktikan setiap perangkat pada VID ini kompatibel. |
| `0x3302` (13058) | `0x3BC0`, `0x3BC1`, `0x3BC2` | Tiga pasangan filter; pemetaan model belum dibuktikan. |
| `0x0A12` (2578) | `0x4007` (16391) | Filter, bukan identitas satu model. |
| `0x0666` (1638) | `0x0888` (2184) | Juga dipakai jalur rescue/bootloader; jangan diperlakukan otomatis sebagai DAC siap kontrol. |
| `0x31B2` (12722) | `0xFFF8` (65528) | Filter ditemukan; pemetaan model belum dibuktikan. |

Pemetaan mode tambahan: QX11 PID `0x0130` untuk `hifi` dan `0x4014` untuk `game`; BT11 `0x4032` dan Air Link `0x4033` untuk mode `tengtai`. Baris mode ini tidak menyertakan VID, sehingga belum menjadi pasangan identitas lengkap.

Report ID web: KA17 `1`, JA11 `2`, placeholder USB20 `0`, default `7`. Report ID bukan PID dan bukan UsagePage. Penggunaan default pada web tidak boleh diterjemahkan menjadi izin mengirim report 7 ke perangkat tidak dikenal.

Android `com/google/android/gms/internal/mlkit_vision_barcode/aa.java` mendeteksi banyak model melalui `getProductName()`. Contohnya KA11 menghasilkan deviceType `107`, KA17 `108`, JA11 `109`, KA15 `110`. Angka tersebut adalah tipe aplikasi, bukan USB PID. Detektor menerima nama generik `USB Audio` sebagai JA11 dan `USB20` sebagai KA15; aturan ini terlalu longgar untuk auto-connect desktop.

**UsagePage/Usage per model belum terverifikasi.** Tidak ditemukan tabel descriptor lengkap pada sumber yang diperiksa. Sejumlah jalur Android memilih interface class `3`, tetapi HID class tidak menentukan usage collection. Pemeriksaan PnP read-only Windows dengan VID di atas dan nama FiiO/JadeAudio menghasilkan nol kandidat. Belum tersedia capture descriptor/report dari DAC fisik.

Transport harus dibagi setidaknya menjadi HID generik FiiO, serial desktop, kontrol USB legacy, Bluetooth model-specific, dan firmware/rescue. Menyamakan semua perangkat Android dengan WebHID akan kehilangan fitur.

## 5. Protokol yang dapat diturunkan dari kode

### HID / serial generic FiiO

Frame web:

```text
READ : BB 0B seqHi seqLo command payloadLength payload... crc8 EE
WRITE: AA 0A seqHi seqLo command payloadLength payload... crc8 EE
```

Sequence bertambah modulo 65.536. CRC tabel cocok untuk seluruh 256 entri dengan CRC-8 reflected polynomial `0x8C`, init `0`, xorOut `0`; check `123456789 = A1`. CRC mencakup header sampai payload, tidak termasuk CRC dan `EE`. Ini verifikasi matematis terhadap kode sumber, belum capture hardware.

| Command | Fungsi pada web |
| --- | --- |
| `0x0B` | Firmware version |
| `0x15` | PEQ band read/write |
| `0x16` | Preset selection |
| `0x17` | Global gain |
| `0x18` | PEQ count |
| `0x19` | Save PEQ |
| `0x1A` | EQ switch |
| `0x1B` | Reset preset |
| `0x30` | Preset name |
| `0x01`, `0x02`, `0x08` | Maximum volume, output volume, output switch |
| `0x07`, `0x04`, `0x06` | Balance, DAC filter, LED brightness |
| `0x10`, `0x11` | Screen orientation, language enum |

Payload PEQ: `index, gainHi, gainLo, freqHi, freqLo, qHi, qLo, filterType`. Gain adalah signed big-endian dengan skala 10; frekuensi unsigned big-endian Hz; Q skala 100. Filter enum: Peak `0`, Low Shelf `1`, High Shelf `2`, Band Pass `3`, Low Pass `4`, High Pass `5`, All Pass `6`. Tidak semua model menerima semua jenis filter. Contohnya JA11, BTR15, BTR17, FP3, LS-TC2 dan K17/K19 dibatasi menjadi Peak/Low Shelf/High Shelf pada capability map web.

Contoh sequence nol, sebelum padding report HID sesuai descriptor:

```text
Read EQ switch:       BB 0B 00 00 1A 00 84 EE
Read firmware:        BB 0B 00 00 0B 00 AC EE
Global gain -3.0 dB:  AA 0A 00 00 17 02 FF E2 38 EE
```

Jangan menganggap command generik tersedia pada semua model hanya karena ada enum. Decoder harus memeriksa report ID, panjang, sequence, command, checksum, dan status perangkat. Parser serial berbasis byte akhir saja juga tidak cukup bila payload dapat memuat byte yang sama.

### K17 / K17 R2R / K19 serial

Web menggunakan controller `NBe`, baud `57600`, framing berbeda:

```text
FC FA lengthLo lengthHi operation index address payload... checksum
operation: READ A0, WRITE A7
length = payload.length + 4
checksum = ((FC + operation + index + address + sum(payload)) & FF) XOR FA
```

Connect: `FC FA 06 00 A7 00 30 11 00 1E`; keepalive: `FC FA 06 00 A7 00 30 66 00 C3`. Web menjadwalkan heartbeat 3 detik, menonaktifkannya sementara saat operasi EQ, dan memakai tabel kuantisasi parameter. Beberapa respons menggunakan `BB` dan beberapa memerlukan parser panjang frame. Reset EQ menghasilkan 31 band pada jalur ini; Q map `0.4..128`, berbeda dari default `0.25..8`. Global gain generik pada K17/K19 ditandai tidak berlaku oleh helper web. Slider global -12..+12 tidak boleh dipaksakan pada model yang tidak menyediakan fungsi itu.

### USB legacy dan Bluetooth Android

APK memuat jalur yang tidak ada pada UI web: `Ka11ControlActivity` mewarisi `Q11ControlActivity`, dengan controller `gd/d.java`; helper `bb/qa` menggunakan USB `controlTransfer(0x21, 0x09, ...)`, frame register 16 byte, dan pembacaan endpoint via `UsbRequest`. Helper `i2/mb/xa` juga memuat vendor transfers read `0xC3/0xA1`, write `0x43/0xA0`, index `2464` (`0x09A0`), panjang 7 byte. Hubungan semua helper ke model/firmware belum direkonstruksi lengkap.

Jalur BTR/UTWS Bluetooth, codec, pairing, baterai dan OTA tidak otomatis setara dengan kontrol USB DAC. Windows memerlukan adapter terpisah dan pemeriksaan driver/transport sebelum menyatakan paritas. Tidak ada driver audio Windows yang diganti selama audit.

Byte contoh dan hasil pemeriksaan CRC tersedia di [protocol-vectors.json](protocol-vectors.json). Script pembangkit tidak membuka koneksi perangkat.

## 6. API, auth, cloud PEQ dan Auto-EQ

Host yang ditemukan pada APK meliputi `https://usersystem.fiio.com/`, `https://usersystem.fiio.com:8055/`, `http://fiio-bluetooth.fiio.net/`, dan `http://fiio-firmware.fiio.net/`. Web memakai origin `https://fiiocontrol.fiio.com` dengan tiga base path berikut.

| Base path | Method/path terverifikasi dari call-site web | Catatan |
| --- | --- | --- |
| `/usersystem-api` | POST `/oauth/token` | Grant `client_credentials`, `password`, `mobile`. Implementasi refresh masih perlu diverifikasi. |
| `/usersystem-api` | POST `/api/portal/captcha/pic` | Memerlukan Bearer token klien; captcha/token harus dari server. |
| `/usersystem-api` | POST `/api/portal/captcha/mobile/login` | Body `phone`, `picCaptcha`, `picToken`. |
| `/usersystem-api` | GET `/api/portal/user/user_info` | User Bearer token dan `cipherSign`. |
| `/ucenter-api` | POST `/get-peq`, `/add-peq`, `/update-peq`, `/delete-peq` | Koleksi pengguna dan mutasi; payload terenkripsi. |
| `/ucenter-api` | POST `/get-share-peq`, `/set-peq-isshare`, `/search-peq` | Komunitas/share; get-share memakai Accept `application/vnd.fiio.v1+json`. |
| `/ucenter-api` | POST `/get-peq-official-list`, `/search-peq-official` | Preset resmi. Handpicked memakai layanan share; tidak ditemukan endpoint terpisah bernama `/handpick`. |
| `/ucenter-api` | GET `/measurement/simple-list`, `/measurement/detail?id=...` | Katalog dan kurva headphone melalui client tanpa interceptor PEQ. |
| `/ucenter-api` | GET `/target/simple-list`, `/target/detail?id=...` | Katalog dan kurva target. |
| `/fasthub` | POST `/auto-eq/equalize` | Optimizer server; belum ada optimizer lokal setara. |
| `/ucenter-api` | GET `/get-latest-firmware`, `/get-firmware-list` | `deviceType`, `lang`, `state`, `cipherSign`; respons perlu didekripsi. |

APK menambah string kandidat `get-peq-by-share-code`, `get-all-device`, `get-latest-update-time`, serta register/reset password/bind/cancel account di `api/portal/...`. Semua kandidat beserta offset tersedia pada [endpoints.json](endpoints.json). Ada 213 entri kandidat lintas DEX/libapp, termasuk duplikasi dan URL aset; angka ini bukan 213 API unik. Path string belum membuktikan method, base host, atau kontrak lengkap.

PEQ client memakai kunci acak per request, `cipherSign` hasil RSA dan `cipherText` AES-ECB/base64; response code `200` didekripsi dengan kunci request terkait. Detail penting: helper membuat 16 byte acak lalu mengubahnya menjadi string hex 32 karakter yang dipakai sebagai key bytes oleh Forge. Jangan otomatis mengubahnya kembali menjadi 16 byte saat porting. Auth, user-info, PEQ, Auto-EQ dan firmware membutuhkan client/schema berbeda. Generic proxy JSON tidak menyelesaikan autentikasi atau enkripsi tersebut.

Probe jaringan audit hanya GET publik: homepage HTTP 200, measurement simple-list HTTP 200 berisi 4.544 entri, target simple-list HTTP 200 berisi 4.578 entri. Ini membuktikan endpoint katalog dapat dijangkau dari sesi ini, bukan login, upload, penghapusan, atau seluruh detail data sudah diuji.

Cache lama: daftar memang berisi 4.544/4.578 entri, tetapi hanya ada 10 detail measurement dan 12 detail target. Tiga detail measurement mempunyai `frData: null`. Offline penuh untuk seluruh pilihan memerlukan snapshot seluruh kurva yang tersedia dan optimizer lokal, bukan hanya daftar dropdown. Item yang memang tidak memiliki measurement harus ditandai unavailable, bukan diciptakan kurva pengganti.

## 7. Aset dan bug yang terbukti

Foto model tidak terkumpul hanya di `assets/flutter_assets/images/model/`. Folder itu banyak berisi ikon/status UI. Foto ada juga di `assets/flutter_assets/images/` dan drawable Android yang nama ZIP-nya diobfuscate. Resource table berhasil memulihkan nama yang dapat dipetakan ke model.

177 PNG kandidat perangkat telah disalin ke `build/audit/device-assets/`, termasuk duplikasi density dan gambar petunjuk. [device-assets.json](device-assets.json) mencatat path decoded, path asli APK, ukuran, dimensi, SHA-256, dan lokasi hasil ekstraksi. Contoh: JA11/KA17 state 915x915; K17 native 1080x692; KA11/KA13 state 204x442; FP3/FX17 state 213x438. Tidak semua gambar adalah HD atau cocok sebagai hero image; fallback SVG lokal tetap diperlukan.

| Temuan | Bukti / dampak |
| --- | --- |
| Salah tipe aset | Tujuh PNG portabel berisi HTML: cinema banner/movie dan game act/banner/fps/moba/mug. Daftar lengkap pada provenance. |
| False positive perangkat | Portabel mendeteksi teks header; legacy menganggap VID luas/nama substring cocok dan serial memilih `portList[0]` jika nama FiiO tidak ditemukan. |
| Status terlalu dini | `src/main.js` mengisi nama perangkat saat chooser dipilih, sebelum open/probe/readback berhasil. |
| Auth palsu | `src/local_server.js:502` membuat mock captcha; `:709` mengembalikan token offline dengan respons sukses saat upstream gagal. |
| Kontrak auth/preset hilang | Caller user-info meneruskan fixed URL tanpa query `cipherSign`. Caller get-peq meneruskan request tanpa membaca body terenkripsinya. Token dianggap layak proxy hanya dari prefix `Bearer ey`; cache sesi/preset memakai satu file bersama, belum terisolasi per akun. |
| Auto-EQ sintetis | `src/local_server.js:598`, `:642`, `:675` menyediakan kurva/hasil nol ketika server atau data gagal. |
| Boundary desktop lemah | `webSecurity:false`, permission handler selalu true, Quick Control memakai Node integration tanpa context isolation. |
| UI tidak deterministik | Injeksi JS/CSS, observer DOM dan perubahan chunk minified menggabungkan state, routing, hardware dan tampilan. |
| Lokalisasi bukan source | Core default `cn`; legacy mengganti teks setelah render. Penghilangan seluruh teks China membutuhkan katalog UI/error baru. |
| Build tidak dapat direproduksi penuh | Skrip memilih runtime pertama yang cocok di cache, hardcode versi/output, memakai shell copy, dan tidak memverifikasi checksum runtime yang diunduh. |

## 8. Keputusan dan batas penyelesaian

Rancangan pengganti ada di [ARCHITECTURE.md](ARCHITECTURE.md), dengan kriteria pengujian pada [ACCEPTANCE.md](ACCEPTANCE.md). Tahap berikutnya harus dimulai dengan model/capability registry dan fixtures, kemudian transport/state machine, storage/auth/sync, UI, desktop integration, dan packaging.

Audit ini belum membuktikan seluruh VID/PID/Usage, setiap command Android, paritas Flutter AOT, hardware readback, login nyata, atau installer yang siap distribusi. K11 dan model dengan transport yang belum dipetakan harus tetap berstatus belum terverifikasi. Ketiadaan bukti tidak diubah menjadi angka PID, command, respons sukses, atau klaim dukungan.

File runtime `src/`, `web_offline/`, package, preset, README dan LICENSE belum diubah. Laporan disajikan lebih dahulu sesuai urutan yang diminta. Tidak ada commit legacy yang ditulis ulang, tidak ada push, dan branch backup tetap utuh.

## 9. Reproduksi

```powershell
python scripts/audit-reference.py
python scripts/audit-protocol-vectors.py
# Setelah source/resource JADX tersedia di build/audit:
python scripts/summarize-audit.py
```

JADX diambil dari [rilis upstream 1.5.7](https://github.com/skylot/jadx/releases/tag/v1.5.7), diekstrak ke `build/audit/tools/jadx`, dan hash ZIP dicatat pada provenance. Atur `JADX_CONFIG_DIR`, `JADX_CACHE_DIR`, `JADX_TMP_DIR` ke subfolder `build/audit` agar tidak menulis profil global. Perintah yang dijalankan:

```text
jadx --no-res -j 4 -d build/audit/jadx build/audit/apk/classes.dex build/audit/apk/classes2.dex
jadx --no-src -d build/audit/apk-resources fioo-control.apk
```

Salinan web readable dibuat dengan Prettier 3.6.2 di `build/audit/web-readable/`, bukan di `web_offline`. Source referensi asli tetap utuh. JSON bukti memakai escape ASCII sehingga tidak menambahkan teks China atau emoji literal ke dokumentasi/source yang baru. Berkas forensik pihak ketiga disimpan terpisah di folder build yang tidak didistribusikan.
