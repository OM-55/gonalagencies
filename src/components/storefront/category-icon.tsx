import {
  AirVent,
  Fan,
  Package,
  Refrigerator,
  Snowflake,
  Tv,
  WashingMachine,
  Wind,
} from "lucide-react";
import type { CategoryNavItem } from "@/lib/config/store";

export function CategoryIcon({
  iconKey,
  className = "h-6 w-6",
}: {
  iconKey: CategoryNavItem["iconKey"];
  className?: string;
}) {
  switch (iconKey) {
    case "refrigerator":
      return <Refrigerator className={className} aria-hidden="true" />;
    case "washing-machine":
      return <WashingMachine className={className} aria-hidden="true" />;
    case "air-conditioner":
      return <Snowflake className={className} aria-hidden="true" />;
    case "television":
      return <Tv className={className} aria-hidden="true" />;
    case "ceiling-fan":
      return <Fan className={className} aria-hidden="true" />;
    case "table-fan":
      return <Wind className={className} aria-hidden="true" />;
    case "air-cooler":
      return <AirVent className={className} aria-hidden="true" />;
    default:
      return <Package className={className} aria-hidden="true" />;
  }
}
