import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSelector } from 'react-redux';
import { useUpdateKitchenStatusMutation, ProductOrder, KitchenGroup } from '../../store/api/productOrderApi';
import { RootState } from '../../store';
import { styles } from './styles';
import useSocket from '../../hooks/useSocket';
import { VIP1_BASE_URL } from '../../constant';
import { KdsStage, STAGES, STAGE_LABELS, getNextStage, getPrevStage } from './constants';
import { KdsCard } from './KdsCard';
import { useKdsOrders, useKdsActions } from './useKdsOrders';
import { playNewOrderSound } from '../../audio';

export const KdsScreen: React.FC = () => {
  const settings = useSelector((state: RootState) => state.settings);
  const isDarkMode = settings.colorPreference === 'dark';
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
  const [updateKitchenStatus] = useUpdateKitchenStatusMutation();

  const [stageById, setStageById] = useState<Record<string, KdsStage>>({});
  const [allOrders, setAllOrders] = useState<ProductOrder[]>([]);

  // Combine API orders with local state and flatten to kitchen groups
  const kdsItems = useMemo(() => {
    const items: Array<{ order: ProductOrder; group: KitchenGroup }> = [];
    const orders = apiOrders.length > 0 ? apiOrders : allOrders;
    
    orders.forEach(order => {
      // Filter out completed/cancelled orders
      if (order.status === 'completed' || order.status === 'cancelled') return;
      
      // If has kitchenGroups, map each group to an item
      if (order.kitchenGroups && order.kitchenGroups.length > 0) {
        order.kitchenGroups.forEach(group => {
          const status = group.status as string;
          if (status !== 'completed' && status !== 'cancelled') {
            items.push({ order, group });
          }
        });
      } 
      // Otherwise use orderItems as fallback
      else if (order.orderItems && order.orderItems.length > 0) {
        items.push({ order, group: null as any });
      }
    });
    
    return items;
  }, [apiOrders, allOrders]);

  // Initialize stage from kitchen groups
  useEffect(() => {
    if (kdsItems.length > 0) {
      setStageById(prev => {
        const next: Record<string, KdsStage> = {};
        kdsItems.forEach(({ order, group }) => {
          const itemId = group ? `${order.id}-${group.kitchenId}` : order.id;
          const status = group ? group.status : order.status;
          next[itemId] = (status || 'pending') as KdsStage;
        });
        return next;
      });
    }
  }, [kdsItems]);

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
      playNewOrderSound();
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
        const orderId = order.id;
        setStageById(prev => ({ ...prev, [orderId]: validStatus }));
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
    updateKitchenStatus,
    refetch,
  });

  if (isLoading && kdsItems.length === 0) {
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
            const stageItems = kdsItems.filter(({ order, group }) => {
              const itemId = group ? `${order.id}-${group.kitchenId}` : order.id;
              return stageById[itemId] === stage;
            });

            return (
              <View
                key={stage}
                style={[styles.column, isDarkMode && styles.columnDark, { width: columnWidth }]}
                collapsable={false}
                pointerEvents="box-none"
              >
                <Text style={[styles.columnTitle, isDarkMode && styles.textDark]}>
                  {STAGE_LABELS[stage]} ({stageItems.length})
                </Text>
                <ScrollView
                  contentContainerStyle={styles.columnContent}
                  showsVerticalScrollIndicator={false}
                  removeClippedSubviews={false}
                  nestedScrollEnabled={true}
                  scrollEnabled={true}
                >
                  {stageItems.map(({ order, group }, index) => {
                    const itemId = group ? `${order.id}-${group.kitchenId}` : order.id;
                    // Create a modified order with kitchen group's items
                    const orderWithItems = group 
                      ? { 
                          ...order, 
                          orderItems: group.items.map(item => ({
                            ...item,
                            productId: item.product?.name || '',
                          })), 
                          KitchenName: group.kitchenName,
                          tableName: order.tableName,
                        }
                      : order;
                    
                    return (
                      <KdsCard
                        key={itemId}
                        productOrder={orderWithItems as ProductOrder}
                        stage={stage}
                        isDarkMode={isDarkMode}
                        onMove={(po, ns) => {
                          setStageById(prev => ({ ...prev, [itemId]: ns }));
                          handleMove(order.id, group?.kitchenId || 'default', ns);
                        }}
                        onCancel={(po) => {
                          setStageById(prev => ({ ...prev, [itemId]: 'cancelled' }));
                          handleCancel(order.id, group?.kitchenId || 'default');
                        }}
                        onComplete={(po) => {
                          setStageById(prev => ({ ...prev, [itemId]: 'completed' }));
                          handleComplete(order.id, group?.kitchenId || 'default');
                        }}
                        getNextStage={getNextStage}
                        getPrevStage={getPrevStage}
                      />
                    );
                  })}
                  {stageItems.length === 0 && (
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
