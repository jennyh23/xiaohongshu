import type { Metadata } from "next";
import { Noto_Sans_SC } from "next/font/google";
import Sidebar from "@/components/Sidebar";
import "./globals.css";

const notoSC = Noto_Sans_SC({
  variable: "--font-noto-sc",
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
});

export const metadata: Metadata = {
  title: "Xiaohongshu Post Builder",
  description: "Drop photos, get a Xiaohongshu-ready post.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh" className={`${notoSC.variable} h-full antialiased`}>
      <body className="min-h-full bg-bg text-text">
        <div className="flex h-screen">
          <Sidebar />
          <main className="flex-1 min-w-0 overflow-y-auto">{children}</main>
        </div>
      </body>
    </html>
  );
}
