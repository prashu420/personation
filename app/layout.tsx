import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import Toaster from "@/components/ui/toast";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Presentation System",
  description: "A system for managing sales presentations",
  icons: {
    icon: [
      {
        url: '/assets/logos/aissyst_logo.png',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: '/assets/logos/aissyst_logo.png',
        sizes: '16x16',
        type: 'image/png',
      },
    ],
    apple: {
      url: '/assets/logos/aissyst_logo.png',
      sizes: '180x180',
      type: 'image/png',
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/assets/logos/aissyst_logo.png" type="image/png" />
        <link rel="shortcut icon" href="/assets/logos/aissyst_logo.png" type="image/png" />
      </head>
      <body className={inter.className}>
        <Providers>
          <main className="min-h-screen bg-gray-50">
            {children}
          </main>
        </Providers>
        <Toaster />
      </body>
    </html>
  );
} 