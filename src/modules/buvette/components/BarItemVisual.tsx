'use client';

import React, { useState } from 'react';
import { resolveBeverageSvgPath } from '../utils/beverage-branding';

interface BarItemVisualProps {
  name: string;
  imageUrl?: string | null;
  categoryName?: string;
}

export default function BarItemVisual({
  name,
  imageUrl,
  categoryName,
}: BarItemVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const fallbackSvg = resolveBeverageSvgPath(name, categoryName);
  const hasCustomImage = Boolean(imageUrl && imageUrl.trim().length > 0 && !imgFailed);
  const displaySrc = hasCustomImage ? imageUrl!.trim() : fallbackSvg;

  return (
    <div
      className={`w-full h-14 rounded-lg overflow-hidden border flex items-center justify-center ${
        hasCustomImage
          ? 'bg-white/95 border-[#353535] p-1'
          : 'bg-[#121212] border-[#2c2c2c]'
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={displaySrc}
        alt={name}
        onError={() => {
          if (hasCustomImage) setImgFailed(true);
        }}
        className={
          hasCustomImage
            ? 'max-h-full max-w-full object-contain'
            : 'w-full h-full object-cover'
        }
      />
    </div>
  );
}
