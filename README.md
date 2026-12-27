# ACCESSMAP – Engelsiz Yaşam Haritası

**Intelligent Accessible Navigation System** · TeknoAkademi Lise Yazılım Ekibi · Pilot bölge: Yalova şehir merkezi

Tekerlekli sandalye kullanan, görme engelli ve işitme engelli bireylerin şehir içinde **güvenli ve erişilebilir rotalar** bulmasını sağlayan web uygulaması.
Yalnızca en kısa yolu değil; eğim, kaldırım genişliği, zemin, merdiven/rampa, yaya geçidi, geçici engeller ve **verinin
güvenilirliğini** birlikte değerlendirerek kullanıcının kişisel profiline göre rota hesaplar.

> ⚠️ **DEMO VERİSİ:** Uygulama ilk açılışta, algoritmayı göstermek için Yalova merkez koordinatlarına yerleştirilmiş
> **temsili** bir yaya ağıyla gelir. Bu veriler gerçek ölçüm değildir, gerçek sokaklarla birebir hizalı değildir ve
> arayüzde her yerde "DEMO VERİSİ" olarak etiketlenir. Gerçek veri için [Gerçek veri yükleme](#gerçek-veri-yükleme) bölümüne bakın.

---

## Kurulumsuz kullanım (tek dosya / link)

- **Link:** https://degerliutku77-jpg.github.io/accessmap/ (telefon ve bilgisayarda açılır)
- **Tek dosya:** https://degerliutku77-jpg.github.io/accessmap/ACCESSMAP.html adresinden indirip çift tıklayın.

Tek dosya sürümünde uygulamanın tamamı (arayüz, algoritmalar ve SQLite'ın WebAssembly sürümü) tek bir HTML dosyasındadır;
veriler tarayıcıda (IndexedDB) saklanır. Harita altlığı, yer arama ve Türkiye modu internet ister; **Demo** modu sunucusuz çalışır.
Derleme: `npm run build:standalone` → `dist-standalone/index.html`. Link, her gönderimde GitHub Actions ile otomatik güncellenir.

**Görme ve işitme engelliler için:** Görme / İşitme profilleri, Türkçe sesli rehber (rota özeti, yol tarifi, segment bilgisi),
GPS ile adım adım sesli navigasyon (GPS yoksa ‹ › ile elle), mikrofonla sesli arama, her mesaj için büyük görsel uyarı bandı ve
titreşim, büyük yazı ve yüksek kontrast (haritadaki 🔊 düğmesi).

**İngilizce arayüz:** Menüden Türkçe / English seçilir (tarayıcı dili Türkçe değilse otomatik İngilizce açılır). Sesli rehber de seçilen dilde konuşur.

**Konumdan başlama:** "Konumum" düğmesiyle başlangıç şu anki konum olur; "Buraya git" denildiğinde başlangıç seçilmemişse konum otomatik kullanılır. Başlangıç istenirse haritadan da seçilebilir.

**Erişilebilir mekanlar:** Türkiye modunda OpenStreetMap'ten engelli tuvaletleri, asansörler ve engelli otoparkları yol verisiyle aynı istekte indirilir. Yeşil = uygun, kırmızı = uygun değil, gri = bilinmiyor; yalnızca OSM etiketine göre belirlenir, veri uydurulmaz.

**Titreşim dili:** Sol = 2 kısa, sağ = 1 uzun, düz = 1 kısa, geri dön = 2 uzun, tehlike = 5 hızlı, varış = 2 kısa + 1 uzun, rotadan çıkış = 3 uzun (Android).

**Telefonla eğim ölçme:** Bir yol parçasına dokunun → "Eğimi telefonla ölç". Telefon rampaya ekranı yukarı bakacak şekilde konur;
ivmeölçerdeki yerçekimi vektöründen eğim hesaplanır (tanθ = √(ax²+ay²)/|az|). Birden çok ölçümün en diki kaydedilir. Kullanıcı ölçümü
düşük güvenle (%60) saklanır, doğrulanmış yolları değiştiremez; yönetici onaylayınca saha verisi olur. Sensörsüz cihazda elle girilebilir.

## Hızlı başlangıç (geliştirici sunucusu)

Gereksinim: **Node.js 22.13+** (yerleşik `node:sqlite` kullanılır; derleme aracı gerekmez)

```bash
npm install
```

```bash
npm run build
```

```bash
npm start
```

Tarayıcıda: <http://localhost:3000>

Geliştirme modu (otomatik yenileme):

```bash
npm run dev
```

İlk çalıştırmada `data/accessmap.db` (SQLite) otomatik oluşturulur ve demo verisi yüklenir.

### Diğer komutlar

| Komut | Açıklama |
|---|---|
| `npm test` | 84 birim testini çalıştırır (algoritmalar, puanlama, içe aktarma, raporlar, OSM, karolar, yol tarifi ve profiller) |
| `npm run build:standalone` | Tek dosyalık sürümü üretir → `dist-standalone/index.html` |
| `npm run benchmark` | 3 profil × 100 rastgele çiftte algoritma karşılaştırması → `data/benchmark-results.json` |
| `npm run osm:import` | Yalova yaya ağını OpenStreetMap'ten indirir → `data/yalova-osm.geojson` |
| `npm run db:reset` | Veritabanını sıfırlar, demo verisini yeniden yükler |

---

## Türkiye modu (gerçek OpenStreetMap verisi)

- Haritada **Türkiye** seçiliyken, görüntülenen bölgenin yaya yol ağı OpenStreetMap Overpass API'den **0.02° karolar** hâlinde indirilir ve SQLite'a önbelleklenir. İlk açılış bölgeye göre ~30–50 sn sürebilir; sonraki açılışlar önbellekten ~2–3 sn'dir.
- OSM'de eğim ve kaldırım genişliği Türkiye'de neredeyse hiç girilmemiştir; bu yüzden yolların çoğu **gri (veri yok)** görünür. Merdivenler (`highway=steps`) ve zemin bilgisi okunur. Bu kasıtlıdır: bilinmeyen veri uydurulmaz.
- Overpass zaman zaman yoğun olabilir. Bu durumda uygulama çökmez, uyarı ve **Tekrar dene** düğmesi gösterir. Yarışma sunumunda internet sorunu riskine karşı **Demo (Yalova)** modu yedek olarak kullanılır.
- Sunucu bir HTTP vekil sunucusu (proxy) arkasındaysa Node.js'in proxy kullanması için şu şekilde başlatın:

  ```bash
  NODE_USE_ENV_PROXY=1 npm start
  ```

  Farklı bir Overpass sunucusu için `OVERPASS_URL` ortam değişkenine virgülle ayrılmış adresler verilebilir.

## Kullanım kılavuzu

### 1. Harita (ana ekran)
1. Sol panelde **erişilebilirlik profilinizi** seçin (manuel / akülü sandalye / yardımlı hareket).
2. **Başlangıç (A)** modunda haritaya tıklayın veya **Konumumu kullan** düğmesine basın.
3. **Varış (B)** noktasına tıklayın; rota otomatik hesaplanır.
4. Sonuç panelinde:
   - **Önerilen rota** ve alternatifler (renk çubuğu: yeşil/turuncu/kırmızı/gri oranları)
   - **Neden bu rota?** – algoritmanın gerekçeleri
   - **Klasik en kısa yol ile karşılaştırma** tablosu
   - Segment segment rota listesi (tıklayınca ayrıntı açılır)
5. Haritada herhangi bir yol parçasına tıklayın: **0–100 erişilebilirlik puanı** ve puanı etkileyen faktörler görünür.

**Renkler**

| Renk | Anlamı |
|---|---|
| 🟢 Yeşil | Ölçülmüş ve profil kriterlerinize uygun |
| 🟠 Turuncu | Sınırlar içinde ama koşullu: sınıra yakın, zorlayıcı zemin, eski veri, doğrulanmamış bildirim |
| 🔴 Kırmızı | Bilinen bir özellik kriterlerinizi aşıyor (rotaya **dahil edilmez**) |
| ⚪ Gri (kesikli) | Kritik veri (eğim, genişlik veya merdiven) ölçülmemiş: **erişilebilir ya da erişilemez varsayılmaz** |

### 2. Engel bildirimi
**Engel bildir** → haritada konuma tıklayın → kategori, açıklama ve isteğe bağlı fotoğraf → Gönder.
- Bildirim 40 m içindeki en yakın yol segmentine bağlanır.
- **Onay bekleyen** bildirim rotayı kapatmaz; segmenti turuncu yapar ve maliyet cezası ekler (kötüye kullanım koruması).
- **Yönetici doğruladıktan** sonra doğrulanmış veri olur (ör. yol çalışması → segment kırmızı, merdiven → merdiven verisi güncellenir).

### 3. Profilim
Hareket tipi, maksimum eğim, minimum genişlik, merdiven toleransı ve eğim/zemin/belirsizlik hassasiyetleri. Profil yalnızca
tarayıcıda (localStorage) saklanır; kişisel veri sunucuya gönderilmez.

### 4. Algoritma Testi
Rastgele (tekrarlanabilir tohumlu) başlangıç–varış çiftlerinde 4 algoritmayı karşılaştırır, tablo + grafik + veriye dayalı gözlemler üretir.

### 5. Yönetici paneli
- **Genel bakış:** toplam yol uzunluğu, doğrulanmış/ölçülmüş segmentler, bildirim sayıları, yoğunluk haritası, en çok bildirim alan bölgeler, profil bazında yol durumu, alan bazında veri kapsamı, veri kaynakları, 30 günlük bildirim grafiği
- **Bildirimler:** doğrula / reddet / giderildi / yeniden aç
- **Yol segmentleri:** arama, filtre, ölçüm düzenleme, "saha kontrolüyle doğrulandı" işareti
- **Veri içe aktar:** CSV / GeoJSON yükleme, CSV şablonu, demo verisine sıfırlama
- **Kullanıcılar:** ekleme, rol (kullanıcı/moderatör/yönetici), aktif/pasif

---

## Gerçek veri yükleme

### Seçenek A – Saha ölçümleri (CSV)
Yönetici → Veri içe aktar → **CSV şablonunu indir**. Sütunlar:

```
from_lat, from_lng, to_lat, to_lng, name, slope, width, surface, has_stairs, has_ramp, crossing, curb_ramp, measured_at, reliability
```

- **Boş hücre = ölçülmedi.** Sistem bilinmeyen değeri asla 0 veya "uygun" kabul etmez.
- `surface`: asphalt, concrete, paving_stones, sett, gravel, dirt, damaged
- `crossing`: none, marked, signals, unmarked · Evet/hayır: `1/0`, `true/false`, `evet/hayır`
- Uç noktalar 3 m içindeki mevcut düğümlere otomatik bağlanır (ağ topolojisi korunur).

### Seçenek B – OpenStreetMap geometrisi (GeoJSON)

```bash
npm run osm:import
```

Ardından Yönetici → Veri içe aktar → `data/yalova-osm.geojson`, kaynak **OpenStreetMap**, "Mevcut ağı değiştir" işaretli.

OSM gerçek yol **geometrisini** verir; ancak çoğu yolda erişilebilirlik etiketi (incline, width, kerb…) yoktur. Etiketi
olmayan alanlar boş kalır ve haritada **gri** görünür. Bu bilinçli bir tasarım kararıdır: veri uydurulmaz. Ekip saha
ölçümleriyle (CSV) bu yolları doldurdukça harita yeşil/turuncu/kırmızıya döner.

---

## Mimari

```
src/
├── lib/routing/          ← ALGORİTMA ÇEKİRDEĞİ (saf TypeScript, framework bağımsız, %100 test edilebilir)
│   ├── types.ts          Veri modeli (null = ölçülmedi)
│   ├── profiles.ts       Hazır kullanıcı profilleri + doğrulama
│   ├── assess.ts         Segment sınıflandırma (yeşil/turuncu/kırmızı/gri) + veri güveni
│   ├── cost.ts           Erişilebilirlik maliyet fonksiyonu
│   ├── graph.ts          Yol ağı (yönsüz graf, haversine)
│   ├── search.ts         Dijkstra ve A* (ikili yığın)
│   ├── adaptive.ts       ⭐ Adaptive Accessibility Routing (AAR) + karşılaştırma
│   ├── metrics.ts        Rota performans ölçütleri
│   ├── scoring.ts        0–100 puanlama motoru
│   └── benchmark.ts      Karşılaştırma deneyi
├── lib/data/             ← VERİ KATMANI
│   ├── db.ts             SQLite şeması ve bağlantı
│   ├── repo.ts           Repository (CRUD, graf önbelleği, içe aktarma)
│   ├── reportOverlay.ts  Bildirimlerin segmentlere yansıtılması
│   ├── importers.ts      CSV / GeoJSON ayrıştırıcıları
│   └── demo.ts           DEMO veri üreteci (tohumlu, tekrarlanabilir)
├── app/                  ← Next.js sayfaları ve API
│   ├── page.tsx · profile/ · benchmark/ · admin/
│   └── api/ network · route · reports · segments · benchmark · admin/*
└── components/           ← React bileşenleri (map/, admin/)
tests/                    ← Vitest birim testleri
scripts/                  ← benchmark, OSM indirme, DB sıfırlama
docs/ALGORITMA.md         ← Yarışma raporu için algoritma dokümanı
```

**Teknolojiler:** Next.js 15 (App Router) · React 19 · TypeScript 5 · Tailwind CSS · React Leaflet + OpenStreetMap ·
SQLite (`node:sqlite` / sql.js) · Vite (tek dosya) · Web Speech API · Recharts · Lucide Icons · Vitest

### API özeti

| Uç nokta | Yöntem | Açıklama |
|---|---|---|
| `/api/network` | POST `{profile}` | Profile göre değerlendirilmiş tüm ağ, POI, aktif bildirimler |
| `/api/route` | POST `{start, end, profile, unknownTarget?, maxDetour?}` | AAR rotası + alternatifler + klasik Dijkstra |
| `/api/reports` | GET / POST (multipart) | Bildirim listesi / yeni bildirim (fotoğraf ≤ 5 MB) |
| `/api/reports/:id` | PATCH `{status}` | Yönetici onayı |
| `/api/segments/:id` | PATCH | Segment ölçümü düzenleme / doğrulama |
| `/api/benchmark` | POST `{profile, pairs, seed}` | Algoritma karşılaştırması |
| `/api/admin/stats` · `users` · `import` · `reset` · `template` | | Yönetici işlemleri |

---

## Test ve doğrulama

```bash
npm test
```

84 test, 9 dosya: erişilebilir mekanlar, titreşim dili, İngilizce arayüz, telefonla eğim ölçme, yol tarifi ve görme/işitme profilleri, Dijkstra ve A* eşdeğerliği (aynı optimal maliyet, A* daha az düğüm), farklı profillerle rota seçimi,
eksik veri senaryoları, engel senaryoları, alternatif rota üretimi, "rota yok" teşhisi, puanlama, rapor yansıtma, CSV/GeoJSON ayrıştırma, OSM → segment dönüştürme, karo birleştirme ve Overpass yeniden deneme.

Uçtan uca: tüm sayfalar Playwright ile masaüstü (1440×900) ve mobil (iPhone 13) görünümde tıklanarak denendi
(rota hesaplama, profil değiştirme, segment detayı, mobilde engel bildirimi, yönetici sekmeleri).

## Bilinen sınırlamalar (dürüst durum raporu)

- **Kimlik doğrulama yok:** Yönetici paneli herkese açıktır; kullanıcı rolleri yalnızca kayıt amaçlıdır. Yayına almadan önce oturum açma eklenmelidir.
- **Demo ağı temsilidir:** Gerçek Yalova sokaklarıyla hizalı değildir. Gerçek geometri için `npm run osm:import` gerekir (bu komutun çalıştığı makinede overpass-api.de erişimi olmalıdır).
- **Bilinen engel yoksa engel faktörü 100 kabul edilir:** "Bildirilmemiş engel" ile "engel yok" ayırt edilemez; bu yüzden puan ayrıca veri güvenilirliğini de içerir.
- **Harita altlığı** tile.openstreetmap.org'dan yüklenir; yoğun kullanımda OSM kullanım politikası gereği kendi tile sunucusu önerilir.
- Benchmark sonuçları demo verisi üzerindedir; gerçek veriyle tekrarlanmadan genel üstünlük iddiası yapılmamalıdır.
