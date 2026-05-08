import { StyleSheet, ImageStyle } from 'react-native';
import { FontSizePreference } from '../../store/slice/settingsSlice';
import { getScaledFontSize, getScaledGap } from '../../constant';

export const getStyles = (isDarkMode: boolean, fontSize: FontSizePreference) => {
  const scaledMd = getScaledFontSize(16, fontSize);
  const scaledXl = getScaledFontSize(24, fontSize);
  const scaledXxl = getScaledFontSize(28, fontSize);
  const scaledXxxl = getScaledFontSize(32, fontSize);

  const gapLg = getScaledGap('lg', fontSize);

  return StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: isDarkMode ? '#000000' : '#F9FAFB',
    },
    logo: {
      width: 400,
      height: 400,
      marginBottom: gapLg,
    } as ImageStyle,
    logoCircle: {
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: '#3B82F6',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: gapLg,
      shadowColor: '#3B82F6',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    },
    logoText: {
      fontSize: scaledXxl,
      fontWeight: 'bold',
      color: '#FFFFFF',
    },
    title: {
      fontSize: scaledXxxl,
      fontWeight: 'bold',
      color: isDarkMode ? '#F9FAFB' : '#111827',
      marginBottom: gapLg / 2,
    },
    subtitle: {
      fontSize: scaledMd,
      color: isDarkMode ? '#9CA3AF' : '#6B7280',
    },
  });
};