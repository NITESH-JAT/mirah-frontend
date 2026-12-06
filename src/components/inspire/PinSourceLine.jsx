import React from 'react';
import { PinterestMark } from './SwipeDeck';

/** Under a project's reference photo when it came from a Pinterest pin: the required link back to the pin. */
export default function PinSourceLine({ project, className = '' }) {
  const meta = project?.referenceImageMeta ?? project?.reference_image_meta;
  if (!meta || meta.source !== 'pinterest' || !meta.pinterestSourceLink) return null;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 border-t border-pale bg-white px-3 py-2 text-[11px] font-bold text-mid ${className}`} data-testid="pin-source-line">
      <PinterestMark />
      Reference photo from Pinterest ·
      <a href={meta.pinterestSourceLink} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2">
        View original pin ↗
      </a>
    </div>
  );
}
