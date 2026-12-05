"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function ServiceWorkerRegistrar() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    // Di mode development, pastikan tidak ada Service Worker & cache lama yang menahan chunk unhashed next dev
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.unregister());
      });
      if ("caches" in window) {
        caches.keys().then((keys) => {
          keys
            .filter((k) => k.startsWith("fp-catalog-"))
            .forEach((k) => caches.delete(k));
        });
      }
      return;
    }

    if (pathname?.startsWith("/admin")) return;

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Ignore registration failures in unsupported or restricted environments
    });
  }, [pathname]);

  return null;
}
