import { PricingTier, Tables } from "../../generated/prisma/client"


type TableDTO = Tables & {
    tablePricingTiers: {
        pricingTier: PricingTier
    }[]
}
export const getAllTablesDTO = (res: TableDTO[]) => {
    return res.map((data) => ({
        id: data.id,
        name: data.name,
        switch: data.switch,
        type: data.type,
        pricingTiers: data.tablePricingTiers.map((tpt) => ({
            id: tpt.pricingTier.id,
            name: tpt.pricingTier.name,
            fromHour: tpt.pricingTier.fromHour,
            toHour: tpt.pricingTier.toHour,
            price: tpt.pricingTier.price,
        }))
    }));
}