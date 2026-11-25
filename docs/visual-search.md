# Panduan & Command Visual Search (`fp-catalog`)

Fitur Visual Search menggunakan model **`Xenova/clip-vit-base-patch32`** (512 dimensi) yang berjalan langsung di browser user (lazy-load, di-cache otomatis) dan dicocokkan dengan **`pgvector`** di Supabase.

---

## 1. Environment Variables

Tambahkan di `.env` lokal dan **Vercel Environment Variables**:

```env
NEXT_PUBLIC_VISUAL_SEARCH_PROVIDER=browser
```

---

## 2. Backfill Foto Produk Baru (Lokal)

Setiap kali ada produk baru yang ditambahkan lewat Admin (atau ingin meng-index foto baru yang `embedding_clip`-nya masih `NULL`), jalankan perintah berikut di terminal project:

```bash
node scripts/backfill-clip.mjs
```

> Script ini hanya memproses foto dengan `embedding_clip IS NULL`, gratis (tanpa API eksternal / token), dan aman dijalankan ulang kapan saja.

---

## 3. Query Cek Progres di Supabase SQL Editor

### Cek jumlah foto (`product_images`)
```sql
SELECT
  COUNT(*) FILTER (WHERE embedding_clip IS NOT NULL) AS sudah_masuk,
  COUNT(*) FILTER (WHERE embedding_clip IS NULL) AS belum_masuk,
  COUNT(*) AS total_gambar
FROM public.product_images;
```

### Cek jumlah per produk `published` yang memiliki gambar
```sql
SELECT
  COUNT(*) FILTER (
    WHERE EXISTS (
      SELECT 1 FROM public.product_images pi
      WHERE pi.product_id = p.id AND pi.embedding_clip IS NOT NULL
    )
  ) AS produk_sudah_terindex,
  COUNT(*) FILTER (
    WHERE NOT EXISTS (
      SELECT 1 FROM public.product_images pi
      WHERE pi.product_id = p.id AND pi.embedding_clip IS NOT NULL
    )
  ) AS produk_belum_terindex,
  COUNT(*) AS total_produk_published
FROM public.products p
WHERE p.status = 'published'
  AND EXISTS (
    SELECT 1 FROM public.product_images pi
    WHERE pi.product_id = p.id
  );
```

---

## 4. Bersihkan Setup Jina Lama (Opsional)

Jika mode `browser` sudah dipastikan lancar di production (Vercel), kolom `embedding` (1024-dimensi) dan fungsi RPC Jina yang lama bisa dihapus dengan menjalankan SQL berikut di **Supabase SQL Editor**:

```sql
DROP FUNCTION IF EXISTS public.match_products_by_image(vector(1024), float, int);
ALTER TABLE public.product_images DROP COLUMN IF EXISTS embedding;
```

Setelah itu, `JINA_API_KEY` juga bisa dihapus dari Environment Variables Vercel.
