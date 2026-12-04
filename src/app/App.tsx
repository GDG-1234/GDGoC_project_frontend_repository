import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { GuideWorkspacePage } from '../pages/GuideWorkspacePage';
import { queryClient } from '../shared/api/queryClient';

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <GuideWorkspacePage />
    </QueryClientProvider>
  );
};
