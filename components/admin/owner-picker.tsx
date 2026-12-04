"use client";

import { useEffect, useState } from "react";

import type { AdminUserListParams } from "@/lib/api/types";
import { useAdminUsers } from "@/hooks/use-admin-users";
import { canOwnOAuthClients } from "@/components/admin/permissions";
import { ADMIN_ROLE_LABELS } from "@/lib/constants/admin";
import { cn } from "@/lib/utils";

interface OwnerPickerProps {
  id: string;
  /** Whether the registration is being created (an absent owner means the
   *  acting administrator, and the pick can be cleared) or edited (an absent
   *  owner means unclaimed; the pick can only be replaced, never cleared — the
   *  backend reads null as "no change"). */
  isCreate: boolean;
  /** The owner currently in effect: a user id, or null for none. */
  value: number | null;
  /** Resolved names by user id, so the current owner can be shown by name. */
  ownerNames?: Record<number, string>;
  onChange: (owner: number | null) => void;
  disabled?: boolean;
}

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Picks a registration's owner by searching the user directory. Keyword is
 *  debounced; results show name, student id and role so two same-named members
 *  can be told apart, and only the roles that may hold a client are selectable —
 *  the backend refuses the rest, and the picker should not offer them. */
export function OwnerPicker({ id, isCreate, value, ownerNames, onChange, disabled = false }: OwnerPickerProps) {
  const [keyword, setKeyword] = useState("");
  const query = useDebounced(keyword.trim());
  const params: AdminUserListParams = { keyword: query, page: 1, page_size: 8 };
  // No search, no fetch: the picker only hits the directory once a keyword exists.
  const { data, isLoading } = useAdminUsers(query ? params : undefined);
  // The page resolves owner names only for owners already on a client, so a
  // freshly picked one would read as 用户 #id until the next fetch. The search
  // that found them named them; the pick remembers the name for the 当前 line.
  const [pickedNames, setPickedNames] = useState<Record<number, string>>({});
  const currentName = pickedNames[value ?? -1] ?? ownerNames?.[value ?? -1];

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[13px] text-muted-foreground">
        所有者
      </label>
      <div className="text-sm">
        {value === null ? (
          <span className="text-tertiary">
            {isCreate ? "未指定（默认为当前管理员）" : "未认领"}
          </span>
        ) : (
          <span>
            当前：<strong>{currentName ?? `用户 #${value}`}</strong>
            {isCreate && (
              <button
                type="button"
                className="ml-2 text-xs text-destructive hover:underline"
                onClick={() => onChange(null)}
                disabled={disabled}
              >
                清除
              </button>
            )}
          </span>
        )}
      </div>
      <input
        id={id}
        className={cn(
          "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm placeholder:text-tertiary",
          "focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25",
        )}
        placeholder="按姓名 / 学号 / 邮箱搜索"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        disabled={disabled}
        autoComplete="off"
      />
      {query && (
        <ul className="max-h-48 overflow-y-auto rounded-lg border border-hairline bg-card" aria-label="搜索结果">
          {isLoading && <li className="px-3 py-2 text-xs text-tertiary">搜索中…</li>}
          {!isLoading && (data?.users.length ?? 0) === 0 && (
            <li className="px-3 py-2 text-xs text-tertiary">没有匹配的用户</li>
          )}
          {data?.users.map((user) => {
            const eligible = !!user.role && canOwnOAuthClients(user.role);
            return (
              <li key={user.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                  onClick={() => {
                    if (user.name) setPickedNames((prev) => ({ ...prev, [user.id]: user.name }));
                    onChange(user.id);
                    setKeyword("");
                  }}
                  disabled={disabled || !eligible}
                  title={eligible ? undefined : "仅讲师及以上可设为所有者"}
                >
                  <span>{user.name || `用户 #${user.id}`}</span>
                  <span className="text-xs text-tertiary">
                    {user.student_id ? `${user.student_id} · ` : ""}#{user.id}
                    {user.role ? ` · ${ADMIN_ROLE_LABELS[user.role] ?? user.role}` : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
