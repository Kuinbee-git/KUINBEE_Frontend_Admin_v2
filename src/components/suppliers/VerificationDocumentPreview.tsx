'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getFriendlyErrorMessage } from '@/lib/utils/error.utils';
import { supplierApplications } from '@/services/supplier-applications.service';
import {
  enrollReviewerPasskey, getReviewerPasskeyStatus, verifyReviewerPasskey,
} from '@/services/supplier-verification-passkey.service';

type Props = { close: () => void } & (
  | { applicationId: string; reviewId: string; documentId: string }
  | { applicationId?: never; reviewId?: never; documentId?: never }
);
export function VerificationDocumentPreview({ applicationId, reviewId, documentId, close }: Props) {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof getReviewerPasskeyStatus>>>();
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    getReviewerPasskeyStatus()
      .then(value => { if (current) setStatus(value); })
      .catch(e => { if (current) setError(getFriendlyErrorMessage(e)); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!status?.verified || !applicationId || !reviewId || !documentId) return;
    const controller = new AbortController();
    let url = '';
    supplierApplications.preview(applicationId, reviewId, documentId, page, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(result.image);
        setImage(url);
        setPages(result.pages);
      })
      .catch((e: { code?: string }) => {
        if (controller.signal.aborted) return;
        if (e.code === 'MFA_REQUIRED') setStatus(previous => previous && {...previous, verified: false});
        else setError(getFriendlyErrorMessage(e));
      });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [applicationId, reviewId, documentId, page, status?.verified]);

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
      setError(getFriendlyErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function changePage(next: number) {
    setImage('');
    setError('');
    setPage(next);
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{documentId ? 'Verification document' : 'Reviewer passkey'}</DialogTitle>
          <DialogDescription>{documentId
            ? 'Access is limited to the assigned reviewer and logged.'
            : 'Use the device where you want to save your passkey. You can set it up directly on your phone.'}</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!status && !error && <p role="status">Checking reviewer access…</p>}
        {status && !status.verified && (
          <div className="space-y-3">
            {!status.enrolled && (
              status.enrollmentAvailable
                ? <Input aria-label="Reviewer enrollment code" value={code} autoComplete="off" type="password"
                    onChange={event => setCode(event.target.value)} maxLength={43} />
                : <p>Request a reviewer passkey enrollment from your verification administrator.</p>
            )}
            {(status.enrolled || status.enrollmentAvailable) && (
              <Button disabled={busy || (!status.enrolled && code.trim().length !== 43)} onClick={() => void passkey()}>
                {status.enrolled ? 'Verify with passkey' : 'Set up passkey'}
              </Button>
            )}
          </div>
        )}
        {status?.verified && !documentId && <p role="status">Passkey verified for this session.</p>}
        {status?.verified && documentId && (
          <div className="space-y-3">
            {image ? (
              <Image unoptimized src={image} width={1600} height={1600}
                alt={`Verification document page ${page}`} className="mx-auto h-auto max-w-full rounded border" />
            ) : !error && <p role="status">Preparing page…</p>}
            {pages > 1 && (
              <div className="flex items-center justify-between gap-3">
                <Button variant="outline" disabled={page <= 1 || (!image && !error)} onClick={() => changePage(page - 1)}>Previous</Button>
                <span className="text-sm">Page {page} of {pages}</span>
                <Button variant="outline" disabled={page >= pages || (!image && !error)} onClick={() => changePage(page + 1)}>Next</Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
