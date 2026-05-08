import React from 'react';
import {
  TextInput,
  Text,
  View,
  StyleSheet,
  TextInputProps,
} from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { getScaledFontSize, getScaledGap } from '../constant';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
}

export const Input = ({ label, error, style, ...props }: InputProps) => {
  const settings = useSelector((state: RootState) => state.settings);
  const isDarkMode = settings.colorPreference === 'dark';
  const fontSize = settings.fontSize;

  const scaledLabelSize = getScaledFontSize(14, fontSize);
  const scaledInputSize = getScaledFontSize(16, fontSize);
  const scaledPadding = getScaledGap('md', fontSize);

  return (
    <View style={styles.container}>
      {label && (
        <Text
          style={[styles.label, { color: isDarkMode ? '#F9FAFB' : '#374151', fontSize: scaledLabelSize }]}
        >
          {label}
        </Text>
      )}
      <TextInput
        style={[
          styles.input,
          {
            borderColor: isDarkMode ? '#374151' : '#E5E7EB',
            color: isDarkMode ? '#F9FAFB' : '#111827',
            fontSize: scaledInputSize,
            padding: scaledPadding + 2,
          },
          error && styles.inputError,
          style,
        ]}
        placeholderTextColor={isDarkMode ? '#9CA3AF' : '#6B7280'}
        {...props}
      />
      {error && <Text style={[styles.errorText, { fontSize: getScaledFontSize(12, fontSize) }]}>{error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 2,
    borderRadius: 8,
  },
  inputError: {
    borderColor: '#EF4444',
  },
  errorText: {
    color: '#EF4444',
    marginTop: 4,
  },
});
