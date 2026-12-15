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

export interface ProductClass {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  product_count?: number;
  rule_count?: number;
  created_at?: string;
}

export type PriceRuleFormulaType = "floor" | "add_flat" | "add_percent";

export interface PriceRule {
  id: string;
  class_id: string;
  name: string;
  price_min: number | null;
  price_max: number | null;
  formula_type: PriceRuleFormulaType;
  value: number;
  enabled: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProductClassDetail extends ProductClass {
  rules?: PriceRule[];
}

export interface TncItemPublic {
  title: string;
  body: string;
  sort_order: number;
}

export interface TncTypePublic {
  code: string;
  name: string;
  description?: string | null;
  sort_order: number;
  items: TncItemPublic[];
}

export interface TncItem {
  id: string;
  type_id?: string;
  title: string;
  body: string;
  sort_order: number;
  enabled: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TncType {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  sort_order: number;
  items: TncItem[];
  created_at?: string;
  updated_at?: string;
}

export interface TncAuditEntry {
  id?: string;
  target?: string;
  target_type?: string;
  target_id?: string;
  action?: string;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  summary?: string | null;
  detail?: unknown;
  before?: unknown;
  after?: unknown;
  created_at?: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  sku?: string | null;
  price: number;
  display_price?: number | null;
  yuan_price?: number | null;
  attrs: ProductAttribute[];
  images: ProductImage[];
}

export interface Product {
  id: string;
  name: string;
  sku?: string | null;
  slug: string;
  description: string;
  source_url?: string | null;
  price: number;
  display_price?: number | null;
  actual_weight_grams?: number | null;
  weight_grams?: number | null;
  yuan_price?: number | null;
  yuan_multiplier?: number | null;
  rate_per_kg?: number | null;
  category_id: string | null;
  class_id?: string | null;
  class_name?: string | null;
  attributes: ProductAttribute[];
  status: ProductStatus;
  created_at: string;
  categories?: Category | null;
  product_images?: ProductImage[];
  variants?: ProductVariant[];
  cheapest_variant?: ProductVariant | null;
}

export type AdStatus = "draft" | "published";
export type AdState = "live" | "scheduled" | "expired" | "draft";
export type AdEventType = "impression" | "click" | "share";

export interface Ad {
  id: string;
  name: string;
  image_url: string;
  content?: string;
  status: AdStatus;
  active_from: string;
  active_until: string;
  daily_budget: number;
  total_billing?: number;
  state?: AdState;
  share_hari_ini?: number;
  impressions?: number;
  clicks?: number;
  shares?: number;
  ctr?: number;
  created_at?: string;
  updated_at?: string;
}

export interface AdDailyStat {
  date: string;
  impressions: number;
  clicks: number;
  shares: number;
}

export interface AdStatsDetail {
  impressions: number;
  clicks: number;
  shares: number;
  ctr: number;
  daily: AdDailyStat[];
}

export interface PublicAdSlotItem {
  id: string;
  image_url: string;
}

export type PublicAdSlot = PublicAdSlotItem | null;

export interface PublicAdDetail {
  id: string;
  name: string;
  image_url: string;
  content: string;
  active_until: string;
}


