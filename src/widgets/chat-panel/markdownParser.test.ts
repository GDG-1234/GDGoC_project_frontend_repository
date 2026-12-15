import { describe, expect, it } from 'vitest';
import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
  toSafeHref,
} from './markdownParser';

describe('toSafeHref', () => {
  it('http 및 https URL만 허용한다', () => {
    expect(toSafeHref('https://www.dongguk.edu/notice')).toBe(
      'https://www.dongguk.edu/notice'
    );
    expect(toSafeHref('http://example.com/a')).toBe('http://example.com/a');
  });

  it('javascript·data 등 위험 스킴과 잘못된 URL을 차단한다', () => {
    expect(toSafeHref('javascript:alert(1)')).toBeNull();
    expect(toSafeHref('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(toSafeHref('not-a-url')).toBeNull();
    expect(toSafeHref('   ')).toBeNull();
  });
});

describe('parseInlineMarkdown', () => {
  it('한글 조사가 붙은 볼드·이탤릭·인라인 코드를 파싱한다', () => {
    const tokens = parseInlineMarkdown(
      '**신공학관**에서 *도보*로 `3분` 걸려요.'
    );
    expect(tokens).toEqual([
      { type: 'bold', text: '신공학관' },
      { type: 'text', text: '에서 ' },
      { type: 'italic', text: '도보' },
      { type: 'text', text: '로 ' },
      { type: 'code', text: '3분' },
      { type: 'text', text: ' 걸려요.' },
    ]);
  });

  it('마크다운 링크와 bare URL을 안전하게 파싱한다', () => {
    const tokens = parseInlineMarkdown(
      '[동국대 공지](https://www.dongguk.edu/article/GENERALNOTICES/list) 참고 (https://www.dongguk.edu).'
    );
    expect(tokens).toEqual([
      {
        type: 'link',
        label: '동국대 공지',
        href: 'https://www.dongguk.edu/article/GENERALNOTICES/list',
      },
      { type: 'text', text: ' 참고 (' },
      {
        type: 'link',
        label: 'https://www.dongguk.edu',
        href: 'https://www.dongguk.edu/',
      },
      { type: 'text', text: ').' },
    ]);
  });

  it('위험 프로토콜 링크는 텍스트로 안전하게 폴백한다', () => {
    const tokens = parseInlineMarkdown('[클릭](javascript:alert(1))');
    expect(tokens).toEqual([{ type: 'text', text: '클릭' }]);
  });
});

describe('parseMarkdownBlocks', () => {
  it('헤딩·단락·순서 없는 목록·순서 있는 목록을 구분한다', () => {
    const md = [
      '### 오늘 학식 안내',
      '',
      '상록원 3층 메뉴입니다.',
      '참고로 2층은 휴무입니다.',
      '',
      '- 백반: 김치찌개',
      '- 일품: 돈까스',
      '',
      '1. 정문 출발',
      '2. 만해광장 통과',
    ].join('\n');

    expect(parseMarkdownBlocks(md)).toEqual([
      { type: 'heading', level: 3, lines: ['오늘 학식 안내'] },
      {
        type: 'paragraph',
        lines: ['상록원 3층 메뉴입니다.', '참고로 2층은 휴무입니다.'],
      },
      { type: 'ul', items: ['백반: 김치찌개', '일품: 돈까스'] },
      { type: 'ol', items: ['정문 출발', '만해광장 통과'] },
    ]);
  });

  it('GFM 테이블을 헤더와 행으로 파싱한다', () => {
    const md = [
      '| 식당 | 코너 | 메뉴 |',
      '| --- | --- | --- |',
      '| 상록원 3층 | 백반 | 제육볶음 |',
      '| 상록원 1층 | 솥앤누들 | 우동 |',
    ].join('\n');

    expect(parseMarkdownBlocks(md)).toEqual([
      {
        type: 'table',
        headers: ['식당', '코너', '메뉴'],
        rows: [
          ['상록원 3층', '백반', '제육볶음'],
          ['상록원 1층', '솥앤누들', '우동'],
        ],
      },
    ]);
  });

  it('인용 블록·구분선·코드 블록을 파싱한다', () => {
    const md = [
      '> 운영시간은 변동될 수 있습니다.',
      '---',
      '```text',
      '정문 -> 신공학관',
      '```',
    ].join('\n');

    expect(parseMarkdownBlocks(md)).toEqual([
      { type: 'blockquote', lines: ['운영시간은 변동될 수 있습니다.'] },
      { type: 'hr' },
      { type: 'code', lang: 'text', content: '정문 -> 신공학관' },
    ]);
  });
});
