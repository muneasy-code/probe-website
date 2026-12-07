import {attachCanvas,paint} from './canvas.mjs';
import {PAGES,safeUrl,normalizeStudio} from './model.mjs';
const add=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const slug=()=>location.pathname.split('/').pop()?.replace(/\.html$/,'')||'index';
const cleanKey=value=>String(value||'').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,55);
function markAnchors(main){
  const used=new Set();
  const unique=(prefix,token)=>{let key=prefix+'/'+cleanKey(token||'content'),i=2;const first=key;while(used.has(key))key=first+'-'+i++;used.add(key);return key;};
  for(const [i,section] of [...main.querySelectorAll(':scope > section')].entries()){
    const root=unique('section',section.id||section.classList[0]||'block-'+i);
    section.dataset.studioSection=root;
    const dynamic='[data-cms-news-list],[data-cms-team-list],[data-cms-download-list],form,[data-cms-contact-email],[data-cms-contact-phone],[data-cms-contact-address]';
    for(const [j,el] of [...section.querySelectorAll('h1,h2,h3,h4,p,li[data-i18n],a[href],img')].entries()){
      if(el.closest(dynamic))continue;
      if(el.tagName==='IMG'){el.dataset.studioMedia=unique(root,el.dataset.cmsImage||'image-'+j);continue;}
      if(el.tagName==='A'){if(el.querySelector('img'))continue;el.dataset.studioLink=unique(root,el.dataset.cmsLink||el.dataset.i18n||'link-'+j);continue;}
      if(el.querySelector('a,img,h1,h2,h3,h4,p'))continue;
      if(el.tagName==='H1')el.querySelectorAll(':scope > span:not([class])').forEach(s=>s.className='probe-hero-accent');
      el.dataset.studioText=unique(root,el.dataset.i18n||el.dataset.i18nHtml||el.dataset.cmsText||el.tagName.toLowerCase()+'-'+j);
    }
  }
}
function articleFigure(pic,item,cls){
 const fig=add('figure',cls||'cms-article-figure'),img=add('img');
 img.src=safeUrl(pic.src,'media');img.alt=pic.alt||item.title||'';img.loading='lazy';
 fig.append(img);if(pic.source)fig.append(add('figcaption','cms-image-credit',pic.source));return fig;
}
function articleGrid(items){
 const grid=add('div','cms-news-grid');
 for(const item of items.filter(x=>x.visible!==false&&x.title?.trim())){
  const card=add('a','cms-news-card');card.href='aktuelles.html?artikel='+encodeURIComponent(item.id);card.dataset.studioStory=item.id;
  const pic=item.images?.[0]||(item.image?{src:item.image}:null);if(pic)card.append(articleFigure(pic,item,'cms-card-figure'));
  const copy=add('span','cms-news-copy');copy.append(add('small','',item.category||item.date),add('strong','',item.title),add('span','',item.teaser||item.content||''));card.append(copy);grid.append(card);
 }return grid;
}
function renderNews(doc){
 const list=document.querySelector('[data-cms-news-list]');if(!list)return;
 const items=doc.news.filter(x=>x.visible!==false&&x.title?.trim());
 list.replaceChildren(...articleGrid(slug()==='index'?items.slice(0,3):items).children);
 if(slug()==='aktuelles' && window.parent!==window && new URLSearchParams(location.search).has('studio_canvas')){
  const wrap=list.parentElement;if(!wrap.querySelector('.vs-event-actions')){const actions=add('div','vs-event-actions');for(const [label,cmd] of [['Beiträge verwalten','records'],['＋ Veranstaltung','event']]){const b=add('button','',label);b.type='button';b.dataset.vsAction=cmd;actions.append(b);}wrap.append(actions);}
 }
}
function renderArticle(doc){
 const item=doc.news.find(x=>x.id===new URLSearchParams(location.search).get('artikel')&&x.visible!==false);
 if(!item){renderNews(doc);return;}
 const main=document.querySelector('main'),section=add('section','cms-article'),inner=add('article','container');
 const back=add('a','cms-back','← Aktuelles');back.href='aktuelles.html';inner.append(back,add('h1','',item.title),add('p','cms-article-teaser',item.teaser||''));
 for(const pic of item.images||[])inner.append(articleFigure(pic,item));
 const body=add('div','cms-article-body');if(item.contentParts?.length)paint(body,item.contentParts);else body.textContent=item.content||'';inner.append(body);
 if(item.buttonText&&safeUrl(item.buttonHref)){const link=add('a','campaign-button campaign-button-primary',item.buttonText);link.href=safeUrl(item.buttonHref);inner.append(link);}
 section.append(inner);main.replaceChildren(section);
}
export function connectStudio(news){
 if(window.parent===window||!parent.probeVisualStudio||!Object.hasOwn(PAGES,slug()))return;
 const main=document.querySelector('main');if(!main)return;
 markAnchors(main);
 document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();},true);
 // Studio controls the language without changing visitor preferences.
 document.querySelectorAll('.language-menu,.language-select,[data-language-option],.language-switcher').forEach(el=>{el.hidden=true;});
 const baseNews=baseNewsFor(news);
 const adapter=attachCanvas({page:slug(),doc:{news:baseNews},renderNews,renderArticle,articleGrid,articleFigure});
 parent.probeVisualStudio.connect(window,adapter);
}

function baseNewsFor(news){return (news?.items||[]).map((n,i)=>({translations:Object.fromEntries(['en','ar','ru','tr','uk','vi'].filter(lang=>n[lang]).map(lang=>[lang,{title:n[lang].title||'',teaser:n[lang].text||'',content:n[lang].text||'',category:n[lang].date||'Aktuelles'}])),id:'probe-original-'+(i+1),rubric:'Neues',category:n.de?.date||'Aktuelles',title:n.de?.title||'',teaser:n.de?.text||'',content:n.de?.text||'',date:/^\d{4}-\d{2}-\d{2}$/.test(n.de?.date||'')?n.de.date:'',visible:n.visible!==false,images:n.image?[{id:'original-'+i,src:n.image,alt:n.de?.title||''}]:[]}));}
export function renderPublishedStudio(news,raw){
 if(!Object.hasOwn(PAGES,slug()))return false;
 const studio=normalizeStudio(raw);
 if(!studio.pages[slug()]&&!(studio.news.length&&['index','aktuelles'].includes(slug())))return false;
 const main=document.querySelector('main');if(!main)return false;
 markAnchors(main);
 const adapter=attachCanvas({page:slug(),doc:{news:baseNewsFor(news)},renderNews,renderArticle,articleGrid,articleFigure,publicMode:true});
 adapter.rebuild(studio,{edit:false,selected:'',bridge:{}});
 return true;
}
