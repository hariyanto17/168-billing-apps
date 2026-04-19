import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacityProps,
  useColorScheme,
} from 'react-native';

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
  const colorScheme = useColorScheme();
  const isDarkMode = colorScheme === 'dark';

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
  const currentSize = sizeStyles[size];

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          borderColor: currentVariant.borderColor,
          paddingVertical: currentSize.paddingVertical,
          paddingHorizontal: currentSize.paddingHorizontal,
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
              fontSize: currentSize.fontSize,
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
