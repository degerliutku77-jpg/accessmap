import { ArrowUp, ArrowUpLeft, ArrowUpRight, CornerUpLeft, CornerUpRight, Flag, Navigation, Undo2 } from "lucide-react";
import type { InstructionKind } from "@/lib/guidance";

const ICONS: Record<InstructionKind, typeof ArrowUp> = {
  start: Navigation,
  straight: ArrowUp,
  "slight-left": ArrowUpLeft,
  "slight-right": ArrowUpRight,
  left: CornerUpLeft,
  right: CornerUpRight,
  uturn: Undo2,
  arrive: Flag,
};

export function TurnIcon({ kind, className }: { kind: InstructionKind; className?: string }) {
  const Icon = ICONS[kind];
  return <Icon className={className} aria-hidden />;
}
