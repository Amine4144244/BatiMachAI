import type { ReactNode } from "react";
import { PublicFooter } from "./PublicFooter";
import { PublicHeader } from "./PublicHeader";

export function PublicLayout({
  children,
  fullBleedHero = false,
}: {
  children: ReactNode;
  fullBleedHero?: boolean;
}) {
  return (
    <div className="ed-shell flex min-h-screen flex-col bg-white text-[#0F172A]">
      <PublicHeader fullBleedHero={fullBleedHero} />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
