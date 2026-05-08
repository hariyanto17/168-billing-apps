import { StyleSheet } from 'react-native';
import { FontSizePreference } from '../../store/slice/settingsSlice';
import { getScaledFontSize, getScaledGap } from '../../constant';

export const getStyles = (isDarkMode: boolean, fontSize: FontSizePreference) => {
  const scaledXs = getScaledFontSize(12, fontSize);
  const scaledSm = getScaledFontSize(14, fontSize);
  const scaledMd = getScaledFontSize(16, fontSize);
  const scaledLg = getScaledFontSize(18, fontSize);
  const scaledXl = getScaledFontSize(24, fontSize);

  const gapSm = getScaledGap('sm', fontSize);
  const gapMd = getScaledGap('md', fontSize);

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#F9FAFB',
      padding: 16,
      paddingTop: 24,
    },
    containerDark: {
      backgroundColor: '#000000',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    title: {
      fontSize: scaledXl,
      fontWeight: '700',
      color: '#111827',
    },
    subtitle: {
      fontSize: scaledSm,
      color: '#6B7280',
      marginTop: 4,
    },
    refreshButton: {
      paddingHorizontal: gapMd,
      paddingVertical: gapSm,
      borderRadius: 12,
      backgroundColor: '#E5E7EB',
    },
    refreshButtonDark: {
      backgroundColor: '#111827',
    },
    refreshText: {
      fontSize: scaledXs,
      fontWeight: '600',
      color: '#2563EB',
    },
    ordersList: {
      flex: 1,
      gap: gapMd,
    },
    orderCard: {
      backgroundColor: '#FFFFFF',
      borderRadius: 12,
      padding: gapMd,
      borderWidth: 1,
      borderColor: '#E5E7EB',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 3,
      elevation: 2,
    },
    orderCardDark: {
      backgroundColor: '#111827',
      borderColor: '#374151',
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: gapSm,
    },
    tableInfo: {
      flex: 1,
    },
    tableName: {
      fontSize: scaledLg,
      fontWeight: '700',
      color: '#111827',
    },
    tableNameDark: {
      color: '#F9FAFB',
    },
    orderTime: {
      fontSize: scaledXs,
      color: '#6B7280',
      marginTop: 2,
    },
    orderTimeDark: {
      color: '#9CA3AF',
    },
    customerName: {
      fontSize: scaledSm,
      color: '#6B7280',
      marginTop: 2,
    },
    customerNameDark: {
      color: '#9CA3AF',
    },
    itemsList: {
      marginTop: gapSm,
      gap: 4,
    },
    itemRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    itemName: {
      fontSize: scaledMd,
      color: '#111827',
      flex: 1,
    },
    itemNameDark: {
      color: '#F9FAFB',
    },
    itemQty: {
      fontSize: scaledMd,
      fontWeight: '600',
      color: '#6B7280',
      marginLeft: gapSm,
    },
    itemQtyDark: {
      color: '#9CA3AF',
    },
    kitchenLabel: {
      fontSize: scaledXs,
      color: '#6B7280',
      fontStyle: 'italic',
    },
    kitchenLabelDark: {
      color: '#9CA3AF',
    },
    noteContainer: {
      marginTop: gapSm,
      paddingTop: gapSm,
      borderTopWidth: 1,
      borderTopColor: '#E5E7EB',
    },
    noteText: {
      fontSize: scaledSm,
      color: '#6B7280',
      fontStyle: 'italic',
    },
    noteTextDark: {
      color: '#9CA3AF',
    },
    totalAmount: {
      fontSize: scaledMd,
      fontWeight: '700',
      color: '#111827',
      textAlign: 'right',
      marginTop: gapSm,
    },
    totalAmountDark: {
      color: '#F9FAFB',
    },
    completeButton: {
      backgroundColor: '#10B981',
      paddingVertical: gapSm,
      paddingHorizontal: gapMd,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: gapMd,
    },
    completeButtonDark: {
      backgroundColor: '#059669',
    },
    completeButtonText: {
      color: '#FFFFFF',
      fontSize: scaledSm,
      fontWeight: '600',
    },
    emptyContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyText: {
      fontSize: scaledMd,
      color: '#6B7280',
      textAlign: 'center',
      marginTop: gapMd,
    },
    emptyTextDark: {
      color: '#9CA3AF',
    },
    loadingText: {
      marginTop: 8,
    },
    connectionStatus: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
      backgroundColor: '#22C55E',
    },
    connectionStatusText: {
      fontSize: scaledXs,
      fontWeight: '600',
      color: '#FFFFFF',
    },
    headerRightContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
  });
};
