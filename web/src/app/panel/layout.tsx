import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isPanelConfigured } from "@/features/panel/db";

export const metadata: Metadata = {
  title: "Mi panel · Job Radar",
  robots: { index: false, follow: false },
};

export default function PanelLayout({ children }: LayoutProps<"/panel">) {
  if (!isPanelConfigured) notFound();
  return children;
}
