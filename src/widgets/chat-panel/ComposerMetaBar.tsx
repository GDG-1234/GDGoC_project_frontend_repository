import React from 'react';

interface ComposerMetaBarProps {
  remainingToday: number | null;
  compact?: boolean;
}

export const ComposerMetaBar: React.FC<ComposerMetaBarProps> = ({
  remainingToday,
  compact = false,
}) => {
  const isLowQuota = remainingToday !== null && remainingToday <= 10;

  return (
    <div
      className={
        compact
          ? 'mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[11px] text-[#999]'
          : 'absolute inset-x-0 bottom-[17px] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-5 text-center text-[11px] text-[#999] max-[760px]:bottom-2.5'
      }
    >
      {remainingToday !== null && (
        <span
          className={
            isLowQuota
              ? 'inline-flex items-center rounded-full bg-orange-soft px-2 py-0.5 font-display text-[10px] font-bold tracking-[0.2px] text-orange'
              : 'inline-flex items-center rounded-full bg-sidebar px-2 py-0.5 font-display text-[10px] font-semibold tracking-[0.2px] text-[#555]'
          }
          aria-live="polite"
        >
          오늘 남은 질문 {remainingToday} / 50
        </span>
      )}
      <span>
        아코봇은 실수를 할 수 있어요. 중요한 정보는 한 번 더 확인해 주세요.
      </span>
    </div>
  );
};
