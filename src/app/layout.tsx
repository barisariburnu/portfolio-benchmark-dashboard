import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "./providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Portföy Benchmark Dashboard",
  description: "Kesin USD portföy kayıtlarınızı benchmark enstrümanlarıyla karşılaştırmalı analiz edin.",
  keywords: ["portföy", "benchmark", "ETF", "yatırım", "karşılaştırma", "dashboard"],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "Portföy Benchmark Dashboard",
    description: "Kesin USD portföy kayıtlarınızı benchmark enstrümanlarıyla karşılaştırın",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <Providers>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
