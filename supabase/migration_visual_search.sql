-- ============================================================================
-- MIGRATION: VISUAL SEARCH (pgvector + jina-clip-v2 1024-dim embeddings)
-- Jalankan skrip ini di Supabase SQL Editor
-- ============================================================================

-- 1. Aktifkan ekstensi pgvector
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Tambahkan kolom embedding pada tabel product_images (dimensi 1024 untuk jina-clip-v2)
ALTER TABLE public.product_images
  ADD COLUMN IF NOT EXISTS embedding vector(1024);

-- 3. Buat fungsi RPC untuk mencari produk berdasarkan kemiripan visual gambar
CREATE OR REPLACE FUNCTION public.match_products_by_image(
  query_embedding vector(1024),
  match_threshold float DEFAULT 0.40,
  match_count int DEFAULT 24
)
RETURNS TABLE (
  product_id uuid,
  similarity float
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    pi.product_id,
    MAX(1 - (pi.embedding <=> query_embedding))::float AS similarity
  FROM public.product_images pi
  INNER JOIN public.products p ON p.id = pi.product_id
  WHERE p.status = 'published'
    AND pi.embedding IS NOT NULL
    AND (1 - (pi.embedding <=> query_embedding)) >= match_threshold
  GROUP BY pi.product_id
  ORDER BY similarity DESC
  LIMIT match_count;
$$;

-- 4. Berikan akses eksekusi RPC untuk anon, authenticated, dan service_role
GRANT EXECUTE ON FUNCTION public.match_products_by_image(vector(1024), float, int)
  TO anon, authenticated, service_role;
