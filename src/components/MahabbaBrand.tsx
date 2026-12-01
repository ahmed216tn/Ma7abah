import React from 'react';

interface MahabbaBrandProps {
  variant?: 'sidebar' | 'compact';
}

export const MahabbaBrand: React.FC<MahabbaBrandProps> = ({ variant = 'sidebar' }) => {
  const isCompact = variant === 'compact';
  const iconSize = isCompact ? 26 : 32;

  return (
    <span className={`mahabba-brand ${isCompact ? 'compact' : ''}`}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="mahabba-emblem"
        aria-hidden="true"
      >
        {/* Outer Rub el Hizb eight-pointed geometric star */}
        <rect
          x="8.5"
          y="8.5"
          width="23"
          height="23"
          rx="3"
          fill="currentColor"
          fillOpacity="0.11"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <rect
          x="8.5"
          y="8.5"
          width="23"
          height="23"
          rx="3"
          transform="rotate(45 20 20)"
          fill="currentColor"
          fillOpacity="0.09"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        {/* Inner sacred diamond & glowing core */}
        <path
          d="M20 12.2L24.8 20L20 27.8L15.2 20L20 12.2Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <circle cx="20" cy="20" r="2.2" fill="currentColor" />
      </svg>

      <span className="mahabba-wordmark-wrap">
        <span className="mahabba-wordmark" lang="ar" dir="rtl">
          محبة
        </span>
        {!isCompact && (
          <svg
            className="mahabba-flourish"
            width="54"
            height="6"
            viewBox="0 0 54 6"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M2 4.5C15 1.2 39 1.2 52 4.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeOpacity="0.55"
            />
            <circle cx="27" cy="2.2" r="1.4" fill="currentColor" fillOpacity="0.85" />
          </svg>
        )}
      </span>
    </span>
  );
};
