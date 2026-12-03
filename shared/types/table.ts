// Only initialized VIP-2 tables can be transfer targets.
export function getValidTransferTargets(
    fromTable: Table,
    allTables?: Table[]
): Table[] {
    if (fromTable.type !== 'vip2' || !Array.isArray(allTables)) return [];

    return allTables
        .filter((table) => table.type === 'vip2' && table.id !== fromTable.id)
        .sort((a, b) => a.switch - b.switch);
}
import { PlayInLocation } from "./common";
import { PricingTier } from "./pricingTier";

export interface Table {
    id: string;
    name: string;
    switch: number;
    type: PlayInLocation
    createdAt: string;
    updatedAt: string;
    pricingTiers: PricingTier[];
}
