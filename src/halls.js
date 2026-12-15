// Halls of the museum: one kind of work each. Only kinds that hang in a frame.

export const HALLS = [
  { key: 'paintings', name: 'Paintings', typeId: 1 },
  { key: 'graphics', name: 'Graphics', typeId: 18 }, // prints
  { key: 'drawings', name: 'Drawings', typeId: 14 }, // drawings and watercolours
  { key: 'photography', name: 'Photography', typeId: 2 },
  { key: 'miniatures', name: 'Miniatures', typeId: 30 },
  { key: 'architecture', name: 'Architecture', typeId: 34 }, // architectural drawings
];

export const FIRST_HALL = HALLS[0];

export const hallByKey = (key) => HALLS.find((hall) => hall.key === key) ?? null;

/** A stable number in [0, 1) for the same arguments, in every session. */
export function hash(...parts) {
  let h = 2166136261;
  for (const char of parts.join('|')) {
    h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  }
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The hall behind a door: any other one, the same for the same place in the feed. */
export function hallBehind(hall, turn) {
  const others = HALLS.filter((other) => other !== hall);
  return others[Math.floor(hash(hall.key, 'door', turn) * others.length)];
}
