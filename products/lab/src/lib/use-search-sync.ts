import { useEffect, useRef, useState } from "react";
import { CATEGORIES, type CategoryId } from "./categories";
import { updateSearchParams, useSearchParams } from "./nav";

function resolveCategoryParam(raw: string | null): CategoryId {
  return CATEGORIES.some((c) => c.id === raw) ? (raw as CategoryId) : "all";
}

/** 统一管理列表页分类 / 标签 / 防抖搜索词与 URL 查询串的双向同步，避免外部路由变更与防抖竞态。 */
export function useSearchFilterSync(options?: { withTag?: boolean }) {
  const withTag = Boolean(options?.withTag);
  const searchParams = useSearchParams();
  const [category, setCategory] = useState<CategoryId>(() =>
    resolveCategoryParam(searchParams.get("category")),
  );
  const [query, setQuery] = useState(() => searchParams.get("q") || "");
  const [tag, setTag] = useState<string | undefined>(
    () => (withTag ? searchParams.get("tag") || undefined : undefined),
  );
  const syncTimerRef = useRef<number | null>(null);
  const lastSyncedSearchRef = useRef<string>(searchParams.toString());

  const cancelPendingQuerySync = () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
  };

  const commit = (updates: Record<string, string | null | undefined>) => {
    updateSearchParams(updates, { replace: true });
    lastSyncedSearchRef.current = new URLSearchParams(window.location.search).toString();
  };

  useEffect(() => {
    const currentSearch = searchParams.toString();
    if (currentSearch === lastSyncedSearchRef.current) return;
    lastSyncedSearchRef.current = currentSearch;
    cancelPendingQuerySync();
    setCategory(resolveCategoryParam(searchParams.get("category")));
    if (withTag) setTag(searchParams.get("tag") || undefined);
    setQuery(searchParams.get("q") || "");
  }, [searchParams, withTag]);

  useEffect(() => () => cancelPendingQuerySync(), []);

  const changeCategory = (catId: CategoryId) => {
    cancelPendingQuerySync();
    setCategory(catId);
    if (withTag) setTag(undefined);
    commit({
      category: catId === "all" ? null : catId,
      ...(withTag ? { tag: null } : {}),
      q: query || null,
    });
  };

  const changeQuery = (nextQuery: string) => {
    setQuery(nextQuery);
    cancelPendingQuerySync();
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      commit({ q: nextQuery || null });
    }, 250);
  };

  const clearQuery = () => {
    cancelPendingQuerySync();
    setQuery("");
    commit({ q: null });
  };

  const selectTag = (nextTag: string | undefined) => {
    if (!withTag) return;
    cancelPendingQuerySync();
    setTag(nextTag);
    commit({ tag: nextTag || null, q: query || null });
  };

  const clearAll = () => {
    cancelPendingQuerySync();
    setQuery("");
    setCategory("all");
    if (withTag) setTag(undefined);
    commit({
      category: null,
      ...(withTag ? { tag: null } : {}),
      q: null,
    });
  };

  return {
    category,
    query,
    tag,
    changeCategory,
    changeQuery,
    clearQuery,
    selectTag,
    clearAll,
  };
}
