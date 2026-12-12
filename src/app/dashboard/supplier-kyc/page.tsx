import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/dashboard/supplier-applications?stage=verification');
}
