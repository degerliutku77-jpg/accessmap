# Atlântia SW01 – ACCESSMAP Hazırlık ve Kontrol Listesi

Kaynak: *Atlântia SW01 Software Projects Rules EN V3.0* (Ekim 2026). Bağlayıcı metin İngilizcedir (Book I). Madde kodları kural kitabındaki gibidir.
Durum işaretleri: ✅ hazır · 🟡 taslak var, takım tamamlamalı · ❌ henüz yok

---

## 0. Önce bunu okuyun: yapay zekâ ve "kendi emeği" kuralı ⚠️

Bu projenin kodunun büyük kısmı bir yapay zekâ asistanıyla (Claude) üretildi. Kurallar şunu söylüyor:

- **O4.5 / SW01.7.4:** Yapay zekâ kullanılabilir ama **beyan edilmelidir**. Hangi araç, nasıl ve hangi bölümlerde kullanıldığı yazılır. "Bunu yapay zekâ üretti" bir açıklama sayılmaz. Öğrenciler kodun tamamını anlamak, test etmek ve savunmak zorundadır.
- **O4.5:** "Büyük ölçüde üçüncü tarafça üretilmiş iş, öğrencilerin kendi işi gibi sunulamaz."
- **SW01.5.7:** Jüri kodun herhangi bir bölümünü seçip ne yaptığını, neden var olduğunu, girdisini ve çıktısını sorabilir.
- **SW01.7.5:** Yanlış yazarlık beyanı diskalifiye sebebidir.

**Bunun anlamı:**
1. D6 beyanında yapay zekâ kullanımını **olduğu gibi** yazın (taslakta dürüstçe yazıldı; küçültmeyin).
2. Bu kapsamdaki yapay zekâ kullanımının yarışmada kabul edilebilir olup olmadığını **danışman öğretmeninizle konuşun**. Emin değilseniz organizasyona sorun.
3. Her öğrenci en az bir modülü **sahiplenmeli**: okumalı, anlamalı, küçük değişiklikler yapıp test etmeli ve anlatabilmeli. (Önerilen dağılım `JURI-SAVUNMA-REHBERI.md` içinde.)
4. Mümkünse birkaç parçayı **kendiniz yeniden yazın veya geliştirin** (ör. yeni bir test, bir eşik değerinin gerekçesi, kendi saha ölçümünüz) ve bunu beyanda "öğrencinin kendi işi" olarak gösterin.

---

## 1. Zorunlu teslimler (Tablo SW01.3)

| Kod | Teslim | Kural | Durum | Yapılacak |
|---|---|---|---|---|
| D1 | Teknik rapor, **en fazla 10 sayfa**. Kapak, kaynakça ve resmî formlar sayılmaz (SW01.5.3) | Problem, hedef kullanıcı, çözüm, yöntem, teknolojiler, mimari, önemli algoritmalar, geliştirme süreci, test ve sonuçlar | ❌ | Rapor yazılacak. İçerik kaynakları: `D5-ARCHITECTURE.md`, `docs/ALGORITMA.md`, benchmark sonuçları |
| D2 | Kaynak kod deposu | Jürinin erişebildiği tam kaynak kod. Teslim anındaki commit **resmî sürümdür** (SW01.5.2) | ❌ **Proje henüz git deposu değil** | GitHub'da depo açın (özel de olabilir; jüriye erişim verin), commit atın, son commit hash'ini D5 ve D6'ya yazın |
| D3 | README ve çalıştırma talimatı | Kurulum, bağımlılıklar, yapılandırma, çalıştırma, dış servisler, test/demo talimatı (SW01.5.4) | 🟡 | README var ve çalışıyor. Türkiye modu bölümü eklendi ama bazı bölümler hâlâ yalnız Yalova sürümünü anlatıyor. Güncellenmeli; uluslararası aşamalar için **İngilizce** sürüm gerekli |
| D4 | Tanıtım videosu, **en fazla 3 dakika** | Slayt değil, **gerçek çalışan yazılım** gösterilmeli (SW01.5.5) | ❌ | Senaryo `JURI-SAVUNMA-REHBERI.md` içinde |
| D5 | Yazılım mimari kaydı | Diyagram veya eşdeğer açıklama | 🟡 | `D5-ARCHITECTURE.md` hazır. Takım adı, seviye ve commit hash doldurulacak |
| D6 | Beyan (Ek 4.5) | Üçüncü taraf bileşenler ve yapay zekâ kullanımı | 🟡 | `D6-DECLARATION-DRAFT.md` hazır. Öğrenci katkıları ve imzalar doldurulacak |

**Teslim yeri:** resmî Atlântia portalı, ilan edilen son tarihe kadar (SW01.5.1). Son tarihten sonra jüri onayı olmadan önemli değişiklik yapılamaz (SW01.5.2).

---

## 2. Ek 4.1 – Yarışma öncesi kontrol listesi

### Bölüm A – Genel hazırlık (takım ve danışman)

| No | Madde | Durum / not |
|---|---|---|
| A1 | Kurum ve takım kaydı tamam; Takım ID alındı; ücret ödendi (O5.2, O5.4) | ☐ Takım. **Takım adı henüz belirlenmedi** |
| A2 | Üye ad, okul, sınıf, doğum tarihleri doğru; seviye en yüksek sınıftaki üyeye göre (O2.3) | ☐ Takım. Lise 9–10 → Level 06, 11–12 → Level 07 |
| A3 | Danışman 18 yaş üstü; her öğrenci tek takımda; proje tek kategoride (O3.4, O3.5) | ☐ Takım |
| A4 | 18 yaş altı her üye için veli ve görüntü kullanım izni (C4.1) | ☐ Takım |
| A5 | Öğrenci belgesi veya kimlik; uluslararası aşama için davet mektubu ve resmî otel (O7.7) | ☐ Takım |
| A6 | Book I ve Book II okundu; itiraz prosedürü (E6) ve davranış kuralları (C2) biliniyor | ☐ Takım |
| A7 | Tüm teslimler süresinde yüklendi; resmî sürüm belirtildi | ❌ D1, D2, D4 eksik |
| A8 | Dizüstü bilgisayar, şarj aletleri, adaptörler, kablolar, en az 3 topraklı prizli uzatma (E1.3) | ☐ Takım |
| A9 | İnternet veya dış servis çökerse **çevrimdışı ya da yedek demo** hazır | 🟡 Aşağıya bakın |
| A10 | Sunum süre içinde prova edildi; **her öğrenci** projeyi anlatıp soruları yanıtlayabiliyor | ❌ `JURI-SAVUNMA-REHBERI.md` ile çalışın |

**A9 yedek demo planı (SW01.5.9):**
- **Demo (Yalova) modu** OpenStreetMap/Overpass indirmesi gerektirmez. Yol ağı, renkler, rota, puan ve bildirim tamamen yerel sunucu ve SQLite ile çalışır.
- **Dikkat:** Harita altlığı (sokak görüntüsü) `tile.openstreetmap.org`'dan gelir ve **internet ister**. İnternet yoksa renkli yol ağı ve rota yine çizilir, ancak arka plan boş görünür. Yer arama da internet ister.
- **Sunumdan bir gün önce:** göstereceğiniz şehirleri (ör. Yalova, Kızılay) Türkiye modunda bir kez açın. Karolar veritabanına kaydedilir, sunumda Overpass'a gerek kalmaz.
- Uygulamayı **kendi dizüstünüzde** (`npm run build && npm start`) çalıştırın; internete bağımlı bir barındırmaya güvenmeyin.
- Video (D4) yedek değildir. Yalnızca organizasyon kaynaklı bir sorunda jüri izin verirse canlı demonun yerine geçer (SW01.5.9).

### Bölüm B – Yazılım projeleri kontrolü

| No | Madde | Kaynak | Durum |
|---|---|---|---|
| CHK-01 | Teknik rapor yüklendi, en fazla 10 sayfa | Tablo SW01.3 | ❌ |
| CHK-02 | Depo jüriye erişilebilir; resmî commit veya sürüm kaydedildi | SW01.5.2, SW01.5.4 | ❌ git deposu yok |
| CHK-03 | README ile yeni bir kullanıcı kurup çalıştırabiliyor | SW01.5.4 | 🟡 Temiz bir bilgisayarda (veya bir arkadaşınıza) `npm install`, `npm run build`, `npm start` adımlarını deneyin |
| CHK-04 | Video yüklendi, en fazla 3 dakika, çalışan yazılımı gösteriyor | SW01.5.5 | ❌ |
| CHK-05 | Mimari kaydı hazır | Tablo SW01.3 | 🟡 `D5-ARCHITECTURE.md` |
| CHK-06 | Kodda, videoda, slaytlarda parola, anahtar veya token yok | SW01.4.2 | ✅ Kodda yok (taranmış; API anahtarı gerektirmiyor). Video ve slaytlarda da dikkat edin |
| CHK-07 | Demo yalnızca test veya izinli veri kullanıyor | SW01.4.1 | ✅ Demo ağı sentetik ve "DEMO VERİSİ" etiketli; kullanıcılar uydurma. Bildirim fotoğraflarında kişi veya plaka olmamalı |
| CHK-08 | Üçüncü taraf bileşen ve yapay zekâ beyanı tamam | SW01.7.3, SW01.7.4 | 🟡 `D6-DECLARATION-DRAFT.md` |

Bölüm C (imzalar): danışman ve operatör / takım kaptanı imzalar, akreditasyonda teslim edilir (E2.7).

---

## 3. Jüri puanlaması (SW01.6.1, 100 puan) – projede nelerimiz var?

| Ölçüt | Maks. | Gösterilecek kanıt |
|---|---|---|
| İşlevsellik ve kararlılık | 30 | Canlı demo: profil seç → rota → segment detayı → engel bildir → yönetici onayı → rota değişir. Hata durumları: 10 km sınırı, Türkiye dışı, OSM meşgul → uyarı ve "Tekrar dene". 58 birim testi |
| Yenilik ve özgünlük | 25 | Bilinmeyen veriyi açık bir maliyet terimi ve adaptif λ döngüsüyle ele alan **AAR**; "Belirsiz" puanı; rotanın gerekçeli açıklaması; doğrulanmamış bildirimin rotayı kapatmaması (kötüye kullanım koruması) |
| Kod kalitesi ve mimari | 25 | Katmanlı yapı (saf algoritma / veri / API / arayüz), tipli veri sözleşmeleri, R\*Tree uzamsal indeks, karo önbelleği, A* sezgiselinin kabul edilebilirlik ispatı ve testi |
| Kullanıcı deneyimi ve fayda | 20 | Mobil öncelikli arayüz, renk + kesikli çizgi (renk körlüğü için yalnız renge dayanmama), 44–48 px dokunma hedefleri, klavye odağı, `prefers-reduced-motion`, Türkçe metinler |

**Eşitlikte sıra (SW01.6.4):** işlevsellik → kod kalitesi → yenilik → kullanıcı deneyimi.
**Level 06–07 beklentisi (SW01.6.2):** ölçülebilir sonuçlar, sistematik test, gerekçeli teknik seçimler ve **sınırlamaların farkında olmak**. Bizde: benchmark tablosu, 58 test, D5 §8'deki sınırlamalar.

---

## 4. Öncelikli yapılacaklar

1. ❗ **Danışmanla yapay zekâ beyanı ve "kendi emeği" konusunu konuşun** (Bölüm 0).
2. ❗ **Takım adını** belirleyin; D5 ve D6'ya yazın.
3. **GitHub deposu** açın, ilk commit'i atın (D2).
4. Her öğrenci modülünü çalışsın (`JURI-SAVUNMA-REHBERI.md`).
5. **Teknik rapor** (D1, ≤ 10 sayfa).
6. **README güncellemesi** + İngilizce sürüm (D3).
7. **Video** (D4, ≤ 3 dk) ve 3 dakikalık sunum provası.
8. Uluslararası aşamaya kalırsanız: arayüzün **İngilizce dil seçeneği** (resmî dil İngilizce, E1.5).
