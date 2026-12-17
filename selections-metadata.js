/* Product lookup only reads public product details; it never saves a selection. */
window.JJProduct = (() => {
 'use strict';
 const text=v=>typeof v==='string'?v.trim():typeof v==='number'?String(v):'';
 function plain(v){return text(v).replace(/<[^>]*>/g,' ').replace(/&(?:amp|quot|apos|lt|gt|nbsp|reg|trade);/gi,m=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' ','&reg;':'®','&trade;':'™'})[m.toLowerCase()]).replace(/&#(x[\da-f]+|\d+);/gi,(m,n)=>{const c=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return c>0&&c<=0x10ffff?String.fromCodePoint(c):''}).replace(/\s+/g,' ').trim();}
 function normalize(value){try{let v=text(value);if(!v)return '';if(!/^[a-z][a-z\d+.-]*:/i.test(v))v='https://'+v;const u=new URL(v);if(!/^https?:$/.test(u.protocol)||u.username||u.password||!u.hostname.includes('.')||/\s/.test(v))return '';u.hash='';return u.href;}catch{return '';}}
 function identity(value){try{const u=new URL(normalize(value));u.hostname=u.hostname.replace(/^www\./,'').toLowerCase();u.protocol='https:';for(const k of [...u.searchParams.keys()])if(/^(utm_.+|gclid|gclsrc|fbclid|cm_mmc|msclkid|source|ref|clickid)$/i.test(k))u.searchParams.delete(k);u.searchParams.sort();return u.href.replace(/\/$/,'');}catch{return '';}}
 function retailer(url){try{const host=new URL(normalize(url)).hostname.replace(/^www\./,'').toLowerCase();const vendors={'lowes.com':'Lowe’s','menards.com':'Menards','flooranddecor.com':'Floor & Decor','homedepot.com':'The Home Depot','wayfair.com':'Wayfair','build.com':'Build.com','ferguson.com':'Ferguson','amazon.com':'Amazon'};return {host,vendor:vendors[host]||host};}catch{return {host:'',vendor:''};}}
 function cleanTitle(value){return plain(value).replace(/\s+(?:at|[|–—-])\s+(?:The Home Depot|Home Depot|Lowe['’]?s(?:\.com)?|Menards(?:\.com)?(?:®)?|Floor\s*(?:&|and)\s*Decor|Wayfair|Amazon(?:\.com)?|Build\.com|Ferguson)\b.*$/i,'').trim();}
 function title(value){const s=cleanTitle(value);return s.length>3&&!/access denied|captcha|robot check|just a moment|page not found|request blocked|verify you are|javascript (?:is required|enabled)|^whoops\b|^error\b/i.test(s)&&! /^(the home depot|lowe['’]?s(?:\.com)?|menards(?:\.com)?[®™]?|floor\s*&\s*decor|amazon|wayfair|product|products)$/i.test(s)?s:'';}
 function category(value){return [[/\b(?:vanity|vanities|cabinet)\b/i,'Vanity'],[/\b(?:shower door|door|hinge|lockset)\b/i,'Doors / Hardware'],[/\b(?:mirror)\b/i,'Mirror'],[/\b(?:faucet|shower head|showerhead|tub|valve|drain|toilet|sink)\b/i,'Plumbing'],[/\b(?:fan|ventilation|exhaust)\b/i,'Ventilation'],[/\b(?:sconce|light|chandelier|pendant)\b/i,'Electrical'],[/\b(?:vinyl|hardwood|laminate|carpet)\b/i,'Flooring'],[/\b(?:tile|mosaic|backsplash|porcelain|ceramic|marble)\b/i,'Tile'],[/\b(?:flooring)\b/i,'Flooring'],[/\b(?:paint|primer|wallpaper)\b/i,'Finishes'],[/\b(?:countertop|quartz|granite|solid surface)\b/i,'Countertops'],[/\b(?:shower|plumbing)\b/i,'Plumbing']].find(([pattern])=>pattern.test(value))?.[1]||'';}
 function guess(value){
  const normalized=normalize(value),{host,vendor}=retailer(normalized);if(!normalized)return {title:'',vendor:'',category:'',model:''};
  const u=new URL(normalized),parts=u.pathname.split('/').filter(Boolean).map(p=>{try{return decodeURIComponent(p);}catch{return p;}});
  let slug='',model=u.searchParams.get('model')||u.searchParams.get('sku')||'';
  if(host==='menards.com'){
   const at=parts.findIndex(p=>/^p-\d+(?:-c-\d+)?\.htm[l]?$/i.test(p));
   if(at>=2){slug=parts[at-2];model=model||parts[at-1];}
  }else if(host==='lowes.com'||host==='homedepot.com'){
   const at=parts.findIndex(p=>/^(pd|p)$/i.test(p));if(at>=0)slug=parts[at+1]||'';
   const id=parts.at(-1);if(!model&&/^\d{6,}$/.test(id||''))model=(host==='lowes.com'?'Item #: ':'Internet #: ')+id;
  }else if(host==='flooranddecor.com'){
   slug=parts.at(-1)||'';const id=slug.match(/-(\d{6,})\.html?$/i)?.[1];if(!model&&id)model='SKU: '+id;
  }
  if(!slug)slug=parts.filter(p=>! /^(main|p|pd|dp|gp|product|products|item|detail|html?)$/i.test(p)&&! /^(?:\d+|p-\d+(?:-c-\d+)?\.html?)$/i.test(p)).sort((a,b)=>b.length-a.length)[0]||'';
  slug=slug.replace(/\.(html?|aspx?)$/i,'').replace(/[-_]\d{6,}$/,'').replace(/-(?:trade|reg)(?=-|$)/gi,'').replace(/[-_]+/g,' ').replace(/\s+/g,' ').trim();
  const name=title(slug.replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/\b(?:In|Ft|Mm|Cm|Sqft)\b/g,c=>c.toLowerCase()).replace(/\sX\s/g,' × '));
  return {title:name,vendor,model,category:category(name)};
 }
 function price(value){if(typeof value==='number')return Number.isFinite(value)&&value>=0?value:null;const s=text(value).replace(/,/g,'').replace(/^(?:USD\s*|\$)/i,'').trim();return /^\d+(?:\.\d{1,2})?$/.test(s)?Number(s):null;}
 function image(value){const raw=text(typeof value==='object'?value?.url||value?.contentUrl:value),u=/^https?:\/\//i.test(raw)?normalize(raw):'';return /placeholder|no[-_]?image|image[-_]?not[-_]?available|missing[-_]?image|\/logo[./_-]|favicon/i.test(u)?'':u;}
 function unit(value){return ({sqft:'sq ft','sq ft':'sq ft','sq. ft.':'sq ft','square feet':'sq ft',ftk:'sq ft',box:'box',carton:'box',case:'case',each:'each',ea:'each',c62:'each',piece:'piece',pack:'pack',roll:'roll','linear foot':'linear ft','lin. ft.':'linear ft'})[plain(value).toLowerCase().replace(/^\/\s*|^per\s+/,'')]||'';}
 function parse(data={},url=''){
  const products=[];
  const walk=(obj,depth=0)=>{if(depth>12||!obj||typeof obj!=='object')return;if(Array.isArray(obj)){obj.forEach(x=>walk(x,depth+1));return;}if([].concat(obj['@type']||[]).some(t=>/^(Product|ProductGroup)$/i.test(t)))products.push(obj);for(const k of ['@graph','mainEntity','hasVariant'])if(obj[k])walk(obj[k],depth+1);};
  for(const raw of [].concat(data.productJson||[])){try{if(typeof raw!=='string'||raw.length<1000000)walk(typeof raw==='string'?JSON.parse(raw):raw);}catch{}}
  const requested=identity(url||data.url),wanted=guess(url||data.url),pageName=title(data.productName)||title(data.title);
  const words=s=>new Set(cleanTitle(s).toLowerCase().match(/[a-z0-9]+/g)||[]);
  const score=p=>{const urls=[p.url,p['@id'],...[].concat(p.offers||[]).map(o=>o?.url)].filter(v=>typeof v==='string'&&/^https?:/i.test(v));const tokens=words(p.name),target=words(pageName||wanted.title);const overlap=[...tokens].filter(w=>target.has(w)).length/Math.max(tokens.size,target.size,1);const base=(requested&&urls.some(u=>identity(u)===requested)?100:0)+(overlap>=.6?overlap*10:0);return base+(base&&[].concat(p['@type']).includes('Product')?0.01:0);};
  const ranked=products.map(p=>({p,score:score(p)})).sort((a,b)=>b.score-a.score);
  let product=ranked[0]?.score>0?ranked[0].p:{};
  if(!Object.keys(product).length&&products.length===1&&!products[0].url&&!products[0]['@id'])product=products[0];
  const offers=[].concat(product.offers||[]).filter(o=>o&&(!o['@type']||[].concat(o['@type']).includes('Offer')));
  const exact=offers.filter(o=>!o.priceCurrency||text(o.priceCurrency).toUpperCase()==='USD');
  const amounts=exact.map(o=>price(o.price??o.priceSpecification?.price)).filter(v=>v!==null);
  let unitPrice=amounts.length&&new Set(amounts).size===1?amounts[0]:null;
  let priceUnit=unit(exact[0]?.priceSpecification?.referenceQuantity?.unitCode||exact[0]?.priceSpecification?.referenceQuantity?.unitText||data.priceUnit);
  if(unitPrice===null&&(!data.currency||text(data.currency).toUpperCase()==='USD'))unitPrice=price(data.price);
  if(retailer(url||data.url).host==='flooranddecor.com'){
   // Their structured offer is per box, while the displayed headline is per sq ft.
   const displayUnit=unit(data.displayUnit),displayPrice=price(data.displayPrice),packageUnit=unit(data.packageUnit),packagePrice=price(data.packagePrice);
   if(displayUnit&&displayPrice!==null){unitPrice=displayPrice;priceUnit=displayUnit;}
   else if(packageUnit&&packagePrice!==null){unitPrice=packagePrice;priceUnit=packageUnit;}
   else{unitPrice=null;priceUnit='';}
  }
  const sku=plain(product.sku)||plain(data.sku),mpn=plain(product.mpn)||plain(data.mpn);
  const upc=plain(product.gtin12||product.gtin13||product.gtin14||product.gtin||data.upc);
  const identifiers=[mpn,sku&&sku!==mpn?'SKU: '+sku:'',upc&&upc!==sku&&upc!==mpn?'UPC: '+upc:''].filter(Boolean);
  const name=title(product.name)||pageName;
  return {title:name,description:plain(product.description)||plain(data.description),model:identifiers.join(' · '),image:[].concat(product.image||[]).map(image).find(Boolean)||image(data.productImage)||image(data.image),unitPrice,priceUnit,category:category(name),vendor:retailer(url||data.url).vendor};
 }
 function lookupUrl(url){
  const q=new URLSearchParams({url:normalize(url)}),field=(name,selector,attr='content',all=false)=>{q.set('data.'+name+'.'+(all?'selectorAll':'selector'),selector);q.set('data.'+name+'.attr',attr);};
  field('productJson','script[type="application/ld+json"]','text',true);
  field('productName','h1','text');
  field('price','meta[itemprop="price"],meta[property="product:price:amount"],meta[property="og:price:amount"]');
  field('currency','meta[itemprop="priceCurrency"],meta[property="product:price:currency"]');
  field('sku','meta[itemprop="sku"],meta[property="product:retailer_item_id"],meta[name="sku"]');
  field('mpn','meta[itemprop="mpn"],meta[name="model"]');
  field('upc','meta[itemprop="gtin"],meta[itemprop="gtin12"],meta[itemprop="gtin13"],meta[itemprop="gtin14"],meta[name="upc"]');
  field('productImage','meta[property="og:image"]');
  if(retailer(url).host==='flooranddecor.com'){
   field('displayPrice','[data-js-pdp-refinement-price]','text');field('displayUnit','[data-js-pdp-refinement-unit]','text');
   field('packagePrice','[data-js-pdp-unit-price]','text');field('packageUnit','[data-js-pdp-unit-label]','text');
  }
  return 'https://api.microlink.io?'+q;
 }
 const cache=new Map(),pending=new Map();let limitedUntil=0;
 async function lookupDetailed(value,{force=false}={}){
  const url=normalize(value),key=identity(url);if(!url)return {status:'invalid',data:null};
  if(pending.has(key))return pending.get(key);
  if(!force&&cache.get(key)?.until>Date.now())return {...cache.get(key).result,cached:true};
  if(!force&&limitedUntil>Date.now())return {status:'limited',data:null};
  const request=(async()=>{
   const controller=new AbortController();let timer;
   try{
    const result=await Promise.race([(async()=>{
     const r=await fetch(lookupUrl(url),{signal:controller.signal,headers:{Accept:'application/json'}});
     if(r.status===429){limitedUntil=Date.now()+60000;return {status:'limited',data:null};}
     if(!r.ok)return {status:r.status===403?'blocked':'unavailable',data:null};
     const payload=await r.json(),data=payload?.data||{};
     if(payload.status==='fail'||payload.status==='error'||Number(payload.statusCode)>=400)return {status:'blocked',data:null};
     const parsed=parse(data,url);
     if(!parsed.title&&!parsed.image)return {status:'blocked',data:null};
     return {status:'ok',data:parsed};
    })(),new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve({status:'timeout',data:null});},12000);})]);
    if(result.status==='ok'){cache.delete(key);cache.set(key,{result,until:Date.now()+600000});while(cache.size>64)cache.delete(cache.keys().next().value);}
    return result;
   }catch{return {status:'unavailable',data:null};}finally{clearTimeout(timer);pending.delete(key);}
  })();pending.set(key,request);return request;
 }
 async function lookup(url,options){return (await lookupDetailed(url,options)).data;}
 return {guess,lookup,lookupDetailed,parse,price,image,title,category,normalize,identity,lookupUrl};
})();

/* Load the clean v82 selection runtime as one concatenated program. The pieces
   are split only so GitHub updates remain small/reliable; they execute together. */
window.__JJ_SELECTIONS_V82_LOADING__ = /homeowner\.html$/i.test(location.pathname) ? Promise.resolve() : new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=new URL('selections-runtime.js?v=20261217-selection-notes',document.currentScript.src).href;
  script.onload=()=>{window.__JJ_SELECTIONS_V82_READY__=true;window.dispatchEvent(new CustomEvent('jj-selections-v82-ready'));resolve();};
  script.onerror=()=>reject(new Error('Could not load the Selections runtime. Refresh the test app.'));
  document.head.append(script);
}).catch(error=>{
  console.error('J&J selections v82 failed to load',error);
  window.__JJ_SELECTIONS_V82_ERROR__=String(error?.message||error);
});
