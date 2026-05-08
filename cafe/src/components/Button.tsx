import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacityProps,
} from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { getScaledFontSize, getScaledGap } from '../constant';

interface ButtonProps extends TouchableOpacityProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  loading?: boolean;
}

export const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  disabled,
  style,
  ...props
}: ButtonProps) => {
  const settings = useSelector((state: RootState) => state.settings);
  const isDarkMode = settings.colorPreference === 'dark';
  const fontSize = settings.fontSize;

  const variantStyles = {
    primary: {
         borderColor: isDarkMode ? '#374151' : '#E5E7EB',
      color: isDarkMode ? '#F9FAFB' : '#374151',
    },
    secondary: {
      borderColor: isDarkMode ? '#374151' : '#E5E7EB',
      color: isDarkMode ? '#F9FAFB' : '#374151',
    },
    danger: {
      borderColor: isDarkMode ? '#EF4444' : '#DC2626',
      color: isDarkMode ? '#FCA5A5' : '#DC2626',
    },
    success: {
      borderColor: isDarkMode ? '#10B981' : '#059669',
      color: isDarkMode ? '#6EE7B7' : '#059669',
    },
  };

  const sizeStyles = {
    sm: { paddingVertical: 6, paddingHorizontal: 12, fontSize: 12 },
    md: { paddingVertical: 12, paddingHorizontal: 16, fontSize: 14 },
    lg: { paddingVertical: 14, paddingHorizontal: 24, fontSize: 16 },
  };

  const currentVariant = variantStyles[variant];
  const baseSize = sizeStyles[size];
  const scaledPaddingV = getScaledGap('md', fontSize) + Math.round(baseSize.paddingVertical * 0.7);
  const scaledPaddingH = getScaledGap('xl', fontSize) + Math.round(baseSize.paddingHorizontal * 0.7);
  const scaledFontSize = getScaledFontSize(baseSize.fontSize, fontSize);

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          borderColor: currentVariant.borderColor,
          paddingVertical: scaledPaddingV,
          paddingHorizontal: scaledPaddingH,
          width: fullWidth ? '100%' : 'auto',
          opacity: disabled || loading ? 0.5 : 1,
        },
        style,
      ]}
      disabled={disabled || loading}
      activeOpacity={0.7}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={currentVariant.color} />
      ) : (
        <Text
          style={[
            styles.text,
            {
              color: currentVariant.color,
              fontSize: scaledFontSize,
            },
          ]}
        >
          {children}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    borderWidth: 2,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '600',
  },
});
