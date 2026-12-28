import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { AppHeader } from "@/components/app-header";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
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
