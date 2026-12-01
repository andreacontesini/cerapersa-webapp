import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Inter: compatto e molto leggibile, cifre tabellari per prezzi e totali
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Cerapersa – Cassa eventi", template: "%s – Cerapersa Cassa eventi" },
  description: "Cassa per i mercatini di Cera Persa, collegata al negozio online",
  robots: { index: false, follow: false },
  // App installabile (Dock del Mac, schermata Home): file statici in public/, senza login
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Cassa", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#fcfaf6",
  // Contenuti fino ai bordi sui telefoni con notch: i margini sicuri li gestiscono le pagine
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster position="top-center" richColors={false} />
      </body>
    </html>
  );
}
