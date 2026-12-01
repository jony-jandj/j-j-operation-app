/* Read-only photo detail view shared by private links and staff Customer View. */
(()=>{'use strict';
 if(window.JJHomeownerPhotoViewer)return;window.JJHomeownerPhotoViewer=true;
 const style=document.createElement('style');style.textContent=`
 .jj-customer-view .jj830-photo>.jj-photo-expand,#selections .selection-card .selection-photo>.jj-photo-expand{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;border:0!important;border-radius:0!important;background:transparent!important;color:#14234a!important;padding:0!important;z-index:1!important;cursor:zoom-in!important;display:block!important}
 .jj-photo-expand span{position:absolute;left:10px;bottom:10px;padding:6px 9px;border-radius:6px;background:#fffaf0;color:#14234a;font-size:12px;font-weight:650;box-shadow:0 1px 5px #14234a30}
 .jj-photo-expand:focus-visible{outline:3px solid #b59a62!important;outline-offset:-4px!important}
 dialog.jj-photo-viewer{--photo-bg:#fff;--photo-text:#14234a;--photo-line:#d6dfea;background:var(--photo-bg)!important;color:var(--photo-text)!important;width:min(960px,calc(100% - 24px))!important;max-width:calc(100% - 24px)!important;max-height:92dvh!important;padding:0!important;border:1px solid #b59a62!important;border-radius:14px!important;overflow:auto!important;box-sizing:border-box!important;font:16px/1.5 system-ui,sans-serif!important}
 dialog.jj-photo-viewer[data-theme=night]{--photo-bg:#193448;--photo-text:#edf2f8;--photo-line:#486174}
 dialog.jj-photo-viewer::backdrop{background:#07131fbd}
 .jj-photo-viewer .jj-photo-heading{position:sticky;top:0;z-index:1;display:flex;gap:16px;align-items:center;justify-content:space-between;padding:14px 18px;background:var(--photo-bg);border-bottom:1px solid var(--photo-line)}
 .jj-photo-viewer h2{font-size:19px!important;line-height:1.35!important;margin:0!important;color:var(--photo-text)!important;overflow-wrap:anywhere}
 .jj-photo-viewer button{min-width:64px!important;min-height:44px!important;padding:10px 14px!important;background:#f5eddd!important;color:#14234a!important;border:1px solid #b59a62!important;border-radius:8px!important;font:inherit!important;cursor:pointer}
 .jj-photo-viewer .jj-photo-content{padding:18px}
 .jj-photo-viewer img{display:block;width:100%;height:auto;max-height:65dvh;object-fit:contain;background:transparent;touch-action:pan-x pan-y pinch-zoom}
 .jj-photo-viewer p{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--photo-text)!important}
 .jj-photo-viewer a{display:inline-flex;align-items:center;min-height:44px;padding:10px 15px;background:#d5b66f;color:#14234a!important;border:1px solid #b59a62;border-radius:8px;font-weight:650;text-decoration:none}
 .jj-photo-viewer [hidden]{display:none!important}
 @media(max-width:520px){.jj-photo-viewer .jj-photo-heading,.jj-photo-viewer .jj-photo-content{padding:12px}.jj-photo-viewer h2{font-size:17px!important}}
 `;document.head.append(style);
 const safeImage=src=>/^https?:\/\//i.test(src||'')||/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(src||'');
 let scheduled=false;
 function decorate(){scheduled=false;document.querySelectorAll('.jj-customer-view .jj830-photo[data-item-id],#selections .selection-card .selection-photo').forEach(box=>{
  const image=box.querySelector('img'),old=box.querySelector('.jj-photo-expand');
  if(!image||image.dataset.jjPhotoFailed||!safeImage(image.currentSrc||image.getAttribute('src'))){old?.remove();return;}
  if(old)return;const button=document.createElement('button');button.type='button';button.className='jj-photo-expand';button.setAttribute('aria-label','View larger photo: '+(image.alt||'Selection'));button.innerHTML='<span>Tap to enlarge</span>';box.append(button);
 });}
 function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(decorate);}}
 function open(button){
  document.querySelector('.jj-photo-viewer')?.close();
  const box=button.closest('.jj830-photo,.selection-photo'),image=box?.querySelector('img'),src=image?.currentSrc||image?.getAttribute('src');if(!safeImage(src))return;
  const card=box.closest('.jj830-card,.selection-card');let item;
  try{item=window.selectedProject?.()?.selections?.find(i=>String(i.id)===card?.dataset.staffSelection);}catch{}
  const title=item?.title||card?.querySelector('h2,h3')?.textContent||image.alt||'Selection photo';
  const dialog=document.createElement('dialog');dialog.className='jj-photo-viewer';dialog.dataset.theme=box.closest('.jj-customer-view')?.dataset.customerTheme||(document.documentElement.dataset.previewTheme==='night'?'night':'day');dialog.setAttribute('aria-labelledby','jjPhotoViewerTitle');
  dialog.innerHTML='<div class="jj-photo-heading"><h2 id="jjPhotoViewerTitle"></h2><button type="button" data-close-photo>Close</button></div><div class="jj-photo-content"><img alt=""><p data-photo-error role="status" hidden></p><p data-photo-description hidden></p><a target="_blank" rel="noopener noreferrer" hidden>View product ↗</a></div>';
  dialog.querySelector('h2').textContent=title;const large=dialog.querySelector('img');large.alt=image.alt||title;large.referrerPolicy='no-referrer';large.src=src;
  large.onerror=()=>{large.hidden=true;const error=dialog.querySelector('[data-photo-error]');error.hidden=false;error.textContent='This photo could not load. Close and try again, or use View product.';};
  const description=item?.description||card?.querySelector('.jj830-detail,.selection-description')?.textContent;if(description){const p=dialog.querySelector('[data-photo-description]');p.hidden=false;p.textContent=description;}
  const href=item?.url||card?.querySelector('.jj830-actions a,.selection-card-actions a')?.getAttribute('href');if(/^https?:\/\//i.test(href||'')){const link=dialog.querySelector('a');link.href=href;link.hidden=false;}
  const close=()=>dialog.close();dialog.querySelector('[data-close-photo]').onclick=close;
  dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();}});
  const html=document.documentElement,oldOverflow=html.style.overflow;html.style.overflow='hidden';
  dialog.addEventListener('close',()=>{html.style.overflow=oldOverflow;dialog.remove();if(button.isConnected)button.focus({preventScroll:true});},{once:true});
  document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-close-photo]').focus();
 }
 document.addEventListener('click',e=>{const button=e.target.closest('.jj-photo-expand');if(button){e.preventDefault();e.stopPropagation();open(button);}});
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src','data-jj-photo-failed']});
 decorate();
})();

