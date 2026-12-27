"use client";
import { UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface User { id: string; name: string; email: string | null; role: string; active: boolean; created_at: string }
const ROLES: Record<string, string> = { user: "Kullanıcı", moderator: "Moderatör", admin: "Yönetici" };

export function UsersTab() {
  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("user");

  const load = useCallback(async () => setUsers(await (await fetch("/api/admin/users")).json()), []);
  useEffect(() => void load(), [load]);

  async function save(u: Partial<User> & { name: string }) {
    await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(u) });
    load();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <section className="card overflow-x-auto p-4">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-slate-600"><tr><th className="py-2">Ad</th><th>E-posta</th><th>Rol</th><th>Durum</th><th>Kayıt</th></tr></thead>
          <tbody className="divide-y">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-2 font-semibold">{u.name}</td>
                <td>{u.email ?? "—"}</td>
                <td>
                  <label className="sr-only" htmlFor={`role-${u.id}`}>{u.name} rolü</label>
                  <select id={`role-${u.id}`} className="input !min-h-[36px] w-36" value={u.role} onChange={(e) => save({ ...u, role: e.target.value })}>
                    {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
                <td>
                  <button className={`chip ${u.active ? "bg-teal-100 text-teal-800" : "bg-slate-200 text-slate-600"}`} onClick={() => save({ ...u, active: !u.active })}
                    aria-label={`${u.name}: ${u.active ? "aktif, pasifleştir" : "pasif, aktifleştir"}`}>
                    {u.active ? "Aktif" : "Pasif"}
                  </button>
                </td>
                <td className="text-xs text-slate-500">{u.created_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <form className="card h-fit space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { save({ name, email, role }); setName(""); setEmail(""); } }}>
        <h2 className="text-lg font-bold">Kullanıcı ekle</h2>
        <div><label className="label" htmlFor="u-name">Ad Soyad</label><input id="u-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
        <div><label className="label" htmlFor="u-mail">E-posta</label><input id="u-mail" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label" htmlFor="u-role">Rol</label>
          <select id="u-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <button className="btn-primary w-full"><UserPlus className="h-5 w-5" aria-hidden /> Ekle</button>
        <p className="text-xs text-slate-500">Not: MVP sürümünde kimlik doğrulama (giriş) yoktur; roller kayıt amaçlıdır. Üretimde yönetici paneli oturum açmayla korunmalıdır.</p>
      </form>
    </div>
  );
}
