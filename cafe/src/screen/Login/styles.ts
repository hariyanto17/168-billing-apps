import { ImageStyle, StyleSheet } from 'react-native';
import { FontSizePreference } from '../../store/slice/settingsSlice';
import { getScaledFontSize, getScaledGap } from '../../constant';

export const getStyles = (isDarkMode: boolean, fontSize: FontSizePreference) => {
  const scaledXs = getScaledFontSize(12, fontSize);
  const scaledSm = getScaledFontSize(14, fontSize);
  const scaledMd = getScaledFontSize(16, fontSize);
  const scaledLg = getScaledFontSize(18, fontSize);
  const scaledXl = getScaledFontSize(24, fontSize);
  const scaledXxl = getScaledFontSize(28, fontSize);
  const scaledXxxl = getScaledFontSize(32, fontSize);

  const gapSm = getScaledGap('sm', fontSize);
  const gapMd = getScaledGap('md', fontSize);
  const gapLg = getScaledGap('lg', fontSize);
  const gapXl = getScaledGap('xl', fontSize);
  const gapXxl = getScaledGap('xxl', fontSize);

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDarkMode ? '#000000' : '#F9FAFB',
    },
    scrollContainer: {
      padding: gapXl,
      flexDirection: 'row',
    },
    logoContainer: {
      alignItems: 'center',
      flex: 1,
    },
    logo: {
      width: 400,
      height: 400,
      marginBottom: gapLg,
    } as ImageStyle,
    logoText: {
      fontSize: scaledXxl,
      fontWeight: 'bold',
      color: '#FFFFFF',
    },
    title: {
      fontSize: scaledXxxl,
      fontWeight: 'bold',
      color: isDarkMode ? '#F9FAFB' : '#111827',
      marginBottom: gapSm,
    },
    subtitle: {
      fontSize: scaledMd,
      color: isDarkMode ? '#9CA3AF' : '#6B7280',
    },
    formContainer: {
      borderColor: isDarkMode ? '#111827' : '#FFFFFF',
      borderWidth: 1,
      alignSelf: 'center',
      width: '100%',
      maxWidth: 400,
      borderRadius: 16,
      padding: gapXl,
      flex: 1,
    },
    errorContainer: {
      backgroundColor: isDarkMode ? '#FEE2E2' : '#7F1D1D',
      padding: gapMd,
      borderRadius: 8,
      marginBottom: gapLg,
      borderWidth: 1,
      borderColor: isDarkMode ? '#991B1B' : '#FCA5A5',
    },
    errorText: {
      color: isDarkMode ? '#FCA5A5' : '#991B1B',
      textAlign: 'center',
      fontSize: scaledSm,
    },
    footer: {
      alignItems: 'center',
    },
    footerText: {
      fontSize: scaledXs,
      color: isDarkMode ? '#9CA3AF' : '#6B7280',
      textAlign: 'center',
    },
    linkContainer: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: gapLg,
    },
    linkText: {
      fontSize: scaledSm,
      color: isDarkMode ? '#9CA3AF' : '#6B7280',
    },
    linkTextDark: {
      color: '#9CA3AF',
    },
    linkButton: {
      fontSize: scaledSm,
      color: '#3B82F6',
      fontWeight: '600',
    },
  });
};