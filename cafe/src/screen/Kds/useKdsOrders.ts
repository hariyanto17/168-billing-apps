import { useMemo, useCallback } from 'react';
import { Alert } from 'react-native';
import { useGetTodayOrdersByStatusQuery, useUpdateKitchenStatusMutation, ProductOrder } from '../../store/api/productOrderApi';
import { KdsStage } from './constants';

interface UseKdsOrdersReturn {
  pendingQuery: ReturnType<typeof useGetTodayOrdersByStatusQuery>;
  preparingQuery: ReturnType<typeof useGetTodayOrdersByStatusQuery>;
  readyQuery: ReturnType<typeof useGetTodayOrdersByStatusQuery>;
  isLoading: boolean;
  apiOrders: ProductOrder[];
  refetch: () => void;
}

export const useKdsOrders = (): UseKdsOrdersReturn => {
  const pendingQuery = useGetTodayOrdersByStatusQuery('pending', { pollingInterval: 3000 });
  const preparingQuery = useGetTodayOrdersByStatusQuery('preparing', { pollingInterval: 3000 });
  const readyQuery = useGetTodayOrdersByStatusQuery('ready', { pollingInterval: 3000 });

  console.log('[KDS] pendingQuery:', pendingQuery.data);
  console.log('[KDS] preparingQuery:', preparingQuery.data);
  console.log('[KDS] readyQuery:', readyQuery.data);
  console.log('[KDS] pendingQuery error:', pendingQuery.error);
  console.log('[KDS] preparingQuery error:', preparingQuery.error);
  console.log('[KDS] readyQuery error:', readyQuery.error);

  const isLoading = pendingQuery.isLoading || preparingQuery.isLoading || readyQuery.isLoading;

  const apiOrders = useMemo(() => {
    const orders: ProductOrder[] = [];
    if (pendingQuery.data?.data) orders.push(...pendingQuery.data.data);
    if (preparingQuery.data?.data) orders.push(...preparingQuery.data.data);
    if (readyQuery.data?.data) orders.push(...readyQuery.data.data);
    return orders;
  }, [pendingQuery.data, preparingQuery.data, readyQuery.data]);

  const refetch = useCallback(() => {
    pendingQuery.refetch();
    preparingQuery.refetch();
    readyQuery.refetch();
  }, [pendingQuery.refetch, preparingQuery.refetch, readyQuery.refetch]);

  return { pendingQuery, preparingQuery, readyQuery, isLoading, apiOrders, refetch };
};

interface UseKdsActionsProps {
  updateKitchenStatus: ReturnType<typeof useUpdateKitchenStatusMutation>[0];
  refetch: () => void;
}

interface KdsActionHandlers {
  handleMove: (orderId: string, kitchenId: string, nextStage: KdsStage) => Promise<void>;
  handleCancel: (orderId: string, kitchenId: string) => Promise<void>;
  handleComplete: (orderId: string, kitchenId: string) => Promise<void>;
}

export const useKdsActions = ({
  updateKitchenStatus,
  refetch,
}: UseKdsActionsProps): KdsActionHandlers => {
  const handleMove = useCallback(async (orderId: string, kitchenId: string, nextStage: KdsStage) => {
    try {
      await updateKitchenStatus({ orderId, kitchenId, status: nextStage }).unwrap();
      refetch();
    } catch (error) {
      Alert.alert('Error', 'Gagal mengubah status order');
    }
  }, [updateKitchenStatus, refetch]);

  const handleCancel = useCallback(async (orderId: string, kitchenId: string) => {
    Alert.alert('Batalkan Pesanan', 'Apakah Anda yakin ingin membatalkan pesanan ini?', [
      { text: 'Tidak', style: 'cancel' },
      {
        text: 'Ya',
        style: 'destructive',
        onPress: async () => {
          try {
            await updateKitchenStatus({ orderId, kitchenId, status: 'cancelled' }).unwrap();
            refetch();
          } catch (error) {
            Alert.alert('Error', 'Gagal membatalkan pesanan');
          }
        },
      },
    ]);
  }, [updateKitchenStatus, refetch]);

  const handleComplete = useCallback(async (orderId: string, kitchenId: string) => {
    try {
      await updateKitchenStatus({ orderId, kitchenId, status: 'completed' }).unwrap();
      refetch();
    } catch (error) {
      Alert.alert('Error', 'Gagal menyelesaikan pesanan');
    }
  }, [updateKitchenStatus, refetch]);

  return { handleMove, handleCancel, handleComplete };
};
