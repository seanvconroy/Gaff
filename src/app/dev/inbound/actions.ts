'use server';

import { redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { requireDevTools } from '@/server/dev/gate';
import { receiveInboundEmail } from '@/server/enquiries/receive';
import { putInStandInInbox } from '@/server/dev/stand-in-inbox';

/** Development and the test copy: sends an email to a Gaff address as if Mailgun had (BA-1). */
export async function simulateInboundEmail(formData: FormData): Promise<void> {
  await requireDevTools();
  const field = (name: string) => String(formData.get(name) ?? '');
  const to = field('to').trim().toLowerCase();
  // Not one of Gaff's own addresses: a connected inbox, where Gaff finds it for itself.
  if (to && !to.endsWith(`@${env().INBOUND_DOMAIN}`)) {
    await putInStandInInbox({
      inbox: to,
      fromAddress: field('from'),
      replyTo: field('replyTo') || null,
      subject: field('subject'),
      text: field('text'),
    });
    redirect('/dev/inbound?result=stored');
  }
  const result = await receiveInboundEmail({
    provider: 'dev',
    senderProven: true,
    providerMessageId: `<${crypto.randomUUID()}@dev.gaff.test>`,
    recipient: to,
    from: field('from'),
    replyTo: field('replyTo') || undefined,
    subject: field('subject'),
    text: field('text'),
    receivedAt: new Date(),
  });
  redirect(`/dev/inbound?result=${result}`);
}
