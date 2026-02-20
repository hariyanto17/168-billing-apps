// Utility: get valid transfer targets for a table, based on PlayInLocation rules
// - VIP-1 can move to VIP-2
// - PS cannot move to VIP, VIP cannot move to VIP
export function getValidTransferTargets(
    fromTable: Table,
    allTables?: Table[]
): Table[] {
    if (!allTables || !Array.isArray(allTables)) return [];
    let filtered: Table[] = [];
    if (fromTable.type === 'ps') {
        // PS can only move to other PS tables
        filtered = allTables.filter(
            (t) => t.type === 'ps' && t.id !== fromTable.id
        );
        // Sort by switch number ascending
        return filtered.sort((a, b) => a.switch - b.switch);
    } else {
        // VIP-1 and VIP-2 can move to any VIP-1 or VIP-2 table (not PS)
        filtered = allTables.filter(
            (t) => t.type !== 'ps' && t.id !== fromTable.id
        );
        // VIP-1 first (switch 1-8), then VIP-2 (switch 1-3)
        return filtered.sort((a, b) => {
            if (a.type === b.type) {
                return a.switch - b.switch;
            }
            if (a.type === 'vip1' && b.type === 'vip2') return -1;
            if (a.type === 'vip2' && b.type === 'vip1') return 1;
            return 0;
        });
    }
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
