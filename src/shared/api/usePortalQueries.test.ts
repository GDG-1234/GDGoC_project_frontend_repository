import { describe, expect, it } from 'vitest';
import type { ConversationSummary } from '../types/portal';
import {
  removeConversationFromCache,
  restoreConversationToCache,
} from './usePortalQueries';

function makeConv(id: number, title = `대화 ${id}`): ConversationSummary {
  return {
    id,
    title,
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
  };
}

describe('conversation optimistic delete cache helpers', () => {
  it('대상 대화를 목록에서 제거하고 원래 위치 스냅샷을 반환한다', () => {
    const list = [makeConv(1), makeConv(2), makeConv(3)];

    const result = removeConversationFromCache(list, 2);

    expect(result.next.map((c) => c.id)).toEqual([1, 3]);
    expect(result.snapshot).toEqual({
      removedItem: list[1],
      removedIndex: 1,
    });
  });

  it('존재하지 않는 ID를 제거할 때는 원본 목록을 유지하고 스냅샷을 반환하지 않는다', () => {
    const list = [makeConv(1), makeConv(2)];

    const result = removeConversationFromCache(list, 999);

    expect(result.next).toBe(list);
    expect(result.snapshot).toBeUndefined();
  });

  it('삭제 실패 시 스냅샷을 원래 인덱스 위치에 복원한다', () => {
    const list = [makeConv(1), makeConv(2), makeConv(3)];
    const { next, snapshot } = removeConversationFromCache(list, 2);

    expect(snapshot).toBeDefined();
    const restored = restoreConversationToCache(next, snapshot!);

    expect(restored.map((c) => c.id)).toEqual([1, 2, 3]);
  });

  it('동시 다건 삭제 중 일부만 복원할 때 남은 목록 범위에 맞춰 안전하게 복원한다', () => {
    const list = [makeConv(1), makeConv(2), makeConv(3)];
    const afterFirst = removeConversationFromCache(list, 3);
    const afterSecond = removeConversationFromCache(afterFirst.next, 2);

    // 2번은 삭제 유지, 3번(원래 index 2)만 실패해 복원
    const restored = restoreConversationToCache(
      afterSecond.next,
      afterFirst.snapshot!
    );

    expect(restored.map((c) => c.id)).toEqual([1, 3]);
  });

  it('이미 같은 ID가 목록에 있으면 중복 복원하지 않는다', () => {
    const conv2 = makeConv(2);
    const list = [makeConv(1), conv2];

    const restored = restoreConversationToCache(list, {
      removedItem: conv2,
      removedIndex: 1,
    });

    expect(restored).toBe(list);
  });
});
