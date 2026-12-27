/**
 * ACCESSMAP – Çekirdek veri modeli.
 *
 * Temel ilke: BİLİNMEYEN ≠ İYİ ve BİLİNMEYEN ≠ KÖTÜ.
 * Ölçülmemiş her özellik `null` olarak tutulur; hiçbir modül null değeri
 * 0 veya "uygun" kabul etmez. Belirsizlik ayrı bir boyut olarak taşınır.
 */

export type Surface =
  | "asphalt" // asfalt
  | "concrete" // beton
  | "paving_stones" // düzgün kilit taşı / parke
  | "sett" // arnavut kaldırımı / küp taş
  | "gravel" // çakıl
  | "dirt" // toprak
  | "damaged"; // bozuk zemin

export type CrossingType = "none" | "marked" | "signals" | "unmarked";

export type DataSource = "field" | "verified_report" | "user_report" | "osm" | "demo";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GraphNode extends LatLng {
  id: string;
}

/** Bir yol/kaldırım segmenti. Çift yönlü kabul edilir; eğim A→B yönündedir. */
export interface Segment {
  id: string;
  from: string; // node id
  to: string; // node id
  name?: string;
  /** Metre. Geometriden hesaplanır, her zaman bilinir. */
  length: number;
  /** A→B yönünde yüzde eğim (+ yokuş yukarı). null = ölçülmedi */
  slope: number | null;
  /** Kaldırım/geçiş genişliği (metre). null = ölçülmedi */
  width: number | null;
  surface: Surface | null;
  /** Merdiven var mı? null = bilinmiyor */
  hasStairs: boolean | null;
  /** Merdiven varsa yanında rampa/alternatif var mı? null = bilinmiyor */
  hasRamp: boolean | null;
  crossing: CrossingType | null;
  /** Kaldırım rampası (yaya geçidinde alçaltılmış bordür) var mı? */
  curbRamp: boolean | null;
  /** Aktif fiziksel engel (doğrulanmış rapor, yol çalışması vb.) */
  obstacle: ObstacleInfo | null;
  /** ISO tarih. null = hiç ölçülmedi */
  measuredAt: string | null;
  /** Kaynağın güvenilirliği 0–1 (ölçüm yaşı ayrıca hesaba katılır) */
  reliability: number;
  source: DataSource;
  /** Ara geometri noktaları (çizim için). Yoksa düz çizgi. */
  geometry?: LatLng[];
}

export interface ObstacleInfo {
  kind: ReportCategory;
  /** true: geçişi tamamen engeller; false: daraltır/zorlaştırır */
  blocking: boolean;
  verified: boolean;
  reportId?: string;
}

export type ReportCategory =
  | "no_curb_ramp"
  | "broken_sidewalk"
  | "stairs"
  | "sidewalk_occupation"
  | "road_work"
  | "elevator_failure"
  | "inaccessible_entrance"
  | "other";

/** manual/powered: tekerlekli sandalye · assisted: refakatçi/yürüteç · visual: görme engelli · hearing: işitme engelli */
export type MobilityType = "manual" | "powered" | "assisted" | "visual" | "hearing";

/** Kullanıcının erişilebilirlik profili – algoritmanın kişiselleştirme girdisi */
export interface UserProfile {
  id?: string;
  name: string;
  mobility: MobilityType;
  /** Kabul edilebilir maksimum eğim (%) – üstü KIRMIZI */
  maxSlope: number;
  /** Minimum geçilebilir genişlik (m) – altı KIRMIZI */
  minWidth: number;
  /** Merdiven toleransı: 0 = asla, 1 = refakatçiyle birkaç basamak olabilir */
  stairTolerance: 0 | 1;
  /** 0–1 arası hassasiyetler: maliyet fonksiyonundaki ağırlıkları ölçekler */
  slopeSensitivity: number;
  surfaceSensitivity: number;
  /** Belirsizlikten kaçınma derecesi 0–1 */
  riskAversion: number;
}

export type SegmentStatus = "green" | "orange" | "red" | "gray";

export interface SegmentAssessment {
  status: SegmentStatus;
  /** İnsan tarafından okunabilir gerekçeler (Türkçe) */
  reasons: string[];
  /** Kritik alanlardan hangileri eksik */
  unknownFields: string[];
  /** 0–1: ölçüm yaşı + kaynak güvenilirliğine göre etkin güven */
  confidence: number;
}
