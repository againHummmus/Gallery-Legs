// Where the visitor stopped, kept in a cookie so the next visit continues from there.

const COOKIE = 'museum-place';
const MAX_AGE = 60 * 60 * 24 * 365; // seconds

/** { hall, cursor, index, offset } saved by the last visit, or null. */
export function loadPlace() {
  const entry = document.cookie.split('; ').find((part) => part.startsWith(`${COOKIE}=`));
  if (!entry) return null;
  try {
    const place = JSON.parse(decodeURIComponent(entry.slice(COOKIE.length + 1)));
    const valid =
      place && Number.isInteger(place.index) && place.index >= 0 && Number.isFinite(place.offset);
    return valid ? place : null;
  } catch {
    return null;
  }
}

let saved = '';

/** The hall, the work the visitor stands at, and how far from its centre. */
export function savePlace(hall, item, x) {
  if (!item?.place) return;
  const value = encodeURIComponent(
    JSON.stringify({ hall: hall.key, ...item.place, offset: Math.round(x - item.x) }),
  );
  if (value === saved) return;
  saved = value;
  document.cookie = `${COOKIE}=${value}; max-age=${MAX_AGE}; path=/; SameSite=Lax`;
}
