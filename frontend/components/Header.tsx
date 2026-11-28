"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { loadCart } from "@/lib/cart";
import { Logo } from "./Logo";

export function Header() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    const sync = () => setCount(loadCart().reduce((n, i) => n + i.quantity, 0));
    sync();
    window.addEventListener("kite-cart", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("kite-cart", sync); window.removeEventListener("storage", sync); };
  }, []);

  const staff = user && user.role !== "customer";
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-4">
        <Link href="/" aria-label="KiteCommerce home"><Logo /></Link>
        <form className="mx-4 hidden max-w-md flex-1 xl:block" onSubmit={(e) => { e.preventDefault(); router.push(`/products?q=${encodeURIComponent(q)}`); }} role="search">
          <input className="input rounded-full bg-surface" placeholder="Search phones, brands, models…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        </form>
        <nav className="ml-auto hidden items-center gap-1 lg:flex" aria-label="Main">
          <Link className="btn-ghost btn-sm" href="/products">Products</Link>
          <Link className="btn-ghost btn-sm" href="/how-it-works">How it works</Link>
          <Link className="btn-ghost btn-sm" href="/support">Support</Link>
          {staff && <Link className="btn-ghost btn-sm" href="/admin">Admin</Link>}
          {user ? (
            <><Link className="btn-ghost btn-sm" href="/account">{user.full_name.split(" ")[0]}</Link><button className="btn-ghost btn-sm" onClick={() => { logout(); router.push("/"); }}>Log out</button></>
          ) : (<><Link className="btn-ghost btn-sm" href="/login">Sign in</Link><Link className="btn-primary btn-sm" href="/register">Get started</Link></>)}
        </nav>
        <Link href="/cart" className="relative ml-auto rounded-full p-2 hover:bg-kite-50 lg:ml-0" aria-label={`Cart, ${count} items`}>
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 4h2l2.4 11h10.2L20 8H6.2" /><circle cx="9" cy="19" r="1.3" /><circle cx="17" cy="19" r="1.3" /></svg>
          {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-kite-600 px-1 text-[11px] font-bold text-white">{count}</span>}
        </Link>
        <button className="rounded-full p-2 hover:bg-kite-50 lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
      </div>
      {open && (
        <div className="border-t border-line bg-white p-4 lg:hidden">
          <form className="mb-3" onSubmit={(e) => { e.preventDefault(); setOpen(false); router.push(`/products?q=${encodeURIComponent(q)}`); }}>
            <input className="input" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
          </form>
          <div className="flex flex-col gap-1" onClick={() => setOpen(false)}>
            <Link className="btn-ghost justify-start" href="/products">Products</Link>
            <Link className="btn-ghost justify-start" href="/how-it-works">How it works</Link>
            <Link className="btn-ghost justify-start" href="/support">Support</Link>
            {staff && <Link className="btn-ghost justify-start" href="/admin">Admin</Link>}
            {user ? <><Link className="btn-ghost justify-start" href="/account">My account</Link><button className="btn-ghost justify-start" onClick={() => { logout(); router.push("/"); }}>Log out</button></>
              : <><Link className="btn-ghost justify-start" href="/login">Sign in</Link><Link className="btn-primary" href="/register">Get started</Link></>}
          </div>
        </div>
      )}
    </header>
  );
}
