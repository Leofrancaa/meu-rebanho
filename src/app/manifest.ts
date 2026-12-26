import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Meu Rebanho",
    short_name: "Meu Rebanho",
    description: "Controle de entrada e saída de gado, com foto e peso de cada animal.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#12452b",
    theme_color: "#12452b",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Registrar entrada", url: "/entrada/" },
      { name: "Registrar saída", url: "/saida/" },
    ],
  };
}
