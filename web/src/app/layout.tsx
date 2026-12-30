import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppHeader } from "@/components/app-header";

import "./globals.css";

// Geist, guardada en el repositorio: compilar no depende de Google Fonts.
const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Job Radar · Ofertas de datos, IA y software",
  description:
    "Ofertas de datos, IA y software publicadas en las webs de empleo de empresas de producto.",
  appleWebApp: { capable: true, title: "Job Radar", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#080d1c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AppHeader />
        {children}
      </body>
    </html>
  );
}
