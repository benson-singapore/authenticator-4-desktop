import { create } from 'zustand';
import { Account, Group } from '@/types';

export function accountsInGroup(accounts: Account[], group: string): Account[] {
  return group === '全部账户' ? accounts : accounts.filter(account => account.group === group);
}

interface AccountStore {
  accounts: Account[];
  groups: Group[];
  selectedGroup: string;
  searchQuery: string;
  setAccounts: (accounts: Account[]) => void;
  setGroups: (groups: Group[]) => void;
  setSelectedGroup: (group: string) => void;
  setSearchQuery: (query: string) => void;
  filteredAccounts: () => Account[];
}

export const useAccountStore = create<AccountStore>((set, get) => ({
  accounts: [],
  groups: [],
  selectedGroup: '全部账户',
  searchQuery: '',
  
  setAccounts: (accounts) => set({ accounts }),
  setGroups: (groups) => set({ groups }),
  setSelectedGroup: (group) => set({ selectedGroup: group }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  
  filteredAccounts: () => {
    const { accounts, selectedGroup, searchQuery } = get();
    let filtered = accountsInGroup(accounts, selectedGroup);
    
    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        acc =>
          acc.name.toLowerCase().includes(query) ||
          (acc.issuer?.toLowerCase().includes(query) ?? false)
      );
    }
    
    return filtered;
  },
}));

