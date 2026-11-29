// 素材站适配层：所有站点统一返回 Candidate：
// { provider, type: image|video|audio, id, title, author, license, pageUrl, downloadUrl, width, height, duration, manual? }
import { fetchJson, sleep } from './util.mjs';

const need = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`缺少环境变量 ${k}（见 .env.example / SETUP_CHECKLIST.md）`);
  return v;
};
const qs = (o) => new URLSearchParams(o).toString();
const strip = (s = '') => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const badLicense = (l) => /(^|[\s-])(NC|ND)([\s-]|$)|noncommercial/i.test(l);

/** 供 doctor / 文档使用的 Key 清单 */
export const KEYS = [
  { env: 'PEXELS_API_KEY', name: 'Pexels', level: '推荐', url: 'https://www.pexels.com/api/', purpose: '免费现代空镜视频/图片（山河、火焰、云雾、古建筑）' },
  { env: 'PIXABAY_API_KEY', name: 'Pixabay', level: '推荐', url: 'https://pixabay.com/api/docs/', purpose: '免费视频/图片，Pexels 的补充' },
  { env: 'EUROPEANA_API_KEY', name: 'Europeana', level: '推荐', url: 'https://pro.europeana.eu/page/get-api', purpose: '欧洲博物馆/档案馆公有领域历史图（欧洲史、世界史）' },
  { env: 'FREESOUND_API_KEY', name: 'Freesound', level: '可选', url: 'https://freesound.org/apiv2/apply', purpose: '环境音/音效（风声、战场、钟声）' },
  { env: 'CONTACT_EMAIL', name: '联系邮箱', level: '必填', url: '', purpose: 'Wikimedia 等站点要求 User-Agent 带联系方式（不是 Key，填你的邮箱即可）' },
];

const P = {};

/* ---------------- Pexels ---------------- */
P.pexels = {
  types: ['image', 'video'], key: 'PEXELS_API_KEY',
  async search(query, { type, n = 8 }) {
    const headers = { Authorization: need('PEXELS_API_KEY') };
    if (type === 'video') {
      const j = await fetchJson(`https://api.pexels.com/videos/search?${qs({ query, per_page: n, orientation: 'landscape', size: 'large' })}`, { headers });
      return (j.videos || []).map((v) => {
        const f = (v.video_files || [])
          .filter((f) => f.file_type === 'video/mp4' && f.width)
          .sort((a, b) => Math.abs(a.width - 1920) - Math.abs(b.width - 1920))[0];
        return f && { provider: 'pexels', type: 'video', id: String(v.id), title: String(v.url).split('/').filter(Boolean).pop(), author: v.user?.name, license: 'Pexels License', pageUrl: v.url, downloadUrl: f.link, width: f.width, height: f.height, duration: v.duration };
      }).filter(Boolean);
    }
    const j = await fetchJson(`https://api.pexels.com/v1/search?${qs({ query, per_page: n, orientation: 'landscape' })}`, { headers });
    return (j.photos || []).map((p) => ({ provider: 'pexels', type: 'image', id: String(p.id), title: p.alt || '', author: p.photographer, license: 'Pexels License', pageUrl: p.url, downloadUrl: p.src?.large2x || p.src?.original, width: p.width, height: p.height }));
  },
};

/* ---------------- Pixabay ---------------- */
P.pixabay = {
  types: ['image', 'video'], key: 'PIXABAY_API_KEY',
  async search(query, { type, n = 8 }) {
    const key = need('PIXABAY_API_KEY');
    if (type === 'video') {
      const j = await fetchJson(`https://pixabay.com/api/videos/?${qs({ key, q: query, per_page: Math.max(3, n), safesearch: 'true' })}`);
      return (j.hits || []).map((v) => {
        const f = v.videos?.large?.url ? v.videos.large : v.videos?.medium;
        return f && { provider: 'pixabay', type: 'video', id: String(v.id), title: v.tags, author: v.user, license: 'Pixabay License', pageUrl: v.pageURL, downloadUrl: f.url, width: f.width, height: f.height, duration: v.duration };
      }).filter(Boolean);
    }
    const j = await fetchJson(`https://pixabay.com/api/?${qs({ key, q: query, image_type: 'all', orientation: 'horizontal', min_width: 1280, per_page: Math.max(3, n), safesearch: 'true' })}`);
    return (j.hits || []).map((p) => ({ provider: 'pixabay', type: 'image', id: String(p.id), title: p.tags, author: p.user, license: 'Pixabay License', pageUrl: p.pageURL, downloadUrl: p.largeImageURL, width: p.imageWidth, height: p.imageHeight }));
  },
};

/* ---------------- Wikimedia Commons（无需 Key，支持中文检索） ---------------- */
P.wikimedia = {
  types: ['image', 'video'], key: null, acceptsZh: true,
  async search(query, { type, n = 8 }) {
    await sleep(300);
    const ft = type === 'video' ? 'video' : 'bitmap';
    const params = {
      action: 'query', format: 'json', generator: 'search', gsrsearch: `${query} filetype:${ft}`,
      gsrnamespace: 6, gsrlimit: n * 2, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: 2560, iiextmetadatafilter: 'LicenseShortName|Artist|ObjectName',
    };
    const j = await fetchJson(`https://commons.wikimedia.org/w/api.php?${qs(params)}`);
    const pages = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index);
    const out = [];
    for (const p of pages) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const license = strip(ii.extmetadata?.LicenseShortName?.value);
      if (!license || badLicense(license)) continue;
      out.push({
        provider: 'wikimedia', type: type === 'video' ? 'video' : 'image', id: String(p.pageid),
        title: p.title.replace(/^File:/, ''), author: strip(ii.extmetadata?.Artist?.value).slice(0, 80), license,
        pageUrl: ii.descriptionurl, downloadUrl: type === 'video' ? ii.url : ii.thumburl || ii.url,
        width: type === 'video' ? ii.width : ii.thumbwidth || ii.width, height: type === 'video' ? ii.height : ii.thumbheight || ii.height,
      });
      if (out.length >= n) break;
    }
    return out;
  },
};

/* ---------------- The Met（无需 Key，大量中国书画/文物） ---------------- */
P.met = {
  types: ['image'], key: null,
  async search(query, { n = 8 }) {
    const j = await fetchJson(`https://collectionapi.metmuseum.org/public/collection/v1.1/search?${qs({ hasImages: 'true', isPublicDomain: 'true', q: query, limit: n * 2, offset: 0 })}`);
    const out = [];
    for (const id of (j.objectIDs || []).slice(0, n)) {
      try {
        const o = await fetchJson(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`);
        if (!o.primaryImage || !o.isPublicDomain) continue;
        out.push({ provider: 'met', type: 'image', id: String(id), title: `${o.title}${o.objectDate ? ' (' + o.objectDate + ')' : ''}`, author: o.artistDisplayName || o.culture || '', license: 'CC0 / Public Domain (The Met Open Access)', pageUrl: o.objectURL, downloadUrl: o.primaryImage });
      } catch { /* skip */ }
    }
    return out;
  },
};

/* ---------------- Art Institute of Chicago（无需 Key） ---------------- */
P.aic = {
  types: ['image'], key: null,
  async search(query, { n = 8 }) {
    const j = await fetchJson(`https://api.artic.edu/api/v1/artworks/search?${qs({ q: query, 'query[term][is_public_domain]': 'true', limit: n * 2, fields: 'id,title,image_id,artist_display,date_display,thumbnail' })}`, { headers: { 'AIC-User-Agent': `HistoryVideoKit (${process.env.CONTACT_EMAIL || ''})` } });
    const iiif = j.config?.iiif_url || 'https://www.artic.edu/iiif/2';
    return (j.data || []).filter((d) => d.image_id).slice(0, n).map((d) => {
      const tw = d.thumbnail?.width, th = d.thumbnail?.height;
      return { provider: 'aic', type: 'image', id: String(d.id), title: `${d.title}${d.date_display ? ' (' + d.date_display + ')' : ''}`, author: strip(d.artist_display).slice(0, 80), license: 'CC0 / Public Domain (AIC)', pageUrl: `https://www.artic.edu/artworks/${d.id}`, downloadUrl: `${iiif}/${d.image_id}/full/1686,/0/default.jpg`, width: 1686, height: tw && th ? Math.round((1686 * th) / tw) : undefined };
    });
  },
};

/* ---------------- Cleveland Museum of Art（无需 Key，CC0） ---------------- */
P.cleveland = {
  types: ['image'], key: null,
  async search(query, { n = 8 }) {
    const j = await fetchJson(`https://openaccess-api.clevelandart.org/api/artworks/?${qs({ q: query, has_image: 1, cc0: 1, limit: n })}`);
    return (j.data || []).map((d) => {
      const im = d.images?.print || d.images?.web;
      return im?.url && { provider: 'cleveland', type: 'image', id: String(d.id), title: `${d.title}${d.creation_date ? ' (' + d.creation_date + ')' : ''}`, author: d.creators?.[0]?.description || '', license: 'CC0 (Cleveland Museum of Art)', pageUrl: d.url, downloadUrl: im.url, width: Number(im.width) || undefined, height: Number(im.height) || undefined };
    }).filter(Boolean);
  },
};

/* ---------------- Europeana ---------------- */
P.europeana = {
  types: ['image'], key: 'EUROPEANA_API_KEY',
  async search(query, { n = 8 }) {
    const params = new URLSearchParams([['wskey', need('EUROPEANA_API_KEY')], ['query', query], ['qf', 'TYPE:IMAGE'], ['qf', 'MEDIA:true'], ['reusability', 'open'], ['rows', String(n)], ['profile', 'standard']]);
    const j = await fetchJson(`https://api.europeana.eu/record/v2/search.json?${params}`);
    return (j.items || []).filter((i) => i.edmIsShownBy?.[0]).map((i) => ({
      provider: 'europeana', type: 'image', id: i.id.replace(/\//g, '_'), title: i.title?.[0] || '', author: i.dcCreator?.[0] || '',
      license: (i.rights?.[0] || '').replace('http://creativecommons.org/', 'CC ').replace('http://rightsstatements.org/vocab/', 'RS '), pageUrl: i.guid, downloadUrl: i.edmIsShownBy[0],
    }));
  },
};

/* ---------------- Internet Archive（仅用于“发现”，视频需配合 yt-dlp + 起止时间） ---------------- */
P.archive = {
  types: ['video'], key: null,
  async search(query, { n = 8 }) {
    const params = new URLSearchParams([['q', `(${query}) AND mediatype:movies`], ['fl[]', 'identifier'], ['fl[]', 'title'], ['fl[]', 'licenseurl'], ['fl[]', 'downloads'], ['rows', String(n)], ['sort[]', 'downloads desc'], ['output', 'json']]);
    const j = await fetchJson(`https://archive.org/advancedsearch.php?${params}`);
    return (j.response?.docs || []).map((d) => ({
      provider: 'archive', type: 'video', id: d.identifier, title: d.title, author: '', license: d.licenseurl || '请在页面确认版权',
      pageUrl: `https://archive.org/details/${d.identifier}`, downloadUrl: `https://archive.org/details/${d.identifier}`, manual: true,
    }));
  },
};

/* ---------------- Freesound（音效/环境音） ---------------- */
P.freesound = {
  types: ['audio'], key: 'FREESOUND_API_KEY',
  async search(query, { n = 8 }) {
    const params = qs({ query, token: need('FREESOUND_API_KEY'), page_size: Math.min(30, n * 3), fields: 'id,name,username,license,previews,duration,url', filter: 'duration:[8 TO 180]', sort: 'rating_desc' });
    const j = await fetchJson(`https://freesound.org/apiv2/search/text/?${params}`);
    return (j.results || [])
      .filter((r) => /publicdomain\/zero|\/by\//.test(r.license || '') && r.previews?.['preview-hq-mp3'])
      .slice(0, n)
      .map((r) => ({ provider: 'freesound', type: 'audio', id: String(r.id), title: r.name, author: r.username, license: r.license.includes('zero') ? 'CC0' : 'CC BY', pageUrl: r.url, downloadUrl: r.previews['preview-hq-mp3'], duration: r.duration }));
  },
};

export const PROVIDERS = P;
