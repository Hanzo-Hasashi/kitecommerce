"use client";
import { useCallback, useEffect, useState } from "react";
import { Alert, Empty, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";

type T = { id: number; reference: string; subject: string; status: string; email: string; messages?: { body: string; is_staff: boolean; at: string }[] };

export default function SupportAdmin() {
  const [rows, setRows] = useState<T[]>([]); const [open, setOpen] = useState<T | null>(null); const [reply, setReply] = useState(""); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => api<T[]>("/admin/support/tickets").then(setRows).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <>
      <PageTitle title="Support tickets" />
      {err && <Alert>{err}</Alert>}
      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <ul className="card divide-y divide-line">{rows.map((t) => <li key={t.id}><button className={`w-full p-4 text-left hover:bg-surface ${open?.id === t.id ? "bg-kite-50" : ""}`} onClick={async () => setOpen(await api<T>(`/admin/support/tickets/${t.id}`))}><div className="flex justify-between"><strong className="text-sm">{t.reference}</strong><StatusBadge status={t.status} /></div><p className="truncate text-sm">{t.subject}</p><p className="text-xs text-ink-soft">{t.email}</p></button></li>)}{rows.length === 0 && <li className="p-4 text-sm text-ink-soft">No tickets.</li>}</ul>
        {open ? (
          <div className="card space-y-3 p-5"><h2 className="font-bold">{open.subject}</h2>
            <div className="space-y-2">{open.messages?.map((m, i) => <div key={i} className={`rounded-xl p-3 text-sm ${m.is_staff ? "ml-8 bg-kite-50" : "mr-8 bg-surface"}`}><p className="whitespace-pre-wrap">{m.body}</p><p className="mt-1 text-xs text-ink-faint">{m.is_staff ? "Staff" : "Customer"} · {new Date(m.at).toLocaleString()}</p></div>)}</div>
            <textarea className="input" rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply (emailed to the customer when email is configured)" aria-label="Reply" />
            <div className="flex gap-2"><button className="btn-primary btn-sm" disabled={!reply.trim()} onClick={async () => { setOpen(await api<T>(`/admin/support/tickets/${open.id}/reply`, { body: { body: reply } })); setReply(""); load(); }}>Send reply</button>
              <button className="btn-secondary btn-sm" onClick={async () => { await api(`/admin/support/tickets/${open.id}/status?status=resolved`, { method: "POST" }); load(); setOpen({ ...open, status: "resolved" }); }}>Mark resolved</button></div>
          </div>) : <Empty title="Select a ticket" />}
      </div>
    </>
  );
}
