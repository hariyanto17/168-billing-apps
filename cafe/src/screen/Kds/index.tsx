import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { useSelector } from 'react-redux';
import { useUpdateOrderStatusMutation, ProductOrder } from '../../store/api/productOrderApi';
import { RootState } from '../../store';
import { styles } from './styles';
import useSocket from '../../hooks/useSocket';
import { VIP1_BASE_URL } from '../../constant';
import { KdsStage, STAGES, STAGE_LABELS, getNextStage, getPrevStage } from './constants';
import { KdsCard } from './KdsCard';
import { useKdsOrders, useKdsActions } from './useKdsOrders';

export const KdsScreen: React.FC = () => {
  const colorScheme = useColorScheme();
  const isDarkMode = colorScheme === 'dark';
  const auth = useSelector((state: RootState) => state.auth);

  // Get screen dimensions for dynamic column width
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription.remove();
  }, []);

  // Calculate column width: (screen width - padding) / number of stages
  const columnWidth = Math.max(160, Math.min(280, Math.floor((screenWidth - 32 - (STAGES.length - 1) * 12) / STAGES.length)));

  // Socket connection
  const { socket, isSocketConnected } = useSocket(VIP1_BASE_URL);

  // Fetch orders
  const { isLoading, apiOrders, refetch } = useKdsOrders();
  const [updateOrderStatus] = useUpdateOrderStatusMutation();

  const [stageById, setStageById] = useState<Record<string, KdsStage>>({});
  const [allOrders, setAllOrders] = useState<ProductOrder[]>([]);

  // Combine API orders with local state
  const allProductOrders = useMemo(() => {
    const orders = apiOrders.length > 0 ? apiOrders : allOrders;
    return orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');
  }, [apiOrders, allOrders]);

  // Initialize stage from product order data
  useEffect(() => {
    if (allProductOrders.length > 0) {
      setStageById(prev => {
        const next: Record<string, KdsStage> = {};
        allProductOrders.forEach(order => {
          const existing = prev[order.id];
          next[order.id] = (order.status || existing || 'pending') as KdsStage;
        });
        return next;
      });
    }
  }, [allProductOrders]);

  // Listen to socket events
  useEffect(() => {
    if (!socket) return;

    socket.on('new_product_order', (order: ProductOrder) => {
      console.log('[KDS] New order received:', order);
      setAllOrders(prev => {
        const exists = prev.some(o => o.id === order.id);
        if (exists) return prev;
        return [order, ...prev];
      });
      refetch();
    });

    socket.on('product_order_updated', (order: ProductOrder) => {
      console.log('[KDS] Order updated:', order);
      setAllOrders(prev => {
        const index = prev.findIndex(o => o.id === order.id);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = order;
          return updated;
        }
        return prev;
      });

      const validStatus = order.status as KdsStage;
      if (STAGES.includes(validStatus)) {
        setStageById(prev => ({ ...prev, [order.id]: validStatus }));
      }
      refetch();
    });

    return () => {
      socket.off('new_product_order');
      socket.off('product_order_updated');
    };
  }, [socket, refetch]);

  // Action handlers
  const { handleMove, handleCancel, handleComplete } = useKdsActions({
    updateOrderStatus,
    refetch,
    allOrders,
    setAllOrders,
    setStageById,
  });

  if (isLoading && allProductOrders.length === 0) {
    return (
      <View style={[styles.container, styles.centerContent, isDarkMode && styles.containerDark]}>
        <ActivityIndicator size="large" color="#3B82F6" />
        {!isSocketConnected && <Text style={[styles.textMutedDark, { marginTop: 8 }]}>Menghubungkan ke server...</Text>}
      </View>
    );
  }

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      {/* Connection Status */}


      <View style={styles.header}>
        <View>
          <Text style={[styles.title, isDarkMode && styles.textDark]}>KDS</Text>
          <Text style={[styles.subtitle, isDarkMode && styles.textMutedDark]}>Geser kartu untuk pindah status</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {isSocketConnected && (
            <View style={[styles.connectionStatus, { backgroundColor: '#22C55E' }]}>
              <Text style={styles.connectionStatusText}>🟢 Terhubung</Text>
            </View>
          )}
          <TouchableOpacity style={[styles.refreshButton, isDarkMode && styles.refreshButtonDark]} onPress={refetch}>
            <Text style={styles.refreshText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        removeClippedSubviews={false}
        nestedScrollEnabled={true}
        contentContainerStyle={styles.scrollContentContainer}
      >
        <View style={styles.board} collapsable={false} pointerEvents="box-none">
          {STAGES.map(stage => {
            const stageOrders = allProductOrders.filter(order => stageById[order.id] === stage);

            return (
              <View
                key={stage}
                style={[styles.column, isDarkMode && styles.columnDark, { width: columnWidth }]}
                collapsable={false}
                pointerEvents="box-none"
              >
                <Text style={[styles.columnTitle, isDarkMode && styles.textDark]}>
                  {STAGE_LABELS[stage]} ({stageOrders.length})
                </Text>
                <ScrollView
                  contentContainerStyle={styles.columnContent}
                  showsVerticalScrollIndicator={false}
                  removeClippedSubviews={false}
                  nestedScrollEnabled={true}
                  scrollEnabled={true}
                >
                  {stageOrders.map(order => (
                    <KdsCard
                      key={order.id}
                      productOrder={order}
                      stage={stage}
                      isDarkMode={isDarkMode}
                      onMove={handleMove}
                      onCancel={handleCancel}
                      onComplete={handleComplete}
                      getNextStage={getNextStage}
                      getPrevStage={getPrevStage}
                    />
                  ))}
                  {stageOrders.length === 0 && (
                    <Text style={[styles.emptyText, isDarkMode && styles.textMutedDark]}>Kosong</Text>
                  )}
                </ScrollView>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};

export default KdsScreen;
