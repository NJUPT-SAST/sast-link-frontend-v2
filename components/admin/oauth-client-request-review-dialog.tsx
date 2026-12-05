"use client";

import { useEffect, useRef, useState } from "react";

import type { OAuthClientRequest, OAuthClientRequestVerdict } from "@/lib/api/types";
import { toApiError } from "@/lib/api/errors";
import { CODE_REQUEST_REVIEWED, CODE_VALIDATION_FAILED } from "@/lib/api/error-codes";
import { message } from "@/lib/message";
import { Button } from "@/components/ui/button";
import { DotLoading } from "@/components/ui/dot-loading";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface OAuthClientRequestReviewDialogProps {
  request: OAuthClientRequest | null;
  requesterName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApprove: (id: number) => Promise<OAuthClientRequestVerdict>;
  onReject: (id: number, reason: string) => Promise<OAuthClientRequestVerdict | void>;
}

const MAX_REASON = 500;

type Mode = "review" | "confirm-approve" | "reject" | "approved";

/** Review a registration request. Approval registers the client with the
 *  applicant as owner from the stored snapshot — there is nothing to edit here,
 *  anything wrong with the data is grounds for a rejection with a reason. A
 *  request carrying a user scope is a capability grant, so it is spelled out
 *  above the approve button. */
export function OAuthClientRequestReviewDialog({
  request,
  requesterName,
  open,
  onOpenChange,
  onApprove,
  onReject,
}: OAuthClientRequestReviewDialogProps) {
  return <ReviewSession key={request?.id ?? "empty"} {...{ request, requesterName, open, onOpenChange, onApprove, onReject }} />;
}

function ReviewSession({ request, requesterName, open, onOpenChange, onApprove, onReject }: OAuthClientRequestReviewDialogProps) {
  const mounted = useRef(false);
  const submitting = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [mode, setMode] = useState<Mode>("review");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<OAuthClientRequestVerdict | null>(null);

  const userScopes = request?.scopes.filter((s) => s.startsWith("user:")) ?? [];

  const reset = () => {
    setMode("review");
    setLoading(false);
    setError(undefined);
    setReason("");
    setResult(null);
  };
  const close = () => {
    reset();
    onOpenChange(false);
  };

  const handleReviewedElsewhere = () => {
    message.warning("该申请已被处理，请查看最新状态");
    close();
  };

  const approve = async () => {
    if (!request || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError(undefined);
    try {
      const data = await onApprove(request.id);
      if (!mounted.current) return;
      setResult(data);
      setMode("approved");
    } catch (caught) {
      if (!mounted.current) return;
      const apiError = toApiError(caught);
      if (apiError.code === CODE_REQUEST_REVIEWED) {
        handleReviewedElsewhere();
        return;
      }
      if (apiError.code === CODE_VALIDATION_FAILED) {
        // The applicant lost the owner role or closed the account since filing:
        // the ticket stays pending and is the reviewer's to close.
        setError("申请人已降级或注销，请驳回。");
      } else if (apiError.status === 400) {
        // A snapshot the current rules reject: the way out is a rejection that
        // says what to change.
        setError(`${apiError.message}，请驳回并说明需修改处。`);
      } else {
        // A throttle, an outage or a network blip is no reason to reject: show
        // the reason and let the reviewer retry.
        setError(apiError.message);
      }
    } finally {
      submitting.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  const reject = async () => {
    if (!request || submitting.current) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("请填写驳回原因");
      return;
    }
    submitting.current = true;
    setLoading(true);
    setError(undefined);
    try {
      await onReject(request.id, trimmed);
      if (mounted.current) close();
    } catch (caught) {
      if (!mounted.current) return;
      const apiError = toApiError(caught);
      if (apiError.code === CODE_REQUEST_REVIEWED) {
        handleReviewedElsewhere();
        return;
      }
      setError(apiError.message);
    } finally {
      submitting.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (submitting.current) return;
        if (!next) close();
        else onOpenChange(true);
      }}
    >
      <DialogContent
        className="sm:max-w-lg"
        showCloseButton={!loading}
        onEscapeKeyDown={(event) => { if (loading) event.preventDefault(); }}
        onInteractOutside={(event) => { if (loading) event.preventDefault(); }}
        aria-busy={loading}
      >
        {mode === "approved" && result ? (
          <>
            <DialogHeader>
              <DialogTitle className="type-title3">已批准</DialogTitle>
              <DialogDescription className="text-muted-foreground">
                客户端已注册到申请人名下（{result.client_id ?? "客户端已删除"}）。
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-lg border border-hairline bg-card p-3 text-sm leading-6 text-muted-foreground">
              {result.secret_pending
                ? "密钥由申请人自行生成。"
                : "公开客户端没有密钥。"}
            </div>
            <p className="text-sm leading-6 text-muted-foreground">
              {result.notify_enqueued
                ? "结果邮件已进入发送队列。"
                : "结果邮件未能入队，请在列表中重发通知。"}
            </p>
            <DialogFooter>
              <Button onClick={close}>完成</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="type-title3">
                {mode === "confirm-approve" ? "确认批准" : mode === "reject" ? "驳回申请" : "审核申请"}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {request && (
                  <>
                    {requesterName ?? `用户 #${request.requester_user_id}`} 申请注册「{request.client_name}」
                    （{request.client_type === "third_party" ? "机密客户端" : "公开客户端"}）
                  </>
                )}
              </DialogDescription>
            </DialogHeader>

            {request && mode !== "reject" && (
              <dl className="grid grid-cols-[5.5em_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                <dt className="text-tertiary">用途</dt>
                <dd className="break-words">{request.description || "（未填写）"}</dd>
                <dt className="text-tertiary">回调地址</dt>
                <dd className="break-all">{request.redirect_uris.join("、")}</dd>
                <dt className="text-tertiary">授权类型</dt>
                <dd>{request.grant_types.join("、")}</dd>
                <dt className="text-tertiary">权限范围</dt>
                <dd className="break-all">
                  {request.scopes.join(" ")}
                  {userScopes.length > 0 && (
                    <span className="mt-1 block text-warning">
                      含 user:* 权限：批准后应用可以用户的身份读写其资料。
                    </span>
                  )}
                </dd>
              </dl>
            )}

            {mode === "confirm-approve" && (
              <p className="text-sm leading-6 text-muted-foreground">
                将按以上内容注册客户端。
              </p>
            )}

            {mode === "reject" && (
              <label className="flex flex-col gap-1.5 text-sm">
                驳回原因
                <textarea
                  value={reason}
                  maxLength={MAX_REASON}
                  rows={3}
                  placeholder="说明需要修改的地方，例如回调地址需使用 https"
                  onChange={(event) => setReason(event.target.value)}
                  disabled={loading}
                  className="w-full rounded-lg border border-input bg-card px-3 py-2 text-base placeholder:text-tertiary focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                />
              </label>
            )}

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

            <DialogFooter className="gap-2 sm:justify-between">
              {mode === "review" ? (
                <>
                  <Button variant="outline" onClick={() => setMode("reject")} disabled={loading}>
                    驳回
                  </Button>
                  <Button onClick={() => setMode("confirm-approve")} disabled={loading}>
                    批准
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={() => { reset(); }} disabled={loading}>
                    返回
                  </Button>
                  <Button
                    variant={mode === "reject" ? "destructive" : "default"}
                    onClick={() => (mode === "reject" ? reject() : approve())}
                    disabled={loading}
                  >
                    {loading ? <DotLoading /> : mode === "reject" ? "确认驳回" : "确认批准"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
