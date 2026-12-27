# ACCESSMAP – Jüri Sunumu ve Savunma Rehberi (takım içi)

Bu belge takımın çalışması içindir, jüriye teslim edilmez. Sunum ve soruların resmî dili ulusal aşamada organizasyonun belirlediği dil, uluslararası aşamada **İngilizce**dir (E1.5).

> **Altın kural:** Jüriye yalnızca **doğrulayabildiğiniz** şeyi söyleyin. "AAR Dijkstra'dan daha iyi" demeyin. "Bu metriklerde, bu demo verisinde şu sonucu aldık" deyin. Abartılı iddia SW01.7.5'e göre ceza sebebidir.

---

## 1. Sunum akışı (3 dakika + jüri soruları, SW01.5.6)

| Süre | Konuşan | Ne söylenir / gösterilir |
|---|---|---|
| 0:00–0:30 | Öğrenci 1 | **Problem:** Haritalar "en kısa yolu" verir, ama tekerlekli sandalye kullanıcısı için 5 basamak merdiven bile yolu kapatır. Ayrıca çoğu kaldırımın eğim ve genişlik verisi **hiç yok**. Bilinmeyeni "uygun" saymak tehlikeli, "uygunsuz" saymak ise kişiyi evde bırakır. |
| 0:30–1:45 | Öğrenci 2 | **Canlı demo** (Demo / Yalova modu, internet riski yok): Manuel profil → A ve B noktası → rota çizilir. Renkleri gösterin: yeşil, turuncu, kırmızı, gri. "Neden bu rota?" açıklamasını açın, sonra bir segmente dokunup **puanı ve gerekçesini** gösterin. Profili **Akülü** yapın, rotanın değiştiğini gösterin. |
| 1:45–2:30 | Öğrenci 3 | **Algoritma:** Maliyet fonksiyonu ve AAR (aşağıda). Algoritma Testi sayfasındaki karşılaştırma tablosunu gösterin. |
| 2:30–3:00 | Öğrenci 1 | **Türkiye modu** (önceden önbelleğe alınmış bir şehir) + sınırlamalar + gelecek: saha ölçümü, belediye verisi. Kapanış cümlesi. |

**Ek gösteriler (süre kalırsa, birini seçin):**
- **Telefonla eğim ölçme:** bir yola dokun → "Eğimi telefonla ölç" → telefonu masadaki bir kitabın üstüne eğik koyun → ölç → kaydet → yolun rengi değişir.
- **Görme engelli profili:** sesli navigasyonu başlatın; Android telefonda titreşim dilini (sol = 2 kısa, sağ = 1 uzun) gösterin.
- **İngilizce:** menüden English seçin; yabancı jüri üyesine arayüzü kendi dilinde gösterin.

**Eğer zaman kalırsa:** Engel bildir → yönetici panelinde onayla → aynı rota yeniden hesaplanınca değişir. Bu, en güçlü işlevsellik gösterisidir; provada süresini ölçün.

**Sunumdan önce:**
- [ ] Kendi dizüstünüzde `npm run build` ve `npm start` (Türkiye modu için `NODE_USE_ENV_PROXY=1` yalnızca proxy arkasında gerekir).
- [ ] Göstereceğiniz şehirleri bir gün önce Türkiye modunda bir kez açın (karolar önbelleğe alınır).
- [ ] Yönetici panelinde **Demo verisine sıfırla (OSM önbelleği kalır)** ile eski test bildirimlerini temizleyin. Dikkat: içe aktardığınız saha verisini de siler; gerekiyorsa sonra yeniden içe aktarın.
- [ ] Ekran parlaklığı ve yakınlaştırma: jüri renkleri görebilmeli.

---

## 2. Modül sahipliği (her öğrenci kendi parçasını derinlemesine bilmeli)

Jüri herhangi bir öğrenciye herhangi bir kodu sorabilir (SW01.5.7). Bu yüzden herkes **genel akışı** bilmeli, ayrıca bir modülde uzman olmalı. Öneri (takım sayınıza göre birleştirin):

| Modül | Dosyalar | Bilinmesi gerekenler |
|---|---|---|
| A. Veri ve değerlendirme | `src/lib/routing/assess.ts`, `scoring.ts`, `src/lib/data/reportOverlay.ts` | Renk kuralları sırası, "Belirsiz" puan, güven azalması, raporların etkisi |
| B. Rota algoritmaları | `src/lib/routing/cost.ts`, `search.ts`, `adaptive.ts`, `benchmark.ts` | Maliyet terimleri, A* kabul edilebilirliği, AAR adımları, benchmark yorumu |
| C. Sistem ve arayüz | `src/lib/osm/*`, `src/lib/data/repo.ts`, `src/app/api/*`, `src/components/map/*` | Karo önbelleği, Overpass, API akışı, mobil arayüz, erişilebilirlik önlemleri |

**Çalışma yöntemi:** Her öğrenci kendi modülünde bir sayıyı değiştirsin (ör. `COVERAGE_THRESHOLD` 0.7 → 0.5), `npx vitest run` çalıştırsın, hangi testin neden bozulduğunu açıklasın, sonra geri alsın. Jüri sorusuna en iyi hazırlık budur.

---

## 3. Kod doğrulama turu (jüri "şunu açıkla" derse)

| Jüri sorabilir | Dosya:satır | 1–2 cümlelik cevap |
|---|---|---|
| Segment rengi nasıl belirleniyor? | `src/lib/routing/assess.ts:67` | Önce **kesin ihlaller** (kırmızı): rampasız merdiven, doğrulanmış kapatan engel, eğim > sınır, genişlik < sınır, bozuk zemin (zemin hassasiyeti ≥ 0.7), bordür rampasız geçit. Sonra **eksik kritik veri** (eğim, genişlik, merdiven): gri. Sonra **sınıra yakın** durumlar: turuncu. Hiçbiri yoksa yeşil. Bilinen bir ihlal, eksik veriden önce gelir. |
| Veri güveni nedir? | `assess.ts:54` | Kaynak güvenilirliği × tazelik. 6 aydan yeni ölçüm tam güven; 3 yılda doğrusal olarak 0.4'e düşer; ölçüm tarihi yoksa yarıya iner. |
| Maliyet fonksiyonu? | `src/lib/routing/cost.ts:39` | Mesafe + eğim cezası (sınıra oranın karesi, yokuş aşağı %60 ağırlık) + zemin + genişlik + engel + **belirsizlik** cezası. Kırmızı segment `Infinity`, yani hiç geçilmez. |
| Belirsizlik cezası? | `cost.ts` (`b.uncertainty` satırı) | `L × λ × (bilinmeyenOranı × 1.5 + (1 − güven) × 0.5)`, λ = 2 × risk kaçınması × çarpan. Bilinmeyen veri **sıfır kabul edilmez**, ama yasaklanmaz da. |
| A* ve Dijkstra farkı? | `src/lib/routing/search.ts:66` | Aynı fonksiyon. `heuristicWeight` 0 ise Dijkstra, 1 ise A*. Sezgisel, hedefe kuş uçuşu mesafedir (haversine). |
| A* neden doğru (optimal)? | `search.ts:66` + test `tests/routing.test.ts:63` | Tüm cezalar ≥ 0 olduğundan her kenarın maliyeti ≥ uzunluğu. Kuş uçuşu mesafe gerçek yol uzunluğundan büyük olamaz, dolayısıyla sezgisel kalan maliyeti **asla fazla tahmin etmez** (kabul edilebilir). Test, A* ile Dijkstra'nın aynı maliyeti bulduğunu kontrol eder (`routing.test.ts:21`). |
| AAR nedir? | `src/lib/routing/adaptive.ts:74` | Aşağıda §4. |
| 0–100 puan? | `src/lib/routing/scoring.ts:33` | Ağırlıklar: eğim 0.30, genişlik 0.20, zemin 0.15, rampa 0.15, engel 0.10, güvenilirlik 0.10. Ölçülmeyen faktör hesaba **katılmaz** (0 sayılmaz). Kritik faktörlerin kapsamı %70'in altındaysa puan **"Belirsiz"**. Kesin bir engel (sınırı aşan eğim, rampasız merdiven, kapatan engel, yetersiz genişlik) puanı en fazla 25 ile sınırlar. |
| Sahte bildirim rotayı kapatabilir mi? | `src/lib/data/reportOverlay.ts` | Hayır. Bekleyen bildirim yalnızca turuncu ve ceza üretir; yalnızca **yönetici onaylı** bildirim kesin veri olur (test: `tests/data.test.ts:17`). |
| Türkiye'nin tamamı nasıl? | `src/lib/osm/tiles.ts:10`, `src/lib/data/repo.ts:159` | Ülke 0.02° karolara bölünür (~2.2 × 1.7 km). Görünen alanın eksik karoları Overpass'tan indirilir ve SQLite'a kaydedilir; ikinci istekte önbellekten okunur. |
| OSM verisi nasıl yola dönüşüyor? | `src/lib/osm/overpass.ts:85` | Yaya yolları kavşak düğümlerinde segmentlere bölünür; `highway=steps` merdiven, `incline`, `width`, `surface`, `kerb` etiketleri okunur. Etiket yoksa alan `null` kalır, yani **gri**. |
| Overpass çökerse? | `overpass.ts:199` + `tests/osm.test.ts:119` | 429/502 gibi hatalarda üstel geri çekilmeyle yeniden dener, kalıcı hatada vazgeçer. Arayüz uyarı ve "Tekrar dene" gösterir. |

---

## 4. AAR'ı 30 saniyede anlatmak

"AAR, **Adaptive Accessibility Routing**, bizim tasarladığımız bir yöntem. A*'ın üzerine kurulu:"

1. **Temel rota:** Erişilebilirlik maliyetiyle A*. Rota yoksa kırmızılara izin veren bir **teşhis rotası** gösterir: "Şu engeller yolu kesiyor."
2. **Adaptif döngü:** Rotanın %20'sinden fazlası bilinmiyorsa belirsizlik cezasını (λ) **iki katına** çıkarıp yeniden arar. En fazla 4 tur yapar; rota temel uzunluğun 1.5 katını aşarsa durur.
3. **Alternatifler:** Kullanılan kenarları ×1.6 cezalandırıp farklı rotalar üretir (çakışma < %75).
4. **Seçim:** Sözlük sırası: önce uygunsuz segment sayısı, sonra belirsizlik kademesi, sonra maliyet.
5. **Gerekçe:** Her aday için "neden" açıklaması üretir.

**Neden gerekli?** Tek bir sabit λ ile ya bilinmeyen yollardan korkmaz, ya da her yeri dolaşır. AAR yalnızca gerektiğinde ve **sınırlı bir sapma** ile daha bilinen rotaya kayar.

---

## 5. Ölçülen sonuçlar (dürüst anlatım)

Kaynak: `data/benchmark-results.json`, **demo (sentetik) ağ**, 100 rastgele nokta çifti, seed 42, manuel profil, 96 karşılaştırılabilir çift.

| Algoritma | Ort. uzunluk | Uygunsuz rota oranı | Bilinmeyen oranı | Kriter karşılama | Genişletilen düğüm |
|---|---|---|---|---|---|
| Klasik Dijkstra (yalnız mesafe) | 921 m | **%90.6** | 0.39 | %32 | 71 |
| Dijkstra (erişilebilirlik maliyeti) | 1115 m | %0 | 0.44 | %56 | 64 |
| A* (erişilebilirlik maliyeti) | 1115 m | %0 | 0.44 | %56 | **50.5** |
| AAR | 1340 m | %0 | **0.35** | **%65** | 219 (~1 ms) |

**Nasıl yorumlanır:**
- Klasik en kısa yol, bu demo ağında rotaların %90'ında en az bir **kırmızı** (uygunsuz) segment içeriyor. Problemin var olduğunu gösterir.
- A*, Dijkstra ile **aynı rotayı** bulur ama ~%21 daha az düğüm genişletir. Sezgisel çalışıyor.
- AAR bilinmeyen oranını 0.44'ten 0.35'e indiriyor, ama **bedeli var**: ortalama ~%20 daha uzun rota ve yaklaşık 4 kat hesaplama. Bu bir **ödünleşimdir**, kesin üstünlük değildir.
- Erişilebilir algoritmalar 100 çiftin 4'ünde rota bulamıyor. Bu bir hata değil: o çiftlerde uygun yol yok ve sistem kırmızıyı gizlemek yerine teşhis rotası gösteriyor.

**Söylemeyin:** "AAR %X daha iyi", "gerçek kullanıcılarla test ettik" (etmediyseniz), "Türkiye'nin tamamında doğru".

---

## 6. Olası jüri soruları ve cevap iskeletleri

**"Bilinmeyen veriyi neden gri yapıyorsunuz, neden uygun saymıyorsunuz?"**
Uygun sayarsak kullanıcıyı merdivenin önüne götürebiliriz; uygunsuz sayarsak OSM'deki yolların büyük çoğunluğu kapanır. Gri, "bilmiyoruz" demenin dürüst yolu. Rota belirsizlik cezasıyla bilinen yolları tercih eder ve kullanıcı açıkça uyarılır.

**"Gerçek Türkiye verisinde rota ne kadar güvenilir?"**
Sınırlı. Kızılay ve Yalova testlerinde OSM yollarında eğim ve genişlik etiketi neredeyse hiç yoktu, bu yüzden çoğu segment gri. Merdivenler (`highway=steps`) ve bazı zemin bilgileri var. Sistem bunu gizlemez, "%100 bilinmiyor" uyarısı gösterir. Çözüm: saha ölçümü (CSV/GeoJSON içe aktarma) ve onaylı kullanıcı bildirimleri.

**"Profil eşik değerlerini (maksimum eğim %6 gibi) nereden aldınız?"**
Manuel sandalye için %6 civarı yaygın erişilebilirlik kılavuzlarındaki rampa sınırlarıyla uyumlu bir **başlangıç değeridir**. Kullanıcı Profilim sayfasında değiştirebilir; uygulama orada TS 9111 ve ADA'ya atıf yapıyor ("rampa eğimi için ~%5–8"). *(Ekip: bu iki standardın ilgili maddelerini **kendiniz okuyun** ve hangi madde olduğunu söyleyebilecek hâle gelin; jüri sorarsa ezberden değil kaynaktan cevap verin.)*

**"Ağırlıkları (0.3, 0.2…) nasıl seçtiniz?"**
Uzman görüşü veya ölçümle **kalibre edilmedi**. Eğim ve genişlik tekerlekli sandalye için en belirleyici olduğu için daha yüksek tutuldu. Bu bir sınırlamadır; gelecekte kullanıcı geri bildirimiyle ayarlanabilir.

**"Ölçeklenebilirlik?"**
Rota tüm ülke grafında değil, iki noktayı kapsayan alanın grafında hesaplanır (en fazla 10 km). Segmentler indeksli sınır kutusu tablosuyla sorgulanır. Algoritma süresi ms mertebesinde; asıl darboğaz ilk karo indirmesi (onlarca saniye sürebilir).

**"Güvenlik ve gizlilik?"**
API anahtarı veya parola yok. Profil tarayıcıda (localStorage) tutulur. Konum yalnızca "konumum" düğmesine basınca kullanılır. Bildirim fotoğrafları isteğe bağlıdır; demoda yalnızca test fotoğrafı kullanıyoruz. Yönetici panelinde **giriş (kimlik doğrulama) yok**: iş akışının gösterimidir, bu hâliyle internete açılmamalı. Bunu jüriye sınırlama olarak kendiniz söyleyin (D5 §8).

**"Neden mobil uygulama değil?"**
Duyarlı web uygulaması; kurulum gerektirmez, telefonda da çalışır. Kural gereği çekirdeği mobil uygulama olan proje başka kategoriye (SW03) girerdi.

**"Yapay zekâ kullandınız mı?"**
Evet, beyanda (D6) açıkça yazdık. Hangi bölümler, nasıl… *(Burada her öğrenci kendi gerçek katkısını ve kodu nasıl incelediğini/test ettiğini anlatmalı. Bu cevabı danışmanınızla birlikte hazırlayın ve dürüst olun.)*

**"Telefonla eğim ölçümü ne kadar doğru?"**
Telefon ivmeölçeri yerçekimi yönünü ölçer; eğim = √(ax²+ay²)/|az|. Telefonun kendi sapması "Düzde sıfırla" ile düzeltilir, telefon oynarsa ölçüm reddedilir. **Profesyonel bir eğim ölçerle henüz karşılaştırmadık**; bu yüzden kullanıcı ölçümü düşük güvenle (%60) kaydedilir ve yönetici doğrulamadan saha verisi sayılmaz. *(Ekip: mümkünse bir rampada su terazisi uygulaması veya dijital eğim ölçerle karşılaştırma yapıp sonucu not edin; jüriye gerçek sayıyla cevap verirsiniz.)*

**"Erişilebilir tuvalet/asansör bilgisi nereden geliyor, doğru mu?"**
OpenStreetMap gönüllü verisinden; yalnızca açıkça girilmiş etiket (`wheelchair=yes/no`) kullanılır. Etiket yoksa "bilinmiyor" gösteririz, tahmin etmeyiz. Asansörün o an çalışıp çalışmadığını bilmiyoruz; "Asansör arızası" bildirim kategorisi bunun için var.

**"Titreşim dili iPhone'da çalışıyor mu?"**
Hayır, iPhone tarayıcıları web titreşimini desteklemiyor; Android'de Chrome ile çalışır. Uygulama bunu kullanıcıya açıkça söyler. iPhone'da sesli rehber ve görsel uyarılar kullanılır.

**"Testleriniz neyi kanıtlıyor?"**
84 birim testi: titreşim dili, İngilizce çeviri, erişilebilir mekanlar, telefonla eğim ölçme, yol tarifi ve görme/işitme profil kuralları, renk kuralları, bilinmeyenin asla yeşil olmaması, A*'ın Dijkstra ile aynı maliyeti bulması, kırmızı segmentin hiç geçilmemesi, onaysız bildirimin rotayı kapatmaması, OSM dönüştürme, karo birleştirme, Overpass yeniden deneme. `npx vitest run` ile canlı çalıştırılabilir. Arayüz testi otomatik değil, elle ve tarayıcı betikleriyle yapıldı.

---

## 7. Jüri canlı işlem isterse (SW01.5.10)

| İstek | Yapılacak |
|---|---|
| "Şu iki nokta arası rota" | Haritada A ve B'ye dokunun. Mesafe 10 km'yi aşarsa sistem açıklamalı uyarı verir; bunu da gösterebilirsiniz. |
| "Profil değiştir" | Alt paneldeki Manuel / Akülü / Yardımlı; ayrıntılı ayar için Profilim sayfası. |
| "Kendi verimi gireyim" | Yönetici → İçe aktar → CSV şablonu. Bir segmentin eğimini değiştirip rotanın değiştiğini gösterin. |
| "Testleri çalıştır" | Terminalde `npx vitest run`. |
| "Kodu değiştir" | Ör. `profiles.ts` içinde manuel `maxSlope` değerini 6'dan 4'e indirin, sunucuyu yeniden başlatın, rotanın değiştiğini gösterin. **Provada deneyin.** |
