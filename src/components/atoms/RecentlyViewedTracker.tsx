"use client";

import { useEffect } from "react";
import {
  addRecentlyViewed,
  RecentlyViewedItem,
} from "@/lib/recently-viewed";

export default function RecentlyViewedTracker(props: RecentlyViewedItem) {
  useEffect(() => {
    addRecentlyViewed(props);
  }, [props]);

  return null;
}
