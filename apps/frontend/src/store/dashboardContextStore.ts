import { create } from 'zustand';

interface DashboardContextState {
  selectedAccountId?: string;
  setSelectedAccountId: (accountId?: string) => void;
}

export const useDashboardContextStore = create<DashboardContextState>((set) => ({
  selectedAccountId: undefined,
  setSelectedAccountId: (accountId?: string) => set({ selectedAccountId: accountId }),
}));

