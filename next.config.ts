import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Site 100% estático: abre sem internet e pode ser hospedado em qualquer lugar.
  // Se um dia precisar de rotas de API ou Server Actions, remova `output`
  // e siga a nota "Sair do modo estático" no README.
  output: "export",
  trailingSlash: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
