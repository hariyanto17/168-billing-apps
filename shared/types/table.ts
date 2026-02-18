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
