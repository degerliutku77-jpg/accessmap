# ACCESSMAP – Algoritma Tasarım Dokümanı

TeknoAkademi Lise Yazılım Ekibi

*Yarışma raporu için teknik özet. Kod referansları `src/lib/routing/` altındadır.*

## 1. Problem tanımı

Klasik navigasyon, yolu **uzunluk** veya **süre** ile ağırlıklandırır. Tekerlekli sandalye kullanıcısı için ise kısa ama
%10 eğimli ya da merdivenli bir yol **geçilemez**, 0,7 m'lik kaldırım **güvensizdir**. Asıl zorluk da şudur: şehirlerin
büyük kısmında bu özellikler **ölçülmemiştir**. Ölçülmemiş bir yolu "uygun" kabul etmek kullanıcıyı tehlikeye atar,
"uygun değil" kabul etmek ise erişimi gereksiz yere kısıtlar.

**Temel tasarım ilkesi:** *Bilinmeyen ≠ iyi, bilinmeyen ≠ kötü.* Belirsizlik ayrı bir boyut olarak modellenir.

## 2. Veri modeli (`types.ts`)

Her segment: uzunluk, eğim (yönlü, %), genişlik (m), zemin, merdiven, rampa, yaya geçidi, bordür rampası, engel,
son ölçüm tarihi, kaynak güvenilirliği. Ölçülmemiş her alan `null` tutulur.

**Etkin güven** (`assess.ts › effectiveConfidence`):

```
güven = kaynak_güvenilirliği × tazelik
tazelik = 1                                  (ölçüm ≤ 180 gün)
        = 1 − 0,6·(yaş−180)/(1095−180)        (en az 0,4; 3 yılda 0,4)
ölçülmemişse güven = kaynak_güvenilirliği × 0,5
```

## 3. Segment sınıflandırma (`assess.ts`)

Kontrol sırası önemlidir:

1. **KIRMIZI**: Bilinen bir değer kesin sınırı aşıyorsa: |eğim| > maxSlope, genişlik < minWidth, rampasız merdiven
   (tolerans 0), doğrulanmış kapatan engel, geçitte bordür rampası yok, bozuk zemin (yüksek zemin hassasiyeti).
2. **GRİ**: Kırmızı yoksa ve kritik alanlardan (eğim, genişlik, merdiven) biri ölçülmemişse.
3. **TURUNCU**: Sınırın %80'inin üstünde eğim, sınıra 15 cm yakın genişlik, zorlayıcı zemin, doğrulanmamış bildirim,
   işaretsiz geçit, veri güveni < %50.
4. **YEŞİL**: Diğer tüm durumlar.

Kırmızı kontrolünün griden önce yapılması bilinçlidir: eğimi bilinmeyen ama merdiveni kesin olan yol "belirsiz" değil, "uygun değil"dir.

## 4. Maliyet fonksiyonu (`cost.ts`)

Birim: eşdeğer metre. L = segment uzunluğu.

```
Maliyet = Mesafe + Eğim + Zemin + Genişlik + Engel + Belirsizlik

Mesafe      = L
Eğim        = L · 3 · s_eğim · y · (|eğim| / maxSlope)²       y = 1 (yokuş yukarı), 0,6 (yokuş aşağı)
Zemin       = L · 2 · s_zemin · zorluk(zemin)                 asfalt 0 … arnavut 0,6 … bozuk 1,5
Genişlik    = L · 1,5 · min(1, max(0, (minWidth + 0,5 − w) / 0,5))
Engel       = 300 + L      (doğrulanmamış kapatan engel)
            | 120 + 0,5L   (kısmi engel)
            + 200          (rampasız merdiven, tolerans 1)
            + 30           (işaretsiz geçit)
Belirsizlik = L · λ · (1,5 · eksik_kritik/3 + 0,5 · (1 − güven))      λ = 2 · riskAversion · çarpan
KIRMIZI     = ∞ (kenar budanır)
```

`s_eğim`, `s_zemin`, `riskAversion`, `maxSlope`, `minWidth` kullanıcı profilinden gelir: **algoritma kişiselleştirilir.**

**Kabul edilebilirlik:** Tüm ceza terimleri ≥ 0 olduğundan maliyet ≥ L ≥ kuş uçuşu mesafedir. Bu yüzden haversine
sezgiseli A* için *admissible*'dır ve A* ile Dijkstra aynı optimal maliyeti bulur. Bu, testlerde demo ağının 4 farklı
çiftinde doğrulanmıştır (`tests/routing.test.ts`).

## 5. Dijkstra ve A* (`search.ts`)

İkili min-yığın (binary heap) ile O((V+E) log V). Aynı fonksiyon `heuristicWeight` 0 olursa Dijkstra, 1 olursa A* çalıştırır.
Bu sayede karşılaştırma adildir: tek fark sezgiseldir.

## 6. ⭐ Adaptive Accessibility Routing (AAR) (`adaptive.ts`)

```
GİRDİ: graf G, başlangıç s, varış t, profil P, belirsizlik hedefi τ (vars. 0,2), sapma sınırı δ (vars. 1,5)

1. R₀ ← A*(G, s, t, maliyet_P, λ-çarpanı = 1)
   R₀ yoksa: kırmızıları büyük cezayla serbest bırakıp TEŞHİS rotası üret → "uygun rota yok" + hangi engeller kesiyor
2. ADAPTİF BELİRSİZLİK DÖNGÜSÜ
   m ← 1
   while bilinmeyen_oranı(R) > τ ve iterasyon < 4:
       m ← 2m
       R' ← A*(G, s, t, maliyet_P, λ-çarpanı = m)
       if uzunluk(R') > δ · uzunluk(R₀): dur
       R' farklıysa (örtüşme < %90) adaylara ekle
3. ALTERNATİFLER (ceza yöntemi)
   k kez: önceki adaylardaki kenarların maliyetini ×1,6 yap, A* çalıştır,
          örtüşmesi (uzunluk ağırlıklı Jaccard) < %75 ise ekle
4. SÖZLÜK SIRALI SEÇİM
   anahtar = ( uygunsuz_segment_sayısı,
               belirsizlik_kademesi = 0 (oran ≤ τ) | ⌈(oran − τ) / 0,1⌉,
               λ=1 erişilebilirlik maliyeti )
5. GEREKÇELENDİRME
   Her aday için uzunluk, kriter karşılama, bilinmeyen oranı ve önerilene göre fark;
   önerilen rotada bilinmeyen > τ ise kullanıcıya açık uyarı.
```

**Neden adaptif?** Sabit bir λ, ya belirsizliği yok sayar (küçük λ) ya da her zaman çok uzun rotalar üretir (büyük λ).
AAR, λ'yı yalnızca gerektiğinde (bulunan rota hedefin üstünde belirsizse) ve yalnızca kabul edilebilir sapma içinde artırır.

**Neden kademeli sıralama?** İkili "hedefi aştı/aşmadı" kuralı, hiçbir aday hedefi tutturamadığında %41 belirsiz rotayı
%23 belirsiz rotayla aynı kademeye koyuyordu. %10'luk kademeler bu ayrımı korur (test: `kademeli sıralama`).

**Güvenlik garantisi:** Önerilen rota hiçbir zaman profilin kesin sınırını aşan **bilinen** bir segment içermez.
Bilinmeyen segment içerebilir, ama bu durumda kullanıcı açıkça uyarılır ve gri bölümler haritada kesikli gösterilir.

## 7. Puanlama motoru (`scoring.ts`)

| Faktör | Ağırlık | Alt puan |
|---|---|---|
| Eğim | 0,30 | sınır oranı r ≤ 1 → 100 − 60r; r > 1 → max(0, 40 − 80(r−1)) |
| Kaldırım genişliği | 0,20 | sınır altı ≤ 20; sınırda 60 → +0,8 m'de 100 |
| Zemin | 0,15 | 100 − 70 · zorluk |
| Rampa / merdiven | 0,15 | rampasız merdiven 0, rampalı 70, bordür rampası yok 10 |
| Fiziksel engel | 0,10 | doğrulanmış kapatan 0 … engel yok 100 |
| Veri güvenilirliği | 0,10 | etkin güven × 100 |

- Ölçülmemiş faktör ortalamaya **katılmaz** (sıfır sayılmaz).
- Kritik faktörlerin ağırlık kapsamı < %70 ise puan verilmez → **"Belirsiz"** (bilgi amaçlı kısmi puan ayrıca gösterilir).
- Kesin engel varsa puan en fazla 25 olabilir.

## 8. Deney sonuçları (demo ağı, 108 düğüm / 191 segment, 100 çift, tohum 42)

`npm run benchmark` çıktısı (sabit tarih 2026-12-01). Ortalamalar yalnızca tüm algoritmaların rota bulduğu çiftler üzerindendir.

**Manuel tekerlekli sandalye** (96/100 karşılaştırılabilir çift)

| Algoritma | Ort. uzunluk | Uygunsuz rota oranı | Bilinmeyen oranı | Kriter karşılama | Genişletilen düğüm | Süre |
|---|---|---|---|---|---|---|
| Klasik Dijkstra (mesafe) | 921 m | **%90,6** | %39,2 | %32,0 | 71 | 0,05 ms |
| Dijkstra (erişim maliyeti) | 1115 m | %0 | %44,2 | %55,8 | 64 | 0,11 ms |
| A* (erişim maliyeti) | 1115 m | %0 | %44,2 | %55,8 | **51** | 0,11 ms |
| AAR | 1340 m | %0 | **%35,2** | **%64,8** | 219 | 0,96 ms |

**Akülü tekerlekli sandalye** (96/100)

| Algoritma | Ort. uzunluk | Uygunsuz rota oranı | Bilinmeyen oranı | Kriter karşılama |
|---|---|---|---|---|
| Klasik Dijkstra (mesafe) | 921 m | %78,1 | %43,0 | %42,9 |
| A* (erişim maliyeti) | 1016 m | %0 | %34,3 | %65,7 |
| AAR | 1180 m | %0 | **%21,5** | **%78,5** |

**Yardımlı hareket** (100/100)

| Algoritma | Ort. uzunluk | Uygunsuz rota oranı | Bilinmeyen oranı | Kriter karşılama |
|---|---|---|---|---|
| Klasik Dijkstra (mesafe) | 928 m | %37,0 | %43,2 | %52,5 |
| A* (erişim maliyeti) | 983 m | %0 | %26,7 | %73,3 |
| AAR | 1094 m | %0 | **%15,3** | **%84,7** |

**Yorum:**
- Mesafe tabanlı klasik rota, manuel sandalye profilinde rotaların %90,6'sında en az bir geçilemez segment içerdi.
  Erişilebilirlik maliyetli tüm algoritmalar bu oranı %0'a indirdi; A* için bedel ortalama +%21 uzunluktur.
- A*, Dijkstra ile aynı rotayı %20–32 daha az düğüm genişleterek buldu.
- AAR, A*'a göre bilinmeyen segment oranını üç profilde de düşürdü (manuel %44,2 → %35,2; akülü %34,3 → %21,5;
  yardımlı %26,7 → %15,3). Bedeli A*'a göre +%11–20 ek uzunluktur. Bu, güvenlik/kesinlik ile mesafe arasında
  bilinçli bir ödünleşimdir; δ (maxDetour) parametresiyle ayarlanabilir.
- AAR birden fazla A* çağrısı yaptığı için ~8–9 kat daha yavaştır; yine de rota başına 1 ms'nin altındadır.

**Sınırlılık:** Sonuçlar temsili bir ağda elde edilmiştir. AAR'nin genel üstünlüğü iddia edilmez; gerçek saha verisiyle tekrarlanmalıdır.

## 9. Gelecek çalışmalar

- Gri segmentler için komşu segmentlerden **olasılıksal çıkarım** (ör. aynı sokakta bilinen eğim → öncül dağılım)
- Bildirim güvenilirliği için kullanıcı itibar puanı
- Gerçek zamanlı geçici engeller (belediye yol çalışması API'si)
- Rota boyunca **enerji tüketimi** modeli (akülü sandalye batarya menzili)
- PostGIS'e geçiş ve mekânsal indeks (büyük şehirler için)
