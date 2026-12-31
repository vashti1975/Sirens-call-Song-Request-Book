'use client';
import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import {BookOpen,Plus,X} from 'lucide-react';
import Modal from './modal';
import {useAppearance} from './appearance-provider';
import {type ListenerProfileData} from '../lib/listener-rewards';
import {bookBackgrounds,bookStickerPosition,clampBookPosition,emptyStickerBook,maxBookPages,stickerBookSchema,type StickerBook,type BookPage,type BookSticker,transferPageStickers} from '../lib/sticker-book';
import type {StickerPlacement} from '../lib/listener-stickers';
import {fetchWithTimeout} from '../lib/adaptive-poll';
import './sticker-book.css';

type Props={data:ListenerProfileData;busy:boolean;onAction:(action:Record<string,unknown>)=>Promise<boolean>};
type Drag={pointerId:number;id:string;startX:number;startY:number;x:number;y:number;size:number;width:number;height:number};
export default function ListenerStickerBook({data,busy,onAction}:Props){
 const {appearance}=useAppearance();
 const stickerArtwork=(award:{artwork?:string})=>award.artwork&&award.artwork!=='/default-chibi.png'?award.artwork:appearance.chibi;
 const needsReload=useRef(false);
 const [loadedBook,setLoadedBook]=useState<StickerBook|null>(null),[loading,setLoading]=useState(false),[loadError,setLoadError]=useState(''),[pickerLimit,setPickerLimit]=useState(24);
 const [open,setOpen]=useState(false),[editing,setEditing]=useState(false),[dirty,setDirty]=useState(false);
 const [draft,setDraft]=useState<StickerBook>(emptyStickerBook),[pageId,setPageId]=useState('first-page'),[selected,setSelected]=useState<string|null>(null);
 const [search,setSearch]=useState(''),[message,setMessage]=useState(''),[discard,setDiscard]=useState(false),[deletePage,setDeletePage]=useState(false);
 const [transferOpen,setTransferOpen]=useState(false),[transferTarget,setTransferTarget]=useState('new'),[transferName,setTransferName]=useState('From my songbook'),[transferSource,setTransferSource]=useState<StickerPlacement[]|null>(null);
 const canvas=useRef<HTMLDivElement>(null),drag=useRef<Drag|null>(null),swipe=useRef<{x:number;y:number;id:number}|null>(null),saving=useRef(false);
 const awards=data.awards,saved=loadedBook??data.stickerBook??emptyStickerBook();
 useEffect(()=>{if(data.stickerBook)setLoadedBook(data.stickerBook);},[data.stickerBook]);
 const index=Math.max(0,draft.pages.findIndex(page=>page.id===pageId)),page=draft.pages[index];
 const chosen=page.stickers.find(sticker=>sticker.id===selected);
 useEffect(()=>{
  if(open&&!editing){setDraft(structuredClone(saved));setPageId(current=>saved.pages.some(page=>page.id===current)?current:saved.pages[0].id);}
 },[open,editing,saved.revision]);
 async function readBook(){
  const response=await fetchWithTimeout('/api/listener/book',{cache:'no-store'});
  if(!response.ok)throw Error('Your sticker book could not load. Try again.');
  const value=await response.json() as {book?:unknown};
  const parsed=stickerBookSchema.safeParse(value?.book);
  if(!parsed.success)throw Error('Your sticker book could not load. Try again.');
  return parsed.data;
 }
 async function launch(){
  if(loading)return;
  setLoading(true);setLoadError('');
  try{
   const book=await readBook();
   needsReload.current=false;
   setLoadedBook(book);setDraft(structuredClone(book));setPageId(book.pages[0].id);setEditing(false);setDirty(false);
   setDiscard(false);setDeletePage(false);setSelected(null);setMessage('');setTransferSource(null);setTransferOpen(false);setPickerLimit(24);setOpen(true);
  }catch(error){setLoadError(error instanceof Error?error.message:'Your sticker book could not load.');}
  finally{setLoading(false);}
 }
 function change(update:(book:StickerBook)=>StickerBook){if(busy||saving.current)return;setDraft(update);setDirty(true);setMessage('');}
 function changePage(update:(value:BookPage)=>BookPage){change(book=>({...book,pages:book.pages.map(value=>value.id===page.id?update(value):value)}));}
 function changeSticker(id:string,update:(value:BookSticker)=>BookSticker){changePage(value=>({...value,stickers:value.stickers.map(sticker=>sticker.id===id?update(sticker):sticker)}));}
 function goTo(id:string){setPageId(id);setSelected(null);setDeletePage(false);drag.current=null;}
 function turn(amount:number){const next=draft.pages[index+amount];if(next)goTo(next.id);}
 function addPage(){if(draft.pages.length>=maxBookPages||busy)return;const next:BookPage={id:crypto.randomUUID(),name:`Page ${draft.pages.length+1}`,background:page.background,stickers:[]};setEditing(true);change(book=>({...book,pages:[...book.pages,next]}));goTo(next.id);}
 function addSticker(id:string){
  if(busy)return;setSelected(id);
  if(page.stickers.some(sticker=>sticker.id===id))return;
  if(page.stickers.length>=100){setMessage('This page has 100 stickers. Add another page for more room.');return;}
  const n=page.stickers.length;
  changePage(value=>({...value,stickers:[...value.stickers,{id,x:(n%4)/3,y:(Math.floor(n/4)%4)/3,size:.24}]}));
 }
 function moveToPage(target:string){
  if(!chosen||target===page.id)return;
  const destination=draft.pages.find(value=>value.id===target);if(!destination)return;
  if(destination.stickers.some(sticker=>sticker.id===chosen.id)){setMessage('That sticker is already on the selected page. Choose another page.');return;}
  if(destination.stickers.length>=100){setMessage('That page is full. Add another page for more room.');return;}
  change(book=>({...book,pages:book.pages.map(value=>value.id===page.id?{...value,stickers:value.stickers.filter(sticker=>sticker.id!==chosen.id)}:value.id===target?{...value,stickers:[...value.stickers,chosen]}:value)}));
  goTo(target);setSelected(chosen.id);
 }
 function pointerDown(event:ReactPointerEvent<HTMLButtonElement>,sticker:BookSticker){
  if(!editing||busy||!canvas.current)return;event.preventDefault();event.stopPropagation();setSelected(sticker.id);
  const box=canvas.current.getBoundingClientRect();
  drag.current={pointerId:event.pointerId,id:sticker.id,startX:event.clientX,startY:event.clientY,x:sticker.x,y:sticker.y,size:sticker.size,width:box.width,height:box.height};
  event.currentTarget.setPointerCapture(event.pointerId);
 }
 function pointerMove(event:ReactPointerEvent<HTMLButtonElement>){
  const current=drag.current;if(!current||event.pointerId!==current.pointerId||busy)return;
  changeSticker(current.id,sticker=>({...sticker,x:clampBookPosition(current.x+(event.clientX-current.startX)/Math.max(1,current.width*(1-current.size))),y:clampBookPosition(current.y+(event.clientY-current.startY)/Math.max(1,current.height-current.width*current.size))}));
 }
 function stopDrag(event:ReactPointerEvent<HTMLButtonElement>){if(drag.current?.pointerId!==event.pointerId)return;drag.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}
 function close(){if(busy||saving.current)return;if(editing&&dirty)setDiscard(true);else setOpen(false);}
 async function save(){
  if(busy||saving.current)return;
  const parsed=stickerBookSchema.safeParse(draft);if(!parsed.success){setMessage('Give your book and every page a name, and keep each page within its sticker limit.');return;}
  saving.current=true;needsReload.current=true;setMessage('');
  try{if(await onAction({action:transferSource?'move-page-stickers':'sticker-book',book:parsed.data,...(transferSource?{sourcePlacements:transferSource}:{})})){needsReload.current=false;setDirty(false);setEditing(false);setSelected(null);setTransferSource(null);setMessage(transferSource?'Your page stickers are now saved in your book.':'Your sticker book is saved.');}else setMessage('Your book could not be saved. Your edits are still here. Retry, or cancel editing to load the latest book.');}finally{saving.current=false;}
 }
 async function cancelEditing(){
  if(busy||loading||saving.current)return;
  let latest=saved;
  // The normal profile refresh omits the book. After a conflict the cached
  // revision cannot be reused or every subsequent save may fail.
  if(needsReload.current){
   saving.current=true;setLoading(true);
   try{
    latest=await readBook();setLoadedBook(latest);needsReload.current=false;
   }catch{
    setMessage('The latest book could not reload. Your draft is still here. Try Cancel editing again when connected.');
    return;
   }finally{saving.current=false;setLoading(false);}
  }
  setTransferSource(null);setTransferOpen(false);setDraft(structuredClone(latest));setDirty(false);setEditing(false);
  setDiscard(false);setSelected(null);setDeletePage(false);setMessage('');setPageId(current=>latest.pages.some(value=>value.id===current)?current:latest.pages[0].id);
 }
 function stageTransfer(){try{const source=structuredClone(data.profile?.placements||[]),next=transferPageStickers(draft,source.map(sticker=>sticker.id),transferTarget==='new'?null:transferTarget,transferName);change(()=>next);setTransferSource(source);setTransferOpen(false);setEditing(true);goTo(transferTarget==='new'?next.pages[draft.pages.length].id:transferTarget);setMessage(`${source.length} stickers ready to move. Save book to finish; your page stays unchanged until then.`);}catch(error){setMessage(error instanceof Error?error.message:'Could not move those stickers.');}}
 const visibleAwards=awards.filter(award=>award.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
 return <>
  <button type="button" className="profile-secondary sticker-book-launch" disabled={loading} onClick={()=>void launch()}><BookOpen size={16}/> {loading?'Loading book…':'Sticker book'}</button>{loadError&&<p role="alert">{loadError}</p>}
  {open&&<Modal label="sticker-book-title" onClose={close}><div className="sticker-book">
   <header className="book-header"><div><span className="book-eyebrow">YOUR PRIVATE STICKER BOOK</span><h2 id="sticker-book-title">{draft.title||'My sticker book'}</h2><p>{draft.pages.length} {draft.pages.length===1?'page':'pages'} · {awards.length} collected stickers</p></div><button type="button" className="book-icon-button" aria-label="Close sticker book" disabled={busy} onClick={close}><X size={22}/></button></header>
   {discard&&<div className="book-notice" role="alert"><p>Close without saving your changes?</p><button type="button" onClick={()=>setDiscard(false)}>Keep editing</button><button type="button" onClick={()=>{setDiscard(false);setOpen(false);}}>Discard changes</button></div>}
   <div className="book-scroll" inert={loading}>
    <div className="book-toolbar"><label>Go to page<select aria-label="Choose book page" value={page.id} onChange={event=>goTo(event.target.value)}>{draft.pages.map((value,i)=><option key={value.id} value={value.id}>{i+1}. {value.name||'Untitled page'}</option>)}</select></label><button type="button" disabled={busy||draft.pages.length>=maxBookPages} onClick={addPage}><Plus size={16}/> Add page</button>{!editing&&<button type="button" disabled={busy} onClick={()=>{setEditing(true);setMessage('');}}>Edit book</button>}{!!data.profile?.placements.length&&<button type="button" disabled={busy||!!transferSource} onClick={()=>{setTransferTarget(draft.pages.length<maxBookPages?'new':page.id);setTransferOpen(!transferOpen);}}>Move page stickers into book</button>}</div>
    {transferOpen&&<section className="book-transfer" aria-label="Move page stickers into book"><h3>Move {data.profile?.placements.length} page stickers together</h3><p>Choose a destination. Your songbook decorations are cleared only after the book saves successfully. All stickers stay in your collection.</p><label>Destination page<select value={transferTarget} onChange={event=>setTransferTarget(event.target.value)}>{draft.pages.length<maxBookPages&&<option value="new">Create new pages</option>}{draft.pages.map(value=><option key={value.id} value={value.id}>{value.name}</option>)}</select></label>{transferTarget==='new'&&<label>New page name<input value={transferName} maxLength={80} onChange={event=>setTransferName(event.target.value)}/></label>}<div><button type="button" onClick={()=>setTransferOpen(false)}>Cancel transfer</button><button type="button" disabled={busy} onClick={stageTransfer}>Prepare transfer</button></div></section>}
    {editing&&<details className="book-settings" open><summary>Book name, page name &amp; background</summary><div className="book-name-fields"><label>Sticker book name<input aria-label="Sticker book name" value={draft.title} maxLength={80} disabled={busy} onChange={event=>change(book=>({...book,title:event.target.value}))}/></label><label>This page’s name<input aria-label="Page name" value={page.name} maxLength={80} disabled={busy} onChange={event=>changePage(value=>({...value,name:event.target.value}))}/></label></div><fieldset><legend>Page background</legend><div className="book-backgrounds">{bookBackgrounds.map(background=><button type="button" key={background.id} disabled={busy} aria-pressed={page.background===background.id} onClick={()=>changePage(value=>({...value,background:background.id}))}><span className={`book-background-swatch book-bg-${background.id}`} aria-hidden="true"/>{background.name}</button>)}</div></fieldset>{draft.pages.length>1&&<button type="button" className="book-remove-page" disabled={busy} onClick={()=>setDeletePage(!deletePage)}>Remove this page</button>}{deletePage&&<div className="book-notice"><p>Remove “{page.name}”? Its stickers stay in your collection.</p><button type="button" onClick={()=>setDeletePage(false)}>Keep page</button><button type="button" onClick={()=>{change(book=>({...book,pages:book.pages.filter(value=>value.id!==page.id)}));goTo(draft.pages[index===0?1:index-1].id);}}>Remove page</button></div>}</details>}
    <section className="book-page-section" aria-label={`Page ${index+1}: ${page.name}`}><div className="book-page-heading"><h3>{page.name||'Untitled page'}</h3><span>{index+1} / {draft.pages.length}</span></div>
     <div ref={canvas} className={`book-canvas book-bg-${page.background}${editing?' is-editing':''}`} aria-label="Sticker page" onPointerDown={event=>{if(!editing)swipe.current={x:event.clientX,y:event.clientY,id:event.pointerId};}} onPointerUp={event=>{const start=swipe.current;swipe.current=null;if(editing||!start||start.id!==event.pointerId)return;const dx=event.clientX-start.x,dy=event.clientY-start.y;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)turn(dx<0?1:-1);}} onPointerCancel={()=>{swipe.current=null;}}>
      {page.stickers.length===0&&<div className="book-empty"><BookOpen size={38}/><strong>A little space for your collection.</strong><p>{editing?'Choose a sticker below, then drag it anywhere on this page.':'Edit your book to add stickers and choose a background.'}</p></div>}
      {page.stickers.map(sticker=>{const award=awards.find(value=>value.id===sticker.id);if(!award)return null;const artwork=stickerArtwork(award);const art=<img src={artwork} alt={award.title} draggable={false} loading="lazy" decoding="async"/>;
       return editing?<button key={sticker.id} type="button" className={`book-sticker${selected===sticker.id?' is-selected':''}`} style={bookStickerPosition(sticker)} aria-label={`Move ${award.title}`} aria-pressed={selected===sticker.id} disabled={busy} onClick={()=>setSelected(sticker.id)} onPointerDown={event=>pointerDown(event,sticker)} onPointerMove={pointerMove} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={()=>{drag.current=null;}} onKeyDown={event=>{if(busy)return;const steps:Record<string,[number,number]>={ArrowLeft:[-.02,0],ArrowRight:[.02,0],ArrowUp:[0,-.02],ArrowDown:[0,.02]};const step=steps[event.key];if(step){event.preventDefault();changeSticker(sticker.id,value=>({...value,x:clampBookPosition(value.x+step[0]),y:clampBookPosition(value.y+step[1])}));}}}>{art}</button>:<div key={sticker.id} className="book-sticker" style={bookStickerPosition(sticker)}>{art}</div>;
      })}
     </div><div className="book-pagination"><button type="button" disabled={index===0} onClick={()=>turn(-1)}>Previous</button><span aria-live="polite">Page {index+1} of {draft.pages.length}</span><button type="button" disabled={index===draft.pages.length-1} onClick={()=>turn(1)}>Next</button></div>
     {!editing&&<p className="book-hint">Swipe across the page to browse your book.</p>}
    </section>
    {editing&&<section className="book-decorations" aria-label="Decorate book page">
     {chosen&&<div className="book-selected"><strong>{awards.find(value=>value.id===chosen.id)?.title}</strong><label>Sticker size<input aria-label="Sticker size" type="range" min="10" max="40" step="1" value={Math.round(chosen.size*100)} disabled={busy} onChange={event=>changeSticker(chosen.id,value=>({...value,size:Number(event.target.value)/100}))}/></label>{draft.pages.length>1&&<label>Move to another page<select aria-label="Move sticker to page" value={page.id} disabled={busy} onChange={event=>moveToPage(event.target.value)}>{draft.pages.map(value=><option key={value.id} value={value.id}>{value.name||'Untitled page'}</option>)}</select></label>}<button type="button" disabled={busy} onClick={()=>{changePage(value=>({...value,stickers:value.stickers.filter(sticker=>sticker.id!==chosen.id)}));setSelected(null);}}>Remove from page</button><p>Drag to move. Arrow keys also adjust the selected sticker.</p></div>}
     <div className="book-collection-heading"><h3>Your stickers</h3><span>{page.stickers.length} on this page</span></div><label className="book-sticker-search">Find a sticker<input type="search" placeholder="Search your collection" value={search} onChange={event=>{setSearch(event.target.value);setPickerLimit(24);}}/></label><div className="book-sticker-picker">{visibleAwards.slice(0,pickerLimit).map(award=><button type="button" key={award.id} disabled={busy} aria-pressed={selected===award.id} onClick={()=>addSticker(award.id)}><img src={stickerArtwork(award)} alt="" loading="lazy"/><span>{award.title}</span><small>{page.stickers.some(sticker=>sticker.id===award.id)?'On this page':'Add sticker'}</small></button>)}</div>{visibleAwards.length>pickerLimit&&<button type="button" onClick={()=>setPickerLimit(value=>value+24)}>Show more stickers</button>}{!visibleAwards.length&&<p>{awards.length?'No stickers match that search.':'Request a song to earn your first sticker.'}</p>}
    </section>}
   </div>
   <footer className="book-footer"><p role="status">{message||(editing?(dirty?'Unsaved changes':'Choose backgrounds and decorate your pages.'):'Only you can see this book. Your page stickers are saved separately.')}</p>{editing?<div><button type="button" disabled={busy||loading} onClick={cancelEditing}>{loading?"Reloading…":"Cancel editing"}</button><button type="button" className="book-save" disabled={busy||loading} onClick={()=>void save()}>{busy?'Saving…':'Save book'}</button></div>:<button type="button" onClick={close}>Close book</button>}</footer>
  </div></Modal>}
 </>;
}
