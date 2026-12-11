'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { useAuthorization } from '@/hooks/useAuthorization';
import { getFriendlyErrorMessage } from '@/lib/utils/error.utils';
import { supplierApplications } from '@/services/supplier-applications.service';
import { VerificationDocumentPreview } from './VerificationDocumentPreview';
import type { SupplierWorkspaceDto, SupplierReviewDecision } from '@/lib/supplier-onboarding-contracts';

function Summary({values}: {values: Record<string, unknown>}) {return <dl className="grid grid-cols-1 md:grid-cols-[minmax(140px,1fr)_3fr] gap-x-6 gap-y-3 text-sm">{Object.entries(values).map(([key, value]) => <div className="contents" key={key}><dt className="text-muted-foreground capitalize">{key.replace(/([A-Z])/g, ' $1')}</dt><dd className="whitespace-pre-wrap break-words">{Array.isArray(value) ? value.join(', ') || 'Not supplied' : String(value || 'Not supplied')}</dd></div>)}</dl>;}
export function SupplierApplicationReview({id}: {id: string}) {
  const { user } = useAuthorization();
  const [data, setData] = useState<SupplierWorkspaceDto | null>(null); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false); const [reason, setReason] = useState(''); const [notes, setNotes] = useState(''); const [date, setDate] = useState('');
  const [confirm, setConfirm] = useState<SupplierReviewDecision['decision'] | null>(null);
  const [preview, setPreview] = useState<{reviewId: string; documentId: string}>();
  useEffect(() => {let active = true;supplierApplications.get(id).then(value => {if (active) setData(value);}).catch(err => {if (active) setError(err.message);});return () => {active = false;};}, [id]);
  async function run(action: () => Promise<SupplierWorkspaceDto>, success: string) {setBusy(true);setError('');setNotice('');try {setData(await action());setNotice(success);setConfirm(null);}catch(err) {setError(err instanceof Error ? err.message : 'Unable to complete action');}finally {setBusy(false);}}
  const current = data?.reviews.find(review => review.decision === null);
  return <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6"><Link href="/dashboard/supplier-applications" className="text-sm underline">Back to applications</Link><h1 className="text-2xl font-semibold">{data?.identity.name || 'Supplier application'}</h1>
    {preview && <VerificationDocumentPreview applicationId={id} {...preview} close={() => setPreview(undefined)} />}
    {error && <p role="alert" className="border border-destructive text-destructive rounded-lg p-4">{error}</p>}{notice && <p role="status" className="border rounded-lg p-4">{notice}</p>}
    {!data && !error && <p>Loading application…</p>}
    {data && <><p className="text-muted-foreground">{data.email} · {data.userId ? `Verification: ${data.verificationStatus}` : `Application: ${data.applicationStatus}`} · version {data.version}</p>
      {data.reason && <p className="rounded-lg border p-4">Supplier feedback: {data.reason}</p>}
      <Card><CardHeader><CardTitle role="heading" aria-level={2}>{current ? 'Exact submitted information' : 'Current saved information'}</CardTitle></CardHeader><CardContent className="space-y-7">
        <Summary values={current?.snapshot.identity || data.identity}/><hr/><Summary values={current?.snapshot.capabilities || data.capabilities}/>
        {data.userId && <><hr/><Summary values={current?.snapshot.verificationDetails || data.verificationDetails}/></>}
        {current?.phase === 'VERIFICATION' && (
          <div className="space-y-4 border-t pt-4">
            <h3 className="font-semibold">Submitted verification documents</h3>
            {current.pickedByAdminId !== user?.id && (
              <p className="text-sm text-muted-foreground">
                The assigned reviewer can access documents from this submission.
              </p>
            )}
            {current.snapshot.documentChecklist.map(slot => {
              const documents = current.snapshot.documents.filter(d => d.requirementKey === slot.key);
              return (
                <section key={slot.key} className="border-b py-3">
                  <h4 className="font-medium">{slot.label} · {slot.required ? 'Required' : 'Optional'}</h4>
                  <p className="mt-2 text-sm text-muted-foreground">{slot.acceptedAlternatives.join(' / ')}</p>
                  {documents.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">Not supplied</p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {documents.map(document => (
                        <li key={document.id}>
                          <Button variant="link" className="h-auto p-0"
                            disabled={busy || current.pickedByAdminId !== user?.id}
                            onClick={async () => {
                              if (document.accessMode === 'PORTAL') {
                                setPreview({reviewId: current.id, documentId: document.id});
                                return;
                              }
                              setBusy(true);
                              setError('');
                              try {
                                await supplierApplications.downloadDocument(id, current.id, document);
                              } catch (error) {
                                setError(getFriendlyErrorMessage(error));
                              } finally {
                                setBusy(false);
                              }
                            }}>
                            {document.accessMode === 'PORTAL' && 'View document · '}{document.name} · {Math.ceil(document.size / 1024)} KB
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </CardContent></Card>
      {current && <Card><CardHeader><CardTitle role="heading" aria-level={2}>{current.phase === 'APPLICATION' ? 'Application qualification' : 'Final verification review'}</CardTitle></CardHeader><CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">Pick this exact submission before deciding. A concurrent or stale decision will be rejected. Inviting a supplier sends a secure email; approval opens supplier operations.</p>
        <Button disabled={busy} variant="outline" onClick={() => run(() => supplierApplications.action(id, 'pick', {version: data.version}), 'Submission picked for review.')}>Pick submission</Button>
        <div className="grid gap-5 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="supplier-reason">Supplier-facing reason / requested corrections</Label><Textarea id="supplier-reason" value={reason} maxLength={2000} rows={4} onChange={e => setReason(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="supplier-internal-notes">Internal notes (admins only)</Label><Textarea id="supplier-internal-notes" value={notes} maxLength={3000} rows={4} onChange={e => setNotes(e.target.value)}/></div></div>
        <div className="space-y-2 max-w-sm"><Label htmlFor="supplier-reapply">Eligible reapplication date (for rejection, optional)</Label><Input id="supplier-reapply" type="date" value={date} onChange={e => setDate(e.target.value)}/><p className="text-xs text-muted-foreground">Without a date, the supplier can contact support and an admin can reopen for a changed offering.</p></div>
        {current.phase === 'APPLICATION' && <div className="rounded-lg border p-4 text-sm"><p className="font-medium mb-2">Global verification checklist on invitation</p>{data.documentChecklist.map(slot => <p key={slot.key} className="mt-2">{slot.label} — {slot.required ? 'required' : 'optional'}<span className="block text-muted-foreground">{slot.acceptedAlternatives.join(' / ')}</span></p>)}</div>}
        <div className="flex flex-wrap gap-3">{(current.phase === 'APPLICATION' ? ['INVITE', 'REQUEST_INFORMATION', 'REJECT'] as const : ['APPROVE', 'REQUEST_CHANGES', 'REJECT'] as const).map(decision => <Button key={decision} disabled={busy} variant={decision === 'REJECT' ? 'destructive' : 'outline'} onClick={() => setConfirm(decision)}>{decision.replaceAll('_', ' ')}</Button>)}</div>
        {confirm && <div role="group" aria-label="Confirm supplier decision" className="rounded-lg border p-5 space-y-4"><p className="font-medium">Confirm {confirm.toLowerCase().replaceAll('_', ' ')} for {data.email}?</p>{['REJECT', 'REQUEST_INFORMATION', 'REQUEST_CHANGES'].includes(confirm) && reason.trim().length < 3 && <p className="text-sm text-destructive">Provide an actionable supplier-facing reason first.</p>}<div className="flex gap-3"><Button disabled={busy || (['REJECT', 'REQUEST_INFORMATION', 'REQUEST_CHANGES'].includes(confirm) && reason.trim().length < 3)} onClick={() => run(() => supplierApplications.decision(id, {version: data.version, reviewId: current.id, decision: confirm, reason, internalNotes: notes, ...(date ? {reapplyAt: new Date(`${date}T23:59:59Z`).toISOString()} : {})}), 'Decision saved. Notification is durably queued.')}>Confirm decision</Button><Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Cancel</Button></div></div>}
      </CardContent></Card>}
      {!current && data.applicationStatus === 'INVITED' && !data.userId && <Card><CardHeader><CardTitle role="heading" aria-level={2}>Invitation</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-sm">{data.invitation?.revokedAt ? 'Revoked' : data.invitation?.acceptedAt ? 'Accepted' : data.invitation ? `Expires ${new Date(data.invitation.expiresAt).toLocaleString()}` : 'No invitation issued'}</p><div className="flex gap-3"><Button disabled={busy} variant="outline" onClick={() => run(() => supplierApplications.action(id, 'invitation/resend', {version: data.version}), 'Replacement invitation queued. Previous unused invitation revoked.')}>Replace and resend</Button><Button disabled={busy} variant="outline" onClick={() => run(() => supplierApplications.action(id, 'invitation/revoke', {version: data.version}), 'Invitation revoked.')}>Revoke invitation</Button></div></CardContent></Card>}
      {(data.userId ? data.verificationStatus : data.applicationStatus) === 'REJECTED' && <Card><CardHeader><CardTitle role="heading" aria-level={2}>Reapplication</CardTitle></CardHeader><CardContent><p className="text-sm mb-4">Reopen explicitly for a changed offering or corrected eligibility. Previous decisions remain recorded.</p><Button disabled={busy} variant="outline" onClick={() => run(() => supplierApplications.action(id, 'reopen', {version: data.version}), 'Reopened. The supplier can now correct and resubmit.')}>Allow reapplication now</Button></CardContent></Card>}
      <Card><CardHeader><CardTitle role="heading" aria-level={2}>Review history</CardTitle></CardHeader><CardContent className="space-y-4">{data.reviews.length === 0 && <p className="text-sm text-muted-foreground">No explicit submission yet.</p>}{data.reviews.map(review => <details key={review.id} className="border-b pb-4"><summary className="cursor-pointer">{review.phase} · version {review.version} · {review.decision || 'Awaiting review'} · {new Date(review.submittedAt).toLocaleString()}</summary><p className="my-4 text-sm">{review.reason}</p>{review.internalNotes && <p className="my-4 p-3 rounded-lg border text-sm">Internal notes: {review.internalNotes}</p>}<Summary values={review.snapshot.identity}/><div className="mt-4"><Summary values={review.snapshot.capabilities}/></div></details>)}</CardContent></Card>
      <Card><CardHeader><CardTitle role="heading" aria-level={2}>Notification delivery queue</CardTitle></CardHeader><CardContent><p className="text-sm text-muted-foreground mb-4">Queued means the mail worker accepted the job; delivery and capture are checked in the mail worker. Failed enqueue attempts retry durably.</p>{data.notifications?.map(n => <p key={n.id} className="text-sm py-2">{n.queuedAt ? 'Queued to mail worker' : `Pending retry ${new Date(n.nextAttemptAt).toLocaleString()}`} · {n.attempts} attempts · {n.deliveryState || "Queue state unavailable"}</p>)}<Button className="mt-3" variant="outline" disabled={busy} onClick={async () => {setBusy(true);try {const result = await supplierApplications.retry(id);setData(await supplierApplications.get(id));setNotice(`${result.queued} notifications queued.`);}catch(err) {setError(err instanceof Error ? err.message : 'Retry failed');}finally {setBusy(false);}}}>Retry pending notifications</Button></CardContent></Card>
    </>}
  </div>;
}
