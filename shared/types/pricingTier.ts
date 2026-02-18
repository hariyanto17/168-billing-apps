
export interface PricingTier {
    from: string; // e.g., "10:00"
    to: string;   // e.g., "18:00"
    price: number;
}