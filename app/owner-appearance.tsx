"use client";
import {useEffect,useRef,useState} from "react";
import {Palette} from "lucide-react";
import {defaultAppearance,type Appearance} from "../lib/appearance";
import {useAppearance} from "./appearance-provider";
export default function OwnerAppearance(){
  const {appearance,apply}=useAppearance();
  const [draft,setDraft]=useState(appearance),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const dirty=useRef(false);
  const [uploading,setUploading]=useState(false);
  useEffect(()=>{if(!dirty.current)setDraft(appearance);},[appearance]);
  function field<K extends keyof Appearance>(key:K,value:Appearance[K]){dirty.current=true;setDraft(previous=>({...previous,[key]:value}));setNotice('');}
  async function upload(key:'logo'|'backgroundImage'|'chibi',file:File|undefined){
    if(!file||uploading)return;
    if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>15*1024*1024){setError('Choose a PNG, JPEG, WebP or GIF up to 15 MB.');return;}
    setUploading(true);setError('');setNotice('');
    const limit=300*1024;
    const asData=(blob:Blob)=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Could not read image.'));reader.readAsDataURL(blob);});
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=url;await img.decode();
      if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40_000_000)throw new Error('Image is too large to process. Choose a smaller image.');
      let blob:Blob=file;
      if(file.size>limit){
        if(file.type==='image/gif')throw new Error('Animated GIFs must be under 300 KB. Use a smaller GIF or an HTTPS image URL.');
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image resizing is not available in this browser.');
        for(let max=key==='backgroundImage'?1600:768;max>=128;max=Math.floor(max*0.7)){
          const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
          blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(result=>result?resolve(result):reject(new Error('Could not resize image.')),'image/webp',0.82));
          if(blob.size<=limit)break;
        }
        if(blob.size>limit)throw new Error('Could not resize this image below 300 KB. Try another file or an HTTPS URL.');
      }
      field(key,await asData(blob));setNotice('Image ready. Click Save appearance to publish.');
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not read that image.');}finally{URL.revokeObjectURL(url);setUploading(false);}
  }

  async function save(event:React.FormEvent){event.preventDefault();if(busy||uploading)return;setBusy(true);setError('');setNotice('');try{const response=await fetch('/api/appearance',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});const data=await response.json() as Appearance&{error?:string};if(!response.ok)throw new Error(data.error||'Could not save appearance.');dirty.current=false;apply(data);setNotice('Appearance saved. Open listener pages refresh within 30 seconds.');}catch(cause){setError(cause instanceof Error?cause.message:'Could not save appearance.');}finally{setBusy(false);}}
  return <details className="owner-location appearance-editor"><summary><Palette size={16}/><strong>Appearance</strong><span>Title, colors, background, logo & chibi</span></summary><form className="location-editor" onSubmit={save}><fieldset disabled={busy||uploading}>
    <div className="appearance-text-fields"><label>Songbook title<input required maxLength={60} value={draft.title} onChange={e=>field('title',e.target.value)}/></label><label>Subtitle<input maxLength={120} value={draft.subtitle} onChange={e=>field('subtitle',e.target.value)}/></label></div>
    <div className="appearance-colors">{(['accent','background','panel','text'] as const).map(key=><label key={key}>{key.charAt(0).toUpperCase()+key.slice(1)}<input aria-label={`${key} color`} type="color" value={draft[key]} onChange={e=>field(key,e.target.value)}/></label>)}</div>
    <div className="appearance-images">{([{key:'logo',label:'Logo (optional)'},{key:'backgroundImage',label:'Background image (optional)'},{key:'chibi',label:'Default reward chibi'}] as const).map(({key,label})=><div key={key} className="appearance-image-field"><label>{label}<input aria-label={`${label} URL`} value={draft[key].startsWith('data:')?'':draft[key]} placeholder={draft[key].startsWith('data:')?'Uploaded image ready':'/asset.png or https://…'} maxLength={2000} onChange={e=>field(key,e.target.value)}/></label><label className="appearance-upload">Upload image<input aria-label={`Upload ${label}`} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>void upload(key,e.target.files?.[0])}/></label>{draft[key]&&<img src={draft[key]} alt={`${label} preview`} width={64} height={64} onError={()=>setError(`${label} could not display. Check the image or HTTPS URL.`)}/>}<button type="button" onClick={()=>field(key,key==='chibi'?defaultAppearance.chibi:'')}>Use default</button></div>)}</div>
    <label className="appearance-motion"><input type="checkbox" checked={draft.animatedBackground} onChange={e=>field('animatedBackground',e.target.checked)}/> Enable animated music background</label>
    <p className="location-help">PNG, JPEG and WebP images up to 15 MB are resized to 300 KB when needed. Animated GIFs must be under 300 KB. These images are visible to listeners after saving. Changing the chibi updates milestone awards and default reward stickers.</p>
    <div className="location-actions"><button type="submit" className="location-publish">{uploading?'Preparing image…':busy?'Saving…':'Save appearance'}</button><button type="button" onClick={()=>{dirty.current=true;setDraft(defaultAppearance);setNotice('Defaults selected. Save to apply.');}}>Reset draft to defaults</button></div>
  </fieldset>{error&&<p className="location-error" role="alert">{error}</p>}{notice&&<p className="location-notice" role="status">{notice}</p>}</form></details>;
}
