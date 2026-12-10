import type {
  OrderExternalOut,
  OrderItemOut,
  OrderOut,
} from "@/app/actions/orders";
import type { OrderStatusItem } from "@/app/actions/order-statuses";

/**
 * Resolve human-readable status label for an order, falling back through
 * status_name -> status_code/current_status/status/current_status_id lookup.
 */
export function resolveOrderStatusLabel(
  order: Pick<
    OrderOut,
    | "current_status_name"
    | "current_status_code"
    | "status_name"
    | "status_code"
    | "current_status"
    | "status"
    | "current_status_id"
  >,
  statuses: OrderStatusItem[]
): string {
  if (order.current_status_name) return order.current_status_name;
  if (order.status_name) return order.status_name;

  const candidates = [
    order.current_status_code,
    order.status_code,
    order.current_status,
    order.status,
    order.current_status_id,
  ].filter((v): v is string => Boolean(v && v.trim()));

  for (const candidate of candidates) {
    const found = statuses.find(
      (s) => s.code === candidate || s.id === candidate
    );
    if (found) return found.name;
  }

  return (
    order.current_status_code ||
    order.status_code ||
    order.current_status ||
    order.status ||
    "-"
  );
}

/**
 * Resolve the status `code` matching one of the available `statuses` options,
 * so controlled `<select>` state always matches a rendered `<option value={s.code}>`.
 */
export function resolveOrderStatusCode(
  order: Pick<
    OrderOut,
    | "current_status_code"
    | "status_code"
    | "current_status"
    | "status"
    | "current_status_id"
  >,
  statuses: OrderStatusItem[]
): string {
  const candidates = [
    order.current_status_code,
    order.status_code,
    order.current_status,
    order.status,
    order.current_status_id,
  ].filter((v): v is string => Boolean(v && v.trim()));

  for (const candidate of candidates) {
    const found = statuses.find(
      (s) => s.code === candidate || s.id === candidate
    );
    if (found) return found.code;
  }

  return statuses[0]?.code || "";
}

/**
 * Calculate remaining reversible quantity per original order item.
 * Handles reversal rows regardless of whether backend returns negative or positive qty.
 */
export function calculateItemRemainingMap(
  items: OrderItemOut[]
): Map<string, number> {
  const map = new Map<string, number>();

  for (const it of items) {
    const isReversal = it.line_type === "reversal" || it.qty < 0;
    if (!isReversal && it.qty > 0) {
      map.set(it.id, (map.get(it.id) ?? 0) + it.qty);
    } else if (it.reverses_item_id) {
      map.set(
        it.reverses_item_id,
        (map.get(it.reverses_item_id) ?? 0) - Math.abs(it.qty)
      );
    }
  }

  map.forEach((value, key) => {
    map.set(key, Math.max(0, value));
  });

  return map;
}

/**
 * Calculate remaining reversible nominal per original external cost row.
 * Handles reversal rows regardless of whether backend returns negative or positive price.
 */
export function calculateExternalRemainingMap(
  externals: OrderExternalOut[]
): Map<string, number> {
  const map = new Map<string, number>();

  for (const ex of externals) {
    const isReversal = ex.line_type === "reversal" || ex.price < 0;
    if (!isReversal && ex.price > 0) {
      map.set(ex.id, (map.get(ex.id) ?? 0) + ex.price);
    } else if (ex.reverses_line_id) {
      map.set(
        ex.reverses_line_id,
        (map.get(ex.reverses_line_id) ?? 0) - Math.abs(ex.price)
      );
    }
  }

  map.forEach((value, key) => {
    map.set(key, Math.max(0, value));
  });

  return map;
}

/**
 * Returns true only for valid http:// or https:// URLs (prevents javascript: XSS in href).
 */
export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
