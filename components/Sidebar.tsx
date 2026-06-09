"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  MessageCircle,
  Play,
  Radio,
  PlusCircle,
  Bell,
  User,
  Menu,
  Info,
  Library,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  badge?: string;
  aiTag?: boolean;
};

const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/styles", label: "Style library", icon: Library, aiTag: true },
  { href: "/history", label: "History", icon: Play },
  { href: "/live", label: "Live", icon: Radio },
  { href: "/publish", label: "Publish", icon: PlusCircle },
  { href: "/inbox", label: "Inbox", icon: Bell, badge: "99+" },
  { href: "/me", label: "Me", icon: User },
];

const FOOTER: NavItem[] = [
  { href: "/more", label: "More", icon: Menu },
  { href: "/about", label: "About", icon: Info },
];

export default function Sidebar() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <aside className="w-[220px] shrink-0 bg-sidebar border-r border-border flex flex-col h-screen">
      {/* Logo */}
      <div className="px-6 pt-6 pb-2">
        <div className="inline-flex items-center justify-center h-10 px-3 rounded-2xl bg-red text-white font-bold text-base tracking-tight shadow-sm">
          小红书
        </div>
      </div>

      {/* Primary nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item.href)} />
        ))}
      </nav>

      {/* Footer nav */}
      <div className="px-3 pb-6 pt-2 space-y-1 border-t border-border">
        {FOOTER.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item.href)} />
        ))}
      </div>
    </aside>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm transition-colors ${
        active
          ? "bg-white text-text shadow-sm"
          : "text-text-muted hover:bg-white/60 hover:text-text"
      }`}
    >
      <Icon size={18} className="shrink-0" />
      <span className="flex-1 min-w-0 truncate">{item.label}</span>
      {item.aiTag ? (
        <span className="font-mono text-[9px] text-ai bg-ai/10 px-1.5 py-0.5 rounded">
          ai
        </span>
      ) : null}
      {item.badge ? (
        <span className="bg-red text-white text-[10px] font-medium leading-none rounded-full px-1.5 py-0.5">
          {item.badge}
        </span>
      ) : null}
    </Link>
  );
}
