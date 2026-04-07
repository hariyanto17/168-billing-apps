import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

interface ClipboardIconProps {
  size?: number;
  color?: string;
}

export const ClipboardIcon: React.FC<ClipboardIconProps> = ({
  size = 24,
  color = '#6B7280',
}) => {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Clipboard board */}
      <Path
        d="M9 5H7C5.89543 5 5 5.89543 5 7V19C5 20.1046 5.89543 21 7 21H17C18.1046 21 19 20.1046 19 19V7C19 5.89543 18.1046 5 17 5H15"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Clipboard top tab */}
      <Rect
        x={9}
        y={3}
        width={6}
        height={4}
        rx={1}
        stroke={color}
        strokeWidth={2}
      />
      {/* List lines */}
      <Path
        d="M9 12H15M9 16H15"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
};
