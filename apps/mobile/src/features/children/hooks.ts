import type { ChildDto } from '@little-moments/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { childrenApi } from '@/api/children';
import { queryKeys } from '@/api/queryKeys';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';

export function useChildren() {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  return useQuery({ queryKey: queryKeys.children, queryFn: childrenApi.list, enabled: signedIn });
}

/**
 * The child whose journal is open. Uses the persisted active child id when it still exists,
 * otherwise the first (owned first) child.
 */
export function useActiveChild(): { child: ChildDto | null; children: ChildDto[]; isLoading: boolean } {
  const { data, isLoading } = useChildren();
  const activeChildId = useUiStore((s) => s.activeChildId);
  const setActiveChildId = useUiStore((s) => s.setActiveChildId);
  const children = data ?? [];
  const child =
    children.find((c) => c.id === activeChildId) ??
    children.find((c) => c.myRole === 'OWNER') ??
    children[0] ??
    null;

  useEffect(() => {
    if (child && child.id !== activeChildId) setActiveChildId(child.id);
  }, [child, activeChildId, setActiveChildId]);

  return { child, children, isLoading };
}

/** Like useActiveChild but for screens that are only reachable with a child. */
export function useRequiredChild(): ChildDto | null {
  return useActiveChild().child;
}
