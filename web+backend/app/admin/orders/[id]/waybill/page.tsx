import { redirect } from 'next/navigation';

export default async function AdminWaybillRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { id } = await params;
  const { print } = await searchParams;
  const query = print ? `?print=${print}` : '';
  redirect(`/waybill/${id}${query}`);
}

