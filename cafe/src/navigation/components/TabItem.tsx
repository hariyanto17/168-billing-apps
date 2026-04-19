import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { getScaledFontSize, getScaledGap } from '../../constant';

interface TabItemProps {
  title: string;
  active: boolean;
  onPress: () => void;
}

const TabItem = ({ title, active, onPress }: TabItemProps) => {
  const settings = useSelector((state: RootState) => state.settings);
  const fontSize = settings.fontSize;
  
  const scaledFontSize = getScaledFontSize(14, fontSize);
  
  return (
    <TouchableOpacity onPress={onPress} style={styles.container}>
      <Text style={[styles.text, { fontSize: scaledFontSize }, active && styles.activeText]}>{title}</Text>
    </TouchableOpacity>
  );
};

export default TabItem;

const styles = StyleSheet.create({
  container: {
    display: 'flex',
    alignItems: 'center',
    gap: 3,
  },
  text: {
    fontWeight: '600',
    color: '#A7A8B3',
  },
  activeText: {
    color: '#3B82F6',
  },
});