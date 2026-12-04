import { useMutation, useQuery } from '@tanstack/react-query';
import type { ConversationSummary } from '../types/portal';
import { deleteConversation, fetchConversations } from './portalApi';
import { queryClient, queryKeys } from './queryClient';

export function useConversationsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.conversations(),
    queryFn: async () => {
      const res = await fetchConversations();
      return res.items;
    },
    enabled,
  });
}

export function useDeleteConversationMutation() {
  return useMutation({
    mutationFn: (convId: number) => deleteConversation(convId),
    onSuccess: (_data, convId) => {
      queryClient.setQueryData<ConversationSummary[]>(
        queryKeys.conversations(),
        (prev) => (prev ? prev.filter((c) => c.id !== convId) : [])
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.conversations(),
      });
    },
  });
}

export function prependConversationCache(created: ConversationSummary): void {
  queryClient.setQueryData<ConversationSummary[]>(
    queryKeys.conversations(),
    (prev) =>
      prev
        ? [created, ...prev.filter((c) => c.id !== created.id)]
        : [created]
  );
}

export function invalidateConversationsCache(): Promise<void> {
  return queryClient.invalidateQueries({
    queryKey: queryKeys.conversations(),
  });
}
