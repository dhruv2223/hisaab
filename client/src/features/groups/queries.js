import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { userTimeZone } from '../../lib/dates.js';

// Every server read the app makes, and the mutations that change them. All
// group data lives under the ['groups'] key, so one invalidation refreshes a
// group's balances, expenses and payments together, plus the dashboard.

export const keys = {
  dashboard: ['dashboard'],
  groups: ['groups'],
  group: (groupId) => ['groups', groupId],
  balances: (groupId) => ['groups', groupId, 'balances'],
  expenses: (groupId, params) => ['groups', groupId, 'expenses', params],
  expense: (groupId, expenseId) => ['groups', groupId, 'expense', expenseId],
  settlements: (groupId) => ['groups', groupId, 'settlements'],
};

const groupPath = (groupId) => `/api/groups/${encodeURIComponent(groupId)}`;

export function useDashboard() {
  return useQuery({
    queryKey: keys.dashboard,
    queryFn: () => api.get(`/api/dashboard?tz=${encodeURIComponent(userTimeZone())}`),
  });
}

export function useGroups() {
  return useQuery({
    queryKey: keys.groups,
    queryFn: async () => (await api.get('/api/groups')).groups,
  });
}

export function useGroup(groupId) {
  return useQuery({
    queryKey: keys.group(groupId),
    queryFn: async () => (await api.get(groupPath(groupId))).group,
  });
}

export function useBalances(groupId) {
  return useQuery({
    queryKey: keys.balances(groupId),
    queryFn: () => api.get(`${groupPath(groupId)}/balances`),
  });
}

export function useExpenses(groupId, { page = 1, category = '' } = {}) {
  const params = { page, category };
  return useQuery({
    queryKey: keys.expenses(groupId, params),
    queryFn: () => {
      const search = new URLSearchParams({ page: String(page), limit: '10' });
      if (category) search.set('category', category);
      return api.get(`${groupPath(groupId)}/expenses?${search}`);
    },
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useExpense(groupId, expenseId, { enabled = true } = {}) {
  return useQuery({
    queryKey: keys.expense(groupId, expenseId),
    queryFn: async () => (await api.get(`${groupPath(groupId)}/expenses/${expenseId}`)).expense,
    enabled,
  });
}

export function useSettlements(groupId) {
  return useQuery({
    queryKey: keys.settlements(groupId),
    queryFn: async () => (await api.get(`${groupPath(groupId)}/settlements`)).settlements,
  });
}

/**
 * A mutation that refreshes every group query and the dashboard when it
 * succeeds, since any change to a group moves balances and totals.
 */
function useGroupMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.groups }),
        queryClient.invalidateQueries({ queryKey: keys.dashboard }),
      ]),
  });
}

export const useCreateGroup = () =>
  useGroupMutation(async (body) => (await api.post('/api/groups', body)).group);

export const useUpdateGroup = (groupId) =>
  useGroupMutation(async (body) => (await api.patch(groupPath(groupId), body)).group);

export function useDeleteGroup(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(groupPath(groupId)),
    onSuccess: () => {
      // The group is gone: drop its queries instead of refetching them into 404s.
      queryClient.removeQueries({ queryKey: keys.group(groupId) });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.groups, exact: true }),
        queryClient.invalidateQueries({ queryKey: keys.dashboard }),
      ]);
    },
  });
}

export const useAddMember = (groupId) =>
  useGroupMutation(async (email) => (await api.post(`${groupPath(groupId)}/members`, { email })).group);

export const useRemoveMember = (groupId) =>
  useGroupMutation((userId) => api.delete(`${groupPath(groupId)}/members/${userId}`));

export const useSaveExpense = (groupId, expenseId) =>
  useGroupMutation(async (body) => {
    const data = expenseId
      ? await api.put(`${groupPath(groupId)}/expenses/${expenseId}`, body)
      : await api.post(`${groupPath(groupId)}/expenses`, body);
    return data.expense;
  });

export const useDeleteExpense = (groupId) =>
  useGroupMutation((expenseId) => api.delete(`${groupPath(groupId)}/expenses/${expenseId}`));

export const useCreateSettlement = (groupId) =>
  useGroupMutation(async (body) => (await api.post(`${groupPath(groupId)}/settlements`, body)).settlement);

export const useDeleteSettlement = (groupId) =>
  useGroupMutation((settlementId) => api.delete(`${groupPath(groupId)}/settlements/${settlementId}`));
