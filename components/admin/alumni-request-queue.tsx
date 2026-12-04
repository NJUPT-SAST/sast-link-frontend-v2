"use client";

import { useCallback, useState } from "react";
import { useSWRConfig } from "swr";

import type { AlumniRequest, AlumniRequestListParams } from "@/lib/api/types";
import { approveAlumniRequest, rejectAlumniRequest, resendAlumniRequestNotification } from "@/lib/api/alumni";
import { toApiError } from "@/lib/api/errors";
import { message } from "@/lib/message";
import { useAlumniRequests, buildAlumniRequestsKey } from "@/hooks/use-alumni-requests";
import { PENDING_REQUESTS_KEY } from "@/hooks/use-pending-request-counts";
import { useAlumniRequestListParams } from "@/hooks/use-admin-list-params";
import { ALUMNI_REQUEST_STATUS_LABELS } from "@/lib/constants/admin";
import { DEFAULT_PAGE_SIZE } from "@/lib/admin/list-query";
import {
  RequestQueue,
  RequestQueueFilterSelect,
  RequestQueueHint,
  type RequestQueueFilterOption,
} from "@/components/admin/request-queue";
import { RequestKindSwitch } from "@/components/admin/request-kind-tabs";
import { AlumniRequestList } from "@/components/admin/alumni-request-list";
import { AlumniRequestReviewDialog } from "@/components/admin/alumni-request-review-dialog";

const STATUS_OPTIONS: RequestQueueFilterOption[] = [
  { value: "", label: "全部状态" },
  ...Object.entries(ALUMNI_REQUEST_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

const NOTIFIED_OPTIONS: RequestQueueFilterOption[] = [
  { value: "", label: "全部" },
  { value: "true", label: "已送达" },
  { value: "false", label: "未送达" },
];

export function AlumniRequestQueue() {
  const { mutate } = useSWRConfig();
  const [filters, setFilters] = useAlumniRequestListParams();
  const { data, isLoading, error } = useAlumniRequests(filters);

  const [reviewing, setReviewing] = useState<AlumniRequest | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [resendingId, setResendingId] = useState<number | null>(null);

  // A verdict moves a ticket out of pending, so the nav and switch dots go with it.
  const refresh = useCallback(() => {
    void mutate(buildAlumniRequestsKey(filters));
    void mutate(PENDING_REQUESTS_KEY);
  }, [mutate, filters]);

  const handleApprove = useCallback(
    async (id: number) => {
      const response = await approveAlumniRequest(id);
      refresh();
      return response.data.data;
    },
    [refresh],
  );

  const handleReject = useCallback(
    async (id: number, reason: string, silent: boolean) => {
      const response = await rejectAlumniRequest(id, { reject_reason: reason, silent });
      // A silent rejection never enqueues anything by design (notify_enqueued
      // is always false), so the queue caveat below belongs to audible
      // rejections only: there the verdict stands even when the notice did not
      // get queued.
      if (silent) {
        message.success("已静默驳回，未向申请人发送邮件");
      } else {
        message[response.data.data.notify_enqueued ? "success" : "warning"](
          response.data.data.notify_enqueued
            ? "已驳回，通知邮件已进入发送队列"
            : "已驳回，但通知邮件未能入队，请手动联系申请人",
        );
      }
      refresh();
    },
    [refresh],
  );

  const handleResend = useCallback(
    async (request: AlumniRequest) => {
      setResendingId(request.id);
      try {
        const response = await resendAlumniRequestNotification(request.id);
        message[response.data.data.notify_enqueued ? "success" : "warning"](
          response.data.data.notify_enqueued
            ? "已重新入队，稍后可刷新查看送达状态"
            : "发送队列已满，请稍后重试",
        );
        refresh();
      } catch (error) {
        message.error(toApiError(error).message);
      } finally {
        setResendingId(null);
      }
    },
    [refresh],
  );

  const updateFilters = (next: AlumniRequestListParams) => setFilters(next);

  return (
    <>
    <RequestQueue
      title="校友建号"
      headerExtra={<RequestKindSwitch />}
      status={{
        value: filters.status ?? "",
        options: STATUS_OPTIONS,
        onChange: (value) =>
          updateFilters({
            ...filters,
            page: 1,
            status: (value || undefined) as AlumniRequestListParams["status"],
          }),
      }}
      keyword={{
        value: filters.keyword ?? "",
        placeholder: "姓名 / 学号 / 邮箱",
        onChange: (value) => updateFilters({ ...filters, page: 1, keyword: value || undefined }),
      }}
      extraFilters={
        <RequestQueueFilterSelect
          id="notified"
          label="通知送达"
          value={filters.notified === undefined ? "" : String(filters.notified)}
          options={NOTIFIED_OPTIONS}
          onChange={(value) =>
            updateFilters({
              ...filters,
              page: 1,
              notified: value === "" ? undefined : value === "true",
            })
          }
        />
      }
      // The backend's `notified` predicate is purely `notified_at IS NULL` and
      // does not imply a status, so 未送达 on its own also lists pending tickets —
      // which have nothing to announce yet. The backlog that actually needs a
      // human is status≠pending AND notified_at IS NULL (the condition behind
      // idx_alumni_requests_pending_notification), and status is a single-value
      // filter, so it cannot express "not pending". Point the reviewer at the
      // combination instead of silently returning an inflated set.
      hint={
        filters.notified === false && filters.status === undefined ? (
          <RequestQueueHint>
            “未送达”也包含尚未审核的申请。要只看待补发的，请把状态选为
            “已通过”或“已驳回”，带“通知未送达”标记的行即待处理项。
          </RequestQueueHint>
        ) : undefined
      }
      isLoading={isLoading}
      error={error}
      onRetry={refresh}
      page={{
        page: data?.page ?? 1,
        pageSize: data?.page_size ?? DEFAULT_PAGE_SIZE,
        total: data?.total ?? 0,
      }}
      onPageChange={(page) => updateFilters({ ...filters, page })}
      onPageSizeChange={(pageSize) => updateFilters({ ...filters, page: 1, page_size: pageSize })}
      // Outside the list branches: after an approval the dialog is the only
      // surface showing the provisioned account, and the refresh that follows
      // must not unmount it.
      overlay={
        <AlumniRequestReviewDialog
          request={reviewing}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          onApprove={handleApprove}
          onReject={handleReject}
        />
      }
    >
      <AlumniRequestList
        requests={data?.requests ?? []}
        resendingId={resendingId}
        onReview={(request) => {
          setReviewing(request);
          setReviewOpen(true);
        }}
        onResend={(request) => void handleResend(request)}
      />
    </RequestQueue>
    </>
  );
}
