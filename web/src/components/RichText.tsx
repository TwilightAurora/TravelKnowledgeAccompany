import React from 'react';
import type { KBEntity } from '../types';

interface RichTextProps {
  text: string;
  entitiesMap: Record<string, KBEntity>;
  onSelectEntity: (entityId: string) => void;
  compact?: boolean;
}

const TOKEN_RE = /(\[\[[a-z]+\.[a-z0-9-]+(?:\|[^\]]+)?\]\]|\*\*[^*]+\*\*)/g;

export const RichText: React.FC<RichTextProps> = ({
  text,
  entitiesMap,
  onSelectEntity,
  compact = false,
}) => {
  const paragraphs = text.split(/\n+/).filter((p) => p.trim().length > 0);

  return (
    <div
      className={
        compact
          ? 'space-y-2 text-[15px] leading-[1.7] text-[#25302B]'
          : 'space-y-3 text-[15.5px] leading-[1.8] text-[#2A312D]'
      }
    >
      {paragraphs.map((para, pIdx) => {
        const parts = para.split(TOKEN_RE);
        return (
          <p key={pIdx}>
            {parts.map((part, idx) => {
              if (!part) return null;
              if (part.startsWith('[[') && part.endsWith(']]')) {
                const inner = part.slice(2, -2);
                const [rawId, customLabel] = inner.split('|');
                const entityId = rawId.trim();
                const ent = entitiesMap[entityId];
                const label = (customLabel || ent?.name || entityId).trim();
                if (!ent) {
                  return <span key={idx}>{label}</span>;
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEntity(entityId);
                    }}
                    className="mx-0.5 inline-flex items-center rounded-md bg-amber-100/85 px-1.5 py-0.5 text-[14.5px] font-semibold text-[#8A4B08] underline decoration-amber-600/75 decoration-dashed underline-offset-4 transition hover:bg-amber-200/90 active:scale-[0.98]"
                    title={ent.one_liner}
                  >
                    {label}
                  </button>
                );
              }
              if (part.startsWith('**') && part.endsWith('**')) {
                return (
                  <strong key={idx} className="font-semibold text-[#17201C]">
                    {part.slice(2, -2)}
                  </strong>
                );
              }
              return <React.Fragment key={idx}>{part}</React.Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
};
