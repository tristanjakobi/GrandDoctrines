import { BowArrow, ChessKnight, Shield } from "lucide-react";
import type { UnitRole } from "../../game";

export const ROLE_ICONS = {
  infantry: Shield,
  cavalry: ChessKnight,
  ranged: BowArrow
} as const;

interface RoleIconProps {
  role: UnitRole;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function RoleIcon({ role, size = 16, strokeWidth = 2.1, className }: RoleIconProps) {
  const Icon = ROLE_ICONS[role];
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
