import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false }, icons: { icon: "/favicon.ico", apple: "/brand/apple-touch-icon.png" }, manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "AX Admin", statusBarStyle: "black-translucent" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0e0e10" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
