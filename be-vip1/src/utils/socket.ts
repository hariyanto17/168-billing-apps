import { Server } from 'socket.io';
import { Client } from 'pg';
import { prisma } from './prisma';

let io: Server | null = null;
let pgClient: Client | null = null;

// Helper to get start of today in local timezone (WITA)
const getStartOfToday = (): Date => {
    const now = new Date();
    // Add 8 hours for WITA timezone offset
    now.setHours(now.getHours() + 8);
    now.setHours(0, 0, 0, 0);
    // Subtract 8 hours to get back to UTC
    now.setHours(now.getHours() - 8);
    return now;
};

// Fetch today's pending orders
const fetchTodayPendingOrders = async () => {
    const startOfToday = getStartOfToday();

    return prisma.productOrder.findMany({
        where: {
            createdAt: {
                gte: startOfToday,
            },
            status: 'pending',
        },
        include: {
            table: true,
            orderItems: {
                include: {
                    product: true,
                },
            },
        },
        orderBy: {
            createdAt: 'desc',
        },
    });
};

// Fetch today's confirmed orders
const fetchTodayConfirmedOrders = async () => {
    const startOfToday = getStartOfToday();

    return prisma.productOrder.findMany({
        where: {
            createdAt: {
                gte: startOfToday,
            },
            status: 'confirmed',
        },
        include: {
            table: true,
            orderItems: {
                include: {
                    product: true,
                },
            },
        },
        orderBy: {
            createdAt: 'desc',
        },
    });
};

export const initializeSocket = (server: any): Server => {
    io = new Server(server, {
        cors: {
            origin: [
                "https://168-billing-apps.vercel.app",
                "https://api.168billiard.online",
                "http://192.168.1.13:3000",
                "http://192.168.1.57:3000",
                "http://192.168.1.57:5000",
                "http://192.168.1.39:3000",
                /^http:\/\/localhost:\d+$/,
            ],
            credentials: true,
        },
        transports: ["polling", "websocket"],  // Prioritize polling for better compatibility
        allowEIO3: true,
        pingInterval: 25000,   // Ping every 25 seconds
        pingTimeout: 20000,    // Wait 20 seconds for pong
        httpCompression: {
            threshold: 1024,     // Compress payloads larger than 1KB
        },
    });

    io.on('connection', async (socket) => {
        console.log(`📱 Client connected: ${socket.id}`);

        // Send today's pending orders when client connects
        const pendingOrders = await fetchTodayPendingOrders();
        socket.emit('today_orders_pending', pendingOrders);

        // Send today's confirmed orders when client connects
        const confirmedOrders = await fetchTodayConfirmedOrders();
        socket.emit('today_orders_confirmed', confirmedOrders);

        socket.on('disconnect', () => {
            console.log(`📱 Client disconnected: ${socket.id}`);
        });

        // Join room for specific table
        socket.on('join_table', (tableId: string) => {
            socket.join(`table_${tableId}`);
            console.log(`📱 Client ${socket.id} joined table_${tableId}`);
        });

        // Leave room
        socket.on('leave_table', (tableId: string) => {
            socket.leave(`table_${tableId}`);
            console.log(`📱 Client ${socket.id} left table_${tableId}`);
        });
    });

    // Initialize PostgreSQL LISTEN
    initializePgListen();

    return io;
};

const initializePgListen = async () => {
    try {
        pgClient = new Client({
            connectionString: process.env.DATABASE_URL || "postgresql://postgres:password@127.0.0.1:5432/billiard_kasir",
        });

        await pgClient.connect();
        console.log('🔌 PostgreSQL connection for LISTEN established');

        // Listen for product_order events
        await pgClient.query('LISTEN product_order_event');

        pgClient.on('notification', async (msg) => {
            if (msg.channel === 'product_order_event') {
                const data = JSON.parse(msg.payload || '{}');
                console.log('📡 Received product_order event:', data);

                // Fetch today's pending and confirmed orders
                const pendingOrders = await fetchTodayPendingOrders();
                const confirmedOrders = await fetchTodayConfirmedOrders();
                console.log(`📊 Found ${pendingOrders.length} pending, ${confirmedOrders.length} confirmed orders today`);

                // Emit to all connected clients
                if (io) {
                    io.emit('new_product_order', data);
                    io.emit('today_orders_pending', pendingOrders);
                    io.emit('today_orders_confirmed', confirmedOrders);

                    // Also emit to specific table room if tableId exists
                    if (data.tableId) {
                        io.to(`table_${data.tableId}`).emit('product_order_update', data);
                    }
                }
            }
        });

        pgClient.on('error', (err) => {
            console.error('❌ PostgreSQL LISTEN error:', err);
        });

    } catch (error) {
        console.error('❌ Failed to initialize PostgreSQL LISTEN:', error);
    }
};

export const getIO = (): Server | null => io;

// Helper function to emit custom events
export const emitToTable = (tableId: string, event: string, data: any) => {
    if (io) {
        io.to(`table_${tableId}`).emit(event, data);
    }
};

export const emitToAll = (event: string, data: any) => {
    if (io) {
        io.emit(event, data);
    }
};
