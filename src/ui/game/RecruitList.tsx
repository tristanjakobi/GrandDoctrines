import { ChevronRight, Coins, Users } from "lucide-react";
import { RoleIcon } from "./RoleIcon";
import { useGameStore } from "../../store/gameStore";
import {
  armyAt,
  armyMaxStrength,
  armyStrength,
  getNationBuildings,
  getNationUnits,
  MAX_ARMY_STRENGTH,
  RECRUIT_STRENGTH,
  ROLE_INFO,
  UNIT_ROLES,
  type GameState
} from "../../game";

interface RecruitListProps {
  game: GameState;
  provinceId: string;
}

/**
 * The three recruit cards for one of the player's provinces.
 * Shared by the Orders tab province view and the Build tab province panel, since both
 * take the province's single order (recruit or build).
 */
export function RecruitList({ game, provinceId }: RecruitListProps) {
  const act = useGameStore((state) => state.act);
  const playerId = game.playerNation;
  const ps = game.provinces[provinceId];
  const nation = game.nations[playerId];
  const units = getNationUnits(playerId);
  const buildings = getNationBuildings(playerId);
  const army = armyAt(game, provinceId);

  return (
    <div className="recruit-list">
      {UNIT_ROLES.map((role) => {
        const unit = units[role];
        const info = ROLE_INFO[role];
        const isSignature = buildings.military.signatureRole === role;
        const signatureActive = ps.military && isSignature;
        const gained = RECRUIT_STRENGTH + (signatureActive ? buildings.military.recruitBonus ?? 0 : 0);
        const atCap =
          army !== null &&
          (armyStrength(army) + gained > MAX_ARMY_STRENGTH || armyMaxStrength(army) + gained > MAX_ARMY_STRENGTH);
        const disabled =
          ps.orderedThisTurn || atCap || nation.treasury < unit.costGold || nation.manpower < unit.costManpower;
        const reason = ps.orderedThisTurn
          ? ps.capturedThisTurn
            ? "Just captured — ready next turn."
            : "Already ordered this turn."
          : atCap
            ? `${army?.name ?? "The army"} is at max strength.`
            : nation.treasury < unit.costGold
              ? `Need ${unit.costGold} gold.`
              : nation.manpower < unit.costManpower
                ? `Need ${unit.costManpower} manpower.`
                : null;

        return (
          <button
            type="button"
            key={role}
            className={`order-card recruit-card role-${role} ${disabled ? "is-disabled" : ""}`}
            disabled={disabled}
            onClick={() => act({ type: "recruit", provinceId, role })}
            title={reason ?? `${info.shortRule}. +${gained} ${info.name} strength.`}
            style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
          >
            <span className="order-card-icon role-icon"><RoleIcon role={role} size={18} /></span>
            <span className="order-card-body">
              <span className="order-card-head">
                <strong>
                  {unit.name}
                  {isSignature ? <em className="signature-tag">Signature</em> : null}
                </strong>
                <span className="order-cost">
                  <span className={nation.treasury < unit.costGold ? "is-short" : ""}><Coins size={13} /> {unit.costGold}</span>
                  <span className={nation.manpower < unit.costManpower ? "is-short" : ""}><Users size={13} /> {unit.costManpower}</span>
                </span>
              </span>
              <span className="recruit-rule">
                <strong>{info.name}</strong> · beats {ROLE_INFO[info.beats].name} · weak to {ROLE_INFO[info.losesTo].name}
              </span>
              <span className="order-card-desc">
                {army
                  ? `+${gained}${signatureActive ? " (incl. Military +1)" : ""} → ${army.name} (${armyStrength(army)}/${armyMaxStrength(army)})`
                  : `New ${gained}-strength army here.`}
              </span>
              {reason && !ps.orderedThisTurn ? <span className="order-card-reason">{reason}</span> : null}
            </span>
            <ChevronRight size={17} className="order-card-arrow" />
          </button>
        );
      })}
    </div>
  );
}
