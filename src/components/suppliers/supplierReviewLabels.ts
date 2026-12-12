import type {
  SupplierReviewDecision,
  SupplierWorkspaceDto,
} from '@/lib/supplier-onboarding-contracts';

export const reviewStages = {
  APPLICATION: 'Applications',
  VERIFICATION: 'Document verification',
};

export type ReviewStage = keyof typeof reviewStages;

export const reviewStatuses = {
  APPLICATION: ['SUBMITTED', 'DRAFT', 'INFORMATION_REQUESTED', 'INVITED', 'REJECTED'],
  VERIFICATION: ['SUBMITTED', 'DRAFT', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED'],
} satisfies Record<ReviewStage, readonly string[]>;

export function reviewStatusLabel(stage: ReviewStage, status: string) {
  if (status === 'DRAFT') return stage === 'APPLICATION' ? 'Application draft' : 'Not submitted';
  const labels: Record<string, string> = {
    SUBMITTED: 'Awaiting review',
    INFORMATION_REQUESTED: 'Information requested',
    INVITED: 'Invited',
    CHANGES_REQUESTED: 'Changes requested',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
  };
  return labels[status] ?? status.toLowerCase().replaceAll('_', ' ');
}

export function currentSupplierReview(data: SupplierWorkspaceDto) {
  const stage = data.userId ? 'VERIFICATION' : 'APPLICATION';
  const status = data.userId ? data.verificationStatus : data.applicationStatus;
  if (status !== 'SUBMITTED') return;
  return data.reviews.find((review) => review.phase === stage && !review.decision);
}

export const reviewDecisionLabels: Record<SupplierReviewDecision['decision'], string> = {
  INVITE: 'Invite supplier',
  REQUEST_INFORMATION: 'Request information',
  REJECT: 'Reject submission',
  APPROVE: 'Approve verification',
  REQUEST_CHANGES: 'Request changes',
};
