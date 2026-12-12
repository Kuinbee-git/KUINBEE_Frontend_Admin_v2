'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getFriendlyErrorMessage } from '@/lib/utils/error.utils';
import { supplierApplications } from '@/services/supplier-applications.service';
import { VerificationDocumentPreview } from './VerificationDocumentPreview';
import {
  reviewStages,
  reviewStatuses,
  reviewStatusLabel,
  type ReviewStage,
} from './supplierReviewLabels';

export function SupplierApplicationsView({
  initialStage = 'APPLICATION',
}: {
  initialStage?: ReviewStage;
}) {
  const [phase, setPhase] = useState(initialStage);
  const [state, setState] = useState('SUBMITTED');
  const [q, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof supplierApplications.list>>>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [showPasskey, setShowPasskey] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      supplierApplications
        .list({ q: q.trim(), page, phase, state: state || undefined })
        .then((value) => {
          if (active) setResult(value);
        })
        .catch((e) => {
          if (active) setError(getFriendlyErrorMessage(e));
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, phase, state, page, refresh]);

  function changeFilter(update: () => void) {
    setResult(undefined);
    setError('');
    update();
  }

  return (
    <div className="space-y-5 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Supplier reviews</h1>
        <Button variant="outline" onClick={() => setShowPasskey(true)}>
          Reviewer passkey
        </Button>
      </header>
      {showPasskey && <VerificationDocumentPreview close={() => setShowPasskey(false)} />}
      <Tabs
        value={phase}
        onValueChange={(value) => {
          if (value === phase) return;
          changeFilter(() => {
            setPhase(value as ReviewStage);
            setState('SUBMITTED');
            setPage(1);
          });
        }}
      >
        <TabsList
          aria-label="Supplier review stage"
          className="grid h-auto w-full max-w-sm grid-cols-2"
        >
          {Object.entries(reviewStages).map(([key, label]) => (
            <TabsTrigger key={key} value={key} className="whitespace-normal">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={phase} className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                Review queue
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {phase === 'APPLICATION'
                  ? 'Review applications and invite suppliers to submit verification documents.'
                  : 'Review submitted documents and approve suppliers for marketplace access.'}
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
                <div className="space-y-2">
                  <Label htmlFor="supplier-application-search">Search suppliers</Label>
                  <Input
                    id="supplier-application-search"
                    value={q}
                    placeholder="Name, email, capability or country"
                    onChange={(event) =>
                      changeFilter(() => {
                        setQuery(event.target.value);
                        setPage(1);
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="supplier-application-status">Status</Label>
                  <select
                    id="supplier-application-status"
                    value={state}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    onChange={(event) =>
                      changeFilter(() => {
                        setState(event.target.value);
                        setPage(1);
                      })
                    }
                  >
                    <option value="">All statuses</option>
                    {reviewStatuses[phase].map((option) => (
                      <option key={option} value={option}>
                        {reviewStatusLabel(phase, option)}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  variant="outline"
                  onClick={() => changeFilter(() => setRefresh((value) => value + 1))}
                >
                  Refresh
                </Button>
              </div>
              {error ? (
                <p
                  role="alert"
                  className="rounded-md border border-destructive p-4 text-sm text-destructive"
                >
                  {error}
                </p>
              ) : !result ? (
                <p role="status" className="py-8 text-center text-sm text-muted-foreground">
                  Loading suppliers…
                </p>
              ) : result.items.length === 0 ? (
                <div className="rounded-md border border-dashed p-6 text-center">
                  <p className="text-sm font-medium">
                    {state === 'SUBMITTED' && !q.trim()
                      ? 'Nothing is awaiting review'
                      : 'No suppliers match your filters'}
                  </p>
                  {(state || q) && (
                    <Button
                      variant="link"
                      onClick={() =>
                        changeFilter(() => {
                          setQuery('');
                          setState('');
                          setPage(1);
                        })
                      }
                    >
                      Show all statuses
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <table className="w-full table-fixed text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th scope="col" className="py-3 pr-3 font-medium">
                          Supplier
                        </th>
                        <th scope="col" className="hidden px-3 py-3 font-medium lg:table-cell">
                          Capabilities
                        </th>
                        <th scope="col" className="w-[42%] py-3 font-medium sm:w-40">
                          Status
                        </th>
                        <th scope="col" className="hidden w-32 py-3 font-medium md:table-cell">
                          Updated
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.items.map((row) => {
                        const status =
                          phase === 'VERIFICATION' ? row.verificationStatus : row.applicationStatus;
                        return (
                          <tr key={row.id} className="border-b last:border-0">
                            <td className="break-words py-3 pr-3">
                              <Link
                                className="font-medium text-primary underline underline-offset-4"
                                href={`/dashboard/supplier-applications/${encodeURIComponent(row.id)}`}
                              >
                                {row.identity.name || row.email}
                              </Link>
                              {row.identity.name && (
                                <p className="mt-1 text-xs text-muted-foreground">{row.email}</p>
                              )}
                              <p className="mt-1 text-xs text-muted-foreground">
                                {[
                                  row.identity.supplierType === 'COMPANY'
                                    ? 'Company'
                                    : 'Individual',
                                  row.identity.country,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </td>
                            <td className="hidden break-words px-3 py-3 lg:table-cell">
                              <p>{row.capabilities.offerings.join(', ') || '—'}</p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {[...row.capabilities.domains, ...row.capabilities.modalities].join(
                                  ', '
                                )}
                              </p>
                            </td>
                            <td className="py-3 pr-2">
                              <Badge variant={status === 'SUBMITTED' ? 'default' : 'secondary'}>
                                {reviewStatusLabel(phase, status)}
                              </Badge>
                            </td>
                            <td className="hidden py-3 text-muted-foreground md:table-cell">
                              {new Date(row.updatedAt).toLocaleDateString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                    <p className="text-sm text-muted-foreground">
                      {result.total} {result.total === 1 ? 'supplier' : 'suppliers'} · Page {page}
                    </p>
                    {result.total > result.pageSize && (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          disabled={page === 1}
                          onClick={() => changeFilter(() => setPage(page - 1))}
                        >
                          Previous
                        </Button>
                        <Button
                          variant="outline"
                          disabled={page * result.pageSize >= result.total}
                          onClick={() => changeFilter(() => setPage(page + 1))}
                        >
                          Next
                        </Button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
