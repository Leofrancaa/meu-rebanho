import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { AvisoProvider } from "@/components/Aviso";
import { Casca } from "@/components/Casca";
import { DadosProvider } from "@/components/Dados";
import "./globals.css";

const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const condensada = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: { default: "Meu Rebanho", template: "%s · Meu Rebanho" },
  description: "Controle de entrada e saída de gado, com foto e peso de cada animal.",
  applicationName: "Meu Rebanho",
  appleWebApp: { capable: true, title: "Meu Rebanho", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#12452b",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${barlow.variable} ${condensada.variable} antialiased`}>
      <body>
        <AvisoProvider>
          <DadosProvider>
            <Casca>{children}</Casca>
          </DadosProvider>
        </AvisoProvider>
      </body>
    </html>
  );
}
