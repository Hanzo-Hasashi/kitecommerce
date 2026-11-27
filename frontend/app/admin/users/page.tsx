"use client";
import { useCallback, useEffect, useState } from "react";
import { Alert, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type U = { id: number; email: string; full_name: string; role: string; is_active: boolean };
const ROLES = ["customer", "customer_support", "order_manager", "sourcing_manager", "administrator", "super_admin"];

export default function Users() {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<U[]>([]); const [q, setQ] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const load = useCallback(() => api<U[]>(`/admin/users?q=${encodeURIComponent(q)}`).then(setRows).catch((e) => setMsg({ ok: false, t: e.message })), [q]);
  useEffect(() => { load(); }, [load]);
  return (
    <>
      <PageTitle title="Users" sub="Only super administrators can assign roles. Customers can never grant themselves a role." />
      {msg && <div className="mb-3"><Alert kind={msg.ok ? "success" : "error"}>{msg.t}</Alert></div>}
      <input className="input mb-3 max-w-xs" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
      <div className="card overflow-x-auto"><table className="w-full"><thead className="border-b border-line"><tr><th className="th">User</th><th className="th">Role</th><th className="th">Active</th></tr></thead>
        <tbody className="divide-y divide-line">{rows.map((u) => <tr key={u.id}><td className="td">{u.full_name}<span className="block text-xs text-ink-soft">{u.email}</span></td>
          <td className="td">{can("users.manage_roles") && u.id !== user?.id ? <select className="input w-44" value={u.role} onChange={async (e) => { try { await api(`/admin/users/${u.id}/role`, { body: { role: e.target.value === "customer" ? null : e.target.value } }); setMsg({ ok: true, t: "Role updated" }); load(); } catch (x) { setMsg({ ok: false, t: (x as Error).message }); } }}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select> : u.role.replace(/_/g, " ")}</td>
          <td className="td">{can("users.manage_roles") && u.id !== user?.id ? <input type="checkbox" checked={u.is_active} aria-label={`${u.email} active`} onChange={async (e) => { try { await api(`/admin/users/${u.id}/status`, { body: { is_active: e.target.checked } }); load(); } catch (x) { setMsg({ ok: false, t: (x as Error).message }); } }} /> : u.is_active ? "Yes" : "No"}</td></tr>)}</tbody></table></div>
    </>
  );
}
