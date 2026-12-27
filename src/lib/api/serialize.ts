/** API yanıtları için dönüştürücüler (sunucu tarafı). */
import type { RouteCandidate } from "../routing/adaptive";
import { assessSegment } from "../routing/assess";
import type { RoadGraph } from "../routing/graph";
import { scoreSegment } from "../routing/scoring";
import type { PathStep } from "../routing/search";
import type { LatLng, Segment, SegmentStatus, UserProfile } from "../routing/types";

export interface SegmentDTO {
  id: string;
  name: string | null;
  points: [number, number][];
  status: SegmentStatus;
  reasons: string[];
  score: number | null;
  partialScore: number | null;
  scoreLabel: string;
  coverage: number;
  factors: { key: string; label: string; score: number | null; note: string; weight: number }[];
  confidence: number;
  source: Segment["source"];
  verified: boolean;
  length: number;
  attrs: Pick<Segment, "slope" | "width" | "surface" | "hasStairs" | "hasRamp" | "crossing" | "curbRamp" | "measuredAt" | "reliability" | "obstacle">;
}

const pts = (p: LatLng[]): [number, number][] => p.map((x) => [x.lat, x.lng]);

export function segmentDTO(g: RoadGraph, s: Segment, profile: UserProfile, verified = false, now = new Date()): SegmentDTO {
  const a = assessSegment(s, profile, now);
  const sc = scoreSegment(s, profile, now);
  return {
    id: s.id,
    name: s.name ?? null,
    points: pts(g.segmentPoints(s)),
    status: a.status,
    reasons: a.reasons,
    score: sc.score,
    partialScore: sc.partialScore,
    scoreLabel: sc.label,
    coverage: sc.coverage,
    factors: sc.factors,
    confidence: a.confidence,
    source: s.source,
    verified,
    length: s.length,
    attrs: {
      slope: s.slope, width: s.width, surface: s.surface, hasStairs: s.hasStairs, hasRamp: s.hasRamp,
      crossing: s.crossing, curbRamp: s.curbRamp, measuredAt: s.measuredAt, reliability: s.reliability, obstacle: s.obstacle,
    },
  };
}

export interface RouteStepDTO {
  segmentId: string;
  name: string | null;
  points: [number, number][];
  status: SegmentStatus;
  reasons: string[];
  length: number;
  /** Geçiş yönündeki eğim */
  slope: number | null;
}

export function stepsDTO(g: RoadGraph, steps: PathStep[], profile: UserProfile, now = new Date()): RouteStepDTO[] {
  return steps.map(({ seg, forward }) => {
    const p = g.segmentPoints(seg);
    const a = assessSegment(seg, profile, now);
    return {
      segmentId: seg.id,
      name: seg.name ?? null,
      points: pts(forward ? p : [...p].reverse()),
      status: a.status,
      reasons: a.reasons,
      length: seg.length,
      slope: seg.slope === null ? null : forward ? seg.slope : -seg.slope,
    };
  });
}

export function candidateDTO(g: RoadGraph, c: RouteCandidate, profile: UserProfile, now = new Date()) {
  return {
    id: c.id,
    label: c.label,
    origin: c.origin,
    metrics: c.metrics,
    accessCost: c.accessCost,
    explanation: c.explanation,
    expanded: c.expanded,
    timeMs: c.timeMs,
    steps: stepsDTO(g, c.steps, profile, now),
  };
}
export type CandidateDTO = ReturnType<typeof candidateDTO>;

/** Harita çizimi için hafif segment verisi (binlerce segment hızlı aktarılır; detay ayrıca istenir) */
export interface LiteSegmentDTO {
  id: string;
  name: string | null;
  points: [number, number][];
  status: SegmentStatus;
  reason: string;
  score: number | null;
  source: Segment["source"];
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

export function liteSegmentDTO(g: RoadGraph, s: Segment, profile: UserProfile, now = new Date()): LiteSegmentDTO {
  const a = assessSegment(s, profile, now);
  return {
    id: s.id,
    name: s.name ?? null,
    points: g.segmentPoints(s).map((p) => [r6(p.lat), r6(p.lng)]),
    status: a.status,
    reason: a.reasons[0] ?? "",
    score: scoreSegment(s, profile, now).score,
    source: s.source,
  };
}
