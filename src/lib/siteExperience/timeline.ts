/**
 * SS-DEV-04D — the Championship Event Timeline's pure presentation logic.
 *
 * Kept out of the components so a verification script can import it without
 * pulling a CSS Module through Node, and so the month parameter is spelled in
 * exactly one place for the route, the renderer and the tests alike.
 *
 * Everything here is string arithmetic on `YYYY-MM` and `YYYY-MM-DD`, which
 * compare in calendar order: no Date object, so no timezone can move a
 * championship by a day, and December to January needs no special case.
 */

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `YYYY-MM` → its short name, long name and year, for labels. */
export function monthLabel(month: string) {
  const [year, m] = month.split('-');
  const i = Number(m) - 1;
  return { short: MONTH_SHORT[i] ?? m, long: MONTH_NAMES[i] ?? m, year };
}

/**
 * The homepage query parameter one timeline navigates with: `m.<sectionId>`.
 * Per section, so two timelines on one page never share navigation state.
 */
export const monthParamName = (sectionId: string) => `m.${sectionId}`;

/**
 * The href for one month of one timeline: the homepage, the single parameter
 * this section owns, and an anchor at the section so a visitor lands where they
 * were rather than at the top of the page.
 */
export const monthHref = (sectionId: string, month: string) =>
  `/?${encodeURIComponent(monthParamName(sectionId))}=${month}#${sectionId}-heading`;

/**
 * The date plate's two lines, from the stored date strings alone. A same-day
 * edition shows one date; a multi-day one shows its span; one that crosses a
 * month or a year says so, because its card sits under its START month.
 * Returns null when there is no start date: a calendar cannot place it, and the
 * timeline never invents one.
 */
export function editionDateParts(startDate: string | null | undefined, endDate: string | null | undefined) {
  if (!startDate) return null;
  const [sy, sm, sd] = startDate.split('-');
  const day = String(Number(sd));
  const startLabel = `${MONTH_SHORT[Number(sm) - 1]} ${sy}`;
  if (!endDate || endDate === startDate) return { day, range: startLabel };
  const [ey, em, ed] = endDate.split('-');
  if (sy === ey && sm === em) return { day: `${day}\u2013${String(Number(ed))}`, range: startLabel };
  if (sy === ey) return { day, range: `${MONTH_SHORT[Number(sm) - 1]} ${day} \u2013 ${MONTH_SHORT[Number(em) - 1]} ${String(Number(ed))}, ${sy}` };
  return { day, range: `${MONTH_SHORT[Number(sm) - 1]} ${day}, ${sy} \u2013 ${MONTH_SHORT[Number(em) - 1]} ${String(Number(ed))}, ${ey}` };
}
