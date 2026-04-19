// Product Order Status - adapted to match backend
export type KdsStage = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export const STAGES: KdsStage[] = ['pending', 'preparing', 'ready'];

export const STAGE_LABELS: Record<KdsStage, string> = {
  pending: 'Order Masuk',
  preparing: 'Sedang Disiapkan',
  ready: 'Siap Diantar',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

export const getNextStage = (stage: KdsStage): KdsStage | null => {
  const index = STAGES.indexOf(stage);
  return index < STAGES.length - 1 ? STAGES[index + 1] : null;
};

export const getPrevStage = (stage: KdsStage): KdsStage | null => {
  const index = STAGES.indexOf(stage);
  return index > 0 ? STAGES[index - 1] : null;
};
