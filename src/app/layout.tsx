import type { Metadata, Viewport } from "next";
import { Anybody, Hanken_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const anybody = Anybody({
  subsets: ["latin"],
  variable: "--font-anybody",
  display: "swap",
});

const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-hanken",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});
import AppShell from "@/components/app-shell/AppShell";
import ServiceWorkerRegister from "@/components/pwa/ServiceWorkerRegister";
import { AuthProvider } from "@/contexts/AuthContext";
import { SimulationProvider } from "@/modules/admin/contexts/SimulationContext";
import { PresenceZoneProvider } from "@/modules/presence/contexts/PresenceZoneContext";
import AutoCheckInListener from "@/modules/presence/components/AutoCheckInListener";
import MandatoryDocumentsModal from "@/modules/documents/components/MandatoryDocumentsModal";
import NextTopLoader from "nextjs-toploader";

export const viewport: Viewport = {
  themeColor: "#ff6e00",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://seraingbuggyclub.cloud"),
  title: {
    default: "Seraing Buggy Club - SBC",
    template: "%s | Seraing Buggy Club",
  },
  description: "Système de présence et d'accès piste pour le Seraing Buggy Club (ASBL FBA)",
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "Seraing Buggy Club - SBC",
    description: "Pistes tout-terrain 1/8 et 1/10 à Seraing. Enregistrement de présence, calendrier des courses et espace pilote du Seraing Buggy Club ASBL.",
    url: "https://seraingbuggyclub.cloud",
    siteName: "Seraing Buggy Club",
    locale: "fr_BE",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Piste du Seraing Buggy Club",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Seraing Buggy Club - SBC",
    description: "Pistes tout-terrain 1/8 et 1/10 à Seraing. Enregistrement de présence, calendrier des courses et espace pilote.",
    images: ["/og-image.jpg"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SBC App",
  },
  icons: {
    icon: [
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`h-full antialiased dark ${anybody.variable} ${hankenGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-primary selection:text-black">
        <NextTopLoader
          color="#ff6e00"
          initialPosition={0.08}
          crawlSpeed={200}
          height={3}
          crawl={true}
          showSpinner={false}
          easing="ease"
          speed={200}
          shadow="0 0 10px #ff6e00,0 0 5px #ff6e00"
        />
        <ServiceWorkerRegister />
        <AuthProvider>
          <SimulationProvider>
            <PresenceZoneProvider>
              <AutoCheckInListener />
              <MandatoryDocumentsModal />
              <AppShell>
                {children}
              </AppShell>
            </PresenceZoneProvider>
          </SimulationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
