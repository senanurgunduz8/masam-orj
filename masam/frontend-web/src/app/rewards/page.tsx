"use client";

import { useState } from "react";
import { Shell } from "@/components/Shell";
import { Avatar, Bar, Button, Card, Empty, Icon, Pill, ProgressRing, SectionTitle, cx } from "@/components/ui";
import { post } from "@/lib/api";
import { relative, roleLabel } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { LeaderboardRow, Redemption, Reward, TeamLeagueRow, Wallet } from "@/lib/types";

const SOURCE_LABEL: Record<string, string> = {
  KPI_TARGET_HIT: "KPI hedefi", TRAINING_COMPLETED: "Eğitim", ANNOUNCEMENT_ACK: "Duyuru onayı", KUDOS_RECEIVED: "Kudos alındı",
  KUDOS_SENT: "Kudos gönderildi", STREAK_BONUS: "Seri bonusu", COACHING_ACK: "Koçluk imzası", PULSE_CHECK: "Nabız", QUIZ_PERFECT: "Kusursuz quiz",
  REWARD_REDEEM: "Ödül", REWARD_REFUND: "İade", OPENING_BALANCE: "Açılış",
};

export default function RewardsPage() {
  const { user, toast, refreshUser } = useSession();
  const isAgent = user?.role === "Agent";
  const wallet = useApi<Wallet>(isAgent ? "gamification/wallet" : null);
  const rewards = useApi<Reward[]>("gamification/rewards");
  const [scope, setScope] = useState<"team" | "org">("team");
  const board = useApi<LeaderboardRow[]>(`gamification/leaderboard?scope=${scope}`, [scope]);
  const league = useApi<TeamLeagueRow[]>("gamification/team-league");
  const mine = useApi<Redemption[]>(isAgent ? "gamification/redemptions/me" : null);
  const pending = useApi<Redemption[]>(!isAgent ? "gamification/redemptions/pending" : null);
  if (!user) return null;

  const redeem = async (r: Reward) => {
    if (!confirm(`${r.name} için ${r.costCoins} coin harcansın mı?`)) return;
    try { await post(`gamification/rewards/${r.id}/redeem`); toast("Talep oluşturuldu", `${roleLabel[r.approverRole]} onayına gönderildi.`, "success"); refreshUser(); wallet.reload(); rewards.reload(); mine.reload(); }
    catch (e) { toast("Alınamadı", e instanceof Error ? e.message : undefined, "error"); }
  };
  const decide = async (x: Redemption, approve: boolean) => {
    try { await post(`gamification/redemptions/${x.id}/decision`, { approve }); toast(approve ? "Onaylandı" : "Reddedildi — coin iade edildi"); pending.reload(); }
    catch (e) { toast("Hata", e instanceof Error ? e.message : undefined, "error"); }
  };
  const w = wallet.data;

  return (
    <Shell title="Ödül Mağazası & Ligler" badge={isAgent && w ? <Pill tone="amber">🪙 {w.coins.toLocaleString("tr-TR")} coin</Pill> : undefined}>
      {isAgent && w && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-xl">
          <Card className="p-card-pad flex items-center gap-gutter-lg">
            <ProgressRing value={w.xpIntoLevel / w.xpPerLevel} size={72} stroke={4}>
              <span className="font-display text-headline-md">{w.level}</span>
            </ProgressRing>
            <div>
              <p className="font-label text-label-sm text-on-surface-muted uppercase">Seviye • XP (kalıcı)</p>
              <p className="font-display text-headline-lg tabular-nums">{w.xp.toLocaleString("tr-TR")} XP</p>
              <p className="font-body text-body-sm text-on-surface-muted">Sonraki seviyeye {w.xpPerLevel - w.xpIntoLevel} XP</p>
            </div>
          </Card>
          <Card className="p-card-pad flex flex-col gap-gutter-sm justify-center">
            <p className="font-label text-label-sm text-on-surface-muted uppercase">Coin (harcanabilir)</p>
            <p className="font-display text-headline-lg tabular-nums">🪙 {w.coins.toLocaleString("tr-TR")}</p>
            <p className="font-body text-body-sm text-on-surface-muted">Mağazada operasyonel ödüllere dönüştür.</p>
          </Card>
          <Card className="p-card-pad flex flex-col gap-gutter-sm justify-center">
            <p className="font-label text-label-sm text-on-surface-muted uppercase">Kişisel seri 🔥</p>
            <p className="font-display text-headline-lg">{w.streakDays} gün</p>
            <Bar value={((w.streakDays % w.streakTarget) / w.streakTarget) * 100} tone="amber" />
            <p className="font-body text-body-sm text-on-surface-muted">Duyuruları zamanında onayla — {w.streakTarget} günde +50 XP bonus.</p>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-xl">
          {!isAgent && (
            <Card className="p-card-pad flex flex-col gap-gutter-md">
              <SectionTitle icon="approval" title="Onay Bekleyen Ödül Talepleri" right={<Pill tone="warning">{pending.data?.length ?? 0}</Pill>} />
              {pending.data?.length === 0 && <Empty icon="task_alt" text="Bekleyen talep yok." />}
              {(pending.data ?? []).map((x) => (
                <div key={x.id} className="flex items-center gap-gutter-md p-gutter-md rounded border border-outline-variant">
                  <Avatar name={x.user.name} />
                  <div className="flex-1"><p className="font-label text-label-lg">{x.user.name} • {x.reward.name}</p><p className="font-mono text-mono-sm text-on-surface-muted">{x.user.teamName} • {x.reward.costCoins} coin • {relative(x.createdAtUtc)}</p></div>
                  <Button variant="danger" onClick={() => decide(x, false)}>Reddet</Button>
                  <Button onClick={() => decide(x, true)}>Onayla</Button>
                </div>
              ))}
            </Card>
          )}
          <Card className="p-card-pad flex flex-col gap-gutter-md">
            <SectionTitle icon="redeem" title="Operasyonel Ödül Kataloğu" />
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
              {(rewards.data ?? []).map((r) => {
                const affordable = (w?.coins ?? 0) >= r.costCoins;
                return (
                  <div key={r.id} className="p-gutter-lg rounded-md border border-outline-variant flex flex-col gap-gutter-sm">
                    <div className="w-11 h-11 rounded bg-amber-container text-on-amber-container flex items-center justify-center"><Icon name={r.icon} className="text-[24px]" /></div>
                    <p className="font-label text-label-lg">{r.name}</p>
                    <p className="font-body text-body-sm text-on-surface-muted flex-1">{r.description}</p>
                    <p className="font-mono text-mono-sm text-on-surface-muted">Onay: {roleLabel[r.approverRole]} • Stok {r.stock}</p>
                    <div className="flex items-center justify-between">
                      <span className="font-display text-headline-md tabular-nums">🪙 {r.costCoins}</span>
                      {isAgent && <Button disabled={!affordable || r.stock <= 0} onClick={() => redeem(r)}>{affordable ? "Al" : "Yetersiz"}</Button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          {isAgent && (
            <Card className="p-card-pad flex flex-col gap-gutter-md">
              <SectionTitle icon="receipt_long" title="Puan Hareketleri (Ledger)" />
              <div className="flex flex-col divide-y divide-outline-variant">
                {(w?.ledger ?? []).map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-2">
                    <div><p className="font-body text-body-sm">{l.description ?? SOURCE_LABEL[l.sourceEvent] ?? l.sourceEvent}</p><p className="font-mono text-mono-sm text-text-muted">{SOURCE_LABEL[l.sourceEvent] ?? l.sourceEvent} • {relative(l.createdAtUtc)}</p></div>
                    <span className={cx("font-mono text-mono-sm tabular-nums", l.kind === "Spend" ? "text-error" : "text-success")}>{l.kind === "Spend" ? "−" : "+"}{l.amount} {l.currency === "XP" ? "XP" : "🪙"}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="lg:col-span-4 flex flex-col gap-gutter-xl">
          <Card className="p-card-pad flex flex-col gap-gutter-md">
            <SectionTitle icon="emoji_events" title="Takım Ligi (Haftalık)" />
            <p className="font-body text-body-sm text-on-surface-muted">Bireysel rekabet yerine ortak hedef: kişi başı haftalık XP.</p>
            {(league.data ?? []).map((t) => (
              <div key={t.teamId} className={cx("flex items-center gap-gutter-md p-gutter-sm rounded", t.isMine && "bg-primary-container/60")}>
                <span className="w-6 text-center font-display text-headline-md">{["🥇", "🥈", "🥉"][t.rank - 1] ?? t.rank}</span>
                <div className="flex-1 min-w-0"><p className="font-label text-label-lg truncate">{t.teamName}</p><p className="font-mono text-mono-sm text-on-surface-muted">{t.members} MT • {t.weeklyXp.toLocaleString("tr-TR")} XP</p></div>
                <span className="font-mono text-mono-sm tabular-nums">{t.xpPerMember}</span>
              </div>
            ))}
          </Card>
          <Card className="p-card-pad flex flex-col gap-gutter-md">
            <SectionTitle icon="leaderboard" title="Liderlik Tablosu" right={
              <div className="inline-flex p-0.5 rounded bg-surface-muted">
                {(["team", "org"] as const).map((s) => <button key={s} type="button" onClick={() => setScope(s)} className={`px-2 py-1 rounded-sm font-label text-label-sm ${scope === s ? "bg-surface-card shadow-sm" : "text-on-surface-muted"}`}>{s === "team" ? "Takım" : "Kurum"}</button>)}
              </div>} />
            {(board.data ?? []).map((r) => (
              <div key={r.user.id} className={cx("flex items-center gap-gutter-sm p-gutter-sm rounded", r.isMe && "bg-amber-container/60")}>
                <span className="w-6 text-right font-mono text-mono-sm">{r.rank}</span>
                <Avatar name={r.user.name} size={26} />
                <div className="flex-1 min-w-0"><p className="font-body text-body-sm truncate">{r.user.name}</p>{scope === "org" && <p className="font-mono text-mono-sm text-text-muted truncate">{r.user.teamName}</p>}</div>
                <Pill tone="amber">Lvl {r.level}</Pill>
                <span className="font-mono text-mono-sm tabular-nums w-14 text-right">{r.xp.toLocaleString("tr-TR")}</span>
              </div>
            ))}
          </Card>
          {isAgent && w && (
            <Card className="p-card-pad flex flex-col gap-gutter-md">
              <SectionTitle icon="workspace_premium" title="Rozetlerim" />
              <div className="flex flex-wrap gap-gutter-sm">
                {w.badges.map((b) => <Pill key={b.code} tone="amber"><Icon name="military_tech" filled className="text-[14px]" /> {b.name}</Pill>)}
                {w.badges.length === 0 && <Empty text="Henüz rozet yok." />}
              </div>
              {(mine.data ?? []).length > 0 && <>
                <p className="font-label text-label-sm text-on-surface-muted uppercase mt-2">Ödül taleplerim</p>
                {(mine.data ?? []).map((x) => <div key={x.id} className="flex justify-between font-body text-body-sm"><span>{x.reward.name}</span><Pill tone={x.status === "Approved" ? "success" : x.status === "Rejected" ? "error" : "warning"}>{x.status === "Approved" ? "Onaylandı" : x.status === "Rejected" ? "Reddedildi" : "Bekliyor"}</Pill></div>)}
              </>}
            </Card>
          )}
        </div>
      </div>
    </Shell>
  );
}
