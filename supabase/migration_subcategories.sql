-- ============================================================================
-- MIGRATION: SUB-CATEGORIES (Self-Referencing parent_id pada tabel categories)
-- Jalankan skrip ini di Supabase SQL Editor
-- ============================================================================

ALTER TABLE public.categories
ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON public.categories(parent_id);
