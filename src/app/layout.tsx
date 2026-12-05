import type { Metadata, Viewport } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import { InquiryCartProvider } from "@/context/InquiryCartContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { WishlistProvider } from "@/context/WishlistContext";
import ToastProvider from "@/components/atoms/ToastProvider";
import ServiceWorkerRegistrar from "@/components/atoms/ServiceWorkerRegistrar";
import "./globals.css";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

export const metadata: Metadata = {
  title: {
    default: `${storeName} — WE FLY. YOU PICK.`,
    template: `%s | ${storeName}`,
  },
  description:
    "Katalog produk modern dan responsif. Lihat spesifikasi lengkap dan pesan langsung melalui WhatsApp.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: storeName,
  },
  icons: {
    icon: "/assets/flypick-logo.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('fp_theme');
    var isDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          <WishlistProvider>
            <InquiryCartProvider>{children}</InquiryCartProvider>
          </WishlistProvider>
          <ToastProvider />
          <ServiceWorkerRegistrar />
        </ThemeProvider>
      </body>
    </html>
  );
}

