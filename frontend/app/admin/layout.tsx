"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth";

const NAV: [string, string, string][] = [
  ["/admin", "Dashboard", "reports.read"], ["/admin/orders", "Orders", "orders.read"], ["/admin/products", "Products", "products.read"],
  ["/admin/suppliers", "Suppliers", "suppliers.read"], ["/admin/pricing", "Pricing and delivery", "pricing.manage"],
  ["/admin/support", "Support", "support.manage"], ["/admin/users", "Users", "users.read"], ["/admin/reports", "Reports and audit", "reports.read"],
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, can } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const staff = !!user && user.role !== "customer";
  useEffect(() => { if (!loading && !staff) router.replace("/login?next=/admin"); }, [loading, staff, router]);
  if (loading || !staff) return <div className="container-page py-20 text-center text-sm text-ink-soft">Checking access…</div>;
  const items = NAV.filter(([, , p]) => can(p));
  return (
    <div className="container-page grid gap-6 py-6 lg:grid-cols-[230px_1fr]">
      <aside className="card h-fit bg-navy-900 p-4 text-slate-300">
        <div className="mb-4 px-2"><Logo light size={28} /></div>
        <p className="mb-2 px-2 text-[11px] uppercase tracking-wider text-slate-500">{user!.role.replace(/_/g, " ")}</p>
        <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Admin">
          {items.map(([href, label]) => {
            const active = href === "/admin" ? path === href : path.startsWith(href);
            return <Link key={href} href={href} className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium ${active ? "bg-kite-600 text-white" : "hover:bg-white/10"}`}>{label}</Link>;
          })}
        </nav>
      </aside>
      <section className="min-w-0">{children}</section>
    </div>
  );
}
