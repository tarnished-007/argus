import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "Ad Radar",
  description: "Competitor ad intelligence and creative tools",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="min-w-0 flex-1 px-4 pt-20 pb-10 md:px-8 md:pt-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
