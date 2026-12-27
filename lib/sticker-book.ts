import {z} from 'zod';

export const bookBackgrounds=[
 {id:'moonlight',name:'Moonlit teal'}, {id:'velvet',name:'Velvet purple'},
 {id:'stars',name:'Starry night'}, {id:'snow',name:'Christmas snow'},
 {id:'roses',name:'Midnight roses'}, {id:'stage',name:'Stage lights'},
 {id:'ocean',name:'Ocean waves'}, {id:'dark',name:'Simple charcoal'},
] as const;
export const maxBookPages=100;
const name=z.string().trim().min(1).max(80).refine(value=>!/[\p{C}]/u.test(value),'Use a name without control characters.');
const position=z.number().finite().min(0).max(1);
export const bookStickerSchema=z.object({id:z.string().min(1).max(100),x:position,y:position,size:z.number().finite().min(.1).max(.4)});
const pageSchema=z.object({id:z.string().min(1).max(80).regex(/^[a-zA-Z0-9-]+$/),name,background:z.enum(['moonlight','velvet','stars','snow','roses','stage','ocean','dark']),stickers:z.array(bookStickerSchema).max(100).refine(items=>new Set(items.map(item=>item.id)).size===items.length,'Place each sticker once per page.')});
export const stickerBookSchema=z.object({title:name,pages:z.array(pageSchema).min(1).max(maxBookPages),revision:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)}).refine(book=>new Set(book.pages.map(page=>page.id)).size===book.pages.length,'Each page needs its own ID.').refine(book=>book.pages.reduce((total,page)=>total+page.stickers.length,0)<=2000,'A book can hold up to 2,000 placed stickers.');
export type BookSticker=z.infer<typeof bookStickerSchema>;
export type StickerBook=z.infer<typeof stickerBookSchema>;
export type BookPage=StickerBook['pages'][number];
export function emptyStickerBook():StickerBook{return {title:'My sticker book',pages:[{id:'first-page',name:'My first page',background:'moonlight',stickers:[]}],revision:0};}
export function readStickerBook(row:{title:string;pages:string;revision:number}|null,owned:Set<string>):StickerBook{
 if(!row)return emptyStickerBook();
 try{const parsed=stickerBookSchema.safeParse({...row,pages:JSON.parse(row.pages)});if(parsed.success)return {...parsed.data,pages:parsed.data.pages.map(page=>({...page,stickers:page.stickers.filter(sticker=>owned.has(sticker.id))}))};}catch{}
 return emptyStickerBook();
}
export const clampBookPosition=(value:number)=>Math.max(0,Math.min(1,value));
// The same 4:5 page shape and available-space coordinates keep square
// stickers inside the page on every device, including after resizing them.
export function bookStickerPosition(sticker:BookSticker){return {left:`${sticker.x*(1-sticker.size)*100}%`,top:`${sticker.y*(1-sticker.size*.8)*100}%`,width:`${sticker.size*100}%`};}

export function transferPageStickers(book:StickerBook,ids:string[],targetId:string|null,pageName='From my songbook'):StickerBook{
 const unique=[...new Set(ids)];
 if(!unique.length)throw Error('There are no page stickers to move.');
 const arrange=(items:string[],offset=0):BookSticker[]=>{
  const total=items.length+offset,columns=Math.max(1,Math.ceil(Math.sqrt(total*.8))),rows=Math.ceil(total/columns),size=Math.max(.1,Math.min(.24,.9/columns,1.125/rows));
  return items.map((id,index)=>({id,size,x:columns===1?.5:((index+offset)%columns)/(columns-1),y:rows===1?.5:Math.floor((index+offset)/columns)/(rows-1)}));
 };
 let pages=book.pages;
 if(targetId){
  const target=pages.find(page=>page.id===targetId);if(!target)throw Error('Choose a book page.');
  const added=unique.filter(id=>!target.stickers.some(sticker=>sticker.id===id));
  if(target.stickers.length+added.length>100)throw Error('That page has too many stickers. Choose new pages to move them all together.');
  pages=pages.map(page=>page.id===targetId?{...page,stickers:[...page.stickers,...arrange(added,page.stickers.length)]}:page);
 }else{
  const name=pageName.trim();if(!name||name.length>80||/[\p{C}]/u.test(name))throw Error('Give the new page a name of up to 80 characters.');
  const added:BookPage[]=[];
  for(let index=0;index<unique.length;index+=64){
   const suffix=index?' '+(added.length+1):'';
   // The schema counts UTF-16 units. Do not leave half a character at the cut.
   const prefix=name.slice(0,80-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
   added.push({id:crypto.randomUUID(),name:prefix+suffix,background:'moonlight',stickers:arrange(unique.slice(index,index+64))});
  }
  if(pages.length+added.length>maxBookPages)throw Error('Your book is full. Choose an existing page with room for these stickers.');
  pages=[...pages,...added];
 }
 const next={...book,pages};if(!stickerBookSchema.safeParse(next).success)throw Error('There is not enough room in this book for all these stickers.');
 return next;
}
