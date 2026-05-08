import React from 'react';
import Svg, { Path } from 'react-native-svg';

interface HistoryIconProps {
  size?: number;
  color?: string;
}

export const HistoryIcon: React.FC<HistoryIconProps> = ({
  size = 24,
  color = '#6B7280',
}) => {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 8V12L14.5 14.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3.05 11C3.55 6.5 7.36 3 12 3C16.97 3 21 7.03 21 12C21 16.97 16.97 21 12 21C7.36 21 3.55 17.5 3.05 13M3 4V11H10"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};
