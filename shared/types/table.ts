import { PricingTier } from "./pricingTier";

// Only initialized tables can be transfer targets.
export function getValidTransferTargets(
    fromTable: Table,
    allTables?: Table[]
): Table[] {
    if (!Array.isArray(allTables)) return [];

    return allTables
        .filter((table) => table.id !== fromTable.id)
        .sort((a, b) => a.switch - b.switch);
}

export interface Table {
    id: string;
    name: string;
    switch: number;
    createdAt: string;
    updatedAt: string;
    pricingTiers: PricingTier[];
    isActive?: boolean;
    customerName?: string | null;
    paymentOption?: "now" | "later" | null;
}
