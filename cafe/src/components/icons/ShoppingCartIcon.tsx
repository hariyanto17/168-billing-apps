import React from 'react';
import Svg, { Path, Circle } from 'react-native-svg';

interface ShoppingCartIconProps {
  size?: number;
  color?: string;
}

export const ShoppingCartIcon: React.FC<ShoppingCartIconProps> = ({
  size = 24,
  color = '#6B7280',
}) => {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Cart body */}
      <Path
        d="M9 2L7.17 6M7.17 6L5.59 9.5C5.21 10.27 5 11.12 5 12V16C5 17.1046 5.89543 18 7 18H17C18.1046 18 19 17.1046 19 16V12C19 11.12 18.79 10.27 18.41 9.5L16.83 6M7.17 6H16.83M16.83 6L15 2"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Bottom wheels */}
      <Circle cx={9} cy={21} r={1} fill={color} />
      <Circle cx={15} cy={21} r={1} fill={color} />
    </Svg>
  );
};
