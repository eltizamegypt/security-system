import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Eltizam Egypt - Security Management",
    short_name: "Eltizam",
    description: "Security Operations Management System",
    start_url: "/",
    display: "standalone",
    background_color: "#13182B",
    theme_color: "#13182B",
    lang: "ar",
    dir: "rtl",
    icons: [
      { src: "/pwa-icon?size=192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon?size=512", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
