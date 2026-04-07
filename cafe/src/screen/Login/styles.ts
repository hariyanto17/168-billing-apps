import { ImageStyle, StyleSheet } from 'react-native';

export const getStyles = (isDarkMode: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDarkMode ? '#000000' : '#F9FAFB',
    },
    scrollContainer: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: 24,
    },
    logoContainer: {
      alignItems: 'center',
      marginBottom: 48,
    },
    logo: {
      width: 200,
      height: 200,
      marginBottom: 24,
    } as ImageStyle,
    logoCircle: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: '#3B82F6',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
      shadowColor: '#3B82F6',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    },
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
      marginTop: 24,
      alignItems: 'center',
    },
    footerText: {
      fontSize: 12,
      color: isDarkMode ? '#9CA3AF' : '#6B7280',
      textAlign: 'center',
    },
  });
