import React from 'react';

interface BrandMastheadProps {
  compact?: boolean;
}

/**
 * 纯视觉刊头标识（非交互）：
 * 采用传统细框朱砂方印 + 宋体刊头排版，明确区别于任何可点击按钮。
 */
export const BrandMasthead: React.FC<BrandMastheadProps> = ({ compact = false }) => {
  return (
    <div
      className="inline-flex items-center gap-2 select-none pointer-events-none"
      aria-hidden="true"
    >
      <span className="inline-flex items-center justify-center rounded-[2px] border border-[#A6382E]/85 px-1 py-0.5 font-serif-editorial text-[10px] font-bold leading-none tracking-widest text-[#A6382E]">
        风物
      </span>
      <div className="flex items-baseline gap-2">
        <span
          className={`font-serif-editorial font-bold tracking-wider text-[#17201C] ${
            compact ? 'text-[15px]' : 'text-[18px]'
          }`}
        >
          旅游搭子
        </span>
        {!compact && (
          <span className="text-[11px] tracking-wide text-[#7A847D]">
            随身风物志
          </span>
        )}
      </div>
    </div>
  );
};
