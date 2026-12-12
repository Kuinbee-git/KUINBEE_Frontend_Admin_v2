import { SupplierApplicationReview } from '@/components/suppliers/SupplierApplicationReview';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SupplierApplicationReview key={id} id={id} />;
}
