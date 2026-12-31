# FLYPICK (`fp-catalog`) — Katalog Produk & Admin Panel

Aplikasi web katalog produk lintas negara yang dibangun dengan **Next.js 14 (App Router)**, **TypeScript**, **Tailwind CSS**, dan terhubung ke backend **FP AIO Service API**.

Dilengkapi halaman beranda (`/`), katalog publik interaktif (`/catalog`) dengan **Keranjang Titipan**, **Favorit**, serta pemesanan langsung ke **WhatsApp**, dan **Admin Panel** (`/admin`) dengan autentikasi multi-role.

---

## Fitur Utama

### 1. Halaman Publik
- **Landing Page (`/`):** Ringkasan layanan katalog, metrik jumlah produk & kategori secara live, alur pemesanan, daftar kategori pilihan, serta CTA menuju `/catalog` dan WhatsApp.
- **Katalog Interaktif (`/catalog`):**
  - Banner **PO Batch Schedule & Countdown** (`PoBatchBanner.tsx`) di atas katalog yang menampilkan nama batch aktif, tanggal tutup PO (WIB), dan countdown live (otomatis berubah ke mode urgensi saat sisa `<= 24 jam`).
  - Pencarian produk (berdasarkan nama, SKU, kategori, atau deskripsi), filter kategori & subkategori 2-level, filter rentang harga, dan pengurutan (*sorting*).
  - Infinite scroll untuk memuat produk bertahap.
  - **Favorit (Wishlist)** dan **Keranjang Titipan (Inquiry Cart)** berbasis context/local storage lengkap dengan strip pengingat tutup PO di footer drawer sebelum dikirim ke WhatsApp admin.
  - Mode terang & gelap (*Theme Toggle*).
- **Detail Produk (`/product/[slug]`):**
  - Galeri multi-foto interaktif (`ProductGallery.tsx`).
  - Informasi harga (IDR), estimasi berat, status, dan tabel spesifikasi dinamis.
  - Strip pengingat **PO Batch** tepat di atas tombol **Pesan via WhatsApp**, serta tombol **Simpan Favorit**, **Tambah ke Keranjang Titipan**, dan **Bagikan**.
  - Banner iklan slider (`ProductAdBannerSlider.tsx`) dan riwayat produk yang baru dilihat (*Recently Viewed*).
- **Tracking Order Publik (`/track`):**
  - Customer dapat melacak status order tanpa login menggunakan **Kode Order** (atau UUID, mendukung pre-fill `?code=...`) + **4 digit terakhir nomor HP/WA**.
  - Menampilkan ringkasan tagihan (Pembayaran 1 Barang & Pembayaran 2 Ongkir), badge status & **PO Batch**, `OrderTimeline` (riwayat status snapshot), daftar item & biaya external (termasuk baris reversal), serta tombol bantuan WhatsApp dan **Cetak / Simpan PDF Invoice**.
  - Menampilkan **Status Pembayaran & Tagihan** (status approval, rekening transfer tujuan + tombol **Salin Rekening**, preview bukti bayar, serta **Upload Bukti Transfer** langsung dengan auto-kompresi gambar di browser & validasi maks 5 MB) dan **Riwayat Pengembalian Dana (Refund)**.
  - Proxy same-origin `/api/public/orders/track` menyaring field internal (`id`, `batch_id`, `pic_id`, `customer_phone`, `actor_id/name/email`) dan mengirim `Cache-Control: no-store, private`.
- **Request by Link Publik (`/request`):**
  - Customer dapat mengajukan titip beli lewat link produk luar negeri (nama, nomor HP, daftar URL + qty + catatan) via proxy same-origin `/api/public/order-requests*` & `/api/public/order-request-links*`.
  - Mendukung pelacakan request by nomor HP (`?number=...`), edit qty / tambah / hapus link sebelum dikunci admin, cek kesiapan (`check`), serta konversi langsung menjadi Order resmi (`/track?code=...`).
- **Halaman Syarat & Ketentuan (`/tnc`):**
  - Menampilkan kategori kebijakan aktif (`Kebijakan Refund`, `Kebijakan Pengiriman`, dll.) beserta poin-poin ketentuannya secara terstruktur dari `GET /public/tnc` lengkap dengan tautan dari footer landing, katalog, pelacakan order, dan detail produk.
- **Sistem Iklan Banner & Detail Iklan (`/ads/[id]`):**
  - Hero banner slider otomatis di `/catalog` dan `/product/[slug]` (`AdBannerSlider.tsx`) dengan rasio konsisten **4:1** (`1600 × 400 px`) menampilkan hingga 3 slot iklan aktif dengan rotasi berbobot berdasarkan `daily_budget`.
  - Tracking event otomatis: `impression` via `IntersectionObserver` (1× saat terlihat), `click` sebelum navigasi ke detail, dan `share` pada halaman detail `/ads/[id]` (`AdDetailShareButton.tsx`) menggunakan first-party cookie `fp_visitor`.
  - Halaman detail iklan (`/ads/[id]`) merender konten HTML WYSIWYG yang telah disanitasi (`SanitizedHtml.tsx` + `DOMPurify`), dan otomatis mengembalikan `404` jika iklan berstatus `draft` atau di luar periode tayang.
- **PWA (Progressive Web App):**
  - Mendukung instalasi ke Home Screen (`public/manifest.webmanifest`, ikon `192×192`, `512×512`, dan `apple-touch-icon` di `public/icons/`) dengan `start_url: /catalog` dan mode `standalone`.
  - Service Worker ringan (`public/sw.js` + `ServiceWorkerRegistrar.tsx`) dengan strategi *network-first* untuk halaman publik, cache aset statis, dan halaman fallback `/offline` (`src/app/offline/page.tsx`).
  - Rute `/admin/*` dan `/api/*` dikecualikan dari manifest maupun cache Service Worker.

### 2. Admin Panel (`/admin`)
- **Autentikasi Multi-Role (`/admin/login`):** Login menggunakan email & password via backend `/admin/auth/login` dengan access token, refresh token cookie, dan ganti password (`AdminChangePasswordModal.tsx`). Proteksi rute melalui `src/middleware.ts`.
- **Dashboard (`/admin`):** Ringkasan KPI live (**Total Produk** tayang/draft, **Order Aktif**, **PO Batch Aktif**, **Kurs Yuan Aktif**), preview banner PO batch terdekat, tombol aksi cepat (**Buat Order**, **Tambah Produk**), dan tabel **5 Order Aktif Terbaru**.
- **Sidebar Terstruktur & Loading Skeleton:** Navigasi dikelompokkan berdasarkan alur kerja (**Utama**, **Katalog**, **Transaksi & PO**, **Pricing & Kurs**, dan **Pengaturan & Sistem** yang *collapsible*), dilengkapi badge live jumlah tagihan *Menunggu Verifikasi* pada menu **Pembayaran Order**, serta seluruh rute `/admin/*` memiliki `loading.tsx` skeleton.
- **Kelola Produk (`/admin/products`):**
  - Kartu filter status interaktif (**Total Produk**, **Produk Aktif / Published**, **Produk Draft**) dengan pagination, pencarian, filter kategori, dan filter **Klasifikasi Harga (Class)** (termasuk opsi `Tanpa Class`).
  - Kolom **Harga Base** & **Harga Markup** (hasil pricing rules atau simulasi rule aktif) tampil berdampingan.
  - Aksi satuan & massal (*bulk*): ubah status `published`/`draft`, pindah kategori, **atur klasifikasi harga (`class_id`)**, duplikasi produk, dan hapus produk.
  - Ekspor & impor Excel (`AdminExcelMenu.tsx`, `AdminExcelImportModal.tsx`) dengan dukungan kolom **Klasifikasi (Class)** dan **Harga Markup (Rp)**.
- **Form Produk (`/admin/products/new` & `/admin/products/[id]`):**
  - Input **Harga Jual Final (CNY)** dan **Harga Jual Final (IDR)** yang saling mengunci (*mutually exclusive*): mengisi CNY otomatis menghitung estimasi IDR menggunakan kurs aktif dari `GET /public/yuan-rates/active`, dan sebaliknya.
  - Pilihan **Klasifikasi Harga (Class)** dengan **Estimasi Harga Tampil (Markup)** secara live sebelum menyimpan.
  - Auto-slug generator, pembuatan kategori cepat, dan **Dynamic Specification Builder** (`Key` – `Value`).
  - Multi-upload foto dengan kompresi WebP di sisi client (`browser-image-compression`) dan pengaturan foto utama (`is_primary`).
  - **Varian Produk 1× Input (`/admin/products/new`, `/admin/products/[id]`, & `/product/[slug]`):** Buat & ubah produk beserta seluruh variannya sekaligus secara atomik (`POST`/`PUT /admin/products` dengan `variants[]`, harga CNY XOR IDR, SKU otomatis, atribut dinamis, foto per varian) serta pemilih varian interaktif di detail produk dan Daftar Titipan.
- **Kelola Kategori (`/admin/categories`):** Tambah, rename, dan hapus kategori maupun subkategori 2-level.
- **Klasifikasi Produk (`/admin/product-classes`):** Kelola klasifikasi harga produk (`code`, `name`, `description`) serta jumlah produk & rule terkait.
- **Pricing Rules (`/admin/price-rules`):** Atur aturan markup/harga minimum (`floor`, `add_flat`, `add_percent`) per klasifikasi berdasarkan band harga base IDR lengkap dengan deteksi overlap band dan panel **Live Simulation**.
- **Kelola Kurs Yuan (`/admin/yuan-rates`):** Atur kurs aktif `1 CNY → IDR` beserta riwayat perubahan kurs.
- **Kelola Iklan (`/admin/ads`):**
  - Daftar iklan banner dengan filter status (`Semua`, `Published`, `Draft`), informasi periode tayang, estimasi total billing, porsi rotasi harian, dan modal statistik 31 hari (`Impressions`, `Clicks`, `Shares`, `CTR`, serta breakdown harian).
  - Form **Buat Iklan** (`/admin/ads/new`) dan **Edit Iklan** (`/admin/ads/[id]`) terbuka di tab baru, lengkap dengan upload gambar banner (kompresi WebP, rekomendasi `1600 × 400 px` rasio `4:1`), pengaturan jadwal tayang, `daily_budget`, editor WYSIWYG (`react-draft-wysiwyg`) dengan upload gambar inline, serta toggle **Preview HTML**.
- **Kelola Akun Admin (`/admin/users`):** Tambah, edit profil/role/status, dan hapus akun admin.
- **Kelola Order (`/admin/orders`, `/admin/orders/new`, `/admin/orders/[id]`):**
  - Daftar order dengan filter **PO Batch** (`GET /admin/po-batches/{id}/orders`), status, PIC (`superadmin`), status aktif/voided, pencarian, kolom **Terakhir Update**, tombol cepat salin **Link Tracking**, dan pagination.
  - Form buat order manual: data customer, PIC (otomatis untuk `admin`, pilihan untuk `superadmin`), pilihan **PO Batch** opsional, picker produk katalog, input harga **CNY** otomatis terkonversi kurs aktif (atau nominal IDR langsung), multi-biaya external, notes, dan live total IDR.
  - Detail & siklus hidup order: tombol **Salin Link Tracking**, **Salin Rincian WA**, **Kirim ke WA** (`SendOrderWhatsAppModal`), **Cetak / PDF Invoice**, badge **Partner** (`superadmin`) jika order ditangani partner PO batch, edit info non-keuangan (termasuk ubah/lepas **PO Batch**), tambah item/biaya external baru, **Reversal** (koreksi pengurangan append-only), update status dengan timeline snapshot, dan **Void Order** (`superadmin`).
  - **Tagihan, Pembayaran & Refund Order (khusus `superadmin`):** Ringkasan `Sudah Lunas`, `Pending / Verifikasi`, `Total Refund`, `Sisa Tagihan`; form **Buat Tagihan**; **Upload Bukti**, **Setujui**, **Tolak**, **Batal**, dan helper **Terima Parsial** (`PartialPaymentModal`); pencatatan **Refund** (`order-payment-reversals`); shortcut **`Tagih WA` / `Kirim WA`** per tagihan/refund; serta prompt **1-klik Update Status Order** saat lunas.
- **Request by Link (`/admin/order-requests` & `/admin/order-requests/[id]`):**
  - Kelola permintaan titip beli via link dari customer (`admin` & `superadmin`), filter status (`Perlu Harga`, `Siap Convert`, `Terkunci`), lengkapi nama barang, harga CNY, dan klasifikasi produk untuk tiap link (menghasilkan `calculated_price` IDR dari backend), serta kunci/buka request (`is_lock`).
- **Pembayaran Order (`/admin/order-payments`, khusus `superadmin`):**
  - Antrian tagihan lintas order dengan filter **Status**, filter **Batch PO**, pencarian, skeleton loading, preview bukti, approval/reject/cancel, **Terima Parsial**, dan **Export CSV** (per filter/Batch PO).
  - Tab **Master Tipe Pembayaran** untuk CRUD & soft delete tipe tagihan order.
- **Bank & Rekening (`/admin/banks`, khusus `superadmin`):**
  - CRUD Master Bank dan Rekening Penerima dengan aturan maksimal 1 rekening aktif sebagai tujuan transfer utama serta proteksi hapus rekening aktif.
- **WhatsApp Gateway (`/admin/whatsapp`):**
  - Pairing perangkat WhatsApp via QR code, cek status koneksi, dan kirim pesan order langsung dari detail order admin.
- **Jadwal PO (`/admin/po-batches` & `/admin/po-batches/[id]`):**
  - Kelola daftar jadwal PO batch (Tambah, Edit dengan timestamp WIB eksplisit `+07:00`, Hapus), filter tab `Semua` / `Aktif` / `Selesai` dengan skeleton refetch, dan preview langsung banner publik.
  - **Partner PO Batch (`/admin/po-batches/[id]`, khusus `superadmin`):** Assign third-party partner ke batch, assign/lepas order aktif batch ke partner (disertai ringkasan total nilai order), serta catat/edit/hapus pembayaran ke partner (auto pre-fill rekening terakhir + upload bukti transfer terkompresi).
- **Master Partner / Third Party (`/admin/third-parties`, khusus `superadmin`):**
  - CRUD master jastiper/shopper/shipper pihak ketiga lengkap dengan nomor telepon/WA, deskripsi, dan info tambahan key-value fleksibel.
- **Status Order (`/admin/order-statuses`, khusus `superadmin`):** Tambah status baru ke pool (`code` + `name`), atur urutan via drag & drop, inline rename label, dan tetapkan status default awal.
- **Syarat & Ketentuan (`/admin/tnc`, khusus `superadmin`):** Kelola tipe & butir TnC (tambah, edit, toggle aktif/nonaktif `enabled`, atur `sort_order`, hapus) serta tab **Riwayat Audit** (`GET /admin/tnc/audit`).

---

## Tech Stack

- **Framework:** Next.js 14 (`14.2.35`, App Router), React 18, TypeScript
- **Styling, Font & Icons:** Tailwind CSS, `@fontsource/plus-jakarta-sans` (self-hosted), Lucide React
- **Backend API:** FP AIO Service API (`NEXT_PUBLIC_API_BASE_URL`)
- **Form, Validation & UI:** React Hook Form, Zod, `react-toastify`
- **WYSIWYG & HTML Sanitizer:** `react-draft-wysiwyg`, `draft-js`, `draftjs-to-html`, `html-to-draftjs`, `dompurify`
- **Image Optimization:** `browser-image-compression`
- **Testing & CI:** Vitest (`npm run test:unit`), Playwright (`npm run test:e2e`), GitHub Actions (`.github/workflows/ci.yml`)

---

## Struktur Direktori

```text
fp-catalog/
├── .github/workflows/ci.yml                # GitHub Actions CI (Lint, Typecheck, Unit Test, Build & Playwright E2E)
├── next.config.mjs                         # Konfigurasi Next.js (remotePatterns *.supabase.co & security headers)
├── playwright.config.ts                    # Konfigurasi E2E test Playwright
├── vitest.config.mjs                       # Konfigurasi Unit Test Vitest
├── tests/
│   ├── unit/                               # Unit test helper & kalkulasi (Vitest)
│   └── e2e/                                # Pengujian E2E (katalog, detail produk, ads, security & admin auth)
├── public/
│   ├── manifest.webmanifest                # Web App Manifest PWA (katalog publik)
│   ├── sw.js                               # Service Worker (offline fallback & asset cache)
│   └── icons/                              # Ikon PWA (192x192, 512x512, apple-touch-icon)
└── src/
    ├── middleware.ts                       # Proteksi rute /admin/*
    ├── constants/                          # Konstanta terpusat (api, cookies, date, jastip, product, storage)
    ├── types/database.ts                   # Definisi tipe data (Product, Category, dll.)
    ├── context/                            # InquiryCartContext, WishlistContext, ThemeContext
    ├── lib/
    │   ├── api-client.ts                   # Helper base URL & parser response FP AIO Service API
    │   ├── auth-token.ts                   # Verifikasi & refresh token admin
    │   ├── public-api.ts                   # Fetch data publik (produk, kategori, kurs yuan aktif)
    │   ├── public-ads.ts                   # Fetch slot/detail iklan & tracking event publik
    │   ├── public-orders.ts                # Helper validasi, sanitasi & fetch tracking order publik
    │   ├── po-batch.ts                       # Helper countdown, fase, format WIB & fetch PO batch publik
    │   ├── catalog-launch.ts                 # Helper jadwal pre-launch / Coming Soon halaman /catalog
    │   ├── public-tnc.ts                     # Fetch publik Syarat & Ketentuan (/public/tnc)
    │   ├── tnc-utils.ts                      # Normalisasi, sorting & validasi tipe/item TnC
    │   ├── visitor-id.ts                   # Pengelola first-party cookie `fp_visitor` (UUID v4)
    │   ├── category-utils.ts               # Utilitas tree kategori 2-level
    │   ├── admin-product-utils.ts          # Utilitas filter produk admin konsisten
    │   ├── variant-utils.ts                # Mapping, validasi XOR harga & utilitas varian produk
    │   ├── price-rules-utils.ts            # Simulasi, deteksi overlap, validasi & resolusi markup pricing rules
    │   ├── order-utils.ts                  # Utilitas status order, kalkulasi reversal, ringkasan WA & validasi URL
    │   ├── payment-utils.ts                # Normalisasi bank/payment/refund, validasi parsial, CSV export & pesan WA
    │   ├── payment-image-compress.ts       # Auto-kompresi WebP bukti pembayaran di browser
    │   ├── whatsapp-utils.ts               # Normalisasi nomor HP & status WhatsApp Gateway
    │   ├── jastip-calc.ts                  # Utilitas kalkulasi harga & berat jastip
    │   ├── excel.ts                        # Utilitas ekspor/impor Excel
    │   └── utils.ts                        # formatIDR, formatDateWIB, slugify, cn
    ├── components/                         # Struktur Atomic Design
    │   ├── atoms/                          # Badge, Skeleton, ThemeToggleButton, WishlistButton, SanitizedHtml, dll.
    │   ├── molecules/                      # PoBatchBanner, OrderTimeline, OrderInvoicePrintView, PartialPaymentModal, SendOrderWhatsAppModal, dll.
    │   └── organisms/                      # AdminShell, CatalogClient, PublicOrderTracker, PublicOrderRequestClient, AdminOrderDetail, AdminOrderRequestsManager, AdminOrderRequestDetail, OrderPaymentsSection, AdminBanksManager, AdminOrderPaymentsManager, AdminThirdPartiesManager, AdminPoBatchPartnersManager, AdminWhatsAppManager, dll.
    └── app/
        ├── page.tsx                        # Landing page (/)
        ├── catalog/page.tsx                # Katalog publik (/catalog)
        ├── track/page.tsx                  # Tracking order publik (/track)
        ├── request/page.tsx                # Request by Link publik (/request)
        ├── tnc/page.tsx                    # Syarat & Ketentuan publik (/tnc)
        ├── offline/page.tsx                # Halaman fallback offline PWA (/offline)
        ├── product/[slug]/page.tsx         # Detail produk (/product/[slug])
        ├── ads/[id]/page.tsx               # Halaman detail iklan publik (/ads/[id])
        ├── api/public/
        │   ├── ads/                        # Proxy same-origin untuk /public/ads & tracking
        │   ├── order-payments/[id]/image/  # Proxy same-origin upload bukti transfer customer
        │   ├── order-requests/             # Proxy same-origin /public/order-requests (create, by-number, check, convert)
        │   ├── order-request-links/        # Proxy same-origin /public/order-request-links (add, qty, delete)
        │   ├── orders/track/               # Proxy same-origin & sanitasi untuk /public/orders/track
        │   ├── po-batches/next/            # Proxy same-origin untuk /public/po-batches/next
        │   └── products/                   # Proxy same-origin untuk /public/products
        ├── actions/                        # Server Actions (auth, product, product-classes, price-rules, tnc, ads, categories, users, yuan-rates, orders, order-requests, order-payments, order-statuses, po-batches, po-batch-partners, third-parties, whatsapp)
        └── admin/
            ├── page.tsx                    # Dashboard Admin (/admin)
            ├── login/page.tsx              # Login Admin (/admin/login)
            ├── banks/page.tsx              # Master Bank & Rekening Tujuan (/admin/banks)
            ├── order-payments/page.tsx     # Antrian Pembayaran, Filter Batch PO, Export CSV & Tipe Bayar (/admin/order-payments)
            ├── whatsapp/page.tsx           # Pairing & Status WhatsApp Gateway (/admin/whatsapp)
            ├── orders/
            │   ├── page.tsx                # Daftar Order & Filter PO Batch (/admin/orders)
            │   ├── new/page.tsx            # Buat Order Baru (/admin/orders/new)
            │   └── [id]/page.tsx           # Detail, Reversal, Status & Void Order (/admin/orders/[id])
            ├── order-requests/
            │   ├── page.tsx                # Daftar Request by Link (/admin/order-requests)
            │   └── [id]/page.tsx           # Detail & Pricing Request by Link (/admin/order-requests/[id])
            ├── po-batches/
            │   ├── page.tsx                # Kelola Jadwal PO Batch (/admin/po-batches)
            │   └── [id]/page.tsx           # Kelola Partner, Order & Pembayaran per PO Batch (/admin/po-batches/[id])
            ├── third-parties/page.tsx      # Master Partner / Third Party (/admin/third-parties)
            ├── order-statuses/page.tsx     # Kelola Status Order Pool (/admin/order-statuses)
            ├── tnc/page.tsx                # Kelola Syarat & Ketentuan & Audit (/admin/tnc)
            ├── ads/
            │   ├── page.tsx                # Kelola Iklan (/admin/ads)
            │   ├── new/page.tsx            # Buat Iklan (/admin/ads/new)
            │   └── [id]/page.tsx           # Edit Iklan (/admin/ads/[id])
            ├── categories/page.tsx         # Kelola Kategori (/admin/categories)
            ├── product-classes/page.tsx    # Kelola Klasifikasi Produk (/admin/product-classes)
            ├── price-rules/page.tsx        # Kelola Pricing Rules & Live Simulation (/admin/price-rules)
            ├── yuan-rates/page.tsx         # Kelola Kurs Yuan (/admin/yuan-rates)
            ├── users/page.tsx              # Kelola Admin (/admin/users)
            └── products/
                ├── page.tsx                # Kelola Produk (/admin/products)
                ├── new/page.tsx            # Tambah Produk (/admin/products/new)
                └── [id]/page.tsx           # Edit Produk (/admin/products/[id])
```

---

## Keamanan & CI/CD

- **Autentikasi Admin:** Cookie `httpOnly` (`sameSite: lax`, `secure` di production) dengan verifikasi JWT ke backend (`/admin/auth/verify`) baik pada `middleware.ts` (termasuk Server Actions) maupun `resolveAdminSession()`, serta validasi path internal untuk parameter `from` di `/admin/login`.
- **HTTP Security Headers & Image Proxy:** `next.config.mjs` membatasi `images.remotePatterns` hanya ke `*.supabase.co` (dan `localhost` saat dev) serta menambahkan header `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Strict-Transport-Security`.
- **CI (GitHub Actions):** Setiap Pull Request ke `develop` dan `production` otomatis menjalankan `Lint, Typecheck, Unit Test & Build` serta `Playwright E2E` (`.github/workflows/ci.yml`).

---

## Panduan Instalasi & Menjalankan Proyek

### 1. Clone Repositori & Instal Dependencies

```bash
git clone https://github.com/Flypick-Nevermind/fp-catalog.git
cd fp-catalog
npm install
```

### 2. Konfigurasi Environment Variables

Buat file `.env` di root proyek dan sesuaikan nilai variabel berikut:

```env
# BACKEND API CONFIGURATION
NEXT_PUBLIC_API_BASE_URL="https://fp-catalog-service-production.up.railway.app"

# STORE & WHATSAPP CONFIGURATION
NEXT_PUBLIC_STORE_NAME="FLYPICK"
NEXT_PUBLIC_WHATSAPP_NUMBER="6281234567890"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
# Jadwal launching /catalog (ISO-8601 WIB). Isi "off" untuk mematikan mode Coming Soon.
NEXT_PUBLIC_CATALOG_LAUNCH_AT="2026-12-15T00:00:00+07:00"
```

### 3. Jalankan Server Development

```bash
npm run dev
```

- **Landing Page:** [http://localhost:3000](http://localhost:3000)
- **Katalog Publik:** [http://localhost:3000/catalog](http://localhost:3000/catalog)
- **Syarat & Ketentuan:** [http://localhost:3000/tnc](http://localhost:3000/tnc)
- **Tracking Order Publik:** [http://localhost:3000/track](http://localhost:3000/track)
- **Request by Link Publik:** [http://localhost:3000/request](http://localhost:3000/request)
- **Admin Panel:** [http://localhost:3000/admin](http://localhost:3000/admin)

### 4. Script Lainnya

- **Build produksi:** `npm run build`
- **Jalankan produksi:** `npm run start`
- **Lint:** `npm run lint`
- **Unit Test (Vitest):** `npm run test:unit`
- **E2E Test (Playwright):** `npm run test:e2e`
