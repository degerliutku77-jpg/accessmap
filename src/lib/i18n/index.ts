/**
 * ARAYÜZ DİLİ (Türkçe / İngilizce)
 *
 * Kaynak dil Türkçedir. İngilizce seçiliyse arayüz bir çeviri katmanıyla çevrilir:
 *  1) Sözlük (en.ts): ekranda görünen sabit metinler birebir eşlenir.
 *  2) Kalıplar: sayı/isim içeren cümleler ("Eğim %8 > sınır %6") düzenli ifadeyle çevrilir;
 *     yakalanan parçalar da özyinelemeli çevrilir.
 *  3) Cümle cümle: birden çok cümleli metinlerde her cümle ayrı çevrilir.
 * Çevirisi bulunmayan metin (ör. sokak adı) olduğu gibi kalır; anlam asla uydurulmaz.
 * DOM katmanı, React'in ürettiği metin düğümlerini ve erişilebilirlik özniteliklerini
 * (aria-label, placeholder, title, alt) değişiklik gözlemcisiyle çevirir.
 */
import { EN } from "./en";

export type Lang = "tr" | "en";
const KEY = "accessmap.lang.v1";

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "tr" || saved === "en") return saved;
    return navigator.language?.toLowerCase().startsWith("tr") ? "tr" : "en";
  } catch {
    return "tr";
  }
}

let lang: Lang = typeof window === "undefined" ? "tr" : detect();
export const getLang = () => lang;

/** Dili değiştirir; arayüz yeni dille yeniden yüklenir. */
export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch { /* yok say */ }
  lang = l;
  location.reload();
}

/** Ses ve konuşma tanıma için BCP-47 dil etiketi */
export const speechLang = () => (lang === "en" ? "en-US" : "tr-TR");

/* ---------- Kalıplar ---------- */

const num = (s: string) => s.replace(/^%(-?[\d.,]+)$/, "$1%").replace(/^(-?\d+),(\d+)$/, "$1.$2");
const dist = (s: string) =>
  s.replace(/^([\d.,]+) kilometre$/, (_, n) => `${num(n)} kilometers`).replace(/^([\d.,]+) metre$/, (_, n) => `${n} meters`);

type Rule = [RegExp, (m: string[], t: (s: string) => string) => string];
const RULES: Rule[] = [
  // Yönergeler: "Doğu yönünde Tepe Sokak boyunca 430 metre ilerleyin. Dikkat: …"
  [/^(\S+) yönünde (?:(.+?) boyunca )?(\S+ (?:metre|kilometre)) ilerleyin\.(.*)$/, (m, t) => `Head ${t(m[1].toLowerCase())}${m[2] ? ` along ${m[2]}` : ""} for ${dist(m[3])}.${m[4] ? t(m[4]) : ""}`],
  [/^(.+?), (?:(.+?) boyunca )?(\S+ (?:metre|kilometre)) ilerleyin\.(.*)$/, (m, t) => `${t(m[1])}, then continue${m[2] ? ` along ${m[2]}` : ""} for ${dist(m[3])}.${m[4] ? t(m[4]) : ""}`],
  [/^(\S+ (?:metre|kilometre)) sonra (.+)$/, (m, t) => `In ${dist(m[1])}, ${lowerFirst(t(upperFirst(m[2])))}`],
  [/^Navigasyon başladı\. (.+)$/, (m, t) => `Navigation started. ${t(m[1])}`],
  [/^Dikkat: kriterlerinize uymayan bölüm(?: – (.+))?\.$/, (m, t) => `Caution: section outside your criteria${m[1] ? ` – ${t(m[1])}` : ""}.`],
  [/^Dikkat: Önerilen rotanın (\S+) kısmında ölçüm verisi yok\.$/, (m) => `Caution: ${num(m[1])} of the recommended route has no measurement data.`],
  [/^Dikkat: ((?:(?!\. ).)+?)\.?$/, (m, t) => `Caution: ${t(m[1])}.`],
  [/^(.+), yaklaşık (\d+) dakika\.(.*)$/, (m, t) => `${dist(m[1])}, about ${m[2]} minute${m[2] === "1" ? "" : "s"}.${m[3] ? t(m[3]) : ""}`],
  [/^(.+) profili seçildi\.(.*)$/, (m, t) => `${t(m[1])} profile selected.${m[2] ? t(m[2]) : ""}`],
  // Değerlendirme gerekçeleri
  [/^Eğim %(\S+) > sınır %(\S+)$/, (m) => `Slope ${num(m[1])}% > limit ${num(m[2])}%`],
  [/^Genişlik (\S+) m < sınır (\S+) m$/, (m) => `Width ${num(m[1])} m < limit ${num(m[2])} m`],
  [/^Ölçülmemiş: (.+)$/, (m, t) => `Not measured: ${m[1].split(", ").map(t).join(", ")}`],
  [/^Eğim sınıra yakın \(%(\S+)\)$/, (m) => `Slope close to limit (${num(m[1])}%)`],
  [/^Genişlik sınıra yakın \((\S+) m\)$/, (m) => `Width close to limit (${num(m[1])} m)`],
  [/^Zorlayıcı zemin: (.+)$/, (m, t) => `Difficult surface: ${t(m[1])}`],
  [/^Veri güveni düşük \((\S+)%\)$/, (m) => `Low data confidence (${m[1]}%)`],
  [/^%(\S+) \(sınır %(\S+)\)$/, (m) => `${num(m[1])}% (limit ${num(m[2])}%)`],
  [/^Etkin güven %(\S+)(.*)$/, (m, t) => `Effective confidence ${m[1]}%${t(m[2])}`],
  [/^Erişilebilirlik puanı 100 üzerinden (\S+)\.$/, (m) => `Accessibility score ${m[1]} out of 100.`],
  [/^Uygun (\S+), koşullu (\S+), uygun değil (\S+), veri yok (\S+)$/, (m) => `Suitable ${num(m[1])}, conditional ${num(m[2])}, unsuitable ${num(m[3])}, no data ${num(m[4])}`],
  [/^Kriter karşılama (\S+) · tam doğrulanmış \(yeşil\) (\S+)$/, (m) => `Criteria met ${num(m[1])} · fully verified (green) ${num(m[2])}`],
  [/^(\d+) segment koşullu \(turuncu\): ayrıntılar için segmentlere tıklayın\.$/, (m) => `${m[1]} segments conditional (orange): tap the segments for details.`],
  [/^Bu rota (\d+) adet kriter dışı segment içeriyor ve önerilmez\.$/, (m) => `This route contains ${m[1]} segments outside your criteria and is not recommended.`],
  [/^Önerilene göre (.+) uzunluk,$/, (m) => `Length compared to recommended: ${num(m[1])},`],
  // Eğim ölçer
  [/^Eğim yüzde (\S+)\.$/, (m) => `Slope ${num(m[1])} percent.`],
  [/^Teşekkürler! Eğim yüzde (\S+) olarak kaydedildi\.$/, (m) => `Thank you! Slope saved as ${num(m[1])} percent.`],
  [/^(\S+)° · sınırınız %(\S+)$/, (m) => `${num(m[1])}° · your limit ${num(m[2])}%`],
  [/^%(\S+) eğimi kaydet$/, (m) => `Save ${num(m[1])}% slope`],
  // Arayüz
  [/^Eğim hassasiyeti: (.+)$/, (m, t) => `Slope sensitivity: ${t(m[1])}`],
  [/^Zemin hassasiyeti: (.+)$/, (m, t) => `Surface sensitivity: ${t(m[1])}`],
  [/^Belirsizlikten kaçınma: (.+)$/, (m, t) => `Uncertainty avoidance: ${t(m[1])}`],
  [/^(.+) \(özel\)$/, (m, t) => `${t(m[1])} (custom)`],
  [/^Yönerge (\d+) \/ (\d+)$/, (m) => `Step ${m[1]} / ${m[2]}`],
  [/^Haritadan seçildi · (.+)$/, (m) => `Picked on map · ${m[1]}`],
  [/^(Başlangıç|Varış) noktası: (.+)\. Haritadan seçmek için dokunun\.$/, (m, t) => `${t(m[1])} point: ${t(m[2])}. Tap to pick on the map.`],
  [/^Erişilebilirlik ayarları \(sesli rehber (\S+)\)$/, (m, t) => `Accessibility settings (voice guidance ${t(m[1])})`],
  [/^(.+) bulundu ve haritada gösteriliyor\.$/, (m) => `${m[1]} found and shown on the map.`],
  [/^"(.+)" için sonuç bulunamadı\.$/, (m) => `No results for "${m[1]}".`],
  [/^Arama hizmeti yanıt vermedi \((.+)\)$/, (m) => `Search service did not respond (${m[1]})`],
  [/^Bildirim fotoğrafı: (.+)$/, (m, t) => `Report photo: ${t(m[1])}`],
  [/^OSM önbelleği: (\S+) karo$/, (m) => `OSM cache: ${m[1]} tiles`],
  [/^(\d+) segment içe aktarıldı(.*)\.$/, (m) => `${m[1]} segments imported${m[2].replace(/, (\d+) satır atlandı/, ", $1 rows skipped")}.`],
  [/^Noktalar arası (\S+) km\. Erişilebilir yaya rotası en fazla (\S+) km kuş uçuşu mesafe için hesaplanır\.$/, (m) => `The points are ${num(m[1])} km apart. Accessible walking routes are calculated for straight-line distances up to ${m[2]} km.`],
  [/^Seçilen nokta en yakın yoldan (\S+) m uzakta\. Bir yola daha yakın bir nokta seçin\.$/, (m) => `The selected point is ${m[1]} m from the nearest path. Pick a point closer to a path.`],
  [/^Bu bölgenin yol verisi OpenStreetMap'ten indirilemedi: (.+)\. Biraz sonra tekrar deneyin veya Demo modunu kullanın\.$/, (m) => `The road data for this area could not be downloaded from OpenStreetMap: ${m[1]}. Try again shortly or use Demo mode.`],
  [/^OpenStreetMap verisi şu an indirilemedi \((.+)\)\.$/, (m) => `OpenStreetMap data could not be downloaded right now (${m[1]}).`],
  [/^Geçersiz alan\(lar\): (.+)$/, (m) => `Invalid field(s): ${m[1]}`],
  // Algoritma deneyi gözlemleri
  [/^Klasik Dijkstra rotalarının (\S+) kadarı en az bir kriter dışı segment içerdi; AAR için bu oran (\S+)\.$/, (m) => `${num(m[1])} of classic Dijkstra routes contained at least one segment outside the criteria; for AAR this rate is ${num(m[2])}.`],
  [/^Bunun bedeli: AAR rotaları ortalama %(\S+) daha uzun\.$/, (m) => `The cost: AAR routes are on average ${num(m[1])}% longer.`],
  [/^Ortalama bilinmeyen segment oranı: Dijkstra \(mesafe\) (\S+), A\* \(erişim\) (\S+), AAR (\S+)\.$/, (m) => `Average unknown segment rate: Dijkstra (distance) ${num(m[1])}, A* (access) ${num(m[2])}, AAR ${num(m[3])}.`],
  [/^A\*, aynı maliyet fonksiyonuyla Dijkstra'ya göre ortalama (\S+) daha az düğüm genişletti \(aynı optimal maliyet, birim testlerle doğrulandı\)\.$/, (m) => `With the same cost function, A* expanded on average ${num(m[1])} fewer nodes than Dijkstra (same optimal cost, verified by unit tests).`],
  [/^(\d+) çiftte profil kriterlerine uygun rota bulunamadı; bu çiftler ortalamalara dahil edilmedi\.$/, (m) => `No route matching the profile criteria was found for ${m[1]} pairs; these pairs are excluded from the averages.`],
  // İçe aktarma
  [/^Zorunlu sütun eksik: (.+)$/, (m) => `Required column missing: ${m[1]}`],
  [/^Satır (\d+): geçersiz koordinat$/, (m) => `Row ${m[1]}: invalid coordinate`],
  [/^Özellik (\d+): desteklenmeyen geometri (.+)$/, (m) => `Feature ${m[1]}: unsupported geometry ${m[2]}`],
  [/^Özellik (\d+): en az 2 geçerli koordinat gerekli$/, (m) => `Feature ${m[1]}: at least 2 valid coordinates required`],
  [/^(\d+) bilinmeyen segment \((\S+) uzunluk\)(.*)$/, (m, t) => `${m[1]} unknown segments (${num(m[2])} of length)${m[3] ? " " + t(m[3].trim()) : ""}`],
  [/^(\d+\/100) · (.+)$/, (m, t) => `${m[1]} · ${t(m[2])}`],
  [/^(.+) legend icon$/, (m, t) => `${t(m[1])} legend icon`],
  [/^(.+): (aktif, pasifleştir|pasif, aktifleştir)$/, (m, t) => `${t(m[1])}: ${t(m[2])}`],
  [/^(.+): ([%\d.,/]+)$/, (m, t) => `${t(m[1])}: ${num(m[2])}`],
  // Birimler
  [/^(\S+) kilometre$/, (m) => dist(`${m[1]} kilometre`)],
  [/^(\d+) metre$/, (m) => `${m[1]} meters`],
];

const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function translateCore(s: string, depth: number): string {
  if (!s) return s;
  const hit = EN[s];
  if (hit !== undefined) return hit;
  if (depth > 4) return s;
  const t = (x: string) => {
    const lead = x.match(/^\s*/)![0];
    const trail = x.match(/\s*$/)![0];
    const core = x.trim();
    return core ? lead + translateCore(core, depth + 1) + trail : x;
  };
  for (const [re, fn] of RULES) {
    const m = s.match(re);
    if (m) return fn(m, t);
  }
  // Küçük harfle başlayan varyant (ör. "sola dönün")
  const up = upperFirst(s);
  if (up !== s && EN[up] !== undefined) return lowerFirst(EN[up]);
  // Birden çok cümle: her cümleyi ayrı çevir
  const parts = s.split(/(?<=[.!?])\s+/);
  if (parts.length > 1) return parts.map(t).join(" ");
  return s;
}

/** Türkçe arayüz metnini etkin dile çevirir (Türkçede aynen döner). */
export function tr(text: string): string {
  if (lang === "tr" || !text) return text;
  const lead = text.match(/^\s*/)![0];
  const trail = text.match(/\s*$/)![0];
  const core = text.trim().replace(/\s+/g, " ");
  if (!core) return text;
  const out = translateCore(core, 0);
  return out === core ? text : lead + out + trail;
}

/** Test için: dili zorla */
export function _setLangForTest(l: Lang) {
  lang = l;
}

/* ---------- DOM çeviri katmanı ---------- */

const ATTRS = ["aria-label", "placeholder", "title", "alt"];
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE"]);

function skipEl(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.getAttribute("translate") === "no") return true;
  }
  return false;
}

function doText(n: Node) {
  const v = n.nodeValue;
  if (!v || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(v) || skipEl(n.parentElement)) return;
  const out = tr(v);
  if (out !== v) n.nodeValue = out;
}
function doAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) {
      const out = tr(v);
      if (out !== v) el.setAttribute(a, out);
    }
  }
}
function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root);
  if (root.nodeType !== Node.ELEMENT_NODE || skipEl(root as Element)) return;
  doAttrs(root as Element);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n);
    else doAttrs(n as Element);
  }
}

let started = false;
/** İngilizce seçiliyse sayfayı çevirir ve sonraki değişiklikleri izler. */
export function startTranslation() {
  if (started || lang === "tr" || typeof document === "undefined") return;
  started = true;
  document.documentElement.lang = "en";
  document.title = tr(document.title);
  walk(document.body);
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "characterData") doText(m.target);
      else if (m.type === "attributes") doAttrs(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
