export const VIP1_BASE_URL = 'http://192.168.1.13:3002'

export const KITCHEN_COLORS: Record<string, string> = {
  'dapur': '#F59E0B',
  'cafe': '#8B5CF6',
  'default': '#EC4899',
};

export const getKitchenColor = (kitchenName: string): string => {
  return KITCHEN_COLORS[kitchenName] || KITCHEN_COLORS['default'];
};

export * from './theme'