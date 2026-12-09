# Rancangan pengganti FiiO Control Desktop

Status: desain untuk implementasi berikutnya, bukan deskripsi kemampuan runtime yang sudah tersedia.
Developer: Rama Armytha (Rama-X2). Repository: https://github.com/Rama-X2/fiio-control-desktop. License: GPLv3.

## Batas modul

```text
desktop/main
  ApplicationService / DeviceState / CommandDispatcher
  WindowManager / Tray / Hotkeys / OSD / WindowsStartup
  IPC validation / AuthVault / PresetRepository / SyncService
        |
        | typed IPC, payload validation, request IDs
        v
hardware/host (dedicated sandboxed renderer kept alive with the app)
  DeviceRegistry -> SessionStateMachine -> CommandQueue
  WebHidTransport / WebSerialTransport -> model adapters
        |
        v
hardware/protocols (pure TypeScript encoders/decoders)

desktop/ui (clean Vue 3 + TypeScript source)
  Studio / Devices / EQ / Presets / AutoEQ / Account / Settings
  QuickControl and OSD share components and selectors

domain
  PresetSchema / Capabilities / Biquad / ResponseCurve / AutoEqOptimizer
```

Arsitektur tetap memakai Electron sesuai permintaan. Nuansa desktop berasal dari state yang konsisten, shortcut/tray/window lifecycle, keyboard navigation, layout dan komponen milik aplikasi. Tidak ada pemuatan website resmi ke main window, scraping DOM, atau injeksi ke bundle vendor. Vue dipilih untuk mempertahankan kedekatan ekosistem referensi, dengan source komponen sendiri.

Main process menjadi pemilik state aplikasi. Hardware host menjadi satu-satunya pemilik handle perangkat. Window Studio atau flyout boleh ditutup/dibuka tanpa membuka koneksi DAC kedua. Renderer UI tidak menerima token, kredensial, akses filesystem, maupun perintah shell.

## 1. Registry dan kontrak hardware

Setiap entry memuat:

```text
modelId, aliases, transport
identities: VID, PID, interface, UsagePage, Usage, report IDs, report lengths
firmwareRange, mode, evidence reference, validation status
capabilities: readable/writable/range/step/filterTypes/bandCount
protocolId, probe, response schema, pacing, readback strategy
```

Nilai unknown tetap null. Nama produk digunakan untuk memperkuat identifikasi, bukan memberi izin otomatis. Discovery filter vendor belum cukup untuk memilih perangkat. Registry memisahkan aplikasi normal, bootloader, UAC mode dan firmware revision. `UNKNOWN`, `USB Audio`, `USB20`, serta port serial pertama tidak pernah menjadi fallback untuk penulisan.

State koneksi:

```text
absent -> discovered -> opening -> probing -> ready
                   -> ambiguous / unsupported / failed
ready -> disconnecting -> absent
ready -> disconnected / failed
```

`ready` hanya tercapai setelah handle berhasil dibuka, descriptor cocok dan probe identitas/readback yang diketahui valid berhasil. Notifikasi "Connected: [model]" dan navigasi perangkat mengikuti transisi ini. Saat tidak ada DAC, UI tetap membuka pustaka preset/editor offline, tidak membuat query EQ, dan tidak menghasilkan spam retry.

Setiap sesi mempunyai generation ID. Unplug membatalkan antrean, timeout, listener dan permintaan lama. Replug membentuk sesi baru; respons lama tidak boleh mengubah state baru. Dua DAC tidak boleh dipilih acak: gunakan identitas terakhir yang telah diikat pengguna atau tampilkan pemilih perangkat dalam UI aplikasi bila ambigu.

Adapter dipisahkan:

| Adapter | Referensi / kebutuhan |
| --- | --- |
| Generic FiiO HID | AA/BB framing, CRC, sequence, report ID/length dari descriptor. |
| K17/K19 serial | FC/FA framing, parser panjang, tabel kuantisasi, heartbeat terkoordinasi. |
| BT11/Air Link | Bedakan mode tengtai dan controller lama; PEQ/pairing/OTA tidak dicampur. |
| KA11/KA13/USB legacy | Port dari register protocol Android sesudah transport Windows dan mapping terbukti. |
| Bluetooth legacy | BLE/GATT atau transport vendor yang dibuktikan dari call graph; tidak dianggap WebHID. |
| Firmware/rescue | Lifecycle terpisah dari kontrol audio; pemulihan bukan efek samping connect. |

WebHID/WebSerial diprioritaskan untuk perangkat yang kompatibel. Jika legacy memerlukan native USB helper, evaluasi binding Windows pada interface kontrol terpisah; jangan mengganti driver audio seluruh perangkat. Capability yang hanya tersedia lewat transport Android tertentu tetap ditandai belum tersedia sampai jalur Windows dibuktikan.

Antrean per perangkat wajib single-flight untuk protokol tanpa korelasi yang memadai. Pertahankan pacing referensi 100/200/300 ms sesuai keluarga sampai trace membuktikan aman untuk diubah. Decoder memeriksa panjang, report ID, sequence, command, CRC dan tipe respons. Timeout adalah kegagalan, bukan band flat. Pengaturan tampilan mengikuti readback/ACK; gagal tulis tidak boleh tetap ditampilkan seolah berhasil.

Porting core dilakukan sebagai fungsi TypeScript murni dengan fixtures dari snapshot acuan; jangan import bundle 2 MB beserta Vue store sebagai hardware API. Hash source referensi dan rentang fungsi dicatat per adapter. Formula biquad memakai parameter dan sample rate yang sama dengan encoder; kurva UI dan nilai yang dikirim tidak boleh berbeda.

## 2. Penyimpanan offline

- Preset JSON versioned menjadi format kanonik, dengan stable UUID, nama, sumber, model/capability constraints, preamp, band, bypass dan provenance.
- `PresetRepository` melakukan atomic write via temporary sibling file, rename, dan recovery file terakhir yang valid. Preset bawaan immutable; custom berada di direktori data pengguna yang writable.
- Instalasi NSIS menyimpan data di `userData`; portable mempunyai marker yang jelas dan direktori data portabel writable, dengan fallback eksplisit jika folder read-only. Jangan menulis ke `resources/app` atau ASAR.
- Migrasi legacy hanya membaca file yang schema-nya valid. Token/captcha mock, kurva sintetis, akun default palsu, dan cache respons error tidak dimigrasikan sebagai data resmi.
- Settings memakai schema dan migration version. `studioAppearance` dan `quickAppearance` mempunyai theme/accent terpisah; locale aplikasi bersama `en`/`id`.
- Wallpaper dipilih melalui dialog native, diperiksa MIME/ukuran, disalin ke data directory, lalu direferensikan dengan asset ID. Blur dan accent dipersistenkan; renderer tidak menerima arbitrary path dari cloud.

Offline startup tidak menunggu DNS, token refresh, server lokal eksternal, atau framework dari CDN. Shell, font, avatar default SVG, ikon, katalog bawaan dan aset perangkat dibundel. Tidak ada toast koneksi gagal pada startup offline normal.

## 3. Auth dan sinkronisasi

`AuthService` mempunyai status yang berbeda: signed-out, authenticated-online, cached-session-offline, reauthentication-required. User yang pernah login tetap mempunyai identitas dan preset lokal saat offline, tanpa membuat token baru. Expiry/revocation memblokir mutasi cloud, bukan menghapus preset lokal.

Token refresh dan access token disimpan melalui `safeStorage`/DPAPI di main process. Simpan token sebagai pilihan utama; jangan menyimpan password kecuali memang diperlukan dan dienkripsi. Bila enkripsi tidak tersedia, jangan diam-diam turun ke plaintext. UI hanya menerima display name, avatar asset ID dan status sesi. Default signed-out bernama `User`.

Login mengikuti call-site resmi: client grant -> captcha server -> password/mobile grant -> encrypted user info. Captcha selalu berasal dari server. Error upstream dipetakan ke kode domain dan terjemahan lokal, tidak ditampilkan mentah dalam bahasa China. Refresh grant masih menjadi pekerjaan verifikasi kontrak; jangan menganggap prefix token membuktikan validitas.

Gunakan client terpisah:

1. Auth client: form encoding, Bearer client/user token, lifecycle captcha.
2. PEQ client: RSA key wrapping, AES payload/response, request-key correlation, pagination.
3. Auto-EQ catalogue client: list/detail JSON tanpa interceptor PEQ.
4. Optimizer client: endpoint fasthub dengan schema terpisah.
5. Firmware catalogue client: query cipherSign, response key, state/lang/model.

Tidak ada generic proxy URL yang bisa diarahkan ke host arbitrary. IPC dan network layer membatasi operasi serta host yang diketahui. Tombol Sync memicu pemeriksaan reachability ringan; network state membedakan offline, service-unavailable, auth-required, syncing, up-to-date. `navigator.onLine` hanya petunjuk.

Sinkronisasi menggunakan cache dahulu, refresh latar belakang, timeout bounded, exponential backoff dengan jitter, request deduplication, dan penyimpanan revision/updatedAt. Cache dipisahkan per akun dan per model. Beralih akun tidak boleh mencampurkan private preset.

Mutasi cloud mempunyai outbox dan status nyata. Tanpa idempotency key resmi, create yang timeout tidak boleh dikirim ulang tanpa rekonsiliasi: server mungkin sudah menyimpan preset. Konflik update ditampilkan dengan salinan lokal yang tetap tersedia. Delete cloud adalah aksi eksplisit, berbeda dari menghapus salinan lokal. Audit ini tidak melakukan mutasi cloud.

## 4. Auto-EQ yang benar saat offline

Pisahkan tiga hal: katalog nama, data kurva, dan solver. Saat ini hanya daftar lengkap yang tersedia; cakupan detail cache sangat kecil. Untuk target "seluruh pilihan offline", paket data harus menyertakan seluruh measurement/target yang mempunyai kurva, schema/version/checksum, atribusi sumber, dan metadata yang menyatakan item mana tidak memiliki data.

Implementasikan optimizer lokal dalam worker dengan algoritme yang dapat diuji terhadap fixtures server resmi. Cache hasil berdasarkan measurement hash, target hash, parameter, sample rate, band count, filter constraints dan versi solver. Biquad saja tidak menggantikan optimizer. Cache hasil dapat digunakan offline; fitting baru memerlukan solver lokal yang benar-benar tersedia.

Kurva yang hilang ditandai belum diunduh/tidak tersedia. Jangan memberi nama "Harman" pada kurva nol. Jangan memberi status sukses pada response kosong. Progress download bertahap dan resume tidak boleh menghalangi kontrol DAC.

Anti-clipping adalah kebijakan host berdasarkan puncak respons gabungan semua filter plus preamp, dengan headroom dan validasi rentang perangkat. Menjumlahkan gain maksimum satu band tidak cukup untuk filter bertumpuk. Jangan mengiklankannya sebagai DRE/limiter hardware jika capability perangkat tidak membuktikan itu.

## 5. UI desktop, tray, shortcut dan format preset

Vue source menggunakan komponen dan design tokens untuk light/dark, enam accent yang diminta, wallpaper dan blur. Semua label/error/toast berasal dari katalog `en`/`id`. Non-input memakai `user-select:none` dan drag prevention; textbox tetap bisa diseleksi/disalin. Context menu browser dinonaktifkan, sedangkan menu native edit pada input bisa dibuat secara khusus.

Tidak ada remote HTML di renderer dengan privilege. Gunakan context isolation, sandbox, Node integration off, webSecurity on, CSP, validasi sender/frame pada IPC, pembatasan navigasi dan window.open. Jika aset perlu origin HTTP untuk WebHID/WebSerial, layani static files saja di loopback port dinamis dengan proteksi Host/path; operasi persistence/cloud tetap lewat IPC. Jangan mengekspos token atau endpoint mutasi tanpa otorisasi ke localhost.

Studio, flyout dan hotkeys memakai `CommandDispatcher` yang sama. Daftar command: apply favorite 1..9, next/previous, toggle EQ, DAC mute, volume/gain up/down, toggle flyout, toggle Studio. Shortcut tersimpan, konflik registrasi dilaporkan, dan profile switch OSD baru ditampilkan setelah operasi berhasil. Tidak ada klaim bahwa semua game/exclusive input mode pasti meneruskan hotkey OS; itu perlu uji nyata.

Tray klik kiri membuka flyout dekat taskbar, memperhitungkan DPI/multi-monitor/work area. Klik kanan menyediakan preset, startup, start minimized, create shortcuts dan exit. Theme/accent flyout independen, tetapi device/preset/gain state berasal dari service yang sama. Hardware-disabled controls menjelaskan capability yang kurang. Master volume DAC dan volume Windows adalah target berbeda dan harus diberi label sesuai implementasi.

Importer terpisah untuk FiiO JSON, EqualizerAPO/AutoEQ parametric text, Peace, Wavelet GraphicEQ dan Squiglink data yang benar-benar tersedia. Normalisasi finite values, unit, gain/preamp, Q, filter type, bypass dan batas band. Wavelet/GraphicEQ tidak identik dengan PEQ: konversi fitting harus ditandai approximate serta memperlihatkan error kurva. Jangan silently truncate filter atau mengganti tipe unsupported. Drag-and-drop memakai jalur validasi yang sama.

## 6. Packaging dan urutan implementasi

Tetapkan versi dependencies/runtime secara exact setelah mengevaluasi dukungan Windows x64 dan ia32. Kedua arsitektur diuji terpisah, terutama bila ada native helper. Pipeline memproduksi folder portable, ZIP, dan NSIS dari artifact manifest yang sama. Runtime download wajib cocok versi/arsitektur dan SHA-256; gunakan API filesystem dan argument arrays, bukan shell string concatenation. Build tidak pernah menghapus folder portabel referensi.

Paket mengecualikan APK, hasil dekompilasi, tools audit, cache sesi, kredensial, `.git`, legacy UI dan fixture sensitif. Pertahankan author/repository/GPLv3 pada package, About, footer, README dan LICENSE; catat third-party asset/protocol provenance secara terpisah. Installer yang dibuat proyek ini adalah installer desktop tidak resmi untuk FiiO, bukan rilis resmi produsen.

Tahap implementasi berurutan:

1. Registry/capability schema, preset schema, fixture codec dan parser tanpa hardware writes.
2. Transport owner, state machine, simulator, queue cancellation dan satu model yang benar-benar diverifikasi.
3. Offline persistence/migration, clean Studio/Quick Control dan shared commands.
4. Auth vault, login nyata, encrypted cloud client, cache/outbox dengan integration tests.
5. Snapshot kurva dan solver offline; format import/export; perluasan adapter Android sesuai bukti.
6. Hotkeys, startup, shortcuts, OSD, lokalisasi dan UI visual tests.
7. Portable/NSIS x64 dan ia32, install/uninstall/offline smoke, publish-ready README dan commit history di branch baru.

Tidak ada tahap yang dinyatakan selesai hanya karena kontrolnya tampil. Definition of done adalah perilaku dan hasil uji pada [ACCEPTANCE.md](ACCEPTANCE.md).
