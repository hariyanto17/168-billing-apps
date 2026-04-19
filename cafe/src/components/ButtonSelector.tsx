import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { FontSizePreference } from '../store/slice/settingsSlice';
import { getScaledFontSize, getScaledGap } from '../constant';

interface ButtonOption {
  value: string;
  label: string;
}

interface ButtonSelectorProps {
  title: string;
  selectedValue: string;
  options: ButtonOption[];
  isDarkMode: boolean;
  fontSize: FontSizePreference;
  onSelect: (value: string) => void;
}

export const ButtonSelector: React.FC<ButtonSelectorProps> = ({
  title,
  selectedValue,
  options,
  isDarkMode,
  fontSize,
  onSelect,
}) => {
  const scaledTitleSize = getScaledFontSize(13, fontSize);
  const scaledButtonTextSize = getScaledFontSize(14, fontSize);
  const scaledPaddingV = getScaledGap('sm', fontSize) + 2;
  const scaledPaddingH = getScaledGap('sm', fontSize) + 4;
  const scaledGap = getScaledGap('sm', fontSize);

  return (
    <View style={[styles.section, { marginBottom: scaledGap }]}>
      <Text
        style={[styles.sectionTitle, { fontSize: scaledTitleSize }, isDarkMode && styles.sectionTitleDark]}
      >
        {title}
      </Text>
      <View style={[styles.buttonContainer, { gap: scaledGap }]}>
        {options.map(option => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.button,
              { paddingVertical: scaledPaddingV, paddingHorizontal: scaledPaddingH },
              selectedValue === option.value && styles.buttonActive,
              isDarkMode && styles.buttonDark,
              selectedValue === option.value &&
                isDarkMode &&
                styles.buttonActiveDark,
            ]}
            onPress={() => onSelect(option.value)}
          >
            <Text
              style={[
                styles.buttonText,
                { fontSize: scaledButtonTextSize },
                selectedValue === option.value && styles.buttonTextActive,
                isDarkMode && styles.buttonTextDark,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  section: {},
  sectionTitle: {
    fontWeight: '600',
    color: '#6B7280',
    marginBottom: 10,
  },
  sectionTitleDark: {
    color: '#9CA3AF',
  },
  buttonContainer: {
    flexDirection: 'row',
  },
  button: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  buttonDark: {
    backgroundColor: '#020202',
    borderColor: '#374151',
  },
  buttonActive: {
    borderColor: '#3B82F6',
    backgroundColor: '#FFFFFF',
  },
  buttonActiveDark: {
    borderColor: '#60A5FA',
    backgroundColor: '#020202',
  },
  buttonText: {
    fontWeight: '600',
    color: '#6B7280',
  },
  buttonTextDark: {
    color: '#9CA3AF',
  },
  buttonTextActive: {
    color: '#3B82F6',
  },
});