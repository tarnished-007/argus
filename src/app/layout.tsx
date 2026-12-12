import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { APP_NAME } from "@/lib/brand";
import { background } from "@/lib/background";
import { currentRole } from "@/lib/role";
import RoleProvider from "@/components/RoleProvider";
import VisitBeacon from "@/components/VisitBeacon";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Competitor ad intelligence and creative tools",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [bg, role] = await Promise.all([background(), currentRole()]);
  return (
    <html lang="en">
      <body>
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-30 overflow-hidden">
          <div className="absolute -left-[200px] -top-[360px] h-[700px] w-[900px] blur-[90px]" style={{ background: "radial-gradient(closest-side, rgba(214,255,65,.045), transparent)", opacity: bg.url ? 0.35 : 1 }} />
          <div className="absolute -bottom-[620px] -right-[520px] h-[1100px] w-[1400px] blur-[90px]" style={{ background: "radial-gradient(closest-side, rgba(139,92,246,.05), transparent)", opacity: bg.url ? 0.35 : 1 }} />
        </div>
        {bg.url && <div aria-hidden className="pointer-events-none fixed inset-0 -z-20 bg-cover bg-center" style={{ backgroundImage: `url("${bg.url}")`, filter: `blur(${bg.blur}px)`, transform: `scale(${1 + bg.blur / 150})` }} />}
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10" style={{ background: `rgba(7,7,6,${bg.dim / 100})` }} />
        <RoleProvider role={role ?? "viewer"}>
        {role === "viewer" && <VisitBeacon />}
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="min-w-0 flex-1 px-4 pt-24 pb-10 md:px-8 md:pt-8">{children}</main>
        </div>
        </RoleProvider>
      </body>
    </html>
  );
}
