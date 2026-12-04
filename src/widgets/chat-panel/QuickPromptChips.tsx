import React from 'react';
import { Icon, type IconName } from '../../shared/ui/Icon';

export interface QuickPromptChipItem {
  label: string;
  prompt: string;
  icon: IconName;
}

const LIVE_QUICK_CHIPS: QuickPromptChipItem[] = [
  {
    label: '다음 수업 길안내',
    prompt: '다음 수업 가는 길 알려줘',
    icon: 'calendar',
  },
  {
    label: '오늘 학식',
    prompt: '오늘 학생식당 점심 메뉴 알려줘',
    icon: 'bookmark',
  },
  {
    label: '장학·학사 공지',
    prompt: '이번 주 주요 학사 일정 확인하기',
    icon: 'notice',
  },
  {
    label: '캠퍼스 길안내',
    prompt: '혜화관에서 신공학관 3층까지 길 알려줘',
    icon: 'map',
  },
];

const MOCK_QUICK_CHIPS: QuickPromptChipItem[] = [
  {
    label: '팔정도 → 신공학관',
    prompt: '팔정도에서 신공학관 4142호까지 길 알려줘',
    icon: 'map',
  },
  {
    label: '명진관 편의시설',
    prompt: '명진관 편의시설이랑 운영시간 알려줘',
    icon: 'bookmark',
  },
  {
    label: '학사 일정 보기',
    prompt: '이번 주 주요 학사 일정 확인하기',
    icon: 'notice',
  },
];

interface QuickPromptChipsProps {
  useMock: boolean;
  disabled?: boolean;
  onSelectPrompt: (prompt: string) => void;
}

export const QuickPromptChips: React.FC<QuickPromptChipsProps> = ({
  useMock,
  disabled = false,
  onSelectPrompt,
}) => {
  const chips = useMock ? MOCK_QUICK_CHIPS : LIVE_QUICK_CHIPS;

  return (
    <div
      className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label="빠른 질문 추천"
    >
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          disabled={disabled}
          onClick={() => onSelectPrompt(chip.prompt)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-[9px] border-0 bg-sidebar px-2.5 py-1.5 text-[12px] font-medium text-[#444] transition-colors duration-150 hover:bg-orange-soft hover:text-orange focus-visible:outline-2 focus-visible:outline-orange disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name={chip.icon} size={13} />
          <span>{chip.label}</span>
        </button>
      ))}
    </div>
  );
};
