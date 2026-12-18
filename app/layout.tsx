import type { Metadata,Viewport } from "next";
import "./globals.css";
import LiveUpdateToast from "@/components/ui/LiveUpdateToast";
import LiveCapabilitiesSync from "@/components/ui/LiveCapabilitiesSync";

export const metadata: Metadata = {
  title: "Eltizam Egypt - Security Management",
  description: "Security Operations Management System",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        {children}
        <LiveUpdateToast />
        <LiveCapabilitiesSync />
      </body>
    </html>
  );
}
