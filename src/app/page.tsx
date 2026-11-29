import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Camera,
  PackageCheck,
  MessageCircle,
  Globe2,
  Layers,
  ShoppingBag,
  Send,
  MapPin,
  CreditCard,
  Box,
  Plane,
  Truck,
  Repeat,
  CheckCircle2,
  XCircle,
  Zap,
} from "lucide-react";
import { supabasePublic } from "@/lib/supabase";
import { Category } from "@/types/database";
import { buildCategoryTree } from "@/lib/category-utils";
import {
  Reveal,
  CountUp,
  ScrollProgressBar,
  SpotlightCard,
} from "@/components/MotionPrimitives";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK";
const whatsappNumber = (
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"
).replace(/\D/g, "");

export const metadata: Metadata = {
  title: `${storeName} — WE FLY. YOU PICK.`,
  description:
    "Platform cross-border shopping yang menghubungkan konsumen Indonesia dengan ekosistem produk China. Checkout Taobao/1688/Pinduoduo, handcarry, consolidation & dropship.",
};

export default async function HomePage() {
  const isSupabaseConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  let totalProducts = 0;
  let parentCategories: { id: string; name: string; count: number }[] = [];

  if (isSupabaseConfigured) {
    const [{ data: categoriesData }, { data: productsData }] =
      await Promise.all([
        supabasePublic
          .from("categories")
          .select("id, name, slug, parent_id, created_at")
          .order("name", { ascending: true }),
        supabasePublic
          .from("products")
          .select("id, category_id")
          .eq("status", "published"),
      ]);

    const categories = (categoriesData as Category[]) || [];
    const products = productsData || [];
    totalProducts = products.length;

    const directCounts: Record<string, number> = {};
    products.forEach((p) => {
      if (p.category_id) {
        directCounts[p.category_id] = (directCounts[p.category_id] || 0) + 1;
      }
    });

    const tree = buildCategoryTree(categories);
    parentCategories = tree.map(({ parent, children }) => {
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
  }

  const waConsultUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    `Halo ${storeName}, saya ingin konsultasi / titip produk dari China.`
  )}`;

  const coreServices = [
    {
      title: "Checkout Service",
      desc: "Checkout langsung dari Taobao, 1688 & Pinduoduo — tanpa perlu rekening bank, aplikasi, atau alamat China.",
      badges: ["Taobao", "1688", "Pinduoduo"],
      icon: CreditCard,
    },
    {
      title: "Handcarry",
      desc: "Pengiriman handcarry prioritas untuk produk bernilai tinggi atau butuh cepat di luar siklus kargo reguler.",
      badges: ["Priority", "Fast Arrival"],
      icon: Send,
    },
    {
      title: "Dropship",
      desc: "Reseller dapat berjualan produk China dengan brand sendiri — tanpa stok, tanpa modal inventory di awal.",
      badges: ["Zero Stock", "Reseller Ready"],
      icon: Repeat,
    },
    {
      title: "Consolidation & Cargo",
      desc: "Gabungkan beberapa pesanan menjadi satu pengiriman untuk memangkas biaya ongkos kirim per item.",
      badges: ["Cost Efficient", "Sea & Air"],
      icon: Layers,
    },
  ];

  const operationalFlow = [
    { num: "01", label: "Discover", icon: Camera },
    { num: "02", label: "Pick", icon: ShoppingBag },
    { num: "03", label: "Order", icon: MessageCircle },
    { num: "04", label: "Purchase", icon: CreditCard },
    { num: "05", label: "Warehouse", icon: Box },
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
    "Akses langsung ke ekosistem produk China (Taobao, 1688, Pinduoduo)",
    "Katalog terkurasi + Visual Search AI berbasis foto",
    "Order Tracker real-time dari pembelian di China hingga tiba di alamat",
    "Proses terstruktur dengan estimasi kurs & berat transparan",
    "Quality check & pengemasan aman di setiap pesanan",
  ];

  return (
    <div className="min-h-screen bg-[#FFF8E1] text-[#0E0F12]">
      <ScrollProgressBar />
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#2323FF]/10 bg-[#FFF8E1]/90 backdrop-blur-md">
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
              <span className="block text-sm font-black italic tracking-tight text-[#2323FF]">
                {storeName}
              </span>
              <span className="block text-[10px] font-bold tracking-[0.18em] text-[#0E0F12]/60 uppercase">
                WE FLY. YOU PICK.
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-bold text-[#0E0F12]/70 md:flex">
            <a href="#solusi" className="transition hover:text-[#2323FF]">
              Solusi
            </a>
            <a href="#layanan" className="transition hover:text-[#2323FF]">
              Layanan
            </a>
            <a href="#alur" className="transition hover:text-[#2323FF]">
              Cara Kerja
            </a>
            <a href="#keunggulan" className="transition hover:text-[#2323FF]">
              Kenapa Kami
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href={waConsultUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1.5 rounded-xl border border-[#2323FF]/25 bg-white px-3.5 py-2 text-xs font-bold text-[#2323FF] transition hover:border-[#2323FF] hover:bg-[#2323FF]/5 sm:inline-flex"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </a>
            <Link
              href="/catalog"
              className="group inline-flex items-center gap-1.5 rounded-xl bg-[#2323FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1919CC]"
            >
              <span>Buka Katalog</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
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
            className="animate-hero-in mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4"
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
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center backdrop-blur-sm transition duration-300 hover:border-[#00F0FF]/40 hover:bg-white/[0.08]">
              <div className="text-2xl font-black text-[#00F0FF] sm:text-3xl">
                AI Scan
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                Cari Lewat Foto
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
              <span>TAOBAO &amp; 1688 CHECKOUT</span>
              <span>&bull;</span>
              <span>PINDUODUO DIRECT</span>
              <span>&bull;</span>
              <span>PRIORITY HANDCARRY</span>
              <span>&bull;</span>
              <span>CARGO CONSOLIDATION</span>
              <span>&bull;</span>
              <span>AI VISUAL SEARCH</span>
              <span>&bull;</span>
              <span>ORDER TRACKER (SOON)</span>
              <span>&bull;</span>
              <span>QUALITY CHECK GUARANTEED</span>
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
                Pilih produk yang Anda inginkan dari katalog terkurasi kami,
                temuan TikTok/Instagram, atau gunakan fitur Scan Gambar AI.
              </p>
            </div>
          </Reveal>

          <Reveal delayMs={140}>
            <div className="group flex h-full flex-col rounded-3xl border border-[#2323FF]/15 bg-white p-7 shadow-2xs transition duration-300 hover:-translate-y-1 hover:border-[#2323FF]/40 hover:shadow-lg">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2323FF] text-white shadow-md shadow-[#2323FF]/25 transition-transform duration-300 group-hover:scale-110">
                <Send className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-lg font-extrabold text-[#0E0F12]">
                2. WE HANDLE THE JOURNEY
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#0E0F12]/70">
                Kami urus pembelian di marketplace China, penerimaan di gudang
                China, quality check, konsolidasi paket, hingga pengiriman
                internasional.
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
                Core Services
              </span>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
                Lebih Banyak Cara Belanja dari China
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-400">
                Selain katalog PO kurasi, {storeName} menyediakan layanan akses
                langsung untuk pembeli personal maupun reseller.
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

        {/* Order Tracker Highlight (Coming Soon) */}
        <Reveal delayMs={260} className="mt-8">
          <SpotlightCard className="rounded-3xl border border-[#2323FF]/25 bg-[#0E0F12] p-6 text-white shadow-xl sm:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00F0FF]/35 bg-[#00F0FF]/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-[#00F0FF]">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00F0FF] opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00F0FF]" />
                  </span>
                  <span>Coming Soon &bull; Order Tracker</span>
                </div>
                <h3 className="mt-3 text-xl font-black tracking-tight text-white sm:text-2xl">
                  Pantau Status Pesanan Anda Secara Real-Time
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  Segera hadir: lacak perjalanan titipan Anda langsung dari
                  pembelian di China, masuk gudang &amp; QC, penerbangan lintas
                  negara, hingga kurir lokal tiba di depan pintu.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:w-[480px] lg:shrink-0">
                {[
                  { label: "Purchased", sub: "Taobao / 1688", done: true },
                  { label: "Warehouse QC", sub: "China Hub", done: true },
                  { label: "In Flight", sub: "CN → ID", active: true },
                  { label: "Delivered", sub: "Your Door", done: false },
                ].map((stage) => (
                  <div
                    key={stage.label}
                    className={`rounded-2xl border p-3 transition ${
                      stage.active
                        ? "border-[#00F0FF]/60 bg-[#00F0FF]/10"
                        : stage.done
                        ? "border-[#2323FF]/40 bg-[#2323FF]/15"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          stage.active
                            ? "animate-pulse bg-[#00F0FF]"
                            : stage.done
                            ? "bg-[#7B8CFF]"
                            : "bg-white/25"
                        }`}
                      />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {stage.active ? "Live" : stage.done ? "Done" : "Next"}
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs font-extrabold text-white">
                      {stage.label}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {stage.sub}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </SpotlightCard>
        </Reveal>
      </section>

      {/* Kategori Katalog (Live dari Supabase) */}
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

      {/* Final CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <Reveal direction="scale">
          <div className="relative overflow-hidden rounded-3xl bg-[#2323FF] px-6 py-12 text-center text-white shadow-xl sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="animate-float-orb pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-[#00F0FF]/30 blur-3xl"
            />
            <div className="relative mx-auto max-w-2xl">
              <span className="inline-block rounded-full bg-white/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-[#00F0FF]">
                WE FLY. YOU PICK.
              </span>
              <h2 className="mt-4 text-2xl font-black tracking-tight sm:text-4xl">
                Siap Temukan Produk Pilihan Anda?
              </h2>
              <p className="mt-3 text-sm text-white/80">
                Buka katalog lengkap {storeName} sekarang atau konsultasikan
                kebutuhan checkout Taobao/1688/Pinduoduo langsung dengan tim
                kami.
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/catalog"
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#00F0FF] px-6 py-3.5 text-sm font-extrabold text-[#0E0F12] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#4FF5FF] sm:w-auto"
                >
                  <span>Buka Katalog Produk</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
                <a
                  href={waConsultUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/30 bg-[#0E0F12] px-6 py-3.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#191B22] sm:w-auto"
                >
                  <MessageCircle className="h-4 w-4 text-[#00F0FF]" />
                  <span>Chat Admin WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </Reveal>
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
