/* Recover contractor card photos without discarding their source URL. */
(()=>{'use strict';
 const selector='#selections .selection-card .selection-photo img';
 const state=new WeakMap();let frame;
 function clear(image){const s=state.get(image);if(s){clearTimeout(s.timer);s.observer?.disconnect();}}
 function message(image,text){const box=image.closest('.selection-photo');if(!box)return;let note=box.querySelector('.jj-photo-recovery');if(!note){note=document.createElement('div');note.className='jj-photo-recovery';note.style.cssText='position:absolute;left:8px;bottom:8px;right:8px;z-index:2;padding:10px;border-radius:8px;font:14px system-ui;background:#fff7e5;color:#14234a';box.append(note);}note.replaceChildren();const label=document.createElement('span');label.textContent=text;const button=document.createElement('button');button.type='button';button.textContent='Retry photo';button.style.cssText='margin-left:8px;padding:10px;border-radius:7px';button.onclick=()=>retry(image);note.append(label,button);}
 function retry(image){if(!image.isConnected)return;clear(image);const s=state.get(image);s.failed=false;image.closest('.selection-photo').querySelector('.jj-photo-recovery')?.remove();image.referrerPolicy='no-referrer';image.decoding='async';const src=image.getAttribute('src');image.removeAttribute('src');image.src=src;watch(image);}
 function watch(image){const s=state.get(image)||{attempts:0};state.set(image,s);if(image.complete&&image.naturalWidth>0)return;
  const start=()=>{s.observer?.disconnect();s.timer=setTimeout(()=>{if(image.isConnected&&!image.naturalWidth)message(image,'Photo is taking longer than expected.');},12000);};
  if(window.IntersectionObserver){s.observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))start();},{rootMargin:'150px'});s.observer.observe(image);}else start();
 }
 document.addEventListener('error',e=>{const image=e.target;if(!image.matches?.(selector))return;e.stopImmediatePropagation();clear(image);const s=state.get(image)||{attempts:0};state.set(image,s);s.failed=true;image.dataset.jjPhotoFailed='true';image.closest('.selection-photo')?.querySelector('.jj-photo-expand')?.remove();
  if(s.attempts++===0){s.timer=setTimeout(()=>retry(image),800);message(image,'Retrying photo…');}else message(image,'Photo could not load.');
 },true);
 document.addEventListener('load',e=>{const image=e.target;if(!image.matches?.(selector))return;clear(image);image.removeAttribute('data-jj-photo-failed');image.closest('.selection-photo')?.querySelector('.jj-photo-recovery')?.remove();},true);
 function scan(){frame=null;
  // The older fallback may have removed a failed image before this script loaded.
  document.querySelectorAll('#selections .selection-card .selection-photo').forEach(box=>{
   if(box.querySelector('img')||box.dataset.jjRecoveryRestored)return;let item;
   try{item=window.selectedProject?.()?.selections?.find(i=>String(i.id)===box.closest('.selection-card')?.dataset.staffSelection);}catch{}
   const src=item?.image;if(!/^https?:\/\//i.test(src||'')&&!/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(src||''))return;
   box.dataset.jjRecoveryRestored='true';const image=document.createElement('img');image.alt=item.title||'Selection photo';image.referrerPolicy='no-referrer';image.decoding='async';image.loading='lazy';image.src=src;box.querySelector('.selection-photo-empty')?.remove();box.append(image);
  });
  document.querySelectorAll(selector).forEach(image=>{if(!state.has(image)){image.referrerPolicy='no-referrer';image.decoding='async';watch(image);if(image.complete&&!image.naturalWidth&&image.getAttribute('src'))image.dispatchEvent(new Event('error'));}});
 }
 new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(scan);}).observe(document.body,{subtree:true,childList:true});scan();
})();
