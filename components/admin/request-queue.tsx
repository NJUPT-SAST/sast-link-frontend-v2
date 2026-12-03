"use client";

import type { ReactNode } from "react";

import { Pagination } from "@/components/admin/pagination";
import { AdminErrorState } from "@/components/admin/error-state";
import { DotLoading } from "@/components/ui/dot-loading";
import { Select } from "@/components/ui/select";

const queueControlClass =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-base placeholder:text-tertiary focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25";

export interface RequestQueueFilterOption {
  value: string;
  label: string;
}

export interface RequestQueueStatusFilter {
  value: string;
  options: RequestQueueFilterOption[];
  onChange: (value: string) => void;
}

export interface RequestQueueKeywordFilter {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}

export interface RequestQueuePage {
  page: number;
  pageSize: number;
  total: number;
}

interface RequestQueueProps {
  title: string;
  status: RequestQueueStatusFilter;
  /** Omitted on kinds the backend offers no keyword search for. */
  keyword?: RequestQueueKeywordFilter;
  /** Kind-specific controls, rendered after the two shared filters. */
  extraFilters?: ReactNode;
  /** A note under the filter row, for filter combinations that read as
   *  something other than what they select. */
  hint?: ReactNode;
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  page: RequestQueuePage;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  /** The kind's list body. */
  children: ReactNode;
  /** Rendered at the right end of the title row — a kind switch, for queues
   *  that share a surface. */
  headerExtra?: ReactNode;
  /** Content that must outlive the list branches — a review dialog whose result
   *  is the only copy of something, for instance, must not be unmounted by a
   *  refresh that turns into a loading or error state. */
  overlay?: ReactNode;
}

/** The shared frame of a request queue: title, the two filters every kind has
 *  (status, and keyword where the kind supports one), kind-specific filters, the
 *  list, and pagination. What a
 *  row shows and how it is reviewed stay with the kind. */
export function RequestQueue({
  title,
  status,
  keyword,
  extraFilters,
  hint,
  isLoading,
  error,
  onRetry,
  page,
  onPageChange,
  onPageSizeChange,
  children,
  overlay,
  headerExtra,
}: RequestQueueProps) {
  // The filters stay on screen in every state: an error may well be caused by the
  // current filter, and the reviewer has to be able to clear it.
  const body = error ? (
    <AdminErrorState onRetry={onRetry} />
  ) : isLoading ? (
    <div className="flex h-40 items-center justify-center">
      <DotLoading />
    </div>
  ) : (
    <>
      {children}
      <Pagination
        page={page.page}
        pageSize={page.pageSize}
        total={page.total}
        onChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-title2">{title}</h1>
        {headerExtra}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:w-48">
          <label htmlFor="status" className="mb-1.5 block text-xs text-muted-foreground">
            状态
          </label>
          <Select id="status" className={queueControlClass} value={status.value} onChange={(event) => status.onChange(event.target.value)}>
            {status.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
        {keyword && (
          <div className="flex-1">
            <label htmlFor="keyword" className="mb-1.5 block text-xs text-muted-foreground">
              关键词
            </label>
            <input
              id="keyword"
              className={queueControlClass}
              placeholder={keyword.placeholder}
              defaultValue={keyword.value}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                keyword.onChange(event.currentTarget.value.trim());
              }}
            />
          </div>
        )}
        {extraFilters}
      </div>

      {hint}

      {body}
      {overlay}
    </div>
  );
}

/** A labelled select for a kind-specific filter, sized to sit in the filter row. */
export function RequestQueueFilterSelect({
  id,
  label,
  value,
  options,
  onChange,
  className = "sm:w-40",
}: {
  id: string;
  label: string;
  value: string;
  options: RequestQueueFilterOption[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs text-muted-foreground">
        {label}
      </label>
      <Select id={id} className={queueControlClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** The filter-row note slot's content. */
export function RequestQueueHint({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-5 text-tertiary">{children}</p>;
}
