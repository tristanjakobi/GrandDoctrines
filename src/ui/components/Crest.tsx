import { Crown, Flag, Scale, Shield, Sun } from "lucide-react";
import type { OwnerId } from "../../game";
import { NATIONS, NEUTRAL_COLOR, NEUTRAL_COLOR_DARK } from "../../game";

const EMBLEM_ICONS = {
  crown: Crown,
  scale: Scale,
  shield: Shield,
  sun: Sun,
  banner: Flag
} as const;

interface CrestProps {
  owner: OwnerId;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  dimmed?: boolean;
  className?: string;
}

export function Crest({ owner, size = "md", dimmed = false, className = "" }: CrestProps) {
  const isNeutral = owner === "neutral";
  const color = isNeutral ? NEUTRAL_COLOR : NATIONS[owner].color;
  const dark = isNeutral ? NEUTRAL_COLOR_DARK : NATIONS[owner].colorDark;
  const emblem = isNeutral ? "banner" : NATIONS[owner].emblem;
  const Icon = EMBLEM_ICONS[emblem];
  const pixelSize: Record<NonNullable<CrestProps["size"]>, number> = { xs: 22, sm: 28, md: 36, lg: 48, xl: 64 };
  const iconPx = Math.round(pixelSize[size] * 0.5);

  return (
    <span
      className={`crest crest-${size} ${dimmed ? "is-dimmed" : ""} ${className}`}
      style={{
        width: pixelSize[size],
        height: pixelSize[size],
        background: `linear-gradient(155deg, ${color} 0%, ${dark} 100%)`
      }}
      aria-hidden="true"
    >
      <Icon size={iconPx} strokeWidth={2.1} color="#f8eed8" />
    </span>
  );
}
