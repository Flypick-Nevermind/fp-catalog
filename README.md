# FLYPICK (`fp-catalog`) — Katalog Produk & Admin Panel

Aplikasi web katalog produk lintas negara yang dibangun dengan **Next.js 14 (App Router)**, **TypeScript**, **Tailwind CSS**, dan terhubung ke backend **FP AIO Service API**.

Dilengkapi halaman beranda (`/`), katalog publik interaktif (`/catalog`) dengan **Keranjang Titipan**, **Favorit**, serta pemesanan langsung ke **WhatsApp**, dan **Admin Panel** (`/admin`) dengan autentikasi multi-role.

---

## Fitur Utama

### 1. Halaman Publik
- **Landing Page (`/`):** Ringkasan layanan katalog, metrik jumlah produk & kategori secara live, alur pemesanan, daftar kategori pilihan, serta CTA menuju `/catalog` dan WhatsApp.
- **Katalog Interaktif (`/catalog`):**
  - Pencarian produk, filter kategori & subkategori 2-level, filter rentang harga, dan pengurutan (*sorting*).
  - Infinite scroll untuk memuat produk bertahap.
  - **Favorit (Wishlist)** dan **Keranjang Titipan (Inquiry Cart)** berbasis context/local storage untuk mengumpulkan produk sebelum dikirim ke WhatsApp admin.
  - Mode terang & gelap (*Theme Toggle*).
- **Detail Produk (`/product/[slug]`):**
  - Galeri multi-foto interaktif (`ProductGallery.tsx`).
  - Informasi harga (IDR), estimasi berat, status, dan tabel spesifikasi dinamis.
  - Tombol **Simpan Favorit**, **Tambah ke Keranjang Titipan**, **Bagikan**, dan **Pesan via WhatsApp**.
  - Riwayat produk yang baru dilihat (*Recently Viewed*).

### 2. Admin Panel (`/admin`)
- **Autentikasi Multi-Role (`/admin/login`):** Login menggunakan email & password via backend `/admin/auth/login` dengan access token, refresh token cookie, dan ganti password (`AdminChangePasswordModal.tsx`). Proteksi rute melalui `src/middleware.ts`.
- **Kelola Produk (`/admin`):**
  - Kartu filter status interaktif (**Total Produk**, **Produk Aktif / Published**, **Produk Draft**) dengan pagination, pencarian, dan filter kategori.
  - Aksi satuan & massal (*bulk*): ubah status `published`/`draft`, duplikasi produk, dan hapus produk.
  - Ekspor & impor Excel (`AdminExcelMenu.tsx`, `AdminExcelExportMenu.tsx`, `AdminExcelImportModal.tsx`).
- **Form Produk (`/admin/products/new` & `/admin/products/[id]`):**
  - Input **Harga Jual Final (CNY)** dan **Harga Jual Final (IDR)** yang saling mengunci (*mutually exclusive*): mengisi CNY otomatis menghitung estimasi IDR menggunakan kurs aktif dari `GET /public/yuan-rates/active`, dan sebaliknya.
  - Auto-slug generator, pembuatan kategori cepat, dan **Dynamic Specification Builder** (`Key` – `Value`).
  - Multi-upload foto dengan kompresi WebP di sisi client (`browser-image-compression`) dan pengaturan foto utama (`is_primary`).
- **Kelola Kategori (`/admin/categories`):** Tambah, rename, dan hapus kategori maupun subkategori 2-level.
- **Kelola Kurs Yuan (`/admin/yuan-rates`):** Atur kurs aktif `1 CNY → IDR` beserta riwayat perubahan kurs.
- **Kelola Akun Admin (`/admin/users`):** Tambah, edit profil/role/status, dan hapus akun admin.

---

## Tech Stack

- **Framework:** Next.js 14 (App Router), React 18, TypeScript
- **Styling & Icons:** Tailwind CSS, Lucide React
- **Backend API:** FP AIO Service API (`NEXT_PUBLIC_API_BASE_URL`)
- **Form, Validation & UI:** React Hook Form, Zod, `react-toastify`
- **Image Optimization:** `browser-image-compression`
- **Testing:** Playwright (`npm run test:e2e`)

---

## Struktur Direktori

```text
fp-catalog/
├── .env.example                            # Contoh konfigurasi environment variables
├── playwright.config.ts                    # Konfigurasi E2E test Playwright
├── tests/e2e/                              # Pengujian E2E (katalog, detail produk, admin)
└── src/
    ├── middleware.ts                       # Proteksi rute /admin/*
    ├── types/database.ts                   # Definisi tipe data (Product, Category, dll.)
    ├── context/                            # InquiryCartContext, WishlistContext, ThemeContext
    ├── lib/
    │   ├── api-client.ts                   # Helper base URL & parser response FP AIO Service API
    │   ├── auth-token.ts                   # Verifikasi & refresh token admin
    │   ├── public-api.ts                   # Fetch data publik (produk, kategori, kurs yuan aktif)
    │   ├── category-utils.ts               # Utilitas tree kategori 2-level
    │   ├── excel.ts                        # Utilitas ekspor/impor Excel
    │   └── utils.ts                        # formatIDR, slugify, cn
    ├── components/
    │   ├── CatalogClient.tsx               # Halaman katalog publik interaktif
    │   ├── ProductGallery.tsx              # Galeri multi-foto detail produk
    │   ├── ProductDetailActions.tsx        # Aksi keranjang, wishlist, dan WhatsApp di detail produk
    │   ├── AdminShell.tsx                  # Layout & navigasi sidebar admin
    │   ├── AdminProductTable.tsx           # Tabel manajemen produk admin
    │   ├── ProductForm.tsx                 # Form tambah/edit produk + kalkulasi kurs CNY/IDR
    │   ├── MultiImageUploader.tsx          # Upload & kompresi gambar produk
    │   ├── AdminCategoryManager.tsx        # Manajemen kategori & subkategori
    │   ├── AdminYuanRatesManager.tsx       # Manajemen kurs Yuan aktif & riwayat
    │   └── AdminUsersManager.tsx           # Manajemen akun admin
    └── app/
        ├── page.tsx                        # Landing page (/)
        ├── catalog/page.tsx                # Katalog publik (/catalog)
        ├── product/[slug]/page.tsx         # Detail produk (/product/[slug])
        ├── actions/                        # Server Actions (auth, product, categories, users, yuan-rates)
        └── admin/
            ├── page.tsx                    # Kelola Produk (/admin)
            ├── login/page.tsx              # Login Admin (/admin/login)
            ├── categories/page.tsx         # Kelola Kategori (/admin/categories)
            ├── yuan-rates/page.tsx         # Kelola Kurs Yuan (/admin/yuan-rates)
            ├── users/page.tsx              # Kelola Admin (/admin/users)
            └── products/
                ├── new/page.tsx            # Tambah Produk (/admin/products/new)
                └── [id]/page.tsx           # Edit Produk (/admin/products/[id])
```

---

## Panduan Instalasi & Menjalankan Proyek

### 1. Clone Repositori & Instal Dependencies

```bash
git clone https://github.com/Flypick-Nevermind/fp-catalog.git
cd fp-catalog
npm install
```

### 2. Konfigurasi Environment Variables

Salin `.env.example` menjadi `.env`:

```bash
cp .env.example .env
```

Sesuaikan nilai variabel di dalam `.env`:

```env
# BACKEND API CONFIGURATION
NEXT_PUBLIC_API_BASE_URL="https://fp-catalog-service-production.up.railway.app"

# SUPABASE CONFIGURATION (Legacy - akan dihapus bertahap)
NEXT_PUBLIC_SUPABASE_URL="https://your-project-id.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-public-key"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-secret-key"

# STORE & WHATSAPP CONFIGURATION
NEXT_PUBLIC_STORE_NAME="FLYPICK"
NEXT_PUBLIC_WHATSAPP_NUMBER="6281234567890"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
```

### 3. Jalankan Server Development

```bash
npm run dev
```

- **Landing Page:** [http://localhost:3000](http://localhost:3000)
- **Katalog Publik:** [http://localhost:3000/catalog](http://localhost:3000/catalog)
- **Admin Panel:** [http://localhost:3000/admin](http://localhost:3000/admin)

### 4. Script Lainnya

- **Build produksi:** `npm run build`
- **Jalankan produksi:** `npm run start`
- **E2E Test (Playwright):** `npm run test:e2e`
