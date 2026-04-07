import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface ButtonOption {
  value: string;
  label: string;
}

interface ButtonSelectorProps {
  title: string;
  selectedValue: string;
  options: ButtonOption[];
  isDarkMode: boolean;
  onSelect: (value: string) => void;
}

export const ButtonSelector: React.FC<ButtonSelectorProps> = ({
  title,
  selectedValue,
  options,
  isDarkMode,
  onSelect,
}) => {
  return (
    <View style={styles.section}>
      <Text
        style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}
      >
        {title}
      </Text>
      <View style={styles.buttonContainer}>
        {options.map(option => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.button,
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
  section: {
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
    marginBottom: 10,
  },
  sectionTitleDark: {
    color: '#9CA3AF',
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 10,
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
    fontSize: 14,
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
