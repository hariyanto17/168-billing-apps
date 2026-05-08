import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    padding: 16,
    paddingTop: 24,
  },
  containerDark: {
    backgroundColor: '#020202',
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  subtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  refreshButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#E5E7EB',
  },
  refreshButtonDark: {
    backgroundColor: '#111827',
  },
  refreshText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#2563EB',
  },
  board: {
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  column: {
    width: 280,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'visible',
  },
  columnDark: {
    backgroundColor: '#111827',
    borderColor: '#374151',
  },
  columnTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  columnContent: {
    paddingBottom: 12,
    gap: 10,
    overflow: 'visible',
  },
  card: {
    position: 'relative',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardDark: {
    backgroundColor: '#020202',
    borderColor: '#374151',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  cardTime: {
    fontSize: 11,
    color: '#6B7280',
  },
  cardSubtitle: {
    marginBottom: 8,
  },
  tableName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
  },
  itemsList: {
    gap: 4,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  itemName: {
    fontSize: 12,
    color: '#111827',
    flex: 1,
  },
  itemQty: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 8,
  },
  moreItems: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 4,
  },
  noteContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  noteText: {
    fontSize: 11,
    color: '#6B7280',
    fontStyle: 'italic',
  },
  emptyText: {
    fontSize: 12,
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: 24,
  },
  textDark: {
    color: '#F9FAFB',
  },
  textMutedDark: {
    color: '#9CA3AF',
  },
  overlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  draggingCardOverlay: {
    position: 'absolute',
    zIndex: 99999,
    elevation: 20,
    shadowColor: '#3B82F6',
    shadowOpacity: 0.5,
    shadowRadius: 16,
  },
  draggingCardLight: {
    borderWidth: 3,
    borderColor: '#3B82F6',
    backgroundColor: '#EFF6FF',
  },
  draggingCardDark: {
    borderWidth: 3,
    borderColor: '#60A5FA',
    backgroundColor: '#1E3A8A',
  },
  cardWrapper: {
    opacity: 1,
  },
  cardWrapperDragging: {
    opacity: 0.3,
  },
  scrollContentContainer: {
    flexGrow: 1,
  },
  cardDraggingBase: {
    shadowOffset: {
      width: 0,
      height: 12,
    },
  },
  connectionStatus: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connectionStatusText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  cancelButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
  },
  cancelButtonDark: {
    backgroundColor: '#7F1D1D',
  },
  completeButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#10B981',
  },
  completeButtonDark: {
    backgroundColor: '#059669',
  },
  actionButtonText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#DC2626',
  },
  actionButtonTextDark: {
    color: '#FCA5A5',
  },
  completeButtonText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  kitchenBadge: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  kitchenBadgeDark: {
    backgroundColor: '#60A5FA',
  },
  kitchenBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
