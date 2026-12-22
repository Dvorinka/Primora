import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    tailwindcss(),
    solidPlugin(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      manifest: {
        name: "Grille",
        short_name: "Grille",
        description:
          "Your own backend, where people and agents see only the windows you cut for them.",
        theme_color: "#0e231e",
        background_color: "#0e231e",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Cache the app shell only. /api, /auth and /mailpit are live backends —
        // never let a service worker answer for them.
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/(api|auth|mailpit)(\/|$)/],
        runtimeCaching: [
          {
            urlPattern: /\/(api|auth|mailpit)(\/|$)/,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
  server: {
    host: "0.0.0.0",
    port: Number(process.env.FRONTEND_PORT ?? 3000),
  },
  preview: {
    host: "0.0.0.0",
    port: Number(process.env.FRONTEND_PORT ?? 3000),
  },
  build: {
    target: "esnext",
  },
});
