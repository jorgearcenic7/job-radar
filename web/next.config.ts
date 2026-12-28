import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Volver a una sección en menos de medio minuto no repite la consulta. Las
    // acciones del panel la descartan antes con revalidatePath.
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
        ],
      },
      /*
      Modelo semántico local (scripts/prepare-semantic-model.mjs). El worker solo puede cargar
      scripts y pedir archivos a su propio origen, y es el único sitio donde se permite compilar
      WebAssembly ('wasm-unsafe-eval'), que ONNX Runtime necesita. Las páginas no lo permiten.
      */
      {
        source: "/semantic/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
          },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
      // Cada versión vive en su propia carpeta y nunca cambia: se guarda en caché un año.
      {
        source: "/semantic/:version(e5-small-[0-9a-f]+)/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // El manifiesto indica la versión vigente: se revalida siempre.
      {
        source: "/semantic/manifest.json",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default nextConfig;
