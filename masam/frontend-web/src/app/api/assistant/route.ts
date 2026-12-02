/**
 * "Masam'a sor" sunucu köprüsü: tarayıcıdan gelen isteği yapay zekâ servisine
 * (ai-service-python) iletir. Azure anahtarı yalnızca o serviste durur.
 */
import { NextResponse } from "next/server";

const AI_URL = process.env.AI_SERVICE_URL ?? "http://localhost:8000";

export async function POST(req: Request) {
  try {
    const body = await req.text();
    const r = await fetch(`${AI_URL}/v1/assistant/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body, cache: "no-store" });
    const text = await r.text();
    return new NextResponse(text, { status: r.status, headers: { "Content-Type": "application/json" } });
  } catch {
    return NextResponse.json({ detail: "Yapay zekâ servisine ulaşılamıyor." }, { status: 503 });
  }
}
