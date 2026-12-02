<p align="center">
  <img src="masam/frontend-web/src/app/icon.svg" width="88" alt="Masam logosu" />
</p>

<h1 align="center">Masam</h1>

<p align="center">
  Çağrı merkezinde çalışan tüm rolleri tek platformda buluşturan operasyon, gelişim ve kalite platformu
</p>

---

## Masam nedir?

Masam, çağrı merkezinde çalışan tüm rolleri tek bir platformda buluşturmak için tasarlandı. Vardiya, eğitim, çağrı kalitesi, performans ve koçluk aynı yerde yönetilir; her rol kendi işine uygun bir ekran görür. Böylece ekipler farklı sistemler arasında kaybolmadan birlikte çalışır.

Masam'ın hedefleri şunlar:
- Performansı ve kaliteyi herkes için şeffaf ve anlaşılır hale getirmek
- Temsilcilerin gelişimini kişiye özel olarak planlamak ve takip etmek
- Yöneticilerin veriye dayanarak daha hızlı karar almasını sağlamak

Bunların hepsinde her kullanıcı yalnızca kendi yetkisindeki veriyi görür.

## Kimler için?

Masam, bankacılık ve finans sektöründeki büyük çağrı merkezleri için geliştirildi ve beş rol düşünülerek tasarlandı:

| Rol | Masam'da ne yapar |
|---|---|
| **Müşteri Temsilcisi (MT)** | Vardiyasını, eğitimlerini, çağrı puanlarını, karnesini ve koçluk notlarını tek ekranda takip eder |
| **Takım Lideri** | Ekibini izler, itirazları cevaplar, geri bildirim ve koçluk verir |
| **Kalite & Eğitim** | Eğitim oluşturup atar; değerlendirme kriterlerini ve yetkinlik seviyelerini yönetir |
| **Planlama** | Eğitim takvimini ve temsilcilerin yetkinliklerini görerek vardiya planlar |
| **Yönetici** | Organizasyonun genel kalite ve gelişim durumunu tek bakışta izler |

## Modüller

**🏠 Kokpitim:** Günün özeti tek ekranda: vardiya, molalar, bekleyen işler, duyurular ve yapay zekâ önerileri. MT'ler için altta **Karnem** yer alır: NPS, sayısal veriler ve hizmet kalitesinden oluşan, şikâyet cezası düşülmüş net performans puanı.

**📚 Eğitim:** Online eğitimler (bölümler ve sınav), sınıf içi eğitimler (takvim, doküman, ödev, soru-cevap, açık veya anonim değerlendirme) ve belirli bir hataya ya da şikâyete yönelik kısa **mikro öğrenmeler**. Tamamlanan eğitimler yetkinlik ve puan kazandırır.

**🎧 Çağrı Değerlendirme:** Otomatik ve takım lideri değerlendirmelerinden oluşan konuşma analizi skoru, kriter bazında 5'li barem dağılımı, trendler ve çağrı detayları. MT itiraz edebilir, takım lideri cevaplar. Kalite kriterleri ve ağırlıkları yönetir, Yönetici lokasyon ve ekip bazında özet görür. Veriler ileride Sestek'ten gelecek şekilde tasarlandı.

**🌱 Koçluk:** M1–M4 yetkinlik seviyeleri. Yapay zekâ bir seviye önerir, son kararı Kalite verir; öneri ve karar birlikte kayda geçer. Güçlü yönler, gelişim alanları, aylık koçluk notları ve düşük kriterler için mikro öğrenme bağlantıları da bu modülde.

**✨ Masam'a sor:** Her ekranda açılabilen yapay zekâ asistanı. Her rol kendi verisine doğal dille soru sorar; örneğin "Bu ay neden puanım düştü?", "Ekibimde empati kriteri en düşük kim?", "Ankara outsource son çeyrekte nasıl gitti?". Asistan yalnızca kullanıcının yetkisi dahilindeki veriyle cevap verir.

## Güvenlik ve yetki

- **Rol bazlı yetki:** Rol–yetki eşleştirmesi tek bir yapılandırma dosyasında tutulur. MT yalnızca kendi verisini, Takım Lideri yalnızca ekibini görür. Yönetici her şeyi görür ama hiçbir şeyi değiştiremez.
- **Asistanın yetki sınırını kod korur, yapay zekâ değil:** Model yalnızca rolünün yetkili araçlarını görür ve araçlar veriyi rol kapsamına göre süzer. Kapsam dışı bir isim içeren cevap gösterilmez.
- **Kişisel veri:** T.C. kimlik, kart ve telefon numaraları yapay zekâya gönderilmeden maskelenir. Anonim geri bildirimlerde gönderenin kimliği hiç saklanmaz. API anahtarları yalnızca sunucuda tutulur.

## Hemen deneyin

| Yöntem | Nasıl |
|---|---|
| **Kurulumsuz demo** | [`Masam.html`](Masam.html) dosyasını indirip çift tıklayın. Sunucu gerekmez, internetsiz de çalışır. Giriş ekranından beş demo kullanıcıdan birini seçin. |
| **Tam uygulama (Mac)** | [`Masam-Baslat.command`](Masam-Baslat.command) dosyasına çift tıklayın; API, yapay zekâ servisi ve web arayüzü birlikte açılır → http://localhost:3000 |
| **Geliştirici kurulumu** | Ayrıntılar için [teknik dokümana](masam/README.md) bakın. |

Demo kullanıcıları:

| Sicil | Kişi | Rol |
|---|---|---|
| A1001 | Elif Yılmaz | Müşteri Temsilcisi |
| TL100 | Burak Demir | Takım Lideri |
| P001 | Selin Kaya | Planlama |
| Q001 | Mert Aydın | Kalite & Eğitim |
| HQ001 | Zeynep Arslan | Yönetici |

## Teknoloji

| Katman | Kullanılan |
|---|---|
| Web arayüzü | Next.js 15, React 19, Tailwind CSS |
| Backend | .NET 8 (Clean Architecture, CQRS), PostgreSQL / SQLite, SignalR |
| Yapay zekâ servisi | Python, FastAPI; Azure OpenAI (GPT-5.1) |
| Altyapı | Docker Compose, Redis, RabbitMQ |

## Proje yapısı

```
masam-orj/
├── Masam.html                 Kurulumsuz, tek dosyalık demo
├── Masam-Baslat.command       Tam uygulamayı tek tıkla başlatır (macOS)
├── Masam-Sunum.html           Tanıtım sunumu
└── masam/
    ├── frontend-web/          Web arayüzü
    ├── backend-dotnet/        Backend API
    ├── ai-service-python/     Yapay zekâ servisi
    └── README.md              Teknik doküman
```

## Yol haritası

- Sestek, CRM, vardiya ve İK sistemleriyle gerçek veri entegrasyonu
- Kurum hesaplarıyla tek oturum açma (SSO / Active Directory)
- Asistan araçlarının ve yetki kontrolünün sunucu tarafına taşınması
- Çağrı ses kaydı dinleme ve çağrı arama
- M1–M4 seviyelerinin vardiya planlamasıyla eşleştirilmesi
