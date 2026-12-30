// Screens for the content queue. In Portuguese; captions stay in Australian English.
import { MAX_CAPTION, MAX_HASHTAGS, POST_FORMATS } from '../content.js';
import { addDays } from '../dates.js';
import { html, raw } from '../html.js';
import { icon } from '../layout.js';

export const POST_STATUS_LABELS = { idea: 'Ideia', draft: 'Para aprovar', approved: 'Aprovado', posted: 'Publicado' };
const FORMAT_LABELS = { reel: 'Reel', carousel: 'Carrossel', photo: 'Foto', story: 'Story' };
const RESULTS = [
  ['views', 'Visualizações'], ['saves', 'Salvos e envios'], ['profile_visits', 'Visitas ao perfil'],
  ['talks', 'Conversas com donos de café'],
];
const CHECKLIST = [
  'O que aparece na tela é igual ao sistema que está no ar.',
  'Número na tela leva o selo "Demo data".',
  'O QR leva ao site de verdade, ou está coberto.',
  'Nenhum café, pessoa ou marca sem o ok por escrito.',
  'Não promete resultado, Apple/Google Wallet nem que o cartão nunca se perde.',
  'O som pode ser usado. Voz ou imagem de IA que pareça real leva o aviso de IA.',
];

const asDate = (day) => new Date(`${day}T00:00:00Z`);
const shortDay = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
const weekday = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'short' });
const day = (value) => (value ? shortDay.format(asDate(value)) : '');
const longDay = (value) => `${weekday.format(asDate(value)).replace('.', '')}, ${day(value)}`;
const fileSize = (bytes) => (bytes < 1_048_576
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / 1_048_576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`);

// What the founder has to do with a post today, if anything.
export function postTask(post, today) {
  if (!post.day) return '';
  if (post.status === 'approved' && post.day <= today) return post.day === today ? 'Postar hoje' : `Atrasado desde ${day(post.day)}`;
  if (post.status === 'draft' && post.day <= addDays(today, 3)) return `Aprovar: sai ${day(post.day)}`;
  return '';
}

export function createPostViews(config, { adminPage, backTo, select, copyButton }) {
  const pill = (status) => html`<span class="pill pill-${status}">${POST_STATUS_LABELS[status]}</span>`;

  const row = (post, today) => {
    const task = postTask(post, today);
    return html`<li><a class="lead-row" href="/admin/posts/${post.id}">
    <span class="day-badge">${post.day ? day(post.day) : '—'}</span>
    <span class="lead-main">
      <strong>${post.number ? `${post.number}. ` : ''}${post.title}</strong>
      <span class="muted">${FORMAT_LABELS[post.format]}${post.files ? ` · ${post.files} ${post.files === 1 ? 'arquivo' : 'arquivos'}` : ' · sem arquivo'}</span>
      ${task ? html`<span class="next due">${task}</span>` : ''}
    </span>
    ${pill(post.status)}
  </a></li>`;
  };

  const fields = (post) => html`
  <label>Título (só para você) <input name="title" required maxlength="120" value="${post.title}"></label>
  <div class="row">
    <label class="grow">Formato ${select('format', POST_FORMATS, post.format ?? 'reel', FORMAT_LABELS)}</label>
    <label class="grow">Data <input name="day" type="date" value="${post.day}"></label>
  </div>
  <label><span>Legenda <span class="hint">em inglês; até ${MAX_CAPTION} letras</span></span>
    <textarea name="caption" rows="6" maxlength="3000" lang="en-AU">${post.caption}</textarea></label>
  <label><span>Hashtags <span class="hint">até ${MAX_HASHTAGS}</span></span><input name="hashtags" maxlength="300" lang="en-AU" value="${post.hashtags}"></label>
  <label>Roteiro e o que gravar <textarea name="notes" rows="4" maxlength="5000">${post.notes}</textarea></label>
  <input type="hidden" name="number" value="${post.number}">`;

  const statusButton = (post, status, label, kind = 'btn-line') => html`
  <form method="post" action="/admin/posts/${post.id}/status">
    <input type="hidden" name="status" value="${status}">
    <button class="btn ${kind} block">${label}</button>
  </form>`;

  const stage = (post, today) => {
    if (post.status === 'idea') return statusButton(post, 'draft', 'Virar rascunho', 'btn-primary');
    if (post.status === 'draft') {
      return html`
  <p>Antes de aprovar, confira:</p>
  <ul class="checks">${CHECKLIST.map((item) => html`<li class="todo-item">${item}</li>`)}</ul>
  ${statusButton(post, 'approved', 'Aprovar', 'btn-primary')}
  ${statusButton(post, 'idea', 'Voltar para ideias')}`;
    }
    if (post.status === 'approved') {
      return html`
  <form class="stack" method="post" action="/admin/posts/${post.id}/status">
    <input type="hidden" name="status" value="posted">
    <label>Link do post <span class="hint">opcional</span> <input name="link" type="url" maxlength="300" placeholder="https://www.instagram.com/p/…"></label>
    <label>Publicado em <input name="posted_on" type="date" value="${today}"></label>
    <button class="btn btn-ink block">Já publiquei</button>
  </form>
  ${statusButton(post, 'draft', 'Voltar para rascunho')}`;
    }
    return html`
  <p>Publicado${post.posted_on ? ` em ${day(post.posted_on)}` : ''}.
  ${post.link ? html`<a href="${post.link}" rel="noopener">Abrir o post</a>` : ''}</p>
  <form class="stack" method="post" action="/admin/posts/${post.id}/results">
    <p class="hint">Anote uma semana depois. "Ver insights" no Instagram mostra os números.</p>
    <div class="grid-2">${RESULTS.map(([field, label]) => html`
      <label>${label} <input name="${field}" type="number" inputmode="numeric" min="0" value="${post[field] ?? ''}"></label>`)}</div>
    <button class="btn btn-ink block">Salvar resultados</button>
  </form>
  ${statusButton(post, 'approved', 'Desfazer "publicado"')}`;
  };

  const mediaItem = (post, item) => html`<li class="media-item">
  ${item.missing ? html`<p class="toast error">O arquivo não está mais no servidor. Apague e envie de novo.</p>`
    : item.mime.startsWith('video/')
      ? html`<video controls playsinline preload="metadata" src="${item.url}"></video>`
      : html`<img src="${item.url}" alt="${item.name}">`}
  <span class="muted">${item.name}<br>${fileSize(item.size)}</span>
  <span class="row">
    ${item.missing ? '' : html`<a class="btn btn-line btn-small" href="${item.url}?download=1">Baixar</a>`}
    <form method="post" action="/admin/posts/${post.id}/media/${item.id}/delete" data-confirm="Apagar este arquivo?">
      <button class="link">Apagar</button></form>
  </span>
</li>`;

  return {
    list: ({ posts, today, imported, skipped, bytes, limitMb }) => {
      const of = (status) => posts.filter((post) => post.status === status);
      const group = (title, items) => (items.length ? html`<h2>${title}</h2>
<ul class="leads">${items.map((post) => row(post, today))}</ul>` : '');
      const posted = of('posted').reverse();
      return adminPage({
        title: 'Posts',
        tab: 'posts',
        body: html`<div class="page-head">
  <h1>Posts</h1>
  <a class="btn btn-primary btn-small" href="/admin/posts/new">Novo post</a>
</div>
${imported !== undefined ? html`<p class="toast" role="status">${imported} ${imported === 1 ? 'post novo importado' : 'posts novos importados'}.${skipped ? ` ${skipped} já ${skipped === 1 ? 'estava' : 'estavam'} na fila.` : ''}</p>` : ''}
<p class="hint">Nada é publicado sozinho: aqui você aprova, copia a legenda e compartilha do celular.</p>
${posts.length === 0 ? html`<p class="panel">Nenhum post ainda. Importe o calendário ou crie o primeiro.</p>` : ''}
${group('Para aprovar', of('draft'))}
${group('Aprovados, na fila', of('approved'))}
${group('Ideias', of('idea'))}
${posted.length ? html`<details class="panel">
  <summary>Publicados (${posted.length})</summary>
  <ul class="leads">${posted.map((post) => row(post, today))}</ul>
</details>` : ''}
<details class="panel stack import" id="import">
  <summary>Importar um calendário (planilha CSV)</summary>
  <p class="hint">Colunas: numero, data, formato, titulo, legenda, hashtags, roteiro, situacao. Posts que já estão na fila não são repetidos.</p>
  <label class="upload">${icon('upload')}<span id="csv-name">Escolher o arquivo .csv</span><input type="file" id="csv-file" accept=".csv,text/csv"></label>
  <form method="post" action="/admin/posts/import" id="import-form" class="stack">
    <label>Ou cole o conteúdo aqui <textarea name="csv" rows="4" maxlength="500000"></textarea></label>
    <button class="btn btn-ink block">Importar</button>
  </form>
</details>
<a class="btn btn-line block" href="/admin/material">Folheto e placas para imprimir</a>
${bytes ? html`<p class="hint">Arquivos dos posts no servidor: ${fileSize(bytes)} de ${limitMb} MB. Apague os antigos se o espaço apertar. Eles não vão na cópia de segurança.</p>` : ''}`,
      });
    },

    newPost: (post = { title: '', format: 'reel', day: '', caption: '', hashtags: '', notes: '', number: '' }, error = '') => adminPage({
      title: 'Novo post',
      tab: 'posts',
      body: html`${backTo('/admin/posts', 'Posts')}
<h1>Novo post</h1>
${error ? html`<p class="toast error" role="alert">${error}</p>` : ''}
<form class="panel stack" method="post" action="/admin/posts/new">
  ${fields(post)}
  <button class="btn btn-primary btn-big block">Criar</button>
</form>`,
    }),

    post: ({ post, media, caption, problems, today, saved, error }) => {
      const files = media.filter((item) => !item.missing);
      const share = JSON.stringify(files.map((item) => ({ url: item.url, name: item.name, type: item.mime })));
      // Images made with the builder below are replaced, not piled up, when made again.
      const made = media.filter((item) => /^tela-\d\d\.png$/.test(item.original)).map((item) => item.id);
      const brand = config.brandName && config.brandName !== 'Stamp Card' ? config.brandName : '';
      return adminPage({
        title: post.title,
        tab: 'posts',
        scripts: ['/admin.js', '/carousel.js'],
        body: html`${backTo('/admin/posts', 'Posts')}
<div class="lead-head">
  <h1>${post.title}</h1>
  <p>${pill(post.status)} <span class="muted">${FORMAT_LABELS[post.format]}${post.day ? ` · ${longDay(post.day)}` : ' · sem data'}</span></p>
</div>
${saved ? html`<p class="toast" role="status">Salvo.</p>` : ''}
${error ? html`<p class="toast error" role="alert">${error}</p>` : ''}
${problems.length && post.status !== 'posted' && post.status !== 'idea' ? html`<ul class="checks warnings">${problems.map((problem) => html`<li class="todo-item">${problem}</li>`)}</ul>` : ''}
<section class="panel stack">
  <h2>Arquivo</h2>
  ${media.length ? html`<ul class="media-list">${media.map((item) => mediaItem(post, item))}</ul>` : ''}
  <label class="upload">${icon('upload')}<span>Enviar vídeo ou imagens</span>
    <input type="file" id="media-file" multiple accept="image/png,image/jpeg,video/mp4,video/quicktime" data-url="/admin/posts/${post.id}/media"></label>
  <p id="upload-status" class="hint" role="status">Carrossel: os arquivos seguem a ordem do nome (1, 2, 3…).</p>
</section>
${post.format === 'reel' ? '' : html`<details class="panel stack maker" id="maker" data-post="${post.id}"
  data-url="/admin/posts/${post.id}/media" data-format="${post.format}" data-brand="${brand}"
  data-script="${post.notes}" data-old="${JSON.stringify(made)}"${media.length ? '' : raw(' open')}>
  <summary>Criar as imagens aqui</summary>
  <p class="hint">Um bloco por tela, com uma linha em branco entre eles. A primeira linha é o título.
  Uma linha "cartão: Reef" desenha um cartão; "cartão: cheio", um cartão completo.</p>
  <label>Texto das telas <span class="hint">em inglês</span>
    <textarea id="maker-text" rows="12" maxlength="3000" lang="en-AU" spellcheck="true"></textarea></label>
  <label>Cores <select id="maker-theme"><option value="mix">Misturadas</option><option value="orange">Laranja</option>
    <option value="cream">Claro</option><option value="ink">Escuro</option></select></label>
  <button type="button" class="btn btn-ink block" id="maker-preview">Ver as telas</button>
  <p id="maker-status" class="hint" role="status"></p>
  <div id="maker-slides" class="maker-slides"></div>
  <button type="button" class="btn btn-primary btn-big block" id="maker-save" hidden>Salvar as imagens no post</button>
</details>`}
<section class="panel stack">
  <h2>Legenda</h2>
  <p class="caption-text" lang="en-AU">${caption || '(sem legenda)'}</p>
  ${caption ? copyButton(caption, 'Copiar legenda') : ''}
  ${files.length ? html`<button type="button" class="btn btn-primary btn-big block" data-share="${share}" data-caption="${caption}">Preparar para postar</button>
  <p id="share-status" class="hint" role="status">No celular, o segundo toque abre a lista de apps: escolha o Instagram e cole a legenda.</p>` : ''}
</section>
<section class="panel stack">
  <h2>Situação</h2>
  ${stage(post, today)}
</section>
${post.notes ? html`<details class="panel"${post.status === 'posted' ? '' : raw(' open')}>
  <summary>Roteiro</summary>
  <p class="pre">${post.notes}</p>
</details>` : ''}
<details class="panel">
  <summary>Editar texto, data e formato</summary>
  <form class="stack" method="post" action="/admin/posts/${post.id}">
    ${fields(post)}
    <button class="btn btn-ink block">Salvar</button>
  </form>
</details>
<details class="panel">
  <summary>Apagar este post</summary>
  <form class="stack" method="post" action="/admin/posts/${post.id}/delete" data-confirm="Apagar este post e os arquivos dele?">
    <button class="btn btn-danger block">Apagar o post</button>
  </form>
</details>`,
      });
    },
  };
}
