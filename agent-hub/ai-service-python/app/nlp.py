"""Turkish-aware moderation, sentiment and extractive summarisation for the closed-circuit social area.

Banking constraint: customer PII (card numbers, TCKN, IBAN) must never be posted to the social feed,
so those are *blocked*; toxic or strongly negative content is *flagged* for Team Leader review.
"""

import re

from .schemas import ModerationResult

CARD_RE = re.compile(r"(?<!\d)(?:\d[ -]?){15,18}\d(?!\d)")
TCKN_RE = re.compile(r"(?<!\d)[1-9]\d{10}(?!\d)")
IBAN_RE = re.compile(r"\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b", re.IGNORECASE)

TOXIC = ("aptal", "salak", "gerizekalı", "saçmalık", "rezalet", "nefret", "lanet", "beyinsiz", "ahmak")
POSITIVE = ("teşekkür", "tesekkur", "harika", "süper", "mükemmel", "tebrik", "başarı", "bravo", "sevindim",
            "güzel", "kahraman", "yardım", "destek", "👏", "🎉", "🎯", "❤", "💪")
NEGATIVE = ("saçma", "berbat", "kötü", "rezalet", "yoruldum", "bıktım", "stres", "sinir", "adaletsiz",
            "dinlemiyor", "nefret", "tükendim", "şikayet")


def normalize(text: str) -> str:
    """Turkish-correct lower-casing (I→ı, İ→i)."""
    return text.replace("I", "ı").replace("İ", "i").lower()


def luhn_ok(digits: str) -> bool:
    total, parity = 0, len(digits) % 2
    for i, ch in enumerate(digits):
        d = int(ch)
        if i % 2 == parity:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def tckn_ok(n: str) -> bool:
    d = [int(c) for c in n]
    if d[0] == 0:
        return False
    d10 = ((sum(d[0:9:2]) * 7) - sum(d[1:8:2])) % 10
    return d10 == d[9] and sum(d[:10]) % 10 == d[10]


def detect_pii(text: str) -> str | None:
    for m in CARD_RE.finditer(text):
        digits = re.sub(r"\D", "", m.group())
        if 15 <= len(digits) <= 19 and luhn_ok(digits):
            return "Kart numarası tespit edildi"
    for m in TCKN_RE.finditer(text):
        if tckn_ok(m.group()):
            return "T.C. kimlik numarası tespit edildi"
    if IBAN_RE.search(text):
        return "IBAN tespit edildi"
    return None


def sentiment(text: str) -> float:
    t = normalize(text)
    pos = sum(t.count(w) for w in POSITIVE)
    neg = sum(t.count(w) for w in NEGATIVE)
    if pos == neg == 0:
        return 0.0
    return round((pos - neg) / (pos + neg), 2)


def moderate(text: str) -> ModerationResult:
    score = sentiment(text)
    pii = detect_pii(text)
    if pii:
        return ModerationResult(decision="block", reason=f"{pii}. Müşteri verisi sosyal alanda paylaşılamaz (KVKK).", sentiment=score)
    t = normalize(text)
    toxic = [w for w in TOXIC if w in t]
    if toxic:
        return ModerationResult(decision="flag", reason="Olumsuz/agresif dil — TL incelemesi bekliyor", sentiment=score)
    if score <= -0.6:
        return ModerationResult(decision="flag", reason="Yoğun olumsuz duygu — destek gerekebilir", sentiment=score)
    return ModerationResult(decision="allow", reason=None, sentiment=score)


SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


def summarize(text: str, max_sentences: int = 2) -> str:
    """Extractive summary: keeps the sentences with the highest keyword density, in original order."""
    sentences = [s.strip() for s in SENTENCE_RE.split(text.strip()) if s.strip()]
    if len(sentences) <= max_sentences:
        return " ".join(sentences)
    words = re.findall(r"\w{4,}", normalize(text))
    freq: dict[str, int] = {}
    for w in words:
        freq[w] = freq.get(w, 0) + 1
    scored = []
    for i, s in enumerate(sentences):
        tokens = re.findall(r"\w{4,}", normalize(s))
        scored.append((sum(freq.get(w, 0) for w in tokens) / (len(tokens) or 1), i))
    keep = sorted(i for _, i in sorted(scored, reverse=True)[:max_sentences])
    return " ".join(sentences[i] for i in keep)
