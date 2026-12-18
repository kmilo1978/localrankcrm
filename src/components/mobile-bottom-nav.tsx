"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Kanban,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/dashboard", label: "Inicio", icon: LayoutDashboard },
  { href: "/inbox", label: "Bandeja", icon: MessageSquare },
  { href: "/contacts", label: "Contactos", icon: Users },
  { href: "/pipeline", label: "Pipeline", icon: Kanban },
];

/**
 * Barra de navegación inferior fija tipo app nativa para móvil (oculta en tablet/escritorio).
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const isPreview = pathname.startsWith("/preview");
  const prefix = isPreview ? "/preview" : "";

  return (
    <nav
      aria-label="Navegación principal móvil"
      className="fixed bottom-0 inset-x-0 z-40 flex h-16 items-stretch border-t bg-card/95 backdrop-blur md:hidden"
    >
      {ITEMS.map((item) => {
        const href = `${prefix}${item.href}`;
        const active =
          pathname === href ||
          pathname.startsWith(`${href}/`) ||
          pathname === item.href ||
          pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={href}
            className={cn(
              "flex flex-1 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:bg-muted",
              active ? "text-brand" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.7} />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("localrank-open-mobile-menu"))}
        className="flex flex-1 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground active:bg-muted transition-colors"
        aria-label="Abrir menú completo"
      >
        <Menu className="h-5 w-5" strokeWidth={1.7} />
        <span>Más</span>
      </button>
    </nav>
  );
}
