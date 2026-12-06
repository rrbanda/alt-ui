"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Activity,
  BarChart3,
  Brain,
  Building2,
  Briefcase,
  FileText,
  LayoutDashboard,
  MessageSquare,
  ScrollText,
  Shield,
  TrendingUp,
  Zap,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { cfg } from "@/lib/env"

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: "live"
}

const NAV_GROUPS: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/",             label: "Home",         icon: LayoutDashboard },
      { href: "/live",         label: "Live",         icon: Activity, badge: "live" },
      { href: "/intel",         label: "Intelligence", icon: Brain },
      { href: "/market",       label: "Market",       icon: TrendingUp },
    ],
  },
  {
    label: "Analytics",
    items: [
      { href: "/portfolio",    label: "Portfolio",    icon: Briefcase },
      { href: "/performance",  label: "Performance",  icon: BarChart3 },
      { href: "/wealth",       label: "Wealth",       icon: Building2 },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/controls",     label: "Controls",     icon: Shield },
      { href: "/tickets",      label: "Tickets",      icon: FileText },
      { href: "/audit",        label: "Audit",        icon: ScrollText },
      { href: "/chat",         label: "Chat",         icon: MessageSquare },
    ],
  },
]

function NavLink({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const Icon = item.icon

  return (
    <Link
      href={item.href}
      className={cn(
        "group flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-all duration-150",
        isActive
          ? "bg-sidebar-accent text-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 flex-shrink-0 transition-colors",
          isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
        )}
      />
      <span className="flex-1">{item.label}</span>
      {item.badge === "live" && (
        <span className="live-dot" aria-label="live" />
      )}
    </Link>
  )
}

export function NavSidebar() {
  const pathname = usePathname()

  function isActive(href: string): boolean {
    if (href === "/") return pathname === "/"
    return pathname.startsWith(href)
  }

  return (
    <aside className="flex h-full w-[220px] flex-col border-r border-sidebar-border bg-sidebar">
      {/* Brand */}
      <div className="flex h-12 items-center gap-2 border-b border-sidebar-border px-4">
        <div className="flex h-6 w-6 items-center justify-center rounded bg-primary/15">
          <Zap className="h-3.5 w-3.5 text-primary" />
        </div>
        <div className="flex flex-col leading-none">
          <span className="text-[11px] font-semibold tracking-widest text-foreground/90 uppercase">
            Altoguarda
          </span>
          <span className="text-[10px] text-muted-foreground">
            {cfg.strategyId} · {cfg.environment}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        {NAV_GROUPS.map((group, gi) => (
          <div key={gi} className={cn(gi > 0 && "mt-4")}>
            {group.label && (
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60">
                {group.label}
              </p>
            )}
            <ul role="list" className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} isActive={isActive(item.href)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer — version */}
      <div className="border-t border-sidebar-border px-4 py-3">
        <p className="text-[10px] text-muted-foreground/40">v{cfg.appVersion}</p>
      </div>
    </aside>
  )
}
