using AgentHub.Application.Common;
using AgentHub.Domain.Entities;

namespace AgentHub.Infrastructure.Persistence;

/// <summary>Seed micro-learning catalogue (2–4 minute interactive cards + 3-question reinforcement quiz).</summary>
internal static class TrainingCatalog
{
    private record Card(string Title, string Body, string Kind = "text");
    private record Q(string Question, string[] Options, int AnswerIndex, string Explanation);

    private static Training T(string title, string desc, string competency, int minutes, int xp, int coins, Card[] cards, Q[] quiz) => new()
    {
        Title = title, Description = desc, Competency = competency, DurationMinutes = minutes, XpReward = xp, CoinReward = coins,
        ContentJson = JsonUtil.Write(cards.Select(c => new { title = c.Title, body = c.Body, kind = c.Kind })),
        QuizJson = JsonUtil.Write(quiz.Select(q => new { question = q.Question, options = q.Options, answerIndex = q.AnswerIndex, explanation = q.Explanation })),
    };

    public static List<Training> Build() => new()
    {
        T("İtiraz Karşılamada LAER Tekniği", "Listen–Acknowledge–Explore–Respond ile itirazı fırsata çevir.", "objection_handling", 3, 50, 10,
            new[]
            {
                new Card("Dinle (Listen)", "Müşterinin itirazını sözünü kesmeden sonuna kadar dinle. Not al, anahtar kelimeyi yakala."),
                new Card("Kabul Et (Acknowledge)", "\"Bu konuda haklı olarak endişelisiniz\" gibi bir cümleyle duyguyu onayla — haklı olduğunu değil, anladığını göster."),
                new Card("Keşfet (Explore)", "Açık uçlu soru sor: \"Sizin için en önemli kriter nedir?\" İtirazın arkasındaki gerçek ihtiyaca ulaş.", "tip"),
                new Card("Yanıtla (Respond)", "İhtiyaca özel tek bir fayda ile yanıt ver. Örnek kesit: \"Yıllık ücret yerine harcamanıza göre iade kazanırsınız.\"", "example"),
            },
            new[]
            {
                new Q("LAER tekniğinde ilk adım nedir?", new[] { "Yanıtla", "Dinle", "Keşfet" }, 1, "Önce dinlemek, itirazın gerçek nedenini yakalamanı sağlar."),
                new Q("\"Kabul et\" adımı ne anlama gelir?", new[] { "Müşterinin haklı olduğunu söylemek", "Duyguyu anladığını göstermek", "Kampanyayı tekrar okumak" }, 1, "Amaç empati kurmak, hak vermek değil."),
                new Q("Keşfet adımında hangi soru tipi tercih edilir?", new[] { "Evet/Hayır soruları", "Açık uçlu sorular", "Yönlendirici sorular" }, 1, "Açık uçlu sorular gerçek ihtiyacı ortaya çıkarır."),
            }),

        T("Kredi Kartı Limit Artışında Çapraz Satış", "Limit artışı talebini doğru ürün önerisiyle değere dönüştür.", "cross_sell", 3, 50, 10,
            new[]
            {
                new Card("Doğru An", "Çapraz satış, müşterinin asıl talebi çözüldükten SONRA yapılır. Önce limit işlemini tamamla."),
                new Card("İhtiyaç Sinyali", "\"Tatil\", \"eğitim\", \"büyük alışveriş\" gibi ifadeler taksit/ek kart önerisi için sinyaldir.", "tip"),
                new Card("Köprü Cümlesi", "\"Limitiniz güncellendi. Bu harcamayı planlıyorsanız 6 taksit seçeneği de işinize yarayabilir.\"", "example"),
            },
            new[]
            {
                new Q("Çapraz satış teklifi ne zaman yapılmalı?", new[] { "Çağrının başında", "Asıl talep çözüldükten sonra", "Müşteri itiraz ettiğinde" }, 1, "Önce talebi çöz, sonra değer kat."),
                new Q("Hangisi bir ihtiyaç sinyalidir?", new[] { "\"Tatile çıkacağım\"", "\"Adresim değişti\"", "\"Şifremi unuttum\"" }, 0, "Planlanan harcama, taksit/ek limit ihtiyacını gösterir."),
                new Q("İyi bir köprü cümlesi neyi içerir?", new[] { "Ürünün tüm özelliklerini", "Müşterinin ihtiyacına bağlı tek bir faydayı", "Kampanya kodunu" }, 1, "Tek ve kişisel fayda en ikna edicidir."),
            }),

        T("Zor Müşteride Empati Cümleleri", "Gerilen bir görüşmeyi 3 cümleyle yumuşat.", "empathy", 2, 40, 8,
            new[]
            {
                new Card("Duyguyu Adlandır", "\"Yaşadığınız durumun can sıkıcı olduğunu anlıyorum.\" — duygu adlandırıldığında yoğunluğu düşer."),
                new Card("Sahiplen", "\"Bu konuyu birlikte çözeceğiz\" — 'biz' dili müşteriyi yalnız hissettirmez.", "tip"),
                new Card("Yol Haritası Ver", "\"Önce işleminizi kontrol edeceğim, ardından size iki seçenek sunacağım.\" Belirsizlik gerginliği artırır.", "example"),
            },
            new[]
            {
                new Q("Empati cümlesinin ilk amacı nedir?", new[] { "Süreyi kısaltmak", "Duyguyu tanımak ve adlandırmak", "Kural hatırlatmak" }, 1, "Duygu tanındığında müşteri dinlemeye hazır olur."),
                new Q("Hangisi sahiplenme dilidir?", new[] { "\"Bu bizim departman değil\"", "\"Birlikte çözeceğiz\"", "\"Sistem öyle diyor\"" }, 1, "'Biz' dili güven verir."),
                new Q("Yol haritası vermek neden önemlidir?", new[] { "Belirsizliği azaltır", "AHT'yi artırır", "Zorunlu bir metindir" }, 0, "Ne olacağını bilen müşteri sakinleşir."),
            }),

        T("Kimlik Doğrulama & Adres Teyidi", "Güvenli ve hızlı doğrulama akışı.", "greeting_verification", 3, 50, 10,
            new[]
            {
                new Card("Sıra Önemli", "Önce müşteri numarası/TCKN, ardından güvenlik sorusu, en son OTP. Sırayı atlamak denetim bulgusudur."),
                new Card("Adres Teyidi", "Adresi müşteriye OKUMA; müşteriden SÖYLEMESİNİ iste. Okumak bilgi sızıntısıdır.", "tip"),
                new Card("Şüpheli Durum", "Bilgiler tutmuyorsa işlemi durdur, Dolandırıcılık ekibine yönlendir.", "example"),
            },
            new[]
            {
                new Q("Adres teyidinde doğru yöntem hangisi?", new[] { "Adresi müşteriye okumak", "Müşteriden adresini söylemesini istemek", "Sadece il sormak" }, 1, "Bilgiyi temsilci değil müşteri vermelidir."),
                new Q("Doğrulama bilgileri tutmazsa?", new[] { "İşleme devam et", "Dolandırıcılık ekibine yönlendir", "Tekrar dene" }, 1, "Şüpheli durumda işlem durdurulur."),
                new Q("OTP hangi aşamada istenir?", new[] { "İlk adımda", "Güvenlik sorusundan sonra", "Hiç istenmez" }, 1, "Akış: kimlik → güvenlik sorusu → OTP."),
            }),

        T("Bekletme Yönetimi: Sessizliği Yönet", "Bekletmeleri kısalt, müşteriyi bilgilendir.", "hold_management", 2, 40, 8,
            new[]
            {
                new Card("İzin Al, Süre Ver", "\"Kontrol etmem için sizi 1 dakika bekletebilir miyim?\" — izin ve süre birlikte verilir."),
                new Card("45 Saniye Kuralı", "45 saniyeyi aşan bekletmede hatta dön ve durum bilgisi ver.", "tip"),
                new Card("Teşekkürle Dön", "\"Beklediğiniz için teşekkürler, işleminizi tamamladım.\"", "example"),
            },
            new[]
            {
                new Q("Bekletme öncesi ne yapılmalı?", new[] { "Doğrudan bekletmek", "İzin almak ve süre belirtmek", "Müzik açmak" }, 1, "İzin + süre, algılanan bekleme süresini düşürür."),
                new Q("Kaç saniyede hatta dönülmeli?", new[] { "45", "120", "300" }, 0, "45 saniye kuralı."),
                new Q("Hatta dönünce ilk cümle?", new[] { "\"Neydi talebiniz?\"", "Bekleme için teşekkür", "\"Sistem yavaş\"" }, 1, "Teşekkür, olumlu devam sağlar."),
            }),

        T("KVKK ve Müşteri Verisi Paylaşımı", "Müşteri verisini korumanın altın kuralları.", "compliance", 4, 60, 12,
            new[]
            {
                new Card("Asgari Veri", "Sadece işlem için gereken veriyi iste ve paylaş."),
                new Card("Üçüncü Kişi", "Hesap sahibi dışındaki kişiye (eş, çocuk dahil) bilgi verilmez — vekâletname yoksa.", "tip"),
                new Card("İç Kanallar", "Kart no, TCKN veya IBAN asla sosyal alana, e-postaya veya not alanına açık yazılmaz.", "example"),
            },
            new[]
            {
                new Q("Müşterinin eşi bakiye soruyor, vekâlet yok. Ne yaparsın?", new[] { "Bilgi veririm", "Bilgi vermem, hesap sahibini yönlendiririm", "Sadece son 4 haneyi söylerim" }, 1, "Üçüncü kişiye bilgi verilmez."),
                new Q("Kart numarası nereye yazılabilir?", new[] { "Agent Lounge paylaşımına", "Sadece yetkili çekirdek sisteme", "Takım sohbetine" }, 1, "PII yalnızca yetkili sistemde tutulur."),
                new Q("Asgari veri ilkesi neyi ifade eder?", new[] { "Mümkün olan tüm veriyi toplamak", "Yalnızca gerekeni işlemek", "Veriyi hiç kullanmamak" }, 1, "Veri minimizasyonu KVKK'nın temelidir."),
            }),

        T("Tek Çağrıda Çözüm: FCR Kontrol Listesi", "Tekrar aramayı önleyen 4 adım.", "resolution", 3, 50, 10,
            new[]
            {
                new Card("Kök Nedeni Bul", "Sadece semptomu değil, tekrar arama yaratacak nedeni çöz."),
                new Card("Bir Sonraki Soruyu Öngör", "\"Kartınız 3 gün içinde ulaşacak; aktivasyonu mobilden yapabilirsiniz.\"", "tip"),
                new Card("Özetle ve Teyit Al", "Çağrı sonunda yapılanları özetle: \"Başka yardımcı olabileceğim bir konu var mı?\"", "example"),
            },
            new[]
            {
                new Q("FCR'ı en çok ne artırır?", new[] { "Kısa görüşme", "Kök nedeni çözmek", "Transfer etmek" }, 1, "Kök neden çözülmezse müşteri tekrar arar."),
                new Q("Öngörü cümlesi neden önemli?", new[] { "Sonraki soruyu önceden yanıtlar", "AHT'yi uzatır", "Zorunlu metindir" }, 0, "Gelecek soruyu yanıtlamak tekrar aramayı önler."),
                new Q("Çağrı kapanışında ne yapılır?", new[] { "Hemen kapatılır", "Özet + teyit", "Anket linki okunur" }, 1, "Özet ve teyit eksik kalan konuyu yakalar."),
            }),

        T("Ücret İadesi Taleplerinde Gerilim Düşürme", "Kart aidatı ve ücret iadesi itirazlarında de-eskalasyon.", "empathy", 4, 60, 12,
            new[]
            {
                new Card("Sakin Ton", "Ses tonunu ve hızını düşür; müşteri farkında olmadan senin temponu takip eder."),
                new Card("Seçenek Sun", "\"Size iki seçenek sunabilirim\" — kontrol hissi gerilimi azaltır.", "tip"),
                new Card("Yetki Sınırını Açıkla", "İade yetkin yoksa nedenini ve süreci açıkla, boş söz verme.", "example"),
            },
            new[]
            {
                new Q("Gerilimi düşürmenin en hızlı yolu?", new[] { "Sesi yükseltmek", "Tonu ve hızı düşürmek", "Kuralları okumak" }, 1, "Ayna etkisi: müşteri tempoyu takip eder."),
                new Q("Seçenek sunmak neyi sağlar?", new[] { "Kontrol hissi", "Daha uzun çağrı", "Daha fazla şikâyet" }, 0, "Kontrol hissi gerginliği azaltır."),
                new Q("Yetkin yoksa ne yaparsın?", new[] { "Söz veririm", "Süreci açıklarım", "Çağrıyı aktarırım" }, 1, "Şeffaflık güveni korur."),
            }),
    };
}
