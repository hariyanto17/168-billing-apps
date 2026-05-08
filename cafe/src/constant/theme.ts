import { FontSizePreference } from '../store/slice/settingsSlice';

export const FONT_SIZE_BASE = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
};

export const GAP_BASE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const FONT_SIZE_SCALE = {
  kecil: 0.5,
  sedang: 0.75,
  besar: 1,
};

export const getScaledFontSize = (base: number, preference: FontSizePreference): number => {
  return Math.round(base * FONT_SIZE_SCALE[preference]);
};

export const getScaledGap = (base: keyof typeof GAP_BASE, preference: FontSizePreference): number => {
  return Math.round(GAP_BASE[base] * FONT_SIZE_SCALE[preference]);
};