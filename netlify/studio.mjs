import {translateEditorial,validateTranslationRequest} from './translate.mjs';
import { randomUUID } from 'node:crypto';
import { blank, normalizeStudio } from '../studio/model.mjs';

const imageKey = /^[a-f0-9-]{36}\.(png|jpg|webp|gif)$/;
const imageTypes = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

export function studioScope(url, context) {
  if(context?.production===true && ['probe-sachsen-anhalt.de','www.probe-sachsen-anhalt.de','probe-lsa.netlify.app','main--probe-lsa.netlify.app'].includes(url.hostname))return 'probe-visual-studio-live-v1';
  return context?.preview === true && url.hostname === 'deploy-preview-7--probe-lsa.netlify.app'
    ? 'probe-visual-studio-pr-7' : '';
}

export function createStudioHandler({ context, getStudioStore, cmsStore, sessionOk, checkOrigin, validMedia, reply, writable }) {
  return async function handleStudio(req, url) {
    const scope = studioScope(url, context);
    if (!scope) return reply({ error: 'Visual Studio ist nur in seiner Testvorschau verfügbar.' }, 404);
    const store = getStudioStore(scope);
    const action = url.searchParams.get('studio');
    const authenticated=sessionOk(req);
    // Only the published document and media actually referenced by it are public.
    if(!authenticated){
      if(context.production && req.method==='GET' && action==='published'){
        const entry=await store.get('editorial',{type:'json'});
        return reply({document:entry?.published||blank()});
      }
      if(context.production && req.method==='GET' && action==='media' && imageKey.test(url.searchParams.get('media')||'')){
        const name=url.searchParams.get('media');
        const entry=await store.get('editorial',{type:'json'});
        const reference='/api/probe-cms?studio=media&media='+name;
        const hasReference=value=>typeof value==='string'?value===reference:!!value&&typeof value==='object'&&Object.values(value).some(hasReference);
        if(!hasReference(entry?.published))return reply({error:'Bild nicht gefunden.'},404);
        const bytes=await store.get('media/'+name,{type:'arrayBuffer'});
        return bytes?new Response(bytes,{headers:{'content-type':imageTypes[name.split('.').pop()],'cache-control':'public, max-age=300','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"}}):reply({error:'Bild nicht gefunden.'},404);
      }
      return reply({error:'Bitte anmelden.'},401);
    }
    if (req.method === 'GET') {
      if (action === 'media') {
        const name = url.searchParams.get('media');
        if (name) {
          if (!imageKey.test(name)) return reply({ error: 'Bild nicht gefunden.' }, 404);
          const bytes = await store.get('media/' + name, { type: 'arrayBuffer' });
          return bytes ? new Response(bytes, { headers: {
            'content-type': imageTypes[name.split('.').pop()], 'cache-control': 'private, max-age=600',
            'x-content-type-options': 'nosniff'
          } }) : reply({ error: 'Bild nicht gefunden.' }, 404);
        }
        const entries = (await Promise.all([cmsStore().list({ prefix: 'media/' }), store.list({ prefix: 'media/' })]));
        return reply({ images: entries.flatMap(({ blobs }, i) => blobs
          .map(({ key }) => key.slice(6)).filter(name => imageKey.test(name))
          .map(name => '/api/probe-cms?' + (i ? 'studio=media&' : '') + 'media=' + name)) });
      }
      if (!['draft','published'].includes(action)) return reply({ error: 'Unbekannte Aktion.' }, 404);
      const entry = await store.getWithMetadata('editorial', { type: 'json' });
      return reply({ document: entry?.data?.[action] || blank(), etag: entry?.etag || null });
    }
    if (req.method !== 'POST') return reply({ error: 'Methode nicht erlaubt.' }, 405);
    if (!checkOrigin(req) || !writable()) return reply({ error: 'Bearbeitung nicht erlaubt.' }, 403);
    if(action==='translate'){
      if(Number(req.headers.get('content-length'))>60000)return reply({error:'Übersetzungsauftrag zu groß.'},413);
      let input;
      try{const bytes=await req.arrayBuffer();if(bytes.byteLength>60000)return reply({error:'Übersetzungsauftrag zu groß.'},413);input=validateTranslationRequest(JSON.parse(new TextDecoder().decode(bytes)));}catch(e){return reply({error:'Ungültiger Übersetzungsauftrag.'},400);}
      // Authenticated, explicit requests only. Limit expensive calls per preview.
      const windowKey='translation-limit/'+Math.floor(Date.now()/3600000);
      const old=await store.getWithMetadata(windowKey,{type:'json'});
      const count=Number(old?.data?.count||0);
      if(count>=30)return reply({error:'Das stündliche Übersetzungslimit ist erreicht.'},429);
      const lock=await store.setJSON(windowKey,{count:count+1},old?.etag?{onlyIfMatch:old.etag}:{onlyIfNew:true});
      if(lock.modified===false)return reply({error:'Eine andere Übersetzung läuft. Bitte erneut versuchen.'},409);
      try{return reply(await translateEditorial(input,store));}
      catch(e){return reply({error:e.status===503?e.message:'Die automatische Übersetzung war nicht erfolgreich. Manuelle Bearbeitung ist weiterhin möglich.'},e.status===503?503:502);}
    }
    if (action === 'upload') {
      const type = (req.headers.get('content-type') || '').split(';')[0].toLowerCase();
      const ext = Object.keys(imageTypes).find(key => imageTypes[key] === type);
      if (!ext) return reply({ error: 'Nur JPG, PNG, WEBP oder GIF.' }, 415);
      const max = 4 * 1024 * 1024;
      if (Number(req.headers.get('content-length')) > max) return reply({ error: 'Bild zu groß (maximal 4 MB).' }, 413);
      const bytes = await req.arrayBuffer();
      if (bytes.byteLength > max || !validMedia(bytes, type)) return reply({ error: 'Ungültige Bilddatei.' }, 400);
      const name = randomUUID() + '.' + ext;
      await store.set('media/' + name, bytes);
      return reply({ url: '/api/probe-cms?studio=media&media=' + name });
    }
    if (!['save','publish'].includes(action)) return reply({ error: 'Unbekannte Aktion.' }, 404);
    const max = 900000;
    if (Number(req.headers.get('content-length')) > max) return reply({ error: 'Entwurf zu groß.' }, 413);
    const body = await req.arrayBuffer();
    if (body.byteLength > max) return reply({ error: 'Entwurf zu groß.' }, 413);
    let input;
    try { input = JSON.parse(new TextDecoder().decode(body)); }
    catch { return reply({ error: 'Ungültiger Entwurf.' }, 400); }
    const current = await store.getWithMetadata('editorial', { type: 'json' });
    const etag = current?.etag || null;
    const conflict = () => reply({ error: 'Ein anderer Editor hat gespeichert. Eine Sicherung deiner Änderungen bleibt in diesem Tab erhalten.' }, 409);
    if (input?.etag !== etag) return conflict();
    if (action === 'save' && input.document?.schema !== 1) return reply({ error: 'Unbekanntes Dokumentformat.' }, 400);
    if (action === 'publish' && (input.confirm !== true || !current?.data?.draft)) {
      return reply({ error: 'Bitte zuerst einen Entwurf speichern und die Testveröffentlichung bestätigen.' }, 400);
    }
    const next = { ...current?.data };
    if (action === 'save') next.draft = normalizeStudio(input.document);
    else next.published = next.draft;
    const result = await store.setJSON('editorial', next, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (result.modified === false) return conflict();
    return reply({ ok: true, etag: result.etag });
  };
}
