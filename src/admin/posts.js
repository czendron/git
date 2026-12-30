// The content queue: plan posts, keep their files, copy the caption and share from the phone.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { finalCaption, MAX_FILES, POST_STATUSES, postProblems, safeNumber, sniffMedia } from '../content.js';
import { postRows } from '../csv.js';
import { isDay } from '../dates.js';
import { parsePost } from '../validate.js';
import { createPostViews } from './post-views.js';

const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };

export function postRoutes(app, { config, db, kit, form, today }) {
  const views = createPostViews(config, kit);
  // The running server always has a data folder; only bare test setups do not.
  const mediaDir = path.resolve(config.dataDir ?? path.join(tmpdir(), 'stamp-card'), 'media');
  const upload = express.raw({ type: 'application/octet-stream', limit: '100mb' });
  const longForm = express.urlencoded({ extended: false, limit: '60kb' });
  const fileName = (post, item, position) =>
    `post-${safeNumber(post.number) || post.id}${position ? `-${position}` : ''}.${EXTENSIONS[item.mime]}`;
  // Videos share the disk with the database and its copies, so they get a share of it, not all of it.
  const limitMb = config.mediaLimitMb ?? 500;
  const removeFiles = (files) => Promise.all(files.map((file) => rm(path.join(mediaDir, path.basename(file)), { force: true })));

  app.param('post', (req, res, next, id) => {
    req.post = /^\d{1,9}$/.test(id) ? db.post(Number(id)) : undefined;
    if (!req.post) return res.status(404).send(kit.missing());
    return next();
  });

  app.param('media', (req, res, next, id) => {
    req.media = /^\d{1,9}$/.test(id) ? db.media(Number(id)) : undefined;
    if (!req.media || req.media.post_id !== req.post.id) return res.status(404).send(kit.missing());
    return next();
  });

  const mediaList = (post) => db.postMedia(post.id).map((item, i, list) => ({
    ...item,
    name: fileName(post, item, list.length > 1 ? i + 1 : 0),
    url: `/admin/posts/${post.id}/media/${item.id}`,
    missing: !existsSync(path.join(mediaDir, path.basename(item.file))),
  }));

  const postPage = (req, res, { saved = false, error = '' } = {}) => {
    const post = db.post(req.post.id);
    const media = mediaList(post);
    return res.status(error ? 400 : 200).send(views.post({
      post,
      media,
      caption: finalCaption(post, config.brandName),
      problems: postProblems(post, media.filter((item) => !item.missing), config.brandName),
      today: today(),
      saved,
      error,
    }));
  };
  const back = (res, post) => res.redirect(303, `/admin/posts/${post.id}?saved=1`);

  app.get('/admin/posts', (req, res) => {
    const imported = /^\d+$/.test(req.query.imported) ? Number(req.query.imported) : undefined;
    const skipped = /^\d+$/.test(req.query.skipped) ? Number(req.query.skipped) : 0;
    res.send(views.list({ posts: db.listPosts(), today: today(), imported, skipped, bytes: db.mediaSize(), limitMb }));
  });

  app.get('/admin/posts/new', (req, res) => res.send(views.newPost()));
  app.post('/admin/posts/new', longForm, (req, res) => {
    const { errors, value } = parsePost(req.body);
    if (errors.length) return res.status(400).send(views.newPost(value, errors.join(' ')));
    return res.redirect(303, `/admin/posts/${db.createPost(value).id}`);
  });

  app.post('/admin/posts/import', express.urlencoded({ extended: false, limit: '1mb' }), (req, res) => {
    const { added, skipped } = db.importPosts(postRows(String(req.body?.csv ?? '')));
    res.redirect(303, `/admin/posts?imported=${added}&skipped=${skipped}`);
  });

  app.get('/admin/posts/:post', (req, res) => postPage(req, res, { saved: req.query.saved === '1' }));

  app.post('/admin/posts/:post', longForm, (req, res) => {
    const { errors, value } = parsePost(req.body);
    if (errors.length) return postPage(req, res, { error: errors.join(' ') });
    db.updatePost(req.post.id, value);
    return back(res, req.post);
  });

  app.post('/admin/posts/:post/status', form, (req, res) => {
    const status = String(req.body?.status ?? '');
    if (!POST_STATUSES.includes(status)) return postPage(req, res, { error: 'Situação desconhecida.' });
    const data = { status };
    if (status === 'posted') {
      const link = String(req.body?.link ?? '').trim().slice(0, 300);
      if (link && !/^https:\/\//i.test(link)) return postPage(req, res, { error: 'O link precisa começar com https://.' });
      data.link = link;
      data.posted_on = isDay(req.body?.posted_on) ? req.body.posted_on : today();
    }
    db.updatePost(req.post.id, data);
    return back(res, req.post);
  });

  app.post('/admin/posts/:post/results', form, (req, res) => {
    const data = {};
    for (const field of ['views', 'saves', 'profile_visits', 'talks']) {
      const value = String(req.body?.[field] ?? '').trim();
      if (value && !/^\d{1,9}$/.test(value)) return postPage(req, res, { error: 'Os resultados são só números.' });
      data[field] = value ? Number(value) : null;
    }
    db.updatePost(req.post.id, data);
    return back(res, req.post);
  });

  app.post('/admin/posts/:post/delete', async (req, res) => {
    await removeFiles(db.deletePost(req.post.id));
    res.redirect(303, '/admin/posts');
  });

  app.post('/admin/posts/:post/media', upload, async (req, res) => {
    // A custom header keeps other sites from posting here on the founder's behalf.
    const header = req.get('x-file-name');
    if (header === undefined || !Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Envio incompleto.' });
    if (db.postMedia(req.post.id).length >= MAX_FILES) {
      return res.status(400).json({ error: `No máximo ${MAX_FILES} arquivos por post.` });
    }
    const type = sniffMedia(req.body);
    if (!type) return res.status(400).json({ error: 'Use imagem JPG ou PNG, ou vídeo MP4 ou MOV.' });
    if (db.mediaSize() + req.body.length > limitMb * 1024 * 1024) {
      return res.status(400).json({ error: `O espaço dos posts (${limitMb} MB) está cheio. Apague vídeos antigos.` });
    }
    let original = header;
    try {
      original = decodeURIComponent(header);
    } catch {
      // A badly encoded name is only used for ordering, so it is kept as it came.
    }
    const file = `${randomUUID()}.${type.ext}`;
    mkdirSync(mediaDir, { recursive: true });
    await writeFile(path.join(mediaDir, file), req.body);
    db.addMedia(req.post.id, { file, original: original.slice(-100), mime: type.mime, size: req.body.length });
    return res.status(201).json({ ok: true });
  });

  app.get('/admin/posts/:post/media/:media', (req, res, next) => {
    const list = db.postMedia(req.post.id);
    const position = list.length > 1 ? list.findIndex((item) => item.id === req.media.id) + 1 : 0;
    const name = fileName(req.post, req.media, position);
    res.sendFile(path.basename(req.media.file), {
      root: mediaDir,
      headers: {
        'Content-Type': req.media.mime,
        'Content-Disposition': `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${name}"`,
        'Cache-Control': 'private, no-store',
      },
    }, (error) => {
      if (error && !res.headersSent) next(Object.assign(new Error('File not found'), { status: 404 }));
    });
  });

  app.post('/admin/posts/:post/media/:media/delete', async (req, res) => {
    db.removeMedia(req.media.id);
    await removeFiles([req.media.file]);
    back(res, req.post);
  });
}
