const SEARCH_URL = '/aic-api/api/v1/artworks/search';
const IMAGE_URL = '/aic-images/iiif/2';

export const BATCH_SIZE = 25;

// Search results are capped at 1000 per query, fewer than the museum has of most
// kinds. Splitting them by date keeps more of them in reach.
// Each batch comes from the next era, most popular works first.
const ERAS = [
  { from: 1870, to: 2100 },
  { from: 1800, to: 1870 },
  { from: 1600, to: 1800 },
  { from: -9999, to: 1600 },
];
const RESULT_CAP = 1000;

/** The works of one hall, batch after batch. Can continue from a saved cursor. */
export class Feed {
  #eras = ERAS.map((era) => ({ ...era, page: 1, done: false }));
  #turn = 0;

  constructor(hall) {
    this.hall = hall;
  }

  /** Where the feed stands: the batch that comes next. */
  #cursor() {
    return { turn: this.#turn, pages: this.#eras.map((era) => era.page), done: this.#eras.map((era) => era.done) };
  }

  /** Continues from a cursor saved earlier: its batch comes next. Ignores one that doesn't fit. */
  resume(saved) {
    const eras = this.#eras;
    const { turn, pages, done } = saved ?? {};
    const valid =
      Number.isInteger(turn) &&
      turn >= 0 &&
      [pages, done].every((list) => Array.isArray(list) && list.length === eras.length) &&
      pages.every((page) => Number.isInteger(page) && page >= 1) &&
      done.some((value) => !value);
    if (!valid) return false;
    this.#turn = turn;
    eras.forEach((era, i) => Object.assign(era, { page: pages[i], done: Boolean(done[i]) }));
    return true;
  }

  #nextRequest() {
    const eras = this.#eras;
    if (eras.every((era) => era.done)) {
      // Seen everything: start over, the wall never ends.
      for (const era of eras) Object.assign(era, { page: 1, done: false });
    }
    while (eras[this.#turn % eras.length].done) this.#turn++;
    const era = eras[this.#turn++ % eras.length];
    return { era, page: era.page++ };
  }

  /** Resolves with the next non-empty batch. Retries until the network is back. */
  async nextBatch() {
    for (;;) {
      const from = this.#cursor();
      const next = this.#nextRequest();
      let result;
      for (let delay = 1000; !result; delay = Math.min(delay * 2, 30000)) {
        try {
          result = await request(this.hall, next);
        } catch (error) {
          console.warn(error);
          // Refused rather than lost: past what this era can give. Go on with the next one.
          if (error.status >= 400 && error.status < 500) break;
          await wait(delay);
        }
      }
      if (!result || next.page >= result.pagination.total_pages || next.page * BATCH_SIZE >= RESULT_CAP) {
        next.era.done = true;
      }
      if (!result) {
        await wait(1000); // should every era refuse, never spin
        continue;
      }

      const artworks = result.data
        .filter((art) => art.image_id && art.thumbnail?.width && art.thumbnail?.height)
        .map((art, index) => toArtwork(art, { cursor: from, index }));
      if (artworks.length) return artworks;
    }
  }
}

async function request(hall, { era, page }) {
  const params = {
    query: {
      bool: {
        must: [
          { term: { is_public_domain: true } },
          { term: { artwork_type_id: hall.typeId } },
          { exists: { field: 'image_id' } },
          { range: { date_start: { gte: era.from, lt: era.to } } },
        ],
      },
    },
    fields: ['id', 'title', 'artist_title', 'artist_display', 'date_display', 'medium_display', 'image_id', 'thumbnail'],
    limit: BATCH_SIZE,
    page,
  };
  const response = await fetch(`${SEARCH_URL}?params=${encodeURIComponent(JSON.stringify(params))}`);
  if (!response.ok) {
    throw Object.assign(new Error(`Artworks request failed: ${response.status}`), { status: response.status });
  }
  return response.json();
}

function toArtwork(art, place) {
  return {
    place, // enough to hang the wall again from this work
    title: art.title,
    artist: art.artist_title || art.artist_display?.split('\n')[0] || 'Unknown artist',
    life: lifeOf(art.artist_display), // "Dutch, 1853–1890"
    date: art.date_display,
    medium: art.medium_display,
    aspect: art.thumbnail.width / art.thumbnail.height,
    preview: art.thumbnail.lqip,
    originalWidth: art.thumbnail.width,
    imageAt: (width) => `${IMAGE_URL}/${art.image_id}/full/${width},/0/default.jpg`,
  };
}

/** The artist's nationality and years, from "Name\nDutch, 1853–1890" or "Name (Dutch, 1853–1890)". */
function lifeOf(display = '') {
  const [, ...rest] = display.split('\n');
  if (rest.length) return rest.join(', ').trim();
  return display.match(/\(([^()]*)\)\s*$/)?.[1] ?? '';
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
