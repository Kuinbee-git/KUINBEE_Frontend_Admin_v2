import { apiClient } from '@/lib/api/client';
import type { SupplierWorkspaceDto, SupplierIdentity, SupplierCapabilities, SupplierReviewDecision, SupplierOnboardingDocumentDto } from '@/lib/supplier-onboarding-contracts';
export interface ApplicationRow {id: string; email: string; identity: SupplierIdentity; capabilities: SupplierCapabilities; applicationStatus: string; verificationStatus: string; userId: string | null; updatedAt: string}
const root = '/v1/admin/supplier-applications';
export const supplierApplications = {
  async list(params: {q: string; page: number; phase: string; state?: string}) {return (await apiClient.get<{data: {items: ApplicationRow[]; total: number; page: number; pageSize: number}}>(root, params)).data.data;},
  async get(id: string) {return (await apiClient.get<{data: SupplierWorkspaceDto}>(`${root}/${id}`)).data.data;},
  async action(id: string, action: string, body: unknown) {return (await apiClient.post<{data: SupplierWorkspaceDto}>(`${root}/${id}/${action}`, body)).data.data;},
  async decision(id: string, body: SupplierReviewDecision) {return this.action(id, 'decision', body);},
  async preview(id: string, reviewId: string, documentId: string, page: number, signal?: AbortSignal) {
    const response = await apiClient.request<Blob>(
      `${root}/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/preview/${page}`,
      { responseType: 'preview', params: { reviewId }, cache: 'no-store', signal, timeoutMs: 30_000 }
    );
    return { image: response.data, pages: Number(response.headers.get('x-page-count')) };
  },
  async scanStatus(id: string, reviewId: string, documentId: string, signal?: AbortSignal) {
    const { data } = await apiClient.request<{ data: { status: 'PENDING' | 'CLEAN' | 'BLOCKED' } }>(
      `${root}/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/status`,
      { params: { reviewId }, cache: 'no-store', signal }
    );
    return data.data.status;
  },
  async downloadDocument(id: string, reviewId: string, document: SupplierOnboardingDocumentDto) {
    const response = await apiClient.request<Blob>(
      `${root}/${encodeURIComponent(id)}/documents/${encodeURIComponent(document.id)}`,
      { responseType: 'blob', params: { reviewId }, cache: 'no-store' }
    );
    const extensions: Record<string, string> = {
      'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg',
    };
    const url = URL.createObjectURL(response.data);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = `verification-${document.id}.${extensions[document.contentType] ?? 'bin'}`;
    window.document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  },
  async retry(id: string) {return (await apiClient.post<{data: {queued: number}}>(`${root}/${id}/notifications/retry`, {})).data.data;},
};
