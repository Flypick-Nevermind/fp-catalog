import {
  RECENTLY_VIEWED_MAX_ITEMS as MAX_ITEMS,
  RECENTLY_VIEWED_STORAGE_KEY as STORAGE_KEY,
} from "@/constants/storage";

export interface RecentlyViewedItem {
  id: string;
  slug: string;
  name: string;
  price: number;
  imageUrl: string | null;
  categoryName?: string | null;
}

export function getRecentlyViewed(): RecentlyViewedItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addRecentlyViewed(item: RecentlyViewedItem) {
  if (typeof window === "undefined" || !item?.id) return;
  try {
    const current = getRecentlyViewed().filter((x) => x.id !== item.id);
    const next = [item, ...current].slice(0, MAX_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function clearRecentlyViewed() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}
