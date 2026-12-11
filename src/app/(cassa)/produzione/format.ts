import { formatQty, UNIT_LABELS, type CostUnit } from "@/lib/costs";

/** "1.250 g", "−9 g", "3 pz" */
export const formatAmount = (n: number, unit: CostUnit) =>
  `${formatQty(n).replace("-", "−")} ${UNIT_LABELS[unit]}`;
