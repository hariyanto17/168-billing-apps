import { StyleSheet } from 'react-native';
import { FontSizePreference } from '../../store/slice/settingsSlice';
import { getScaledFontSize, getScaledGap } from '../../constant';

export const getStyles = (isDarkMode: boolean, fontSize: FontSizePreference) => {
  const scaledXs = getScaledFontSize(12, fontSize);
  const scaledSm = getScaledFontSize(14, fontSize);
  const scaledMd = getScaledFontSize(16, fontSize);

  const gapMd = getScaledGap('md', fontSize);
  const gapLg = getScaledGap('lg', fontSize);
  const gapXl = getScaledGap('xl', fontSize);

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
    selectorContainer: {
      marginBottom: 16,
    },
    label: {
      fontWeight: '600',
      marginBottom: 8,
      fontSize: scaledSm,
      color: '#374151',
    },
    labelDark: {
      color: '#F9FAFB',
    },
    checkboxContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: gapLg,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: isDarkMode ? '#374151' : '#E5E7EB',
      borderRadius: 4,
      marginRight: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isDarkMode ? '#111827' : '#FFFFFF',
    },
    checkboxActive: {
      borderColor: '#3B82F6',
      backgroundColor: '#3B82F6',
    },
    checkboxDark: {
      borderColor: '#4B5563',
    },
    checkboxIcon: {
      color: '#FFFFFF',
      fontSize: scaledXs,
      fontWeight: 'bold',
    },
    checkboxLabel: {
      fontSize: scaledSm,
      color: '#374151',
    },
    checkboxLabelDark: {
      color: '#F9FAFB',
    },
    footer: {
      alignItems: 'center',
      marginTop: gapXl,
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
