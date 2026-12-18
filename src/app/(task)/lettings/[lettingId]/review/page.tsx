import { requirePerson } from '@/server/context/current-person';
import { Start } from '../../new/_private/Start';

export const metadata = { title: 'Review your listing' };

export default async function ReviewPage({ params }: { params: Promise<{ lettingId: string }> }) {
  const { lettingId } = await params;
  return <Start person={await requirePerson()} draft={lettingId} fresh={false} reviewPage />;
}
