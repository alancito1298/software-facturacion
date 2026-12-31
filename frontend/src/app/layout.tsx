import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CajaClara — Gestión Comercial, POS y Facturación ARCA",
  description:
    "CajaClara: sistema multi-comercio de punto de venta, stock, cuentas corrientes, parte diario y facturación electrónica ARCA",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-dvh bg-zinc-50 text-zinc-950 font-sans overflow-x-clip">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
