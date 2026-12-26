import React from 'react';

export default function BrandLogo({
  brandName = 'BHOLA',
  brandSubtitle = 'JEWELLERS',
  monogram = 'BJ',
  compact = false,
}) {
  return (
    <div className={`brand-logo ${compact ? 'brand-logo--compact' : ''}`}>
      <svg
        className="brand-logo__mark"
        viewBox="0 0 88 76"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="bjGold" x1="0" y1="0" x2="88" y2="76" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E6C775" />
            <stop offset="50%" stopColor="#C89B3C" />
            <stop offset="100%" stopColor="#9B701D" />
          </linearGradient>
        </defs>
        {/* Graceful crest arc */}
        <path
          d="M10 46C14 23 31 12 52 14C65 15 74 21 79 29"
          stroke="url(#bjGold)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        {/* Diamond emblem */}
        <polygon points="44,4 54,14 44,28 34,14" stroke="url(#bjGold)" strokeWidth="1.9" fill="#FFFDF6" />
        <line x1="34" y1="14" x2="54" y2="14" stroke="url(#bjGold)" strokeWidth="1.5" />
        <polyline points="38,8 44,14 50,8" stroke="url(#bjGold)" strokeWidth="1.2" fill="none" />
        <line x1="44" y1="14" x2="44" y2="28" stroke="url(#bjGold)" strokeWidth="1.2" />
        <polyline points="38,14 44,28 50,14" stroke="url(#bjGold)" strokeWidth="1.1" fill="none" />
        {/* Monogram letters */}
        <text
          x="44"
          y="63"
          textAnchor="middle"
          fontFamily="Cinzel, Cormorant Garamond, Georgia, serif"
          fontSize="31"
          fontWeight="600"
          letterSpacing="2"
          fill="url(#bjGold)"
        >
          {monogram || 'BJ'}
        </text>
      </svg>
      <div className="brand-logo__text">
        <span className="brand-logo__name">{brandName || 'BHOLA'}</span>
        <span className="brand-logo__sub">{brandSubtitle || 'JEWELLERS'}</span>
      </div>
    </div>
  );
}
