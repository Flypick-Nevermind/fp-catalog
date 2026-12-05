"use client";

import React, { useEffect, useState } from "react";
import AdBannerSlider from "@/components/organisms/AdBannerSlider";
import { fetchPublicAdSlots } from "@/lib/public-ads";
import type { PublicAdSlot } from "@/types/database";

export default function ProductAdBannerSlider() {
  const [slots, setSlots] = useState<PublicAdSlot[]>([null, null, null]);

  useEffect(() => {
    let active = true;
    fetchPublicAdSlots().then((data) => {
      if (active) setSlots(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return <AdBannerSlider slots={slots} className="mt-12" />;
}
