export interface Category {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  product_count?: number;
  created_at: string;
}

export interface ProductAttribute {
  key: string;
  value: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  image_url: string;
  is_primary: boolean;
  order_index: number;
  created_at?: string;
}

export type ProductStatus = "published" | "draft";

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  source_url?: string | null;
  price: number;
  actual_weight_grams?: number | null;
  weight_grams?: number | null;
  yuan_price?: number | null;
  yuan_multiplier?: number | null;
  rate_per_kg?: number | null;
  category_id: string | null;
  attributes: ProductAttribute[];
  status: ProductStatus;
  created_at: string;
  categories?: Category | null;
  product_images?: ProductImage[];
}

