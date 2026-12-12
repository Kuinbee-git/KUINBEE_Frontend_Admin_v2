import { SupplierApplicationsView } from '@/components/suppliers/SupplierApplicationsView';

export default async function Page({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const { stage } = await searchParams;
  const initialStage = stage === 'verification' ? 'VERIFICATION' : 'APPLICATION';
  return <SupplierApplicationsView key={initialStage} initialStage={initialStage} />;
}
