import type { MetadataRoute } from "next";

import { isPanelConfigured } from "@/features/panel/db";

/** Permite añadir la web a la pantalla de inicio y abrirla sin navegador. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Job Radar",
    short_name: "Job Radar",
    lang: "es",
    start_url: isPanelConfigured ? "/panel" : "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f7f8",
    theme_color: "#080d1c",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
