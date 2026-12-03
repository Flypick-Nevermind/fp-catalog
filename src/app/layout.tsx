import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { InquiryCartProvider } from "@/context/InquiryCartContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { WishlistProvider } from "@/context/WishlistContext";
import ToastProvider from "@/components/ToastProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK"} — WE FLY. YOU PICK.`,
    template: `%s | ${process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK"}`,
  },
  description:
    "Katalog produk modern dan responsif. Lihat spesifikasi lengkap dan pesan langsung melalui WhatsApp.",
  icons: {
    icon: "/assets/flypick-logo.png",
    apple: "/assets/flypick-logo.png",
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
      <body className={plusJakartaSans.className}>
        <ThemeProvider>
          <WishlistProvider>
            <InquiryCartProvider>{children}</InquiryCartProvider>
          </WishlistProvider>
          <ToastProvider />
        </ThemeProvider>
      </body>
    </html>
  );
}

