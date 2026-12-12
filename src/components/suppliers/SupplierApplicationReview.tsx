'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuthorization } from '@/hooks/useAuthorization';
import { PERMISSIONS } from '@/lib/constants/permissions';
import type {
  SupplierReviewDecision,
  SupplierWorkspaceDto,
} from '@/lib/supplier-onboarding-contracts';
import { getFriendlyErrorMessage } from '@/lib/utils/error.utils';
import { supplierApplications } from '@/services/supplier-applications.service';
import { VerificationDocumentPreview } from './VerificationDocumentPreview';
import {
  currentSupplierReview,
  reviewDecisionLabels,
  reviewStatusLabel,
} from './supplierReviewLabels';

type Decision = SupplierReviewDecision['decision'];
type WorkspaceAction = Decision | 'resend' | 'revoke' | 'reopen';

const actionText: Record<WorkspaceAction, { label: string; consequence: string }> = {
  INVITE: {
    label: reviewDecisionLabels.INVITE,
    consequence: 'Send a secure verification invitation by email.',
  },
  REQUEST_INFORMATION: {
    label: reviewDecisionLabels.REQUEST_INFORMATION,
    consequence: 'Return the application to the supplier with your request.',
  },
  REJECT: {
    label: reviewDecisionLabels.REJECT,
    consequence: 'Reject this submission and tell the supplier why.',
  },
  APPROVE: {
    label: reviewDecisionLabels.APPROVE,
    consequence: 'Grant this supplier marketplace access.',
  },
  REQUEST_CHANGES: {
    label: reviewDecisionLabels.REQUEST_CHANGES,
    consequence: 'Return the verification submission so the supplier can make corrections.',
  },
  resend: {
    label: 'Replace invitation',
    consequence: 'Email a new invitation and revoke the previous unused link.',
  },
  revoke: {
    label: 'Revoke invitation',
    consequence: 'Disable the current unused invitation link.',
  },
  reopen: {
    label: 'Reopen for corrections',
    consequence: 'Let the supplier submit a new revision.',
  },
};

function Summary({ values }: { values: Record<string, unknown> }) {
  const provided = Object.entries(values).filter(([, value]) =>
    Array.isArray(value) ? value.length > 0 : value !== '' && value != null
  );
  if (!provided.length)
    return <p className="text-sm text-muted-foreground">No details supplied.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[minmax(8rem,1fr)_3fr]">
      {provided.map(([key, value]) => (
        <div className="contents" key={key}>
          <dt className="capitalize text-muted-foreground">{key.replace(/([A-Z])/g, ' $1')}</dt>
          <dd className="whitespace-pre-wrap break-words">
            {Array.isArray(value) ? value.join(', ') : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SupplierApplicationReview({ id }: { id: string }) {
  const { user, can } = useAuthorization();
  const [data, setData] = useState<SupplierWorkspaceDto>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [decision, setDecision] = useState<WorkspaceAction>();
  const [draftAction, setDraftAction] = useState<WorkspaceAction>();
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState('');
  const [verifyPasskey, setVerifyPasskey] = useState(false);
  const [preview, setPreview] = useState<{
    reviewId: string;
    documentId: string;
    documentName: string;
  }>();
  const [opened, setOpened] = useState<{ reviewId: string; documentIds: string[] }>();

  useEffect(() => {
    let active = true;
    supplierApplications
      .get(id)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((e) => {
        if (active) setError(getFriendlyErrorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [id, refresh]);

  const current = data && currentSupplierReview(data);
  const verification = Boolean(data?.userId);
  const status = data && (data.userId ? data.verificationStatus : data.applicationStatus);
  const owned = !!current?.pickedByAdminId && current.pickedByAdminId === user?.id;
  const canInvite = can({ allOf: [PERMISSIONS.SUPPLIERS.INVITE] });
  const documents = current?.phase === 'VERIFICATION' ? current.snapshot.documents : [];
  const portalDocuments = documents.filter((document) => document.accessMode === 'PORTAL');
  const openedCount =
    opened?.reviewId === current?.id
      ? portalDocuments.filter((document) => opened?.documentIds.includes(document.id)).length
      : 0;
  const choices: Decision[] =
    current?.phase === 'APPLICATION'
      ? ['INVITE', 'REQUEST_INFORMATION', 'REJECT']
      : ['APPROVE', 'REQUEST_CHANGES', 'REJECT'];

  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setDecision(undefined);
      setDraftAction(undefined);
      if (success) setNotice(success);
    } catch (e) {
      const code = typeof e === 'object' && e && 'code' in e ? e.code : undefined;
      if (code === 'MFA_REQUIRED') {
        setDecision(undefined);
        setVerifyPasskey(true);
        setNotice('Verify your passkey, then return to the approval.');
      } else {
        setError(getFriendlyErrorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  }

  function clearAndReload() {
    setData(undefined);
    setError('');
    setNotice('');
    setRefresh((value) => value + 1);
  }

  function choose(action: WorkspaceAction) {
    setError('');
    if (action !== draftAction) {
      setReason('');
      setNotes('');
      setDate('');
    }
    setDraftAction(action);
    setDecision(action);
  }

  const needsReason =
    decision === 'REQUEST_INFORMATION' || decision === 'REQUEST_CHANGES' || decision === 'REJECT';
  const today = new Date().toISOString().slice(0, 10);
  const canConfirm =
    !busy && (!needsReason || reason.trim().length >= 3) && (!date || date >= today);

  async function submit() {
    if (!data || !decision || !canConfirm) return;
    const action = decision;
    if (action === 'resend' || action === 'revoke' || action === 'reopen') {
      await run(async () => {
        setData(
          await supplierApplications.action(
            id,
            action === 'reopen' ? 'reopen' : `invitation/${action}`,
            { version: data.version }
          )
        );
      }, 'Action saved. Check notification activity for updates.');
      return;
    }
    if (!owned || !current || (action === 'INVITE' && !canInvite)) return;
    await run(async () => {
      setData(
        await supplierApplications.decision(id, {
          version: data.version,
          reviewId: current.id,
          decision: action,
          reason,
          internalNotes: notes,
          ...(action === 'REJECT' && date
            ? { reapplyAt: new Date(`${date}T23:59:59Z`).toISOString() }
            : {}),
        })
      );
    }, 'Decision saved. Check notification activity for updates.');
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <header className="space-y-3">
        <Link
          className="text-sm text-primary underline underline-offset-4"
          href={`/dashboard/supplier-applications${verification ? '?stage=verification' : ''}`}
        >
          {verification ? 'Back to document verification' : 'Back to applications'}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="break-all text-2xl font-semibold sm:break-words">
            {data?.identity.name || 'Supplier review'}
          </h1>
          {status && (
            <Badge variant={status === 'SUBMITTED' ? 'default' : 'secondary'}>
              {reviewStatusLabel(verification ? 'VERIFICATION' : 'APPLICATION', status)}
            </Badge>
          )}
        </div>
        {data && <p className="break-all text-sm text-muted-foreground">{data.email}</p>}
      </header>
      {preview && (
        <VerificationDocumentPreview
          applicationId={id}
          {...preview}
          close={() => setPreview(undefined)}
          onViewed={() => {
            const { reviewId, documentId } = preview;
            setOpened((previous) => {
              const ids = previous?.reviewId === reviewId ? previous.documentIds : [];
              if (ids.includes(documentId)) return previous;
              return { reviewId, documentIds: [...ids, documentId] };
            });
          }}
        />
      )}
      {verifyPasskey && <VerificationDocumentPreview close={() => setVerifyPasskey(false)} />}
      {error && !decision && (
        <div role="alert" className="space-y-2 rounded-md border border-destructive p-3 text-sm">
          <p className="text-destructive">{error}</p>
          <Button size="sm" variant="outline" disabled={busy} onClick={clearAndReload}>
            Reload submission
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm">
          {notice}
        </p>
      )}
      {!data && !error && <p role="status">Loading supplier review…</p>}
      {data && (
        <>
          {data.reason && (
            <p className="rounded-md border p-3 text-sm">Supplier feedback · {data.reason}</p>
          )}
          {current && (
            <Card>
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>
                  {current.phase === 'APPLICATION'
                    ? 'Application qualification'
                    : 'Document verification'}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  {owned
                    ? 'Assigned to you'
                    : current.pickedByAdminId
                      ? 'Assigned to another reviewer'
                      : 'Assign the submission to yourself to begin review.'}
                </p>
                {!current.pickedByAdminId && (
                  <Button
                    disabled={busy || !user}
                    onClick={() =>
                      void run(async () => {
                        setData(
                          await supplierApplications.action(id, 'pick', { version: data.version })
                        );
                      }, 'Submission assigned to you.')
                    }
                  >
                    Assign to me
                  </Button>
                )}
                {owned && current.phase === 'VERIFICATION' && (
                  <Button variant="outline" onClick={() => setVerifyPasskey(true)}>
                    Reviewer passkey
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
          {current?.phase === 'VERIFICATION' && (
            <Card>
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>
                  Submitted documents
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {owned
                    ? 'Open each document in the portal before approving verification.'
                    : 'The assigned reviewer can open these documents.'}
                </p>
                {owned && portalDocuments.length > 0 && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {openedCount} of {portalDocuments.length} opened on this page
                  </p>
                )}
              </CardHeader>
              <CardContent className="divide-y">
                {[
                  ...current.snapshot.documentChecklist,
                  {
                    key: 'other',
                    label: 'Other documents',
                    required: false,
                  },
                ].map((slot) => {
                  const files = documents.filter((document) =>
                    slot.key === 'other'
                      ? !current.snapshot.documentChecklist.some(
                          (requirement) => requirement.key === document.requirementKey
                        )
                      : document.requirementKey === slot.key
                  );
                  if (!files.length && slot.key === 'other') return null;
                  return (
                    <section key={slot.key} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-medium">{slot.label}</h3>
                        {slot.key !== 'other' && (
                          <Badge variant="outline">{slot.required ? 'Required' : 'Optional'}</Badge>
                        )}
                      </div>
                      {files.length === 0 ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {slot.required ? 'Required document missing' : 'Not supplied'}
                        </p>
                      ) : (
                        <ul className="mt-2 space-y-1">
                          {files.map((document) => (
                            <li
                              key={document.id}
                              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/40 px-3 py-1.5"
                            >
                              <p className="min-w-0 flex-1 break-all text-sm">{document.name}</p>
                              <Button
                                variant="link"
                                className="h-auto px-0 py-2"
                                aria-label={`${document.accessMode === 'PORTAL' ? 'Open' : 'Download'} ${document.name}`}
                                disabled={busy || !owned}
                                onClick={() => {
                                  if (document.accessMode === 'PORTAL') {
                                    setPreview({
                                      reviewId: current.id,
                                      documentId: document.id,
                                      documentName: document.name,
                                    });
                                  } else {
                                    void run(() =>
                                      supplierApplications.downloadDocument(
                                        id,
                                        current.id,
                                        document
                                      )
                                    );
                                  }
                                }}
                              >
                                {document.accessMode === 'PORTAL' ? 'Open preview' : 'Download'}
                              </Button>
                              {opened?.reviewId === current.id &&
                                opened?.documentIds.includes(document.id) && (
                                  <Badge variant="secondary">Opened</Badge>
                                )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                {current ? 'Exact submitted information' : 'Current saved information'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Summary values={current?.snapshot.identity ?? data.identity} />
              <details
                className="border-t pt-3"
                open={current?.phase === 'APPLICATION' ? true : undefined}
              >
                <summary className="cursor-pointer text-sm font-medium">Capabilities</summary>
                <div className="mt-3">
                  <Summary values={current?.snapshot.capabilities ?? data.capabilities} />
                </div>
              </details>
              {verification && (
                <details className="border-t pt-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    Verification details
                  </summary>
                  <div className="mt-3">
                    <Summary
                      values={current?.snapshot.verificationDetails ?? data.verificationDetails}
                    />
                  </div>
                </details>
              )}
            </CardContent>
          </Card>
          {owned && (
            <Card>
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>
                  Review decision
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {choices
                  .filter((action) => action !== 'INVITE' || canInvite)
                  .map((action) => (
                    <Button
                      key={action}
                      disabled={busy}
                      onClick={() => choose(action)}
                      variant={
                        action === 'REJECT'
                          ? 'destructive'
                          : action === 'REQUEST_INFORMATION' || action === 'REQUEST_CHANGES'
                            ? 'outline'
                            : 'default'
                      }
                    >
                      {reviewDecisionLabels[action]}
                    </Button>
                  ))}
              </CardContent>
            </Card>
          )}
          {!current && data.applicationStatus === 'INVITED' && !data.userId && (
            <Card>
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>
                  Invitation
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm">
                  {data.invitation?.acceptedAt
                    ? 'Accepted'
                    : data.invitation?.revokedAt
                      ? 'Revoked'
                      : data.invitation
                        ? new Date(data.invitation.expiresAt) <= new Date()
                          ? 'Expired'
                          : `Expires ${new Date(data.invitation.expiresAt).toLocaleString()}`
                        : 'No invitation issued'}
                </p>
                {canInvite && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" disabled={busy} onClick={() => choose('resend')}>
                      Replace and resend
                    </Button>
                    {data.invitation &&
                      !data.invitation.revokedAt &&
                      !data.invitation.acceptedAt && (
                        <Button variant="outline" disabled={busy} onClick={() => choose('revoke')}>
                          Revoke invitation
                        </Button>
                      )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
          {status === 'REJECTED' && (
            <Button variant="outline" disabled={busy} onClick={() => choose('reopen')}>
              Reopen for corrections
            </Button>
          )}
          {data.reviews.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>
                  Review history
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.reviews.map((review) => (
                  <details key={review.id} className="border-b pb-3 last:border-0 last:pb-0">
                    <summary className="cursor-pointer text-sm font-medium">
                      {review.phase === 'APPLICATION' ? 'Application' : 'Verification'} · Revision{' '}
                      {review.version} ·{' '}
                      {review.decision && review.decision in reviewDecisionLabels
                        ? reviewDecisionLabels[review.decision as Decision]
                        : review.decision || 'Awaiting review'}
                    </summary>
                    <div className="mt-3 space-y-3">
                      <p className="text-sm text-muted-foreground">
                        Submitted {new Date(review.submittedAt).toLocaleString()}
                      </p>
                      {review.reason && (
                        <p className="whitespace-pre-wrap break-words text-sm">{review.reason}</p>
                      )}
                      {review.internalNotes && (
                        <p className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">
                          Private notes · {review.internalNotes}
                        </p>
                      )}
                      <Summary values={review.snapshot.identity} />
                      <Summary values={review.snapshot.capabilities} />
                    </div>
                  </details>
                ))}
              </CardContent>
            </Card>
          )}
          {!!data.notifications?.length && (
            <Card>
              <CardContent className="pt-6">
                <details>
                  <summary className="cursor-pointer text-sm font-medium">
                    Notification activity
                  </summary>
                  <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                    {data.notifications.map((notification) => (
                      <li key={notification.id}>
                        {notification.queuedAt
                          ? 'Queued'
                          : `Retry scheduled for ${new Date(notification.nextAttemptAt).toLocaleString()}`}
                        {' · '}
                        {notification.deliveryState?.toLowerCase().replaceAll('_', ' ') ||
                          'Status unavailable'}
                        {' · '}
                        {notification.attempts}{' '}
                        {notification.attempts === 1 ? 'attempt' : 'attempts'}
                      </li>
                    ))}
                  </ul>
                  {data.notifications.some((notification) => !notification.queuedAt) && (
                    <Button
                      className="mt-3"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const { queued } = await supplierApplications.retry(id);
                          setData(await supplierApplications.get(id));
                          setNotice(`${queued} notifications queued.`);
                        })
                      }
                    >
                      Retry pending notifications
                    </Button>
                  )}
                </details>
              </CardContent>
            </Card>
          )}
          {decision && (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open && !busy) setDecision(undefined);
              }}
            >
              <DialogContent className="max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{actionText[decision].label}</DialogTitle>
                  <DialogDescription>
                    {actionText[decision].consequence} Account · {data.email}
                  </DialogDescription>
                </DialogHeader>
                {decision in reviewDecisionLabels && (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label htmlFor="supplier-reason">
                        Supplier feedback {needsReason ? '(required)' : '(optional)'}
                      </Label>
                      <Textarea
                        id="supplier-reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        maxLength={2000}
                        rows={3}
                        placeholder={
                          needsReason ? 'Describe what is missing or needs to change' : undefined
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="supplier-notes">Private reviewer notes (optional)</Label>
                      <Textarea
                        id="supplier-notes"
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                        maxLength={3000}
                        rows={3}
                      />
                    </div>
                    {decision === 'REJECT' && (
                      <div className="space-y-2">
                        <Label htmlFor="supplier-reapply">Reapplication date (optional)</Label>
                        <Input
                          id="supplier-reapply"
                          type="date"
                          min={today}
                          value={date}
                          onChange={(event) => setDate(event.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}
                {decision === 'INVITE' && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-medium">
                      Documents requested after invitation
                    </summary>
                    <ul className="mt-2 space-y-2">
                      {data.documentChecklist.map((slot) => (
                        <li key={slot.key}>
                          <p>
                            {slot.label} · {slot.required ? 'Required' : 'Optional'}
                          </p>
                          <p className="text-muted-foreground">
                            {slot.acceptedAlternatives.join(' / ')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <DialogFooter>
                  <Button variant="outline" disabled={busy} onClick={() => setDecision(undefined)}>
                    Cancel
                  </Button>
                  <Button
                    variant={
                      decision === 'REJECT' || decision === 'revoke' ? 'destructive' : 'default'
                    }
                    disabled={!canConfirm}
                    onClick={() => void submit()}
                  >
                    {busy ? 'Saving…' : 'Confirm'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </>
      )}
    </div>
  );
}
