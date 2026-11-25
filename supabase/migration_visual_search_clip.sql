-- ============================================================================
-- MIGRATION: SELF-HOSTED VISUAL SEARCH (CLIP 512-dim paralel dengan Jina)
-- Jalankan skrip ini di Supabase SQL Editor.
-- Aman: tidak mengubah kolom `embedding` (1024-dim) yang sedang dipakai production.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Kolom terpisah untuk CLIP 512-dimensi
ALTER TABLE public.product_images
  ADD COLUMN IF NOT EXISTS embedding_clip vector(512);

-- 2. Fungsi RPC pencarian produk berdasarkan embedding_clip
CREATE OR REPLACE FUNCTION public.match_products_by_clip(
  query_embedding vector(512),
  match_threshold float DEFAULT 0.60,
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
    MAX(1 - (pi.embedding_clip <=> query_embedding))::float AS similarity
  FROM public.product_images pi
  INNER JOIN public.products p ON p.id = pi.product_id
  WHERE p.status = 'published'
    AND pi.embedding_clip IS NOT NULL
    AND (1 - (pi.embedding_clip <=> query_embedding)) >= match_threshold
  GROUP BY pi.product_id
  ORDER BY similarity DESC
  LIMIT match_count;
$$;

-- 3. Izinkan akses eksekusi RPC
GRANT EXECUTE ON FUNCTION public.match_products_by_clip(vector(512), float, int)
  TO anon, authenticated, service_role;
