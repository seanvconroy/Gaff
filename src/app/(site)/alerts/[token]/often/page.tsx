import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { savedCopy } from '@/copy/saved';
import { emailingFrequencies, emailingFrequencySchema } from '@/domain/saved/saved';
import { alertPaths } from '@/server/saved/emails';
import { searchForLink } from '@/server/saved/searches';
import { ChoiceGroup } from '@/ui/Field';
import { Stack } from '@/ui/Layout';
import { SubmitButton } from '@/ui/SubmitButton';
import { setOftenAction } from '../../actions';
import styles from '../../alerts.module.css';

export const metadata: Metadata = { title: savedCopy.often.title, robots: { index: false } };
export const dynamic = 'force-dynamic';

const c = savedCopy.often;

/**
 * M86, UX-SR-29, UX-SR-32: "Change how often", at the foot of every alert, with no sign-in. The
 * page asks; "Save" changes every search of the person or address the email went to.
 */
export default async function HowOften({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ to?: string }>;
}) {
  const { token } = await params;
  const found = await searchForLink(token);
  if (found.state !== 'found' || !found.confirmed) redirect('/alerts/expired');
  // An older email's link named its choice: it is chosen here, and still theirs to save.
  const asked = emailingFrequencySchema.safeParse((await searchParams).to);
  const now = emailingFrequencySchema.safeParse(found.frequency);
  const chosen = asked.success ? asked.data : now.success ? now.data : 'instant';
  return (
    <div className={styles.page}>
      <form action={setOftenAction.bind(null, token)}>
        <Stack gap={6}>
          <h1 className="type-display-mobile">{c.title}</h1>
          <ChoiceGroup
            name="frequency"
            legend={c.title}
            hideLegend
            defaultValue={chosen}
            options={emailingFrequencies.map((value) => ({
              value,
              label: savedCopy.howOften[value],
            }))}
          />
          <div className={styles.action}>
            <SubmitButton fullWidth="phone">{c.action}</SubmitButton>
          </div>
          <p>
            <Link href={alertPaths.stop(token)}>{c.stop}</Link>
          </p>
        </Stack>
      </form>
    </div>
  );
}
