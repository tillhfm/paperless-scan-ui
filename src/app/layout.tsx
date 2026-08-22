import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scannen",
  description: "Scannen und direkt mit Tags, Typ und Besitzer in Paperless ablegen",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    // iOS liest ausschließlich apple-touch-icon — ohne das gibt es beim
    // „Zum Home-Bildschirm“ einen Screenshot statt eines Symbols.
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Scannen",
    // Die Statusleiste liegt über dem Inhalt; darum unten das Safe-Area-Padding.
    statusBarStyle: "black-translucent",
  },
  // Telefonnummern in Scandateinamen sollen keine Anruflinks werden.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Kein Zoom-Sperren, aber randlos bis in die Ecken des iPhones.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de">
      <body className="bg-background text-foreground antialiased">
        <main className="mx-auto w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {children}
        </main>
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
