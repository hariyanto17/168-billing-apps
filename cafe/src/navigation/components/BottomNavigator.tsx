import {
  BottomTabBarProps,
  BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { getScaledGap } from '../../constant';
import TabItem from './TabItem';

const BottomNavigator = ({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) => {
  const settings = useSelector((state: RootState) => state.settings);
  const isDarkMode = settings.colorPreference === 'dark';
  const fontSize = settings.fontSize;

  const scaledPaddingV = getScaledGap('lg', fontSize);
  const scaledPaddingH = getScaledGap('xxl', fontSize);
  const scaledMarginB = getScaledGap('sm', fontSize);
  const scaledGap = getScaledGap('sm', fontSize);

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      <View style={[styles.subContainer, { paddingVertical: scaledPaddingV, paddingHorizontal: scaledPaddingH, marginBottom: scaledMarginB }]}>
        {state.routes.map((route, index) => {
          const option = descriptors[route.key]
            .options as BottomTabNavigationOptions;
          const label = option.title !== undefined ? option.title : route.name;

          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };
          return (
            <TabItem
              key={index}
              title={label}
              active={isFocused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
};

export default BottomNavigator;

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F9FAFB',
    paddingBottom: 34,
    marginBottom: 12,
  },
  containerDark: {
    backgroundColor: '#020202',
  },
  subContainer: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 24,
    backgroundColor: '#FFFFFF',
    maxWidth: 500,
    minWidth: 300,
    borderRadius: 24,
    marginBottom: 8,
    marginHorizontal: 'auto',
  },
});