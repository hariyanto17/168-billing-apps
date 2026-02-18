import bcrypt from 'bcryptjs'
import { prisma } from '../../src/utils/prisma'
import { PlayInLocation, Role } from '../../src/generated/prisma/enums'


async function main() {
    console.log('Start seeding...')

    // 1. Seed Users (using upsert for idempotency)
    console.log('Seeding users...')
    const password = await bcrypt.hash('test123', 10)
    const adminUser = await prisma.user.upsert({
        where: { email: 'hari@gmail.com' },
        update: {
            password, // Update password in case it changes
        },
        create: {
            email: 'hari@gmail.com',
            name: 'Admin Hari',
            password,
            role: Role.admin,
            isActive: true,
        },
    })

    const employeeUser = await prisma.user.upsert({
        where: { email: 'hari@mail.com' },
        update: {
            password,
        },
        create: {
            email: 'hari@mail.com',
            name: 'Employee Hari',
            password,
            role: Role.employee,
            isActive: true,
        },
    })
    console.log(`  - Upserted user: ${adminUser.email} (admin)`)
    console.log(`  - Upserted user: ${employeeUser.email} (employee)`)

    // Clean up before seeding tables and prices to ensure clean state
    console.log('Cleaning up old table and pricing data...')
    await prisma.tablePricingTier.deleteMany({})
    await prisma.tables.deleteMany({})
    await prisma.pricingTier.deleteMany({})
    await prisma.promo.deleteMany({})
    console.log('  - Cleanup complete.')

    // 2. Seed Pricing Tiers
    console.log('Seeding pricing tiers...')
    const siangTier = await prisma.pricingTier.create({
        data: {
            name: 'Billiard Siang',
            fromHour: 10,
            toHour: 19,
            price: 25000,
        },
    })

    const malamTier = await prisma.pricingTier.create({
        data: {
            name: 'Billiard Malam',
            fromHour: 20,
            toHour: 3, // This implies overnight
            price: 35000,
        },
    })
    console.log(`  - Created pricing tier: ${siangTier.name}`)
    console.log(`  - Created pricing tier: ${malamTier.name}`)

    // 3. Seed Promos
    console.log('Seeding promos...')
    const promoSiang = await prisma.promo.create({
        data: {
            name: 'Promo 2+1 Billiard Siang',
            totalHour: 3,
            price: 50000,
        },
    })
    console.log(`  - Created promo: ${promoSiang.name}`)

    // 4. Seed Tables
    console.log('Seeding tables...')
    const tableTypes: PlayInLocation[] = ['ps', 'vip1', 'vip2']
    for (const type of tableTypes) {
        for (let i = 1; i <= 8; i++) {
            await prisma.tables.create({
                data: {
                    name: `${type.toUpperCase()}-${i}`,
                    switch: i,
                    type,
                },
            })
        }
    }
    console.log('  - Created 8 tables for each type (ps, vip1, vip2)')

    // 5. Relate Pricing Tiers to Tables (vip1 and vip2)
    console.log('Linking pricing tiers to tables...')
    const vipTables = await prisma.tables.findMany({
        where: {
            type: {
                in: ['vip1', 'vip2'],
            },
        },
    })

    const pricingTierIds = [siangTier.id, malamTier.id]
    let linkCount = 0

    for (const table of vipTables) {
        for (const tierId of pricingTierIds) {
            await prisma.tablePricingTier.create({
                data: {
                    tableId: table.id,
                    pricingTierId: tierId,
                },
            })
            linkCount++
        }
    }
    console.log(`  - Created ${linkCount} links between pricing tiers and tables.`)

    // 6. Relate Promos to Tables
    console.log('Linking promos to tables...')
    // Example: Link both promos only to vip1 and vip2 tables
    const promoIds = [promoSiang.id]
    let promoLinkCount = 0
    for (const table of vipTables) {
        for (const promoId of promoIds) {
            await prisma.tablePromo.create({
                data: {
                    tableId: table.id,
                    promoId: promoId,
                },
            })
            promoLinkCount++
        }
    }
    console.log(
        `  - Created ${promoLinkCount} links between promos and tables.`,
    )

    console.log('Seeding finished successfully.')
}

main()
    .catch((e) => {
        console.error('An error occurred during seeding:')
        console.error(e)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })