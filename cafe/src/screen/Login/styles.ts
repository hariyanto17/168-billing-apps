import { ImageStyle, StyleSheet } from 'react-native';

export const getStyles = (isDarkMode: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDarkMode ? '#000000' : '#F9FAFB',
    },
    scrollContainer: {
      padding: 24,
      flexDirection : 'row',
    },
    logoContainer: {
      alignItems: 'center',
      flex: 1,
    },
    logo: {
      width: 400,
      height: 400,
      marginBottom: 24,
    } as ImageStyle,

    logoText: {
      fontSize: 28,
      fontWeight: 'bold',
      color: '#FFFFFF',
    },
    title: {
      fontSize: 32,
      fontWeight: 'bold',
      color: isDarkMode ? '#F9FAFB' : '#111827',
      marginBottom: 8,
    },
    subtitle: {
      fontSize: 16,
      color: isDarkMode ? '#9CA3AF' : '#6B7280',
    },
    formContainer: {
      borderColor: isDarkMode ? '#111827' : '#FFFFFF',
      borderWidth: 1,
      alignSelf: 'center',
      width: '100%',
      maxWidth: 400,
      borderRadius: 16,
      padding: 24,
      flex: 1,
    },
    errorContainer: {
      backgroundColor: isDarkMode ? '#FEE2E2' : '#7F1D1D',
      padding: 12,
      borderRadius: 8,
      marginBottom: 20,
      borderWidth: 1,
      borderColor: isDarkMode ? '#991B1B' : '#FCA5A5',
    },
    errorText: {
      color: isDarkMode ? '#FCA5A5' : '#991B1B',
      textAlign: 'center',
      fontSize: 14,
    },
    footer: {
      alignItems: 'center',
    },
    footerText: {
      fontSize: 12,
      color: isDarkMode ? '#9CA3AF' : '#6B7280',
      textAlign: 'center',
    },
  });
