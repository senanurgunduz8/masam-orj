"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { roleLabel } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { DemoUser } from "@/lib/types";
import { Avatar, Button, ErrorBox, Icon, inputCls } from "@/components/ui";

const FEATURED = ["A1001", "TL100", "P001", "Q001", "HQ001"];

export default function LoginPage() {
  const { login, user } = useSession();
  const router = useRouter();
  const [employeeNo, setEmployeeNo] = useState("");
  const [password, setPassword] = useState("");
  const [demo, setDemo] = useState<DemoUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user) router.replace("/"); }, [user, router]);
  useEffect(() => { api<DemoUser[]>("auth/demo-users").then(setDemo).catch(() => setError("API'ye ulaşılamıyor. Backend çalışıyor mu? (http://localhost:5080)")); }, []);

  const go = async (no: string) => {
    setBusy(true); setError(null);
    try { await login(no); router.replace("/"); }
    catch (e) { setError(e instanceof Error ? e.message : "Giriş başarısız"); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-page-pad bg-surface">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-gutter-xl">
        <div className="bg-surface-card border border-outline-variant rounded-lg shadow-sm p-8 flex flex-col gap-gutter-lg">
          <div className="flex items-center gap-gutter-md">
            <div className="w-10 h-10 rounded bg-primary text-on-primary flex items-center justify-center"><Icon name="account_balance" className="text-[22px]" /></div>
            <div>
              <p className="font-headline text-headline-md">Agent Hub</p>
              <p className="font-label text-label-sm text-on-surface-muted">Temsilci Deneyim Ekosistemi</p>
            </div>
          </div>
          <h1 className="font-display text-headline-lg">Vardiyana hazır mısın?</h1>
          <form className="flex flex-col gap-gutter-md" onSubmit={(e) => { e.preventDefault(); go(employeeNo); }}>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-subtle">Sicil No (AD hesabı)</span>
              <input className={inputCls} value={employeeNo} onChange={(e) => setEmployeeNo(e.target.value)} placeholder="ör. A1001" autoFocus />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-subtle">Şifre</span>
              <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Demo modunda gerekmez" />
            </label>
            {error && <ErrorBox message={error} />}
            <Button type="submit" disabled={!employeeNo || busy} className="py-2">Giriş Yap</Button>
          </form>
          <p className="font-body text-body-sm text-on-surface-muted">Üretimde LDAP / Active Directory ile kimlik doğrulanır; demo modunda sicil no yeterlidir.</p>
        </div>

        <div className="bg-surface-card border border-outline-variant rounded-lg shadow-sm p-8 flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md">Rol simülasyonu</h2>
          <p className="font-body text-body-sm text-on-surface-muted">5 farklı rolün ekranını ve veri görünürlüğünü test etmek için bir kullanıcı seç.</p>
          <div className="flex flex-col gap-gutter-sm">
            {FEATURED.map((no) => demo.find((d) => d.employeeNo === no)).filter(Boolean).map((d) => (
              <button key={d!.employeeNo} type="button" disabled={busy} onClick={() => go(d!.employeeNo)}
                className="flex items-center gap-gutter-md p-3 rounded border border-outline-variant hover:bg-primary-container/50 hover:border-primary text-left transition-colors">
                <Avatar name={d!.fullName} size={36} />
                <div className="flex-1 min-w-0">
                  <p className="font-label text-label-lg">{d!.fullName}</p>
                  <p className="font-body text-body-sm text-on-surface-muted">{roleLabel[d!.role]}{d!.teamName ? ` • ${d!.teamName}` : ""}</p>
                </div>
                <span className="font-mono text-mono-sm text-on-surface-muted">{d!.employeeNo}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
