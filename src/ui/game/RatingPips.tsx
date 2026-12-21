import { Shield, Swords } from "lucide-react";

interface RatingPipsProps {
  kind: "attack" | "defense";
  /** Rating from 1 to 5. */
  value: number;
  size?: number;
}

/** Five small icons showing how good a unit is at attacking or defending (filled = rating). */
export function RatingPips({ kind, value, size = 11 }: RatingPipsProps) {
  const Icon = kind === "attack" ? Swords : Shield;
  const label = kind === "attack" ? "Attack" : "Defense";
  const rating = Math.max(1, Math.min(5, Math.round(value)));
  return (
    <span
      className={`rating-pips is-${kind}`}
      role="img"
      aria-label={`${label} ${rating} out of 5`}
      title={`${label}: ${rating}/5`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon
          key={n}
          size={size}
          strokeWidth={2.4}
          className={n <= rating ? "is-on" : "is-off"}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
