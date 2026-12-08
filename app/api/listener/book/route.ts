import {env} from 'cloudflare:workers';
import {listenerData,listenerUserId} from '../../../../lib/listener';
import {readStickerBook} from '../../../../lib/sticker-book';
import {privateHeaders} from '../../../../lib/owner';
export const dynamic='force-dynamic';
export async function GET(){
 const userId=await listenerUserId();if(!userId)return Response.json({error:'Sign in and create a listener profile first.'},{status:401,headers:privateHeaders});
 const [data,book]=await Promise.all([listenerData({includeBook:false,includeHistory:false}),env.DB!.prepare('SELECT title,pages,revision FROM listener_sticker_books WHERE user_id=?').bind(userId).first<{title:string;pages:string;revision:number}>()]);
 return Response.json({book:readStickerBook(book,new Set(data.awards.map(award=>award.id)))},{headers:privateHeaders});
}
