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
import NextTopLoader from "nextjs-toploader";

export const viewport: Viewport = {
  themeColor: "#ff6e00",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Seraing Buggy Club - SBC",
  description: "Système de présence et d'accès piste pour le Seraing Buggy Club (ASBL FBA)",
  manifest: "/manifest.webmanifest",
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
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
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
