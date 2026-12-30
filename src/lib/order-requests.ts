export interface OrderRequestLinkOut {
  id: string;
  order_request_id: string;
  url_link: string;
  description?: string | null;
  qty: number;
  price?: number | null;
  product_class_id?: string | null;
  name?: string | null;
  calculated_price?: number | null;
  created_at: string;
  updated_at: string;
}

export interface OrderRequestOut {
  id: string;
  cust_name: string;
  cust_number: string;
  is_lock: boolean;
  links: OrderRequestLinkOut[];
  created_at: string;
  updated_at: string;
}

export interface OrderRequestCheckMissingLink {
  id: string;
  url_link: string;
  description?: string | null;
  missing: string[];
}

export interface OrderRequestCheckOut {
  order_request_id: string;
  ready: boolean;
  not_ready_links: OrderRequestCheckMissingLink[];
}

export interface OrderRequestConvertOut {
  order_id: string;
  order_code: string;
}

export interface PublicOrderRequestItemInput {
  url_link: string;
  description?: string;
  qty: number;
}

export interface PublicOrderRequestInput {
  cust_name: string;
  cust_number: string;
  links: PublicOrderRequestItemInput[];
}

export interface PublicOrderRequestLinkInput {
  order_request_id: string;
  url_link: string;
  description?: string;
  qty: number;
}

export interface OrderRequestLinkInput {
  order_request_id?: string;
  url_link: string;
  description?: string;
  qty: number;
  name?: string;
  price?: number | null;
  product_class_id?: string | null;
}

export interface OrderRequestInput {
  cust_name: string;
  cust_number: string;
  is_lock?: boolean;
  links?: Omit<OrderRequestLinkInput, "order_request_id">[];
}

export function isOrderRequestLinkPriced(link: OrderRequestLinkOut): boolean {
  return Boolean(
    link.name &&
      link.name.trim() &&
      link.price != null &&
      link.price > 0 &&
      link.product_class_id &&
      link.qty > 0
  );
}

export function computeOrderRequestEstimatedTotal(
  links: OrderRequestLinkOut[]
): number {
  return links.reduce((sum, link) => {
    const unit = Number(link.calculated_price ?? 0) || 0;
    const qty = Number(link.qty) || 0;
    return sum + unit * qty;
  }, 0);
}
