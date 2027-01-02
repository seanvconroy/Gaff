import { formValues, invalid, type FormState } from '@/lib/forms';
import { type Chooser, chooseHousehold, chooseNobody } from '@/server/applying/offer';
import { UserFacingError } from '@/server/errors';

/** What was pressed on `Choose`, done as whoever pressed it. Null once it's done. */
export async function makeChoice(
  by: Chooser,
  lettingId: string,
  formData: FormData,
): Promise<FormState | null> {
  const shown = formData.getAll('shown').map(String);
  const chosen = String(formData.get('chosen') ?? '');
  try {
    if (chosen === 'none') await chooseNobody(by, lettingId, { shown });
    else await chooseHousehold(by, lettingId, { applicationId: chosen, shown });
    return null;
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ form: error.message }, formValues(formData));
  }
}
