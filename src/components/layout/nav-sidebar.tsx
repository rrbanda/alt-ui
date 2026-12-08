"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Activity, Bookmark, ScrollText, Zap } from "lucide-react"
import { activeBook } from "@/lib/books"
import { cfg } from "@/lib/env"

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Session", icon: Activity },
  { href: "/names", label: "Names", icon: Bookmark },
  { href: "/record", label: "Record", icon: ScrollText },
]

function NavLink({ item }: { item: NavItem }) {
  const pathname = usePathname()
  const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
  const Icon = item.icon

  return (
    <Link
      href={item.href}
      className={
        active
          ? "group flex items-center gap-2.5 rounded-md bg-sidebar-accent px-3 py-2 text-sm font-medium text-foreground"
          : "group flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
      }
      aria-current={active ? "page" : undefined}
    >
      <Icon className={`h-4 w-4 flex-shrink-0 ${active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"}`} />
      <span className="flex-1">{item.label}</span>
    </Link>
  )
}

export function NavSidebar() {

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
            {activeBook.label}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        <ul role="list" className="space-y-0.5">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <NavLink item={item} />
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer — version */}
      <div className="border-t border-sidebar-border px-4 py-3">
        <p className="text-[10px] text-muted-foreground/40">v{cfg.appVersion}</p>
      </div>
    </aside>
  )
}
