import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import React, { useState, useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
import { useUpdateOrderStatusMutation, useUpdateKitchenStatusMutation, ProductOrder } from '../../store/api/productOrderApi'
import { RootState } from '../../store'
import { getScaledFontSize, getScaledGap, VIP1_BASE_URL } from '../../constant'
import useSocket from '../../hooks/useSocket'
import { useKdsOrders } from '../Kds/useKdsOrders'
import { playNewOrderVibration, playOrderReadySound } from '../../audio'

const Waiters = () => {
    const { width: screenWidth } = useWindowDimensions()
    const isTablet = screenWidth >= 768
    const numColumns = isTablet ? 2 : 1

    const [refreshing, setRefreshing] = useState(false)
    const settings = useSelector((state: RootState) => state.settings)
    const isDarkMode = settings.colorPreference === 'dark'
    const fontSize = settings.fontSize

    const scaledTitleSize = getScaledFontSize(22, fontSize)
    const scaledRefreshTextSize = getScaledFontSize(14, fontSize)
    const scaledTableNameSize = getScaledFontSize(14, fontSize)
    const scaledInfoLabelSize = getScaledFontSize(11, fontSize)
    const scaledItemNameSize = getScaledFontSize(12, fontSize)
    const scaledNoteTextSize = getScaledFontSize(11, fontSize)
    const scaledTotalAmountSize = getScaledFontSize(14, fontSize)
    const scaledButtonTextSize = getScaledFontSize(10, fontSize)
    const scaledCardPadding = getScaledGap('lg', fontSize)
    const scaledRowGap = getScaledGap('sm', fontSize)

    // Use KDS hook to get all orders (pending, preparing, ready, completed, cancelled)
    const { isLoading, apiOrders, refetch } = useKdsOrders()
    const [updateOrderStatus] = useUpdateOrderStatusMutation()
    const [updateKitchenStatus] = useUpdateKitchenStatusMutation()
    const [processingId, setProcessingId] = useState<string | null>(null)

    const { socket, isSocketConnected } = useSocket(VIP1_BASE_URL);

    type KitchenGroupKey = `${string}-${string}`
    const prevReadyKitchenGroupsRef = useRef<Set<KitchenGroupKey>>(new Set())

    useEffect(() => {
        const currentReadyKitchenGroups = new Set<KitchenGroupKey>()

        apiOrders.forEach(order => {
            order.kitchenGroups?.forEach(group => {
                if (group.status === 'ready') {
                    currentReadyKitchenGroups.add(`${order.id}-${group.kitchenId}`)
                }
            })
        })

        const newReadyKitchenGroups = [...currentReadyKitchenGroups].filter(
            key => !prevReadyKitchenGroupsRef.current.has(key as KitchenGroupKey)
        )

        if (newReadyKitchenGroups.length > 0) {
            playNewOrderVibration();
            playOrderReadySound()
        }

        prevReadyKitchenGroupsRef.current = currentReadyKitchenGroups
    }, [apiOrders])

    const handleRefresh = async () => {
        setRefreshing(true)
        await refetch()
        setRefreshing(false)
    }

    // Socket listeners
    useEffect(() => {
        if (!socket) return
        console.log('[Waiters] Setting up socket listeners');

        const handleNewOrder = (_order: ProductOrder) => {
            console.log('[Waiters] Received new_product_order:', _order);
            refetch()
        }

        const handleOrderUpdated = (_order: ProductOrder) => {
            console.log('[Waiters] Received product_order_updated:', _order);
            console.log('update')
            refetch()
        }

        socket.on('new_product_order', handleNewOrder)
        socket.on('product_order_updated', handleOrderUpdated)

        return () => {
            console.log('[Waiters] Removing socket listeners');
            socket.off('new_product_order', handleNewOrder)
            socket.off('product_order_updated', handleOrderUpdated)
        }
    }, [socket, refetch])

    // Filter orders: only show orders that have at least one kitchenGroup with status 'ready' or 'completed'
    const displayOrders = apiOrders.filter((order: ProductOrder) => {
        if (!order.kitchenGroups || order.kitchenGroups.length === 0) return false
        return order.kitchenGroups.some((group) => group.status === 'ready' || group.status === 'completed')
    })

    const handleComplete = async (order: ProductOrder) => {
        try {
            setProcessingId(order.id)

            const readyKitchenGroups = (order.kitchenGroups || []).filter(
                (group) => group.status === 'ready'
            )

            for (const group of readyKitchenGroups) {
                await updateKitchenStatus({
                    orderId: order.id,
                    kitchenId: group.kitchenId,
                    status: 'completed',
                }).unwrap()
            }

            refetch()
        } catch (error) {
            console.error('Failed to update order status:', error)
            Alert.alert('Error', 'Gagal menyelesaikan pesanan')
        } finally {
            setProcessingId(null)
        }
    }

    const handlePrint = async (orderId: string) => {
        try {
            setProcessingId(orderId)

            const response = await fetch(`${VIP1_BASE_URL}/api/printer/cafe`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ id: orderId }),
            })

            if (!response.ok) {
                throw new Error(`Printer API error: ${response.status}`)
            }

            const result = await response.json()
            console.log('Print success:', result)
            Alert.alert('Berhasil', 'Struk berhasil dikirim ke printer')
        } catch (error) {
            console.error('Failed to print order:', error)
            Alert.alert('Error', 'Gagal mencetak struk. Periksa koneksi printer.')
        } finally {
            setProcessingId(null)
        }
    }

    const formatDateTime = (dateString: string) => {
        const date = new Date(dateString)
        const day = date.getDate()
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des']
        const month = monthNames[date.getMonth()]
        const year = date.getFullYear()
        const hours = String(date.getHours()).padStart(2, '0')
        const minutes = String(date.getMinutes()).padStart(2, '0')
        return `${day} ${month} ${year}, ${hours}:${minutes}`
    }

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount)

    // Get status label and color for kitchen group
    const getKitchenStatusInfo = (status: string) => {
        switch (status) {
            case 'pending':
                return { label: 'Menunggu', color: '#6B7280', bgColor: '#F3F4F6', darkBgColor: '#374151' }
            case 'preparing':
                return { label: 'Disiapkan', color: '#D97706', bgColor: '#FEF3C7', darkBgColor: '#78350F' }
            case 'ready':
                return { label: 'Siap Diantar', color: '#059669', bgColor: '#D1FAE5', darkBgColor: '#065F46' }
            case 'completed':
                return { label: 'Selesai', color: '#6B7280', bgColor: '#E5E7EB', darkBgColor: '#374151' }
            case 'cancelled':
                return { label: 'Dibatalkan', color: '#DC2626', bgColor: '#FEE2E2', darkBgColor: '#991B1B' }
            default:
                return { label: status, color: '#6B7280', bgColor: '#F3F4F6', darkBgColor: '#374151' }
        }
    }

    const renderOrderCard = ({ item }: { item: ProductOrder }) => {
        const tableName = item.tableName || item.table?.name || '-'

        // Flatten all kitchen groups with their items
        const allKitchenItems = (item.kitchenGroups || []).flatMap(group =>
            group.items.map(orderItem => ({
                ...orderItem,
                kitchenName: group.kitchenName,
                kitchenStatus: group.status,
            }))
        )

        // Group items by kitchen status
        const itemsByStatus = allKitchenItems.reduce((acc, kitchenItem) => {
            if (!acc[kitchenItem.kitchenStatus]) {
                acc[kitchenItem.kitchenStatus] = []
            }
            acc[kitchenItem.kitchenStatus].push(kitchenItem)
            return acc
        }, {} as Record<string, typeof allKitchenItems>)

        const statusOrder = ['ready', 'preparing', 'pending', 'completed', 'cancelled']
        const sortedStatuses = Object.keys(itemsByStatus).sort((a, b) => {
            return statusOrder.indexOf(a) - statusOrder.indexOf(b)
        })

        return (
            <View style={[styles.card, isTablet && styles.cardTablet, isDarkMode && styles.cardDark]}>
                <View style={styles.cardHeader}>
                    <View style={styles.headerLeft}>
                        <Text style={[styles.tableName, isDarkMode && styles.textDark, { fontSize: scaledTableNameSize }]}>{tableName.toUpperCase()}</Text>
                        <Text style={[styles.cardTime, isDarkMode && styles.textMutedDark, { fontSize: scaledRefreshTextSize }]}>
                            {formatDateTime(item.createdAt)}
                        </Text>
                        {item.customerName && (
                            <Text style={[styles.customerName, isDarkMode && styles.textMutedDark, { fontSize: scaledInfoLabelSize }]}>
                                {item.customerName}
                            </Text>
                        )}
                    </View>
                    {item.kitchenGroups && item.kitchenGroups.length > 0 && (
                        <View style={styles.kitchenStatusContainer}>
                            {item.kitchenGroups.map((group, idx) => {
                                const statusInfo = getKitchenStatusInfo(group.status)
                                return (
                                    <View
                                        key={group.kitchenId || idx}
                                        style={[
                                            styles.kitchenBadge,
                                            {
                                                backgroundColor: isDarkMode ? statusInfo.darkBgColor : statusInfo.bgColor,
                                                borderColor: statusInfo.color
                                            }
                                        ]}
                                    >
                                        <Text style={[
                                            styles.kitchenBadgeText,
                                            { color: statusInfo.color }
                                        ]}>
                                            {group.kitchenName}: {statusInfo.label}
                                        </Text>
                                    </View>
                                )
                            })}
                        </View>
                    )}
                </View>

                {item.note && (
                    <View style={[styles.noteContainer, isDarkMode && styles.noteContainerDark, { padding: scaledCardPadding }]}>
                        <Text style={[styles.noteText, isDarkMode && styles.textMutedDark, { fontSize: scaledNoteTextSize }]}>
                            Catatan: {item.note}
                        </Text>
                    </View>
                )}

                {/* Show items grouped by kitchen status */}
                {sortedStatuses.map(status => {
                    const statusInfo = getKitchenStatusInfo(status)
                    const items = itemsByStatus[status]

                    return (
                        <View key={status} style={styles.statusSection}>
                            <View style={[styles.statusHeader, { borderBottomColor: statusInfo.color }]}>
                                <View style={[styles.statusIndicator, { backgroundColor: statusInfo.color }]} />
                                <Text style={[styles.statusLabel, { color: statusInfo.color }]}>
                                    {statusInfo.label} ({items.length})
                                </Text>
                            </View>
                            <View style={[styles.itemsList, { gap: scaledRowGap }]}>
                                {items.map((orderItem, idx) => (
                                    <View key={orderItem.id || idx} style={styles.itemRow}>
                                        <Text style={[
                                            styles.itemName,
                                            isDarkMode && styles.textDark,
                                            status === 'completed' && styles.itemCompleted,
                                            { fontSize: scaledItemNameSize }
                                        ]} numberOfLines={2}>
                                            {orderItem.product?.name}
                                            <Text style={[styles.kitchenLabel, isDarkMode && styles.kitchenLabelDark]}>
                                                {' '}({orderItem.kitchenName})
                                            </Text>
                                        </Text>
                                        <Text style={[
                                            styles.itemQty,
                                            isDarkMode && styles.textMutedDark,
                                            status === 'completed' && styles.itemCompleted,
                                            { fontSize: scaledItemNameSize }
                                        ]}>x{orderItem.quantity}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    )
                })}

                <View style={styles.cardFooter}>
                    <Text style={[styles.totalAmount, isDarkMode && styles.textDark, { fontSize: scaledTotalAmountSize }]}>
                        {formatCurrency(item.totalAmount)}
                    </Text>
                    <View style={styles.cardFooterButtons}>
                        <TouchableOpacity
                            onPress={() => handlePrint(item.id)}
                            disabled={processingId === item.id}
                            style={[styles.printButton, isDarkMode && styles.printButtonDark, { paddingVertical: Math.max(6, scaledRowGap / 2) }]}
                        >
                            <Text style={[styles.printButtonText, isDarkMode && styles.printButtonTextDark, { fontSize: scaledButtonTextSize }]}>
                                🖨️ Print
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => handleComplete(item)}
                            disabled={processingId === item.id || !(item.kitchenGroups?.some(g => g.status === 'ready'))}
                            style={[
                                styles.completeButton,
                                isDarkMode && styles.completeButtonDark,
                                (item.status === 'completed' || item.status === 'cancelled') && styles.buttonDisabled,
                                { paddingVertical: Math.max(6, scaledRowGap / 2) }
                            ]}
                        >
                            {processingId === item.id ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <Text style={[styles.completeButtonText, { fontSize: scaledButtonTextSize }]}>
                                    {item.status === 'completed' ? '✓ Selesai' : '✓ Selesai Diantar'}
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        )
    }

    if (isLoading && apiOrders.length === 0) {
        return (
            <View style={[styles.container, isDarkMode && styles.containerDark]}>
                <ActivityIndicator size="large" color="#3B82F6" />
                {!isSocketConnected && (
                    <Text style={[styles.emptyText, styles.loadingText]}>Menghubungkan ke server...</Text>
                )}
            </View>
        )
    }

    return (
        <SafeAreaView style={[styles.container, isDarkMode && styles.containerDark]} edges={['top']}>
            <View style={[styles.contentContainer, isTablet && styles.contentContainerTablet]}>
                <View style={[styles.header, { gap: scaledRowGap }]}>
                    <View>
                        <Text style={[styles.title, isDarkMode && styles.textDark, { fontSize: scaledTitleSize }]}>
                            Semua Pesanan
                        </Text>
                        <Text style={[styles.subtitle, isDarkMode && styles.textMutedDark, { fontSize: scaledInfoLabelSize }]}>
                            {displayOrders.length} pesanan siap diantar
                        </Text>
                    </View>
                    <View style={styles.headerRightContainer}>
                        {isSocketConnected && (
                            <View style={styles.connectionStatus}>
                                <Text style={styles.connectionStatusText}>🟢 Terhubung</Text>
                            </View>
                        )}
                        <TouchableOpacity onPress={handleRefresh} style={[styles.refreshButton, isDarkMode && styles.refreshButtonDark, { paddingVertical: Math.max(6, scaledRowGap / 2) }]}>
                            <Text style={[styles.refreshText, isDarkMode && styles.refreshTextDark, { fontSize: scaledRefreshTextSize }]}>
                                {refreshing ? '...' : '↻'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <FlatList
                    data={displayOrders}
                    keyExtractor={(item) => item.id}
                    renderItem={renderOrderCard}
                    numColumns={numColumns}
                    columnWrapperStyle={numColumns > 1 ? styles.columnWrapper : undefined}
                    contentContainerStyle={[styles.listContent, isTablet && styles.listContentTablet]}
                    showsVerticalScrollIndicator={false}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Text style={[styles.emptyText, isDarkMode && styles.textMutedDark, { fontSize: scaledInfoLabelSize }]}>
                                Tidak ada pesanan siap diantar
                            </Text>
                        </View>
                    }
                />
            </View>
        </SafeAreaView>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F9FAFB',
        padding: 16,
        paddingBottom: 12,
    },
    containerDark: {
        backgroundColor: '#020202',
    },
    contentContainer: {
        flex: 1,
    },
    contentContainerTablet: {
        maxWidth: 1200,
        alignSelf: 'center',
        width: '100%',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    headerRightContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: '#111827',
    },
    subtitle: {
        fontSize: 12,
        color: '#6B7280',
        marginTop: 2,
    },
    refreshButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        backgroundColor: '#E5E7EB',
    },
    refreshButtonDark: {
        backgroundColor: '#111827',
    },
    refreshText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#2563EB',
    },
    refreshTextDark: {
        color: '#60A5FA',
    },
    connectionStatus: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        backgroundColor: '#22C55E',
    },
    connectionStatusText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    listContent: {
        paddingBottom: 16,
    },
    listContentTablet: {
        paddingHorizontal: 12,
    },
    columnWrapper: {
        flexDirection: 'row',
        justifyContent: 'flex-start',
        gap: 12,
        marginBottom: 12,
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    cardTablet: {
        flex: 1,
        flexBasis: '48%',
        maxWidth: '48%',
        minWidth: 0,
    },
    cardDark: {
        backgroundColor: '#111827',
        borderColor: '#374151',
    },
    cardHeader: {
        marginBottom: 12,
    },
    headerLeft: {
        marginBottom: 8,
    },
    tableName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 2,
    },
    cardTime: {
        fontSize: 12,
        color: '#6B7280',
    },
    customerName: {
        fontSize: 11,
        color: '#6B7280',
        marginTop: 2,
    },
    kitchenStatusContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    kitchenBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
    },
    kitchenBadgeText: {
        fontSize: 10,
        fontWeight: '600',
    },
    statusSection: {
        marginBottom: 8,
    },
    statusHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 2,
        paddingBottom: 4,
        marginBottom: 6,
    },
    statusIndicator: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 6,
    },
    statusLabel: {
        fontSize: 11,
        fontWeight: '600',
    },
    itemsList: {
        gap: 4,
        marginBottom: 8,
    },
    itemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    itemName: {
        fontSize: 12,
        color: '#111827',
        flex: 1,
    },
    kitchenLabel: {
        fontSize: 10,
        color: '#6B7280',
        fontStyle: 'italic',
    },
    kitchenLabelDark: {
        color: '#9CA3AF',
    },
    itemQty: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6B7280',
        marginLeft: 8,
    },
    itemCompleted: {
        textDecorationLine: 'line-through',
        color: '#9CA3AF',
    },
    noteContainer: {
        backgroundColor: '#F3F4F6',
        padding: 8,
        borderRadius: 8,
        marginBottom: 8,
    },
    noteContainerDark: {
        backgroundColor: '#1F2937',
    },
    noteText: {
        fontSize: 11,
        color: '#6B7280',
        fontStyle: 'italic',
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#E5E7EB',
    },
    totalAmount: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
    },
    cardFooterButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    printButton: {
        backgroundColor: '#6B7280',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        minWidth: 60,
        alignItems: 'center',
    },
    printButtonDark: {
        backgroundColor: '#4B5563',
    },
    printButtonText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    printButtonTextDark: {
        color: '#FFFFFF',
    },
    completeButton: {
        backgroundColor: '#10B981',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        minWidth: 60,
        alignItems: 'center',
    },
    completeButtonDark: {
        backgroundColor: '#059669',
    },
    buttonDisabled: {
        backgroundColor: '#9CA3AF',
        opacity: 0.6,
    },
    completeButtonText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingTop: 48,
    },
    emptyText: {
        fontSize: 14,
        color: '#9CA3AF',
    },
    textDark: {
        color: '#F9FAFB',
    },
    textMutedDark: {
        color: '#9CA3AF',
    },
    loadingText: {
        marginTop: 8,
    },
})

export default Waiters
