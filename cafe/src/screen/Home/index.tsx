import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import React, { useState } from 'react'
import { useSelector } from 'react-redux'
import { useGetOrdersByStatusQuery, useSyncProductOrderMutation } from '../../store/api/productOrderApi'
import { ProductOrder } from '../../store/api/productOrderApi'
import { RootState } from '../../store'
import { getKitchenColor, getScaledFontSize, getScaledGap, VIP1_BASE_URL } from '../../constant'

const Home = () => {
    const { width: screenWidth } = useWindowDimensions()
    const isTablet = screenWidth >= 768
    const numColumns = isTablet ? 3 : 1
    
    const [refreshing, setRefreshing] = useState(false)
    const settings = useSelector((state: RootState) => state.settings)
    const isDarkMode = settings.colorPreference === 'dark'
    const fontSize = settings.fontSize

    const scaledTitleSize = getScaledFontSize(22, fontSize)
    const scaledRefreshTextSize = getScaledFontSize(14, fontSize)
    const scaledTableNameSize = getScaledFontSize(14, fontSize)
    const scaledCardTimeSize = getScaledFontSize(12, fontSize)
    const scaledInfoLabelSize = getScaledFontSize(11, fontSize)
    const scaledItemNameSize = getScaledFontSize(12, fontSize)
    const scaledNoteTextSize = getScaledFontSize(11, fontSize)
    const scaledTotalAmountSize = getScaledFontSize(14, fontSize)
    const scaledButtonTextSize = getScaledFontSize(10, fontSize)
    const scaledCardPadding = getScaledGap('lg', fontSize)
    const scaledRowGap = getScaledGap('sm', fontSize)

    const { data: completedOrders, refetch, isError, error } = useGetOrdersByStatusQuery('completed')
    const [syncProductOrder] = useSyncProductOrderMutation()
    const [syncingId, setSyncingId] = useState<string | null>(null)
    const [processingId, setProcessingId] = useState<string | null>(null)

    const handleRefresh = async () => {
        setRefreshing(true)
        await refetch()
        setRefreshing(false)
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

    const renderOrderCard = ({ item }: { item: ProductOrder }) => {
        const tableName = item.tableName || item.table?.name || '-'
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

        const handleSync = async () => {
            setSyncingId(item.id)
            try {
                await syncProductOrder(item.id).unwrap()
                refetch()
            } catch (error) {
                console.error('Failed to sync order:', error)
            } finally {
                setSyncingId(null)
            }
        }

        return (
            <View style={[styles.card, isTablet && styles.cardTablet, isDarkMode && styles.cardDark]}>
                <View style={styles.cardHeader}>
                    <Text style={[styles.tableName, isDarkMode && styles.textDark, { fontSize: scaledTableNameSize }]}>{tableName.toUpperCase()}</Text>
                    <Text style={[styles.cardTime, isDarkMode && styles.textMutedDark, { fontSize: scaledCardTimeSize }]}>{formatDateTime(item.createdAt)}</Text>
                </View>

                {item.paymentType && (
                    <View style={styles.paymentTypeRow}>
                        <Text style={[styles.paymentTypeLabel, isDarkMode && styles.textMutedDark, { fontSize: scaledInfoLabelSize }]}>Pembayaran: </Text>
                        <Text style={[styles.paymentTypeValue, isDarkMode && styles.textDark, { fontSize: scaledInfoLabelSize }]}>{item.paymentType}</Text>
                    </View>
                )}

                {item.orderItems && item.orderItems.length > 0 && (
                    <View style={[styles.itemsList, { gap: scaledRowGap }]}>
                        {item.orderItems.slice(0, 3).map((orderItem, index) => (
                            <View key={orderItem.id || index} style={styles.itemRow}>
                                <Text style={[styles.itemName, isDarkMode && styles.textDark, { fontSize: scaledItemNameSize }]} numberOfLines={2}>
                                    {orderItem.product?.name || orderItem.productId}
                                </Text>
                                <Text style={[styles.itemQty, isDarkMode && styles.textMutedDark, { fontSize: scaledItemNameSize }]}>x{orderItem.quantity}</Text>
                            </View>
                        ))}
                        {item.orderItems.length > 3 && (
                            <Text style={[styles.moreItems, isDarkMode && styles.textMutedDark, { fontSize: scaledInfoLabelSize }]}>+{item.orderItems.length - 3} item lagi</Text>
                        )}
                    </View>
                )}

                {item.note && (
                    <View style={[styles.noteContainer, isDarkMode && styles.noteContainerDark, { padding: scaledCardPadding }]}>
                        <Text style={[styles.noteText, isDarkMode && styles.textMutedDark, { fontSize: scaledNoteTextSize }]}>Catatan: {item.note}</Text>
                    </View>
                )}

                <View style={styles.cardFooter}>
                    <Text style={[styles.totalAmount, isDarkMode && styles.textDark, { fontSize: scaledTotalAmountSize }]}>{formatCurrency(item.totalAmount)}</Text>
                    <View style={styles.cardFooterButtons}>
                        <TouchableOpacity
                            onPress={() => handlePrint(item.id)}
                            disabled={processingId === item.id}
                            style={[styles.printButton, isDarkMode && styles.printButtonDark, { paddingVertical: Math.max(6, scaledRowGap / 2) }]}
                        >
                            {processingId === item.id ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <Text style={[styles.printButtonText, isDarkMode && styles.printButtonTextDark, { fontSize: scaledButtonTextSize }]}>🖨️ Print</Text>
                            )}
                        </TouchableOpacity>
                        {item.syncStatus === false ? (
                            <TouchableOpacity
                                onPress={handleSync}
                                disabled={syncingId === item.id}
                                style={[styles.syncButton, isDarkMode && styles.syncButtonDark, { paddingVertical: Math.max(6, scaledRowGap / 2) }]}
                            >
                                {syncingId === item.id ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={[styles.syncButtonText, isDarkMode && styles.syncButtonTextDark, { fontSize: scaledButtonTextSize }]}>Sync</Text>
                                )}
                            </TouchableOpacity>
                        ) : (
                            <View style={[styles.syncedBadge, isDarkMode && styles.syncedBadgeDark]}>
                                <Text style={[styles.syncedText, isDarkMode && styles.syncedTextDark, { fontSize: scaledButtonTextSize }]}>Synced</Text>
                            </View>
                        )}
                    </View>
                </View>
            </View>
        )
    }

    return (
        <SafeAreaView style={[styles.container, isDarkMode && styles.containerDark]} edges={['top']}>
            <View style={[styles.contentContainer, isTablet && styles.contentContainerTablet]}>
                <View style={[styles.header, { gap: scaledRowGap }] }>
                    <Text style={[styles.title, isDarkMode && styles.textDark, { fontSize: scaledTitleSize }]}>Riwayat Order</Text>
                    <TouchableOpacity onPress={handleRefresh} style={[styles.refreshButton, isDarkMode && styles.refreshButtonDark, { paddingVertical: Math.max(6, scaledRowGap / 2) }] }>
                        <Text style={[styles.refreshText, isDarkMode && styles.refreshTextDark, { fontSize: scaledRefreshTextSize }]}>{refreshing ? '...' : '↻'}</Text>
                    </TouchableOpacity>
                </View>

                <FlatList
                    data={completedOrders?.data || []}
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
                            <Text style={[styles.emptyText, isDarkMode && styles.textMutedDark, { fontSize: scaledInfoLabelSize }]}>Belum ada order selesai</Text>
                        </View>
                    }
                />
            </View>
        </SafeAreaView>
    )
}

export default Home

const styles = StyleSheet.create({
    container: {
        flex:1,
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
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: '#111827',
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
listContent: {
        paddingBottom: 16,
    },
    listContentTablet: {
        paddingHorizontal: 12,
    },
    listContentTabletWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingBottom: 16,
        justifyContent: 'flex-start',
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
        flexBasis: '32%',
        maxWidth: '32%',
        minWidth: 0,
    },
    cardDark: {
        backgroundColor: '#111827',
        borderColor: '#374151',
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    kitchenBadge: {
        backgroundColor: '#3B82F6',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    kitchenBadgeText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    cardTime: {
        fontSize: 12,
        color: '#6B7280',
    },
    tableName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 4,
    },
    paymentTypeRow: {
        flexDirection: 'row',
        marginBottom: 8,
    },
    paymentTypeLabel: {
        fontSize: 11,
        color: '#6B7280',
    },
    paymentTypeValue: {
        fontSize: 11,
        fontWeight: '600',
        color: '#111827',
    },
    itemsList: {
        gap: 4,
        marginBottom: 8,
    },
    itemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    itemName: {
        fontSize: 12,
        color: '#111827',
        flex: 1,
    },
    itemQty: {
        fontSize: 12,
        color: '#6B7280',
        marginLeft: 8,
    },
    moreItems: {
        fontSize: 11,
        color: '#6B7280',
        marginTop: 4,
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
    cardFooterButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    totalAmount: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
    },
    printButton: {
        backgroundColor: '#6B7280',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        minWidth: 50,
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
    syncButton: {
        backgroundColor: '#3B82F6',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
        minWidth: 50,
        alignItems: 'center',
    },
    syncButtonDark: {
        backgroundColor: '#60A5FA',
    },
    syncButtonText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    syncButtonTextDark: {
        color: '#FFFFFF',
    },
    syncedBadge: {
        backgroundColor: '#6B7280',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    syncedBadgeDark: {
        backgroundColor: '#4B5563',
    },
    syncedText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    syncedTextDark: {
        color: '#D1D5DB',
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
})