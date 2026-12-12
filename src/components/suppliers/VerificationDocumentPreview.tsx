'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getFriendlyErrorMessage } from '@/lib/utils/error.utils';
import { supplierApplications } from '@/services/supplier-applications.service';
import {
  enrollReviewerPasskey,
  getReviewerPasskeyStatus,
  verifyReviewerPasskey,
} from '@/services/supplier-verification-passkey.service';

type Props = { close: () => void } & (
  | {
      applicationId: string;
      reviewId: string;
      documentId: string;
      documentName?: string;
      onViewed?: () => void;
    }
  | {
      applicationId?: never;
      reviewId?: never;
      documentId?: never;
      documentName?: never;
      onViewed?: never;
    }
);
export function VerificationDocumentPreview({
  applicationId,
  reviewId,
  documentId,
  documentName,
  onViewed,
  close,
}: Props) {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof getReviewerPasskeyStatus>>>();
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [scanBlocked, setScanBlocked] = useState(false);

  useEffect(() => {
    let current = true;
    getReviewerPasskeyStatus()
      .then((value) => {
        if (current) setStatus(value);
      })
      .catch((e) => {
        if (current) setError(getFriendlyErrorMessage(e));
      });
    return () => {
      current = false;
    };
  }, [statusAttempt]);

  useEffect(() => {
    if (!status?.verified || !applicationId || !reviewId || !documentId) return;
    const controller = new AbortController();
    let url = '';
    supplierApplications
      .preview(applicationId, reviewId, documentId, page, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(result.image);
        setImage(url);
        setPages(result.pages);
      })
      .catch(async (e: { code?: string }) => {
        if (controller.signal.aborted) return;
        if (e.code === 'MFA_REQUIRED') {
          setImage('');
          setStatus((previous) => previous && { ...previous, verified: false });
          setError('Your document access expired. Verify your passkey to reopen the preview.');
        } else if (e.code === 'DOCUMENT_SCAN_REQUIRED') {
          const scan = await supplierApplications
            .scanStatus(applicationId, reviewId, documentId, controller.signal)
            .catch(() => undefined);
          if (controller.signal.aborted) return;
          setScanBlocked(scan === 'BLOCKED');
          setError(
            scan === 'BLOCKED'
              ? 'This file did not clear security checks. Request a replacement from the supplier.'
              : 'The security check has not cleared this file yet. Try the preview again shortly.'
          );
        } else {
          setScanBlocked(e.code === 'DOCUMENT_FORMAT_BLOCKED');
          setError(getFriendlyErrorMessage(e));
        }
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [applicationId, reviewId, documentId, page, previewAttempt, status?.verified]);

  async function passkey() {
    setError('');
    setBusy(true);
    try {
      if (!status?.enrolled) {
        await enrollReviewerPasskey(code.trim());
        setCode('');
        setStatus({ enrolled: true, enrollmentAvailable: false, verified: false });
        return;
      }
      await verifyReviewerPasskey();
      setStatus(await getReviewerPasskeyStatus());
    } catch (e) {
      const code = typeof e === 'object' && e && 'code' in e ? e.code : undefined;
      if (e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'AbortError')) {
        setError(
          'The prompt closed or timed out. Try again on the device that holds your passkey.'
        );
      } else if (code === 'MFA_INVALID_ENROLLMENT') {
        setError(
          'This setup code is invalid, expired, or already used. Check the code or request a fresh one.'
        );
        const latest = await getReviewerPasskeyStatus().catch(() => undefined);
        if (latest) setStatus(latest);
      } else if (code === 'MFA_INVALID_RESPONSE' || code === 'MFA_CHALLENGE_EXPIRED') {
        setError(
          'The passkey check could not finish. Start a fresh prompt and select the saved Kuinbee passkey.'
        );
      } else {
        setError(getFriendlyErrorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  }

  function changePage(next: number) {
    setImage('');
    setError('');
    setScanBlocked(false);
    setPage(next);
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className={`max-h-[90dvh] overflow-auto ${documentId && status?.verified ? 'sm:max-w-4xl' : 'sm:max-w-md'}`}
      >
        <DialogHeader>
          <DialogTitle>{documentId ? 'Verification document' : 'Reviewer passkey'}</DialogTitle>
          <DialogDescription>
            {documentId
              ? documentName || 'Access is limited to the assigned reviewer and logged.'
              : 'Verify your identity to open supplier documents.'}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!status && !error && <p role="status">Checking reviewer access…</p>}
        {!status && error && (
          <Button
            variant="outline"
            onClick={() => {
              setError('');
              setStatusAttempt((attempt) => attempt + 1);
            }}
          >
            Check again
          </Button>
        )}
        {status && !status.verified && (
          <div className="space-y-3">
            {status.enrolled ? (
              <p className="text-sm text-muted-foreground">
                Use the device where you saved your passkey. If it’s saved on your phone, open Admin
                on that phone to skip the QR scan.
              </p>
            ) : status.enrollmentAvailable ? (
              <div className="space-y-2">
                <Label htmlFor="reviewer-enrollment-code">Reviewer enrollment code</Label>
                <Input
                  id="reviewer-enrollment-code"
                  value={code}
                  autoComplete="off"
                  type="password"
                  onChange={(event) => setCode(event.target.value)}
                  maxLength={43}
                />
                <p className="text-sm text-muted-foreground">
                  Use this code once on the device where you want to save the passkey.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Ask your verification administrator for a one-time setup code.
              </p>
            )}
            {(status.enrolled || status.enrollmentAvailable) && (
              <Button
                disabled={busy || (!status.enrolled && code.trim().length !== 43)}
                onClick={() => void passkey()}
              >
                {busy
                  ? 'Waiting for your device…'
                  : status.enrolled
                    ? 'Verify with passkey'
                    : 'Set up passkey'}
              </Button>
            )}
          </div>
        )}
        {status?.verified && !documentId && (
          <>
            <p role="status" className="text-sm">
              Passkey verified for this session. You can now open documents assigned to you.
            </p>
            <DialogFooter>
              <Button onClick={close}>Done</Button>
            </DialogFooter>
          </>
        )}
        {status?.verified && documentId && (
          <div className="space-y-3">
            {image ? (
              <Image
                unoptimized
                src={image}
                width={1600}
                height={1600}
                alt={`Verification document page ${page}`}
                onLoad={onViewed}
                className="mx-auto h-auto max-w-full rounded border"
              />
            ) : (
              !error && <p role="status">Preparing page…</p>
            )}
            {error && !scanBlocked && (
              <Button
                variant="outline"
                onClick={() => {
                  setImage('');
                  setError('');
                  setPreviewAttempt((attempt) => attempt + 1);
                }}
              >
                Retry preview
              </Button>
            )}
            {pages > 1 && (
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="outline"
                  disabled={page <= 1 || (!image && !error)}
                  onClick={() => changePage(page - 1)}
                >
                  Previous
                </Button>
                <span className="text-sm">
                  Page {page} of {pages}
                </span>
                <Button
                  variant="outline"
                  disabled={page >= pages || (!image && !error)}
                  onClick={() => changePage(page + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
