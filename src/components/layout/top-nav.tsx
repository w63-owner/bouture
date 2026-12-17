"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MapPin,
  BookOpen,
  PlusCircle,
  MessageCircle,
  User,
} from "lucide-react";
import { useUnreadCount } from "@/lib/hooks/use-unread-count";

const NAV_ITEMS = [
  { href: "/carte", label: "Carte", icon: MapPin },
  { href: "/collection", label: "Collection", icon: BookOpen },
  { href: "/donner", label: "Donner", icon: PlusCircle },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/profil", label: "Profil", icon: User },
] as const;

export function TopNav() {
  const pathname = usePathname();
  const unreadCount = useUnreadCount();

  return (
    <header className="hidden lg:flex shrink-0 border-b border-neutral-300/50 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-screen-lg items-center justify-between px-6 py-3">
        {/* Logo */}
        <Link
          href="/carte"
          className="flex items-center gap-2 text-primary font-heading font-semibold text-lg tracking-tight"
          aria-label="Bouture — retour à la carte"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white text-xs font-bold"
            aria-hidden="true"
          >
            🌿
          </span>
          Bouture
        </Link>

        {/* Navigation items */}
        <nav aria-label="Navigation principale desktop">
          <ul className="flex items-center gap-1" role="list">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const isActive =
                pathname === href || pathname.startsWith(href + "/");
              const isMessages = href === "/messages";

              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={
                      isMessages && unreadCount > 0
                        ? `Messages, ${unreadCount > 99 ? "99+" : unreadCount} non lu${unreadCount > 1 ? "s" : ""}`
                        : label
                    }
                    className={`relative flex items-center gap-2 rounded-btn px-4 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                    {isMessages && unreadCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-white"
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
