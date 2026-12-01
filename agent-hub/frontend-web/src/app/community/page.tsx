"use client";

import { useState } from "react";
import { Shell } from "@/components/Shell";
import { Avatar, Button, Card, Drawer, Empty, Field, Icon, Loading, Pill, SectionTitle, cx, inputCls } from "@/components/ui";
import { PulseWidget } from "@/components/widgets";
import { post } from "@/lib/api";
import { relative, roleShort } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { Badge, Cockpit, PersonRef, Post, PulseRow } from "@/lib/types";

function KudosDrawer({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const { toast } = useSession();
  const [q, setQ] = useState("");
  const people = useApi<PersonRef[]>(`community/people?q=${encodeURIComponent(q)}`, [q]);
  const badges = useApi<Badge[]>("community/badges");
  const [to, setTo] = useState<PersonRef | null>(null);
  const [badge, setBadge] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await post("community/kudos", { recipientId: to!.id, badgeCode: badge, message: msg }); toast("Kudos gönderildi 💚", `${to!.name} +20 XP kazandı`, "success"); onSent(); }
    catch (e) { toast("Gönderilemedi", e instanceof Error ? e.message : undefined, "error"); }
    finally { setBusy(false); }
  };
  return (
    <Drawer open title="Kudos Gönder" subtitle="Kurumsal değerlerle eşleşen bir rozetle teşekkür et" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Vazgeç</Button><Button disabled={!to || !badge || busy} onClick={send}><Icon name="favorite" className="text-[18px]" /> Gönder</Button></>}>
      <Field label="Kime?">
        {to ? (
          <div className="flex items-center gap-2 p-2 rounded border border-primary bg-primary-container/40">
            <Avatar name={to.name} size={28} /><span className="font-label text-label-lg flex-1">{to.name}</span>
            <button type="button" onClick={() => setTo(null)} className="text-on-surface-muted"><Icon name="close" /></button>
          </div>
        ) : (
          <>
            <input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="İsim ara…" />
            <div className="max-h-48 overflow-y-auto flex flex-col mt-1">
              {(people.data ?? []).map((p) => (
                <button key={p.id} type="button" onClick={() => setTo(p)} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-surface-subtle text-left">
                  <Avatar name={p.name} size={24} /><span className="font-body text-body-sm flex-1">{p.name}</span>
                  <span className="font-label text-label-sm text-on-surface-muted">{roleShort[p.role]} • {p.teamName}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </Field>
      <Field label="Rozet">
        <div className="grid grid-cols-1 gap-gutter-sm">
          {(badges.data ?? []).map((b) => (
            <button key={b.code} type="button" onClick={() => setBadge(b.code)}
              className={cx("flex items-center gap-gutter-sm p-2 rounded border text-left", badge === b.code ? "border-primary bg-primary-container/50" : "border-outline-variant hover:bg-surface-subtle")}>
              <span className="w-8 h-8 rounded-full bg-amber-container text-on-amber-container flex items-center justify-center"><Icon name={b.icon} className="text-[18px]" /></span>
              <span className="flex-1"><span className="font-label text-label-lg block">{b.name}</span><span className="font-body text-body-sm text-on-surface-muted">{b.value}</span></span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Mesaj"><textarea rows={3} className={inputCls} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Neye teşekkür ediyorsun?" /></Field>
    </Drawer>
  );
}

function PostItem({ p, canModerate, onChanged }: { p: Post; canModerate: boolean; onChanged: () => void }) {
  const { toast } = useSession();
  const [likes, setLikes] = useState(p.likeCount);
  const [liked, setLiked] = useState(p.likedByMe);
  const like = async () => { const n = await post<number>(`community/posts/${p.id}/like`); setLikes(n); setLiked(!liked); };
  const moderate = async (approve: boolean) => {
    try { await post(`community/posts/${p.id}/moderate`, { approve }); toast(approve ? "Paylaşım onaylandı" : "Paylaşım kaldırıldı"); onChanged(); }
    catch (e) { toast("Hata", e instanceof Error ? e.message : undefined, "error"); }
  };
  const flagged = p.moderationStatus === "Flagged";
  return (
    <article className={cx("p-gutter-lg rounded-md border bg-surface-card flex flex-col gap-gutter-sm", p.type === "Kudos" ? "border-amber/40" : flagged ? "border-error/40" : "border-outline-variant")}>
      <div className="flex items-center gap-gutter-sm">
        <Avatar name={p.author.name} />
        <div className="flex-1 min-w-0">
          <p className="font-label text-label-lg">
            {p.author.name}
            {p.recipient && <><Icon name="arrow_forward" className="text-[14px] mx-1 text-on-surface-muted" />{p.recipient.name}</>}
          </p>
          <p className="font-mono text-mono-sm text-on-surface-muted">{roleShort[p.author.role]} • {p.author.teamName} • {relative(p.createdAtUtc)}</p>
        </div>
        {p.type === "Motivation" && <Pill tone="primary">İpucu</Pill>}
      </div>
      {p.badge && (
        <div className="inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-full bg-amber-container text-on-amber-container">
          <Icon name={p.badge.icon} filled className="text-[18px]" /><span className="font-label text-label-lg">{p.badge.name}</span>
        </div>
      )}
      <p className="font-body text-body-md text-on-surface-subtle">{p.content}</p>
      {flagged && <p className="font-body text-body-sm text-error flex items-center gap-1"><Icon name="shield" className="text-[16px]" /> {p.moderationReason}</p>}
      <div className="flex items-center justify-between">
        <button type="button" onClick={like} className={cx("inline-flex items-center gap-1 font-label text-label-sm", liked ? "text-error" : "text-on-surface-muted hover:text-error")}>
          <Icon name="favorite" filled={liked} className="text-[18px]" /> {likes}
        </button>
        {flagged && canModerate && (
          <div className="flex gap-gutter-sm">
            <Button variant="danger" onClick={() => moderate(false)}>Kaldır</Button>
            <Button onClick={() => moderate(true)}>Onayla</Button>
          </div>
        )}
      </div>
    </article>
  );
}

export default function CommunityPage() {
  const { user, toast } = useSession();
  const [kudosOnly, setKudosOnly] = useState(false);
  const feed = useApi<Post[]>(`community/feed?take=40&kudosOnly=${kudosOnly}`, [kudosOnly]);
  const cockpit = useApi<Cockpit>(user?.role === "Agent" || user?.role === "TeamLeader" ? "cockpit" : null);
  const pulse = useApi<PulseRow[]>(user?.role === "TeamLeader" || user?.role === "HQ" ? "community/pulse/summary" : null);
  const [text, setText] = useState("");
  const [type, setType] = useState<"Post" | "Motivation">("Post");
  const [drawer, setDrawer] = useState(false);
  if (!user) return null;
  const canModerate = user.role === "TeamLeader" || user.role === "HQ";

  const share = async () => {
    try { await post("community/posts", { content: text, type }); setText(""); toast("Paylaşıldı"); feed.reload(); }
    catch (e) { toast("Paylaşım engellendi", e instanceof Error ? e.message : undefined, "error"); }
  };

  return (
    <Shell title="Agent Lounge" badge={<Pill tone="success"><Icon name="lock" className="text-[12px]" /> Kapalı devre kurumsal ağ</Pill>}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg" id="kudos-wall">
          <Card className="p-card-pad flex flex-col gap-gutter-md">
            <div className="flex items-start gap-gutter-md">
              <Avatar name={user.fullName} size={36} />
              <textarea rows={2} className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ekibinle bir ipucu, başarı ya da motivasyon paylaş… (müşteri verisi paylaşmak yasaktır)" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="inline-flex p-1 rounded bg-surface-muted gap-1">
                {([["Post", "Paylaşım"], ["Motivation", "İpucu"]] as const).map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setType(k)} className={`px-3 py-1 rounded-sm font-label text-label-sm ${type === k ? "bg-surface-card shadow-sm" : "text-on-surface-muted"}`}>{l}</button>
                ))}
              </div>
              <div className="flex gap-gutter-sm">
                <Button variant="secondary" onClick={() => setDrawer(true)}><Icon name="military_tech" className="text-[18px]" /> Kudos Gönder</Button>
                <Button onClick={share} disabled={!text.trim()}>Paylaş</Button>
              </div>
            </div>
            <p className="font-body text-body-sm text-on-surface-muted flex items-center gap-1"><Icon name="shield" className="text-[14px]" /> Paylaşımlar AI tarafından KVKK (kart no, TCKN, IBAN) ve üslup açısından otomatik denetlenir.</p>
          </Card>

          <div className="flex items-center justify-between">
            <SectionTitle icon="diversity_3" title={kudosOnly ? "Kudos Duvarı" : "Akış"} />
            <label className="inline-flex items-center gap-2 font-label text-label-sm text-on-surface-muted">
              <input type="checkbox" className="rounded text-primary" checked={kudosOnly} onChange={(e) => setKudosOnly(e.target.checked)} /> Sadece kudos
            </label>
          </div>
          {feed.loading && <Loading />}
          {feed.data?.length === 0 && <Card><Empty text="Henüz paylaşım yok." /></Card>}
          {(feed.data ?? []).map((p) => <PostItem key={p.id} p={p} canModerate={canModerate} onChanged={feed.reload} />)}
        </div>

        <div className="lg:col-span-4 flex flex-col gap-gutter-xl">
          {cockpit.data && <PulseWidget answered={cockpit.data.pulseAnsweredToday} />}
          {pulse.data && (
            <Card className="p-card-pad flex flex-col gap-gutter-md">
              <SectionTitle icon="monitor_heart" title="Nabız: Tükenmişlik Erken Uyarı" />
              <p className="font-body text-body-sm text-on-surface-muted">Anonim; 3 kişiden az yanıtta değer gösterilmez.</p>
              {pulse.data.map((r) => (
                <div key={r.teamId} className={cx("p-gutter-md rounded border flex flex-col gap-1", r.alert ? "border-error/40 bg-error-container" : "border-outline-variant bg-surface-subtle")}>
                  <div className="flex justify-between items-center">
                    <span className="font-label text-label-lg">{r.teamName}</span>
                    {r.alert && <Pill tone="error"><Icon name="warning" className="text-[12px]" /> Uyarı</Pill>}
                  </div>
                  <p className="font-mono text-mono-sm tabular-nums">Bugün: {r.todayAvg ?? "—"} / 5 (n={r.todayCount}) • 7 gün: {r.weekAvg ?? "—"}</p>
                  <p className="font-body text-body-sm text-on-surface-muted">{r.note}</p>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
      {drawer && <KudosDrawer onClose={() => setDrawer(false)} onSent={() => { setDrawer(false); feed.reload(); }} />}
    </Shell>
  );
}
