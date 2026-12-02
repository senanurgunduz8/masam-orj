/**
 * "Masam'a sor" çevrimdışı modu (tek dosyalık sürüm). Dosyada API anahtarı
 * bulunmadığından dil modeli yerine anahtar kelimeyle niyet tespit edilir ve
 * AYNI yetki kontrollü araçlar çalıştırılır; cevap hazır kalıplarla yazılır.
 */
import { DEFAULT_CRITERIA } from "@/config/quality.config";
import { LOCATIONS, PEOPLE } from "@/lib/mock/org";

type Data = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const low = (s: string) => s.toLocaleLowerCase("tr-TR");
const n = (v: unknown) => (typeof v === "number" ? v.toLocaleString("tr-TR") : String(v ?? "—"));

/** Sorudan çağrılacak aracı ve argümanları çıkarır. */
export function planTool(question: string): { name: string; args: Record<string, string> } | null {
  const q = low(question);
  const person = PEOPLE.filter((p) => p.role === "Agent").find((p) => q.includes(low(p.name)) || q.includes(low(p.name.split(" ")[0]) + "'") || q.includes(low(p.name.split(" ")[0]) + "’"));
  const kisi = person?.name;
  const donem = /geçen ay/.test(q) ? "gecen_ay" : /(son|geçen|önceki) çeyrek/.test(q) ? "gecen_ceyrek" : /çeyrek/.test(q) ? "bu_ceyrek" : /bu yıl|yıllık/.test(q) ? "bu_yil" : "bu_ay";
  const criterion = DEFAULT_CRITERIA.find((c) => q.includes(low(c.name)) || q.includes(low(c.name.split(" ")[0])));
  const lok = LOCATIONS.find((l) => q.includes(low(l.name)));
  const tip = /outsource/.test(q) ? "outsource" : /in-?house/.test(q) ? "inhouse" : undefined;
  const a = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Record<string, string>;

  if (lok || tip || /organizasyon|lokasyon/.test(q)) return { name: "organizasyon_ozeti", args: a({ lokasyon: lok?.name, tip, donem }) };
  if (criterion && /en düşük|en yüksek|en iyi|kim|sırala/.test(q)) return { name: "kriter_siralamasi", args: a({ kriter: criterion.name, sira: /yüksek|en iyi/.test(q) ? "en_yuksek" : "en_dusuk", donem }) };
  if (/dağılım|kaç kişi|kaç mt|m[1-4] (ve üstü|seviyesinde)/.test(q)) return { name: "seviye_dagilimi", args: a({ seviye: q.match(/m([1-4])/)?.[0].toUpperCase() }) };
  if (/koçluk|güçlü|gelişim alan/.test(q)) return { name: "kocluk_ozeti", args: a({ kisi }) };
  if (/seviye/.test(q)) return { name: "seviye", args: a({ kisi }) };
  if (/vardiya|mola/.test(q)) return { name: "vardiya", args: a({ kisi, tarih: /yarın/.test(q) ? "yarin" : "bugun" }) };
  if (/mikro|görev/.test(q)) return { name: "mikro_gorevler", args: a({ durum: /kapatılmayı|tamamlan/.test(q) ? "tamamlanan" : /kapatılan/.test(q) ? "kapatilan" : /bekleyen/.test(q) ? "bekleyen" : "tumu" }) };
  if (/itiraz|geri bildirim/.test(q)) return { name: "itirazlar", args: a({ durum: /bekleyen|açık/.test(q) ? "acik" : "tumu" }) };
  if (/eğitim/.test(q)) return { name: "egitim_durumu", args: a({ kisi }) };
  if (/karne/.test(q)) return { name: "karne", args: a({ kisi }) };
  if (/ekib|ekip/.test(q) && /puan|skor|nasıl/.test(q)) return { name: "ekip_puanlari", args: a({ donem }) };
  if (/puan|skor|düş|yüksel/.test(q)) return { name: "puan_ozeti", args: a({ kisi, donem }) };
  return null;
}

/** Araç sonucundan kısa Türkçe cevap üretir. */
export function compose(tool: string, d: Data): string {
  if (d.durum === "kapsam_disi" || d.durum === "yetkisiz") return "Bu bilgiyi görme yetkin yok; yalnızca rolünün kapsamındaki verilerle cevap verebiliyorum.";
  if (d.durum === "kisi_gerekli") return "Hangi müşteri temsilcisini sorduğunu adıyla belirtir misin?";
  if (d.durum === "bulunamadi") return "Bu isimde bir müşteri temsilcisi bulamadım.";
  if (d.durum === "birden_fazla_eslesme") return `Birden fazla kişi eşleşti: ${d.secenekler.join(", ")}. Hangisini kastettin?`;
  if (d.durum === "kriter_bulunamadi") return `Kriteri tanıyamadım. Kriterler: ${d.kriterler.join(", ")}.`;
  switch (tool) {
    case "puan_ozeti": {
      if (d.skor == null) return `${d.kisi} için ${d.donem} döneminde değerlendirme yok.`;
      const ch = d.degisim == null ? "" : d.degisim < 0 ? `, önceki döneme göre **${n(Math.abs(d.degisim))} puan düşüş** (${d.onceki_donem}: ${n(d.onceki_skor)})` : d.degisim > 0 ? `, önceki döneme göre **${n(d.degisim)} puan artış**` : ", önceki dönemle aynı";
      const drops = (d.en_cok_dusen_kriterler as Data[]).filter((x) => x.fark < 0).map((x) => `- ${x.kriter}: ${n(x.once)} → ${n(x.simdi)}`);
      return `${d.kisi} • ${d.donem}: konuşma analizi skoru **${n(d.skor)}**${ch}.${drops.length ? `\nEn çok düşen kriterler:\n${drops.join("\n")}` : "\nBelirgin bir kriter düşüşü yok."}`;
    }
    case "kriter_siralamasi":
      return `**${d.kriter}** kriterinde ${d.sira === "en_yuksek" ? "en yüksek" : "en düşük"} sonuçlar (${d.donem}, ${d.kapsam}):\n${(d.liste as Data[]).map((x, i) => `- ${i + 1}. ${x.kisi}: ${n(x.ortalama)}`).join("\n")}`;
    case "ekip_puanlari": {
      const l = d.liste as Data[];
      return l.length ? `${d.donem} grup skoru **${n(d.grup_skoru)}**. En yüksek: ${l[0].kisi} (${n(l[0].skor)}), en düşük: ${l[l.length - 1].kisi} (${n(l[l.length - 1].skor)}).` : "Bu dönem için değerlendirme yok.";
    }
    case "vardiya": {
      const t = (d.egitimler as Data[]).map((e) => `\n- 🎓 ${e.saat} ${e.egitim} (${e.yer})`).join("");
      return `${d.kisi}, ${d.gun}: vardiya **${d.vardiya}**.${(d.molalar as Data[]).length ? ` Molalar: ${(d.molalar as Data[]).map((m) => `${m.start}–${m.end}`).join(", ")}.` : ""}${t ? `\nO gün eğitim var:${t}` : ""}`;
    }
    case "seviye": return `${d.kisi}: **${d.seviye}**${d.seviye_adi ? ` (${d.seviye_adi})` : ""}.${d.tanim ? `\n${d.tanim}` : ""}`;
    case "seviye_dagilimi":
      return `${d.grup} seviye dağılımı: ${(d.dagilim as Data[]).map((x) => `${x.adet}×${x.seviye}`).join(", ")}.${d.kisiler ? `\n${(d.kisiler as Data[]).map((k) => `- ${k.kisi} (${k.ekip})`).join("\n")}` : ""}`;
    case "kocluk_ozeti":
      return `${d.kisi} (${d.seviye})\n- Güçlü yönler: ${d.guclu_kriterler.join(", ")}\n- Gelişim alanları: ${d.gelisim_kriterleri.join(", ")}${d.aylik_notlar?.[0] ? `\n- Son koçluk notu: ${d.aylik_notlar[0].not}` : ""}${d.yz_onerisi ? `\n- YZ önerisi: ${d.yz_onerisi}` : ""}`;
    case "egitim_durumu":
      return `${d.kisi}: ${d.bekleyen_online.length} bekleyen online eğitim, ${d.yaklasan_sinif_ici.length} yaklaşan sınıf içi eğitim, ${d.acik_mikro_ogrenme.length} açık mikro öğrenme; ${d.tamamlanan_online} online eğitim tamamlandı.`;
    case "karne": return `${d.kisi} • Karnem net puanı **${n(d.karne_net_puan)}**; son 3 ayda ${d.sikayet_son_3_ay} şikâyet.`;
    case "itirazlar":
      return d.adet ? `${d.adet} kayıt var:\n${(d.liste as Data[]).slice(0, 5).map((x) => `- ${x.kisi} • ${x.tur} • ${x.durum}`).join("\n")}` : "Kayıt yok.";
    case "mikro_gorevler":
      return d.adet ? `${d.adet} görev:\n${(d.liste as Data[]).map((x) => `- ${x.kisi} • ${x.konu} • ${x.durum}${typeof x.skor === "number" ? ` • %${x.skor}` : ""}`).join("\n")}` : "Bu durumda görev yok.";
    case "organizasyon_ozeti": {
      const w = (d.en_cok_dusen_kriterler as Data[]).filter((x) => x.fark < 0).map((x) => `- ${x.kriter}: ${n(x.once)} → ${n(x.simdi)}`);
      return `${d.grup} • ${d.donem}: çağrı kalitesi **${n(d.skor)}**${d.degisim != null ? ` (${d.onceki_donem}: ${n(d.onceki_skor)}, ${d.degisim >= 0 ? "+" : ""}${n(d.degisim)})` : ""}.${w.length ? `\nEn çok düşen kriterler:\n${w.join("\n")}` : ""}`;
    }
  }
  return "Sonuçlar aşağıda.";
}

export const OFFLINE_HELP = "Çevrimdışı modda soruyu anahtar kelimelerle anlıyorum. Örneğin: puanım, vardiyam, seviyem, koçluk özeti, eğitimlerim, karnem, itirazlar, mikro görevler, bir kriterde en düşük kim, seviye dağılımı ya da Ankara/İstanbul özeti.";
