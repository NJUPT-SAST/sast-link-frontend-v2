"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";

import type { AdminOAuthClientRequestListParams, OAuthClientRequest } from "@/lib/api/types";
import { getAdminUsersBatch } from "@/lib/api/admin";
import { REQUEST_NOTIFIED_OPTIONS } from "@/lib/constants/admin";
import { useAdminClientRequests } from "@/hooks/use-client-requests";
import { RequestQueue, RequestQueueFilterSelect, RequestQueueHint, type RequestQueueFilterOption } from "@/components/admin/request-queue";
import { message } from "@/lib/message";
import { toApiError } from "@/lib/api/errors";
import { RequestKindSwitch } from "@/components/admin/request-kind-tabs";
import { OAuthClientRequestList } from "@/components/admin/oauth-client-request-list";
import { OAuthClientRequestReviewDialog } from "@/components/admin/oauth-client-request-review-dialog";

const STATUS_OPTIONS: RequestQueueFilterOption[] = [
  { value: "", label: "全部状态" },
  { value: "pending", label: "待审批" },
  { value: "approved", label: "已批准" },
  { value: "rejected", label: "已驳回" },
];

/** Applicant names for one page of the queue, resolved in a single batch read.
 *  Pending and reviewed rows alike name the applicant, and the reviewer should
 *  not have to switch pages to see who is asking. */
function useRequesterNames(requests: OAuthClientRequest[]) {
  const ids = useMemo(
    () => Array.from(new Set(requests.map((r) => r.requester_user_id))).sort((a, b) => a - b),
    [requests],
  );
  const { data } = useSWR(
    () => (ids.length ? `admin-requester-names:${ids.join(",")}` : null),
    async () => (await getAdminUsersBatch(ids)).data.data.users,
    // Keep the previous page's names while the next page loads rather than
    // blanking every row; ids new to the page still show 用户 #N until the batch
    // resolves.
    { revalidateOnFocus: false, keepPreviousData: true },
  );
  const names: Record<number, string> = {};
  for (const user of data ?? []) names[user.id] = user.name || `用户 #${user.id}`;
  return names;
}

export default function AdminOAuthClientRequestsPage() {
  const [params, setParams] = useState<AdminOAuthClientRequestListParams>({ page: 1, page_size: 20 });
  const { page, isLoading, error, refresh, busy, approve, reject, resend } = useAdminClientRequests(params);
  const [reviewing, setReviewing] = useState<OAuthClientRequest | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [resendingId, setResendingId] = useState<number | null>(null);
  const requests = page?.requests ?? [];
  const requesterNames = useRequesterNames(requests);

  const update = (next: Partial<AdminOAuthClientRequestListParams>) =>
    setParams((current) => ({ ...current, page: 1, ...next }));

  // The dialog reads the approval's outcome off its own result view; the
  // rejection closes it, so its queue caveat is a toast from here.
  const handleReject = async (id: number, reason: string) => {
    const verdict = await reject(id, reason);
    if (verdict) {
      message[verdict.notify_enqueued ? "success" : "warning"](
        verdict.notify_enqueued ? "已驳回，结果邮件已进入发送队列" : "已驳回，但结果邮件未能入队，请在列表中重发通知",
      );
    }
  };

  const handleResend = async (request: OAuthClientRequest) => {
    setResendingId(request.id);
    try {
      const result = await resend(request.id);
      message[result.notify_enqueued ? "success" : "warning"](
        result.notify_enqueued ? "已重新入队，稍后可刷新查看送达状态" : "未能重新入队，请稍后重试；持续失败请手动联系申请人",
      );
    } catch (caught) {
      message.error(toApiError(caught).message);
    } finally {
      setResendingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <RequestQueue
        title="应用申请"
        headerExtra={<RequestKindSwitch />}
        status={{
          value: params.status ?? "",
          options: STATUS_OPTIONS,
          onChange: (value) => update({ status: (value || undefined) as AdminOAuthClientRequestListParams["status"] }),
        }}
        hint={
          params.notified === false && params.status === undefined ? (
            <RequestQueueHint>
              “未送达”也包含尚未审核的申请。要只看待补发的，请把状态选为
              “已批准”或“已驳回”，卡片上带“通知状态”的行即待处理项。
            </RequestQueueHint>
          ) : undefined
        }
        extraFilters={
          <RequestQueueFilterSelect
            id="notified"
            label="通知送达"
            value={params.notified === undefined ? "" : String(params.notified)}
            options={REQUEST_NOTIFIED_OPTIONS}
            onChange={(value) => update({ notified: value === "" ? undefined : value === "true" })}
          />
        }
        isLoading={isLoading}
        error={error}
        onRetry={refresh}
        page={{ page: page?.page ?? 1, pageSize: page?.page_size ?? 20, total: page?.total ?? 0 }}
        onPageChange={(next) => setParams((current) => ({ ...current, page: next }))}
        onPageSizeChange={(size) => setParams((current) => ({ ...current, page: 1, page_size: size }))}
        overlay={
          <OAuthClientRequestReviewDialog
            request={reviewing}
            requesterName={reviewing ? requesterNames[reviewing.requester_user_id] : undefined}
            open={reviewOpen}
            onOpenChange={setReviewOpen}
            onApprove={approve}
            onReject={handleReject}
          />
        }
      >
        <OAuthClientRequestList
          requests={requests}
          requesterNames={requesterNames}
          busy={busy}
          onReview={(request) => {
            setReviewing(request);
            setReviewOpen(true);
          }}
          onResend={(request) => void handleResend(request)}
          resendingId={resendingId}
        />
      </RequestQueue>
    </div>
  );
}
