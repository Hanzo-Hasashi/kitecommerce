import Link from "next/link";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="mt-20 bg-navy-900 text-slate-300">
      <div className="container-page grid gap-8 py-12 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <Logo light />
          <p className="mt-3 max-w-sm text-sm text-slate-400">Trusted electronics sourced for the Zambian market. We compare verified suppliers so you do not have to.</p>
          <p className="mt-3 text-xs text-slate-500">Serving Lusaka, Monze and Choma.</p>
        </div>
        <div><h4 className="mb-3 text-sm font-semibold text-white">Shop</h4><ul className="space-y-2 text-sm"><li><Link href="/products">All products</Link></li><li><Link href="/cart">Cart</Link></li><li><Link href="/track">Track an order</Link></li></ul></div>
        <div><h4 className="mb-3 text-sm font-semibold text-white">Help</h4><ul className="space-y-2 text-sm"><li><Link href="/how-it-works">How it works</Link></li><li><Link href="/faq">FAQ</Link></li><li><Link href="/support">Contact support</Link></li><li><Link href="/terms">Terms and policies</Link></li></ul></div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-slate-500">© {new Date().getFullYear()} KiteCommerce. All prices in Zambian kwacha (ZMW).</div>
    </footer>
  );
}
