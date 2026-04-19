import { useEffect, useMemo, useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import { Alert } from 'react-native';
import { useGetTodayOrdersByStatusQuery, useUpdateOrderStatusMutation, ProductOrder } from '../../store/api/productOrderApi';
import { RootState } from '../../store';
import { KdsStage, STAGES } from './constants';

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
  updateOrderStatus: ReturnType<typeof useUpdateOrderStatusMutation>[0];
  refetch: () => void;
  allOrders: ProductOrder[];
  setAllOrders: React.Dispatch<React.SetStateAction<ProductOrder[]>>;
  setStageById: React.Dispatch<React.SetStateAction<Record<string, KdsStage>>>;
}

interface KdsActionHandlers {
  handleMove: (productOrder: ProductOrder, nextStage: KdsStage) => Promise<void>;
  handleCancel: (productOrder: ProductOrder) => Promise<void>;
  handleComplete: (productOrder: ProductOrder) => Promise<void>;
}

export const useKdsActions = ({
  updateOrderStatus,
  refetch,
  allOrders,
  setAllOrders,
  setStageById,
}: UseKdsActionsProps): KdsActionHandlers => {
  const handleMove = useCallback(async (productOrder: ProductOrder, nextStage: KdsStage) => {
    console.log('[KDS] handleMove - orderId:', productOrder.id, 'currentStatus:', productOrder.status, 'nextStage:', nextStage);
    setStageById(prev => ({ ...prev, [productOrder.id]: nextStage }));
    setAllOrders(prev => {
      const index = prev.findIndex(o => o.id === productOrder.id);
      if (index >= 0) {
        const updated = [...prev];
        updated[index] = { ...updated[index], status: nextStage };
        return updated;
      }
      return prev;
    });

    try {
      await updateOrderStatus({ id: productOrder.id, status: nextStage }).unwrap();
    } catch (error) {
      const revertedStatus = (productOrder.status || 'pending') as KdsStage;
      setStageById(prev => ({ ...prev, [productOrder.id]: revertedStatus }));
      setAllOrders(prev => {
        const index = prev.findIndex(o => o.id === productOrder.id);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = { ...updated[index], status: productOrder.status };
          return updated;
        }
        return prev;
      });
      Alert.alert('Error', 'Gagal mengubah status order');
    }
  }, [updateOrderStatus, setStageById, setAllOrders]);

  const handleCancel = useCallback(async (productOrder: ProductOrder) => {
    console.log('[KDS] handleCancel - orderId:', productOrder.id, 'status:', productOrder.status);
    Alert.alert('Batalkan Pesanan', 'Apakah Anda yakin ingin membatalkan pesanan ini?', [
      { text: 'Tidak', style: 'cancel' },
      {
        text: 'Ya',
        style: 'destructive',
        onPress: async () => {
          setStageById(prev => ({ ...prev, [productOrder.id]: 'cancelled' as KdsStage }));
          setAllOrders(prev => prev.filter(o => o.id !== productOrder.id));

          try {
            await updateOrderStatus({ id: productOrder.id, status: 'cancelled' }).unwrap();
            refetch();
          } catch (error) {
            setStageById(prev => ({ ...prev, [productOrder.id]: productOrder.status as KdsStage }));
            Alert.alert('Error', 'Gagal membatalkan pesanan');
          }
        },
      },
    ]);
  }, [updateOrderStatus, refetch, setStageById, setAllOrders]);

  const handleComplete = useCallback(async (productOrder: ProductOrder) => {
    setStageById(prev => ({ ...prev, [productOrder.id]: 'completed' as KdsStage }));
    setAllOrders(prev => prev.filter(o => o.id !== productOrder.id));

    try {
      await updateOrderStatus({ id: productOrder.id, status: 'completed' }).unwrap();
      refetch();
    } catch (error) {
      setStageById(prev => ({ ...prev, [productOrder.id]: productOrder.status as KdsStage }));
      Alert.alert('Error', 'Gagal menyelesaikan pesanan');
    }
  }, [updateOrderStatus, refetch, setStageById, setAllOrders]);

  return { handleMove, handleCancel, handleComplete };
};
