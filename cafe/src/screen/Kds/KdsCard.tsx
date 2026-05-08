import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ProductOrder } from '../../store/api/productOrderApi';
import { KdsStage } from './constants';
import { styles } from './styles';
import { getKitchenColor } from '../../constant';

interface KdsCardProps {
  productOrder: ProductOrder;
  stage: KdsStage;
  isDarkMode: boolean;
  onMove: (productOrder: ProductOrder, nextStage: KdsStage) => void;
  onCancel: (productOrder: ProductOrder) => void;
  onComplete: (productOrder: ProductOrder) => void;
  getNextStage: (stage: KdsStage) => KdsStage | null;
  getPrevStage: (stage: KdsStage) => KdsStage | null;
}

export const KdsCard: React.FC<KdsCardProps> = ({
  productOrder,
  stage,
  isDarkMode,
  onMove,
  onCancel,
  onComplete,
  getNextStage,
  getPrevStage,
}) => {
  const pan = useRef(new Animated.ValueXY()).current;
  const scale = useRef(new Animated.Value(1)).current;
  const rotation = useRef(new Animated.Value(0)).current;
  const borderColor = useRef(new Animated.Value(0)).current;
  const [isDragging, setIsDragging] = useState(false);
  const cardRef = useRef<View>(null);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 5,
        onPanResponderGrant: () => {
          setIsDragging(true);
          Animated.parallel([
            Animated.spring(scale, { toValue: 1.15, friction: 5, useNativeDriver: false }),
            Animated.spring(rotation, { toValue: 1, friction: 5, useNativeDriver: false }),
            Animated.timing(borderColor, { toValue: 1, duration: 200, useNativeDriver: false }),
          ]).start();
        },
        onPanResponderMove: (_, gesture) => {
          pan.setValue({ x: gesture.dx, y: gesture.dy });
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx > 50) {
            const nextStage = getNextStage(stage);
            if (nextStage) onMove(productOrder, nextStage);
          } else if (gesture.dx < -50) {
            const prevStage = getPrevStage(stage);
            if (prevStage) onMove(productOrder, prevStage);
          }

          setIsDragging(false);
          Animated.parallel([
            Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 7, useNativeDriver: false }),
            Animated.spring(scale, { toValue: 1, friction: 7, useNativeDriver: false }),
            Animated.spring(rotation, { toValue: 0, friction: 7, useNativeDriver: false }),
            Animated.timing(borderColor, { toValue: 0, duration: 200, useNativeDriver: false }),
          ]).start();
        },
      }),
    [onMove, pan, scale, rotation, borderColor, stage, productOrder, getNextStage, getPrevStage],
  );

  const rotate = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '3deg'] });
  const animatedBorderColor = borderColor.interpolate({ inputRange: [0, 1], outputRange: ['#E5E7EB', '#3B82F6'] });
  const animatedBorderColorDark = borderColor.interpolate({ inputRange: [0, 1], outputRange: ['#374151', '#60A5FA'] });
  const animatedBackgroundColor = borderColor.interpolate({ inputRange: [0, 1], outputRange: ['#F9FAFB', '#EFF6FF'] });
  const animatedBackgroundColorDark = borderColor.interpolate({ inputRange: [0, 1], outputRange: ['#1F2937', '#1E3A8A'] });

  const animatedCardStyle = useMemo(
    () => ({
      transform: [...pan.getTranslateTransform(), { scale }, { rotate }],
      zIndex: isDragging ? 9999 : 1,
      elevation: isDragging ? 20 : 2,
      shadowColor: isDragging ? '#3B82F6' : '#000',
      shadowOffset: { width: 0, height: isDragging ? 12 : 2 },
      shadowOpacity: isDragging ? 0.5 : 0.1,
      shadowRadius: isDragging ? 16 : 3,
      borderColor: isDarkMode ? animatedBorderColorDark : animatedBorderColor,
      borderWidth: isDragging ? 3 : 1,
      backgroundColor: isDarkMode ? animatedBackgroundColorDark : animatedBackgroundColor,
    }),
    [isDragging, isDarkMode, pan, scale, rotate, animatedBorderColor, animatedBorderColorDark, animatedBackgroundColor, animatedBackgroundColorDark],
  );

  const formatTime = (dateString: string) => new Date(dateString).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const tableName = productOrder.tableName || productOrder.table?.name || '-';

  return (
    <View ref={cardRef} style={isDragging ? styles.cardWrapperDragging : styles.cardWrapper}>
      <Animated.View
        collapsable={false}
        renderToHardwareTextureAndroid={isDragging}
        shouldRasterizeIOS={isDragging}
        style={[styles.card, animatedCardStyle]}
        {...panResponder.panHandlers}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.kitchenBadge, { backgroundColor: getKitchenColor(productOrder.KitchenName || '') }]}>
            <Text style={styles.kitchenBadgeText}>
              {productOrder.KitchenName?.charAt(0).toUpperCase() + (productOrder.KitchenName?.slice(0) || '#' + productOrder.id.slice(0, 8)).slice(1)}
            </Text>
          </View>
          <Text style={[styles.cardTime, isDarkMode && styles.textMutedDark]}>
            {formatTime(productOrder.createdAt)}
          </Text>
        </View>

        <View style={styles.cardSubtitle}>
          <Text style={[styles.tableName, isDarkMode && styles.textDark]}>
            {tableName.toUpperCase()}
          </Text>
        </View>

        {productOrder.orderItems && productOrder.orderItems.length > 0 && (
          <View style={styles.itemsList}>
            {productOrder.orderItems.map((item, index) => (
              <View key={item.id || index} style={styles.itemRow}>
                <Text style={[styles.itemName, isDarkMode && styles.textDark]} numberOfLines={2}>
                  {item.product?.name || item.productId}
                </Text>
                <Text style={[styles.itemQty, isDarkMode && styles.textMutedDark]}>
                  x{item.quantity}
                </Text>
              </View>
            ))}
            {productOrder.orderItems.length > 3 && (
              <Text style={[styles.moreItems, isDarkMode && styles.textMutedDark]}>
                +{productOrder.orderItems.length - 3} item lagi
              </Text>
            )}
          </View>
        )}

        {productOrder.note && (
          <View style={styles.noteContainer}>
            <Text style={[styles.noteText, isDarkMode && styles.textMutedDark]}>
              Catatan: {productOrder.note}
            </Text>
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          {stage === 'ready' ? (
            <TouchableOpacity
              style={[styles.completeButton, isDarkMode && styles.completeButtonDark]}
              onPress={() => onComplete(productOrder)}
            >
              <Text style={styles.completeButtonText}>✓ Selesai</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.cancelButton, isDarkMode && styles.cancelButtonDark]}
              onPress={() => onCancel(productOrder)}
            >
              <Text style={[styles.actionButtonText, isDarkMode && styles.actionButtonTextDark]}>✕ Batal</Text>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>
    </View>
  );
};
