import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Search,
  Heart,
  PackageCheck,
  MessageCircle,
  Globe2,
  ShoppingBag,
  Send,
  MapPin,
  CreditCard,
  Box,
  Plane,
  Truck,
  CheckCircle2,
  XCircle,
  Zap,
} from "lucide-react";
import {
  fetchPublicCategories,
  fetchPublicProductsTotal,
} from "@/lib/public-api";
import { buildCategoryTree } from "@/lib/category-utils";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import {
  Reveal,
  CountUp,
  ScrollProgressBar,
  SpotlightCard,
} from "@/components/atoms/MotionPrimitives";

export const revalidate = 60;

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK";
const whatsappNumber = (
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"
).replace(/\D/g, "");
const instagramUrl =
  process.env.NEXT_PUBLIC_INSTAGRAM_URL ||
  "https://www.instagram.com/flypick.id/";
const tiktokUrl =
  process.env.NEXT_PUBLIC_TIKTOK_URL || "https://www.tiktok.com/@flypick.id";
const shopeeUrl =
  process.env.NEXT_PUBLIC_SHOPEE_URL ||
  "https://s.shopee.co.id/9KkISgH23q?share_channel_code=1";

export const metadata: Metadata = {
  title: `${storeName} — WE FLY. YOU PICK.`,
  description:
    "Platform katalog produk China terkurasi dengan estimasi harga & berat transparan, keranjang titipan, favorit, dan pemesanan langsung via WhatsApp.",
};

export default async function HomePage() {
  const [categories, totalProducts] = await Promise.all([
    fetchPublicCategories(),
    fetchPublicProductsTotal(),
  ]);

  const directCounts: Record<string, number> = {};
  categories.forEach((c) => {
    directCounts[c.id] = c.product_count ?? 0;
  });

  const tree = buildCategoryTree(categories);
  const parentCategories = tree.map(({ parent, children }) => {
    const childSum = children.reduce(
      (sum, c) => sum + (directCounts[c.id] || 0),
      0
    );
    return {
      id: parent.id,
      name: parent.name,
      count: (directCounts[parent.id] || 0) + childSum,
    };
  });

  const waConsultUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    `Halo ${storeName}, saya ingin konsultasi / titip produk dari China.`
  )}`;

  const coreServices = [
    {
      title: "Katalog Terkurasi",
      desc: "Jelajahi produk pilihan dari berbagai kategori & subkategori dengan pencarian cepat, filter harga, dan info ketersediaan.",
      badges: ["Multi Kategori", "Filter & Sort"],
      icon: ShoppingBag,
    },
    {
      title: "Keranjang & Favorit",
      desc: "Simpan produk incaran ke daftar Favorit atau kumpulkan beberapa item ke Keranjang Titipan sebelum order.",
      badges: ["Wishlist", "Inquiry Cart"],
      icon: Heart,
    },
    {
      title: "Estimasi Kurs & Berat",
      desc: "Harga produk mengikuti kurs Yuan terbaru dengan informasi estimasi berat (kg) yang jelas di setiap item.",
      badges: ["Kurs Yuan Live", "Transparan"],
      icon: CreditCard,
    },
    {
      title: "Order via WhatsApp",
      desc: "Kirim daftar titipan dari keranjang atau tanyakan detail produk langsung ke WhatsApp admin dalam satu klik.",
      badges: ["1-Click Order", "Fast Response"],
      icon: MessageCircle,
    },
  ];

  const operationalFlow = [
    { num: "01", label: "Browse", icon: Search },
    { num: "02", label: "Pick", icon: ShoppingBag },
    { num: "03", label: "Cart", icon: PackageCheck },
    { num: "04", label: "Order WA", icon: MessageCircle },
    { num: "05", label: "Process", icon: Box },
    { num: "06", label: "Ship", icon: Plane },
    { num: "07", label: "Deliver", icon: Truck },
  ];

  const traditionalJastip = [
    "Pemesanan manual berbasis DM yang tidak terstruktur",
    "Bergantung pada ketersediaan personal shopper",
    "Estimasi biaya & status barang sering tidak jelas",
    "Eksplorasi produk terbatas",
  ];

  const flypickAdvantages = [
    "Katalog produk terkurasi lengkap dengan kategori & subkategori",
    "Pencarian cepat, filter harga, serta simpan ke Favorit & Keranjang",
    "Estimasi harga berbasis kurs Yuan terbaru & berat transparan",
    "Order langsung satu klik ke WhatsApp admin tanpa proses rumit",
  ];

  return (
    <div className="min-h-screen bg-[#FFF8E1] text-[#0E0F12] transition-colors dark:bg-slate-950 dark:text-slate-100">
      <ScrollProgressBar />
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#2323FF]/10 bg-[#FFF8E1]/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl ring-1 ring-[#2323FF]/20 shadow-2xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/flypick-logo.png"
                alt={storeName}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <span className="block text-sm font-black italic tracking-tight text-[#2323FF] dark:text-[#00F0FF]">
                {storeName}
              </span>
              <span className="block text-[10px] font-bold tracking-[0.18em] text-[#0E0F12]/60 uppercase dark:text-slate-400">
                WE FLY. YOU PICK.
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-bold text-[#0E0F12]/70 dark:text-slate-300 md:flex">
            <a href="#solusi" className="transition hover:text-[#2323FF] dark:hover:text-[#00F0FF]">
              Solusi
            </a>
            <a href="#layanan" className="transition hover:text-[#2323FF] dark:hover:text-[#00F0FF]">
              Layanan
            </a>
            <a href="#alur" className="transition hover:text-[#2323FF] dark:hover:text-[#00F0FF]">
              Cara Kerja
            </a>
            <a href="#keunggulan" className="transition hover:text-[#2323FF] dark:hover:text-[#00F0FF]">
              Kenapa Kami
            </a>
            <Link href="/track" className="transition hover:text-[#2323FF] dark:hover:text-[#00F0FF]">
              Lacak Order
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggleButton />
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              title="Instagram"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:border-pink-400 hover:bg-pink-50 hover:text-pink-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-pink-500/60 dark:hover:bg-pink-950/30 dark:hover:text-pink-400 sm:px-3"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span className="hidden sm:inline">Instagram</span>
            </a>
            <a
              href={tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok"
              title="TikTok"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-900 hover:bg-slate-100 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#00F0FF]/60 dark:hover:bg-slate-800 dark:hover:text-[#00F0FF] sm:px-3"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              >
                <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
              </svg>
              <span className="hidden sm:inline">TikTok</span>
            </a>
            <a
              href={shopeeUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Shopee"
              title="Shopee"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:border-[#EE4D2D] hover:bg-[#EE4D2D]/10 hover:text-[#EE4D2D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#EE4D2D]/70 dark:hover:bg-[#EE4D2D]/15 dark:hover:text-[#FF6A4C] sm:px-3"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              >
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              <span className="hidden sm:inline">Shopee</span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section (Obsidian Dark + Electric Blue #00F0FF + Neon Blue #2323FF) */}
      <section className="relative overflow-hidden bg-[#0E0F12] text-white">
        {/* Floating Brand Glow Orbs */}
        <div
          aria-hidden="true"
          className="animate-float-slow pointer-events-none absolute -top-36 left-1/2 h-[440px] w-[780px] rounded-full bg-gradient-to-tr from-[#2323FF]/35 via-[#00F0FF]/20 to-[#2323FF]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-float-orb pointer-events-none absolute -bottom-24 right-8 h-72 w-72 rounded-full bg-[#00F0FF]/15 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          {/* China -> Indonesia Visual Flight Bridge */}
          <div
            style={{ animationDelay: "0ms" }}
            className="animate-hero-in mx-auto mb-10 flex max-w-xl items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 rounded-full border border-[#00F0FF]/35 bg-[#00F0FF]/10 px-3.5 py-1.5 text-xs font-bold tracking-wider text-[#00F0FF]">
              <MapPin className="h-3.5 w-3.5" />
              <span>CHINA</span>
            </div>

            <div className="relative flex flex-1 items-center">
              <div className="animate-dash-flow h-[1.5px] w-full" />
              <div className="relative mx-2 flex h-9 w-9 shrink-0 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#00F0FF]/25 [animation-duration:2.6s]" />
                <div className="animate-plane-glide relative flex h-9 w-9 items-center justify-center rounded-full bg-[#2323FF] text-white shadow-lg shadow-[#2323FF]/50">
                  <Send className="h-4 w-4" />
                </div>
              </div>
              <div className="animate-dash-flow h-[1.5px] w-full" />
            </div>

            <div className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold tracking-wider text-[#FFF8E1]">
              <MapPin className="h-3.5 w-3.5 text-[#00F0FF]" />
              <span>INDONESIA</span>
            </div>
          </div>

          <div className="mx-auto max-w-3xl text-center">
            <h1
              style={{ animationDelay: "90ms" }}
              className="animate-hero-in text-4xl font-black tracking-tight text-white sm:text-6xl sm:leading-[1.06]"
            >
              WE FLY.{" "}
              <span className="animate-gradient-text bg-gradient-to-r from-[#00F0FF] via-[#8D9BFF] to-[#00F0FF] bg-clip-text text-transparent">
                YOU PICK.
              </span>
            </h1>

            <p
              style={{ animationDelay: "180ms" }}
              className="animate-hero-in mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base"
            >
              Platform belanja lintas negara yang menghubungkan Anda dengan
              ekosistem produk terbaik dari China—mulai dari fashion, tas,
              beauty, K-pop merch, hingga produk viral—dengan proses
              terstruktur, transparan, dan bebas ribet.
            </p>

            <div
              style={{ animationDelay: "260ms" }}
              className="animate-hero-in mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
            >
              <Link
                href="/catalog"
                className="group inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#00F0FF] px-6 py-3.5 text-sm font-extrabold text-[#0E0F12] shadow-lg shadow-[#00F0FF]/20 transition hover:-translate-y-0.5 hover:bg-[#4FF5FF] sm:w-auto"
              >
                <span>Jelajahi Katalog</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <a
                href={waConsultUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-[#FFF8E1] backdrop-blur-sm transition hover:-translate-y-0.5 hover:border-[#00F0FF]/50 hover:bg-white/10 sm:w-auto"
              >
                <MessageCircle className="h-4 w-4 text-[#00F0FF]" />
                <span>Konsultasi Titip Barang</span>
              </a>
            </div>
          </div>

          {/* Live Metrics Strip */}
          <div
            style={{ animationDelay: "360ms" }}
            className="animate-hero-in mx-auto mt-14 grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4"
          >
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center backdrop-blur-sm transition duration-300 hover:border-[#00F0FF]/40 hover:bg-white/[0.08]">
              <div className="text-2xl font-black text-[#00F0FF] sm:text-3xl">
                <CountUp
                  target={totalProducts > 0 ? totalProducts : 100}
                  suffix="+"
                />
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                Produk Terkurasi
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center backdrop-blur-sm transition duration-300 hover:border-[#00F0FF]/40 hover:bg-white/[0.08]">
              <div className="text-2xl font-black text-white sm:text-3xl">
                <CountUp
                  target={
                    parentCategories.length > 0 ? parentCategories.length : 7
                  }
                  suffix={parentCategories.length > 0 ? "" : "+"}
                />
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                Kategori Pilihan
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center backdrop-blur-sm transition duration-300 hover:border-[#00F0FF]/40 hover:bg-white/[0.08]">
              <div className="text-2xl font-black text-[#FFF8E1] sm:text-3xl">
                <CountUp target={100} suffix="%" />
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                Estimasi Transparan
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Infinite Marquee Strip */}
      <div className="overflow-hidden border-y border-[#2323FF]/15 bg-[#2323FF] py-3 text-white">
        <div className="animate-marquee items-center gap-8 text-[11px] font-extrabold tracking-[0.22em] uppercase">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex shrink-0 items-center gap-8 pr-8">
              <span className="text-[#00F0FF]">WE FLY. YOU PICK.</span>
              <span>&bull;</span>
              <span>KATALOG TERKURASI</span>
              <span>&bull;</span>
              <span>ESTIMASI KURS TRANSPARAN</span>
              <span>&bull;</span>
              <span>KERANJANG TITIPAN</span>
              <span>&bull;</span>
              <span>ORDER VIA WHATSAPP</span>
              <span>&bull;</span>
            </div>
          ))}
        </div>
      </div>

      {/* The Solution: 3 Pillars (Warm Cream #FFF8E1 Canvas + Neon Blue #2323FF Accents) */}
      <section
        id="solusi"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <Reveal className="max-w-2xl">
          <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#2323FF]">
            The Solution
          </span>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#0E0F12] sm:text-4xl">
            Jembatan Langsung ke Ekosistem Produk China.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#0E0F12]/70">
            Belanja lintas negara sering terhambat bahasa, pembayaran, gudang,
            dan bea cukai. {storeName} mengubah jastip kasual menjadi proses
            yang rapi dan dapat diandalkan.
          </p>
        </Reveal>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          <Reveal delayMs={60}>
            <div className="group flex h-full flex-col rounded-3xl border border-[#2323FF]/15 bg-white p-7 shadow-2xs transition duration-300 hover:-translate-y-1 hover:border-[#2323FF]/40 hover:shadow-lg">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00F0FF]/20 text-[#2323FF] ring-1 ring-[#00F0FF]/40 transition-transform duration-300 group-hover:scale-110">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-lg font-extrabold text-[#0E0F12]">
                1. YOU PICK
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#0E0F12]/70">
                Jelajahi katalog terkurasi kami, filter berdasarkan kategori
                atau harga, lalu simpan ke Favorit atau Keranjang Titipan.
              </p>
            </div>
          </Reveal>

          <Reveal delayMs={140}>
            <div className="group flex h-full flex-col rounded-3xl border border-[#2323FF]/15 bg-white p-7 shadow-2xs transition duration-300 hover:-translate-y-1 hover:border-[#2323FF]/40 hover:shadow-lg">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2323FF] text-white shadow-md shadow-[#2323FF]/25 transition-transform duration-300 group-hover:scale-110">
                <Send className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-lg font-extrabold text-[#0E0F12]">
                2. WE HANDLE THE ORDER
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#0E0F12]/70">
                Kirim daftar titipan Anda via WhatsApp. Tim kami mengonfirmasi
                ketersediaan, kurs Yuan terbaru, berat, hingga pengiriman.
              </p>
            </div>
          </Reveal>

          <Reveal delayMs={220}>
            <div className="group flex h-full flex-col rounded-3xl border border-[#2323FF]/15 bg-white p-7 shadow-2xs transition duration-300 hover:-translate-y-1 hover:border-[#2323FF]/40 hover:shadow-lg">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E0F12] text-[#00F0FF] transition-transform duration-300 group-hover:scale-110">
                <PackageCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-lg font-extrabold text-[#0E0F12]">
                3. YOU RECEIVE
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#0E0F12]/70">
                Pesanan tiba langsung di alamat Anda di Indonesia—tanpa perlu
                mengejar supplier atau mengurus prosedur impor yang rumit.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Core Services (Dark Obsidian Section) */}
      <section
        id="layanan"
        className="bg-[#0E0F12] py-16 text-white sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#00F0FF]">
                Fitur Katalog
              </span>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
                Belanja Lebih Praktis di Katalog {storeName}
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-400">
                Semua fitur yang Anda butuhkan untuk memilih produk, mengecek
                estimasi harga, hingga memesan langsung via WhatsApp.
              </p>
            </div>
            <a
              href={waConsultUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1.5 text-xs font-bold text-[#00F0FF] hover:underline"
            >
              <span>Tanya Layanan Ini</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
            </a>
          </Reveal>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {coreServices.map((svc, idx) => {
              const Icon = svc.icon;
              return (
                <Reveal key={svc.title} delayMs={idx * 80}>
                  <SpotlightCard className="group h-full rounded-3xl border border-white/10 bg-[#16181E] p-6 transition duration-300 hover:-translate-y-1 hover:border-[#00F0FF]/50 hover:shadow-xl hover:shadow-[#00F0FF]/5">
                    <div className="flex h-full flex-col justify-between">
                      <div>
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#00F0FF]/15 text-[#00F0FF] ring-1 ring-[#00F0FF]/30 transition-transform duration-300 group-hover:scale-110">
                          <Icon className="h-5 w-5" />
                        </div>
                        <h3 className="mt-5 text-base font-bold text-white">
                          {svc.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-slate-400">
                          {svc.desc}
                        </p>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-1.5">
                        {svc.badges.map((b) => (
                          <span
                            key={b}
                            className="rounded-full bg-[#2323FF]/25 px-2.5 py-0.5 text-[10px] font-bold text-[#9DA7FF] ring-1 ring-[#2323FF]/40"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>
                  </SpotlightCard>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Operational Flow: PICK -> ORDER -> FLY -> RECEIVE */}
      <section
        id="alur"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <Reveal className="text-center">
          <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#2323FF]">
            How It Works
          </span>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#0E0F12] sm:text-3xl">
            Alur Operasional {storeName}
          </h2>
        </Reveal>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {operationalFlow.map((step, idx) => {
            const Icon = step.icon;
            const isAccent = idx % 2 === 1;
            return (
              <Reveal key={step.num} delayMs={idx * 60}>
                <div className="group flex flex-col items-center rounded-2xl border border-[#2323FF]/15 bg-white p-4 text-center transition duration-300 hover:-translate-y-1 hover:border-[#2323FF] hover:shadow-md">
                  <span className="text-[10px] font-extrabold text-[#0E0F12]/40">
                    {step.num}
                  </span>
                  <div
                    className={`mt-2 flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 ${
                      isAccent
                        ? "bg-[#2323FF] text-white"
                        : "bg-[#00F0FF]/25 text-[#2323FF]"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="mt-3 text-xs font-extrabold uppercase tracking-wider text-[#0E0F12]">
                    {step.label}
                  </span>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal delayMs={200} className="mt-6">
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-[#0E0F12] px-6 py-4 text-xs font-black tracking-widest text-white sm:gap-5 sm:text-sm">
            <span className="text-[#00F0FF]">PICK</span>
            <ArrowRight className="h-4 w-4 text-slate-500" />
            <span className="text-white">ORDER</span>
            <ArrowRight className="h-4 w-4 text-slate-500" />
            <span className="text-[#7B8CFF]">FLY</span>
            <ArrowRight className="h-4 w-4 text-slate-500" />
            <span className="text-[#FFF8E1]">RECEIVE</span>
          </div>
        </Reveal>
      </section>

      {/* Kategori Katalog (Live dari API) */}
      {parentCategories.length > 0 && (
        <section className="border-y border-[#2323FF]/10 bg-white py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-[#2323FF]">
                  <Globe2 className="h-3.5 w-3.5" />
                  <span>Koleksi Kategori</span>
                </div>
                <h2 className="mt-1.5 text-2xl font-black text-[#0E0F12]">
                  Dari Tas, Fashion, Beauty hingga Produk Viral
                </h2>
              </div>
              <Link
                href="/catalog"
                className="group inline-flex items-center gap-1.5 text-xs font-extrabold text-[#2323FF] hover:underline"
              >
                <span>Buka Semua Produk</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </Reveal>

            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {parentCategories.map((cat, idx) => (
                <Reveal key={cat.id} delayMs={Math.min(idx * 45, 320)}>
                  <Link
                    href="/catalog"
                    className="group flex items-center justify-between rounded-2xl border border-[#2323FF]/15 bg-[#FFF8E1]/60 px-4 py-3.5 transition duration-300 hover:-translate-y-0.5 hover:border-[#2323FF] hover:bg-[#2323FF] hover:text-white hover:shadow-md"
                  >
                    <span className="truncate text-sm font-bold">{cat.name}</span>
                    <span className="ml-2 shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#2323FF] ring-1 ring-[#2323FF]/20 transition group-hover:bg-[#00F0FF] group-hover:text-[#0E0F12] group-hover:ring-0">
                      {cat.count}
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Competitive Differentiation: Traditional Jastip vs FLYPICK */}
      <section
        id="keunggulan"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <Reveal className="max-w-2xl">
          <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#2323FF]">
            Why {storeName}
          </span>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#0E0F12] sm:text-3xl">
            Dari Jastip Personal Menuju Platform Terstruktur
          </h2>
        </Reveal>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
          <Reveal delayMs={60}>
            <div className="h-full rounded-3xl border border-slate-200 bg-white p-7 shadow-2xs">
              <span className="text-xs font-extrabold uppercase tracking-widest text-slate-400">
                Jastip Konvensional
              </span>
              <ul className="mt-5 space-y-3.5">
                {traditionalJastip.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-sm text-slate-500"
                  >
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal delayMs={140}>
            <SpotlightCard className="h-full rounded-3xl border border-[#2323FF]/30 bg-[#0E0F12] p-7 text-white shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-widest text-[#00F0FF]">
                  {storeName} Platform
                </span>
                <Zap className="h-4 w-4 text-[#00F0FF]" />
              </div>
              <ul className="mt-5 space-y-3.5">
                {flypickAdvantages.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-sm font-medium text-slate-100"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00F0FF]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </SpotlightCard>
          </Reveal>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#2323FF]/10 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-[#0E0F12]/60 sm:flex-row sm:px-6 lg:px-8">
          <p className="font-semibold">
            &copy; {new Date().getFullYear()} {storeName} &mdash; WE FLY. YOU
            PICK.
          </p>
          <div className="flex items-center gap-5 font-bold text-[#0E0F12]/80">
            <Link href="/" className="hover:text-[#2323FF]">
              Tentang Kami
            </Link>
            <Link href="/catalog" className="hover:text-[#2323FF]">
              Katalog
            </Link>
            <Link href="/track" className="hover:text-[#2323FF]">
              Lacak Order
            </Link>
            <Link href="/tnc" className="hover:text-[#2323FF]">
              Syarat &amp; Ketentuan
            </Link>
            <a
              href={waConsultUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#2323FF]"
            >
              WhatsApp
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
