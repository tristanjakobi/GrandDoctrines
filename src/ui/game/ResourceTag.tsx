import { Gem, UserPlus } from "lucide-react";
import { RESOURCE_INFO, type SpecialResource } from "../../game";

export const RESOURCE_ICON = {
  gold: Gem,
  manpower: UserPlus
} as const;

interface ResourceTagProps {
  resource: SpecialResource;
  showName?: boolean;
}

/** Small pill marking a province's special resource (Gold Lode / Muster Grounds). */
export function ResourceTag({ resource, showName = true }: ResourceTagProps) {
  const info = RESOURCE_INFO[resource];
  const Icon = RESOURCE_ICON[resource];
  return (
    <span
      className={`resource-tag is-${resource}`}
      title={`${info.name} — build a ${info.buildingName}: ${info.short}. Destroyed if the province is captured.`}
    >
      <Icon size={11} strokeWidth={2.4} aria-hidden="true" />
      {showName ? <span>{info.name}</span> : null}
    </span>
  );
}
