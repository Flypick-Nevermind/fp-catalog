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

export const ORDER_REQUESTS_UPDATED_EVENT = "fp-order-requests-updated";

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

export function doesOrderRequestNeedPricing(req: OrderRequestOut): boolean {
  const links = req.links || [];
  return links.length === 0 || links.some((l) => !isOrderRequestLinkPriced(l));
}

export function countOrderRequestsNeedingPricing(
  requests: OrderRequestOut[]
): number {
  return requests.filter(doesOrderRequestNeedPricing).length;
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

function formatRupiahSimple(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

/**
 * Menyusun template pesan WhatsApp berisi estimasi harga Request by Link dan tautan cek publik.
 */
export function buildOrderRequestWhatsAppMessage(
  req: OrderRequestOut,
  publicUrl: string
): string {
  const links = req.links || [];
  const total = computeOrderRequestEstimatedTotal(links);
  const lines = links.map((link, idx) => {
    const label = link.name?.trim() || link.url_link;
    const unit = Number(link.calculated_price ?? 0) || 0;
    const priceText =
      unit > 0
        ? `${formatRupiahSimple(unit)} x ${link.qty} = ${formatRupiahSimple(unit * link.qty)}`
        : `${link.qty} pcs (Menunggu harga)`;
    return `${idx + 1}. ${label} — ${priceText}`;
  });

  return [
    `Halo Kak ${req.cust_name},`,
    "",
    "Estimasi harga untuk *Request by Link* Kakak sudah kami update:",
    ...lines,
    "",
    `Estimasi Total: *${total > 0 ? formatRupiahSimple(total) : "Menunggu kelengkapan harga"}*`,
    "",
    "Silakan cek detailnya dan konfirmasi jadi order melalui link berikut:",
    publicUrl,
  ].join("\n");
}
