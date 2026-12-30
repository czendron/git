// The founder's content queue: social posts, their files and how they went.
// Nothing here is published anywhere. The founder approves, then posts by hand.

export const POST_STATUSES = ['idea', 'draft', 'approved', 'posted'];
export const POST_FORMATS = ['reel', 'carousel', 'photo', 'story'];
// Instagram's own limits.
export const MAX_HASHTAGS = 5;
export const MAX_CAPTION = 2200;
export const MAX_FILES = 20;

export const CONTENT_SCHEMA = `
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY,
    number TEXT NOT NULL DEFAULT '',
    day TEXT NOT NULL DEFAULT '',
    format TEXT NOT NULL DEFAULT 'reel',
    title TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    hashtags TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    posted_on TEXT NOT NULL DEFAULT '',
    link TEXT NOT NULL DEFAULT '',
    views INTEGER,
    saves INTEGER,
    profile_visits INTEGER,
    talks INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS post_media (
    id INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    file TEXT NOT NULL,
    original TEXT NOT NULL DEFAULT '',
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS media_by_post ON post_media (post_id);
`;

const FIELDS = ['number', 'day', 'format', 'title', 'caption', 'hashtags', 'notes', 'status', 'posted_on', 'link',
  'views', 'saves', 'profile_visits', 'talks'];
const DEFAULTS = {
  number: '', day: '', format: 'reel', title: '', caption: '', hashtags: '', notes: '', status: 'draft',
  posted_on: '', link: '', views: null, saves: null, profile_visits: null, talks: null,
};

export function contentStore({ get, all, run, transaction }) {
  const post = (id) => get('SELECT * FROM posts WHERE id = ?', id);

  function createPost(data, now = Date.now()) {
    const values = { ...DEFAULTS, ...data };
    const { lastInsertRowid } = run(
      `INSERT INTO posts (${FIELDS.join(', ')}, created_at, updated_at)
       VALUES (${FIELDS.map(() => '?').join(', ')}, ?, ?)`,
      ...FIELDS.map((field) => values[field]), now, now,
    );
    return post(Number(lastInsertRowid));
  }

  return {
    post,
    createPost,
    // Only the fields given are changed.
    updatePost(id, data, now = Date.now()) {
      const changed = FIELDS.filter((field) => data[field] !== undefined);
      if (changed.length) {
        run(`UPDATE posts SET ${changed.map((field) => `${field} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
          ...changed.map((field) => data[field]), now, id);
      }
      return post(id);
    },
    // Dated posts first, in calendar order.
    listPosts: () => all(`SELECT posts.*, (SELECT COUNT(*) FROM post_media WHERE post_id = posts.id) AS files
      FROM posts ORDER BY day = '', day, CAST(number AS INTEGER), id`),
    // Skips rows that are already in the queue, so the same sheet can be imported twice.
    // A numbered row is already in the queue if that number is on the same day, or has the same title
    // and hasn't been posted. Without numbers, the title and day must match. So next month's calendar,
    // numbered from 1 again, still comes in.
    importPosts(rows) {
      return transaction(() => {
        let added = 0;
        for (const row of rows) {
          const day = row.day ?? '';
          const number = row.number ?? '';
          const known = get(
            `SELECT 1 FROM posts WHERE
               (number != '' AND ? != '' AND number = ?
                 AND ((day != '' AND day = ?) OR (title = ? AND (day = ? OR status != 'posted'))))
               OR ((number = '' OR ? = '') AND title = ? AND day = ?)`,
            number, number, day, row.title, day, number, row.title, day,
          );
          if (known) continue;
          createPost(row);
          added += 1;
        }
        return { added, skipped: rows.length - added };
      });
    },
    // Returns the file names, so the caller can remove them from disk.
    deletePost(id) {
      const files = all('SELECT file FROM post_media WHERE post_id = ?', id).map((row) => row.file);
      run('DELETE FROM posts WHERE id = ?', id);
      return files;
    },
    // Carousels go in file name order: 2 before 10.
    postMedia: (postId) => all('SELECT * FROM post_media WHERE post_id = ?', postId)
      .sort((a, b) => a.original.localeCompare(b.original, 'en', { numeric: true }) || a.id - b.id),
    media: (id) => get('SELECT * FROM post_media WHERE id = ?', id),
    addMedia(postId, { file, original, mime, size }, now = Date.now()) {
      const { lastInsertRowid } = run(
        'INSERT INTO post_media (post_id, file, original, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        postId, file, original, mime, size, now,
      );
      return Number(lastInsertRowid);
    },
    removeMedia: (id) => run('DELETE FROM post_media WHERE id = ?', id),
    mediaSize: () => get('SELECT COALESCE(SUM(size), 0) AS total FROM post_media').total,
  };
}

// Post numbers end up in download names, so only plain letters, digits and dashes are kept.
export const safeNumber = (value) => String(value ?? '')
  .replace(/[\u2010-\u2015]/g, '-').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 10);

// The type is read from the file itself, never from its name.
export function sniffMedia(buffer) {
  if (buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buffer.toString('latin1', 4, 8) !== 'ftyp') return null;
  const brand = buffer.toString('latin1', 8, 12);
  // iPhone photos (HEIC) and AVIF share the container with video, but Instagram does not take them.
  if (/^(heic|heix|hevc|mif1|msf1|avif|avis)$/.test(brand)) return null;
  return brand === 'qt  ' ? { mime: 'video/quicktime', ext: 'mov' } : { mime: 'video/mp4', ext: 'mp4' };
}

// The text to paste on Instagram. [NOME] stands for the brand until there is one.
export function finalCaption(post, brandName) {
  const named = brandName && brandName !== 'Stamp Card';
  const text = named ? post.caption.replaceAll('[NOME]', brandName) : post.caption;
  return [text.trim(), post.hashtags.trim()].filter(Boolean).join('\n\n');
}

// What still needs fixing before this post can go out.
export function postProblems(post, media, brandName) {
  const problems = [];
  const caption = finalCaption(post, brandName);
  if (/\[[^\]]*\]/.test(caption)) problems.push('A legenda ainda tem um campo entre [colchetes] para preencher.');
  const hashtags = caption.match(/(^|\s)#[^\s#]+/g)?.length ?? 0;
  if (hashtags > MAX_HASHTAGS) problems.push(`São ${hashtags} hashtags. O Instagram aceita no máximo ${MAX_HASHTAGS}.`);
  if (caption.length > MAX_CAPTION) problems.push(`A legenda tem ${caption.length} letras. O máximo é ${MAX_CAPTION}.`);
  const videos = media.filter((item) => item.mime.startsWith('video/')).length;
  if (post.format === 'reel' && videos === 0) problems.push('Falta o vídeo do Reel.');
  else if (post.format === 'carousel' && media.length < 2) problems.push('Um carrossel precisa de pelo menos 2 imagens.');
  else if (media.length === 0) problems.push('Falta o arquivo (imagem ou vídeo).');
  return problems;
}
