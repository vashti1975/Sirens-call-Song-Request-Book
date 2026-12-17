import {passportOrigin} from '../../lib/passport-config';
import {getChatGPTUser,chatGPTSignInPath} from '../chatgpt-auth';
export const dynamic='force-dynamic';
export default async function PassportLink({searchParams}:{searchParams:Promise<{state?:string}>}){
 const {state}=await searchParams;const user=await getChatGPTUser();
 if(!state||!/^[a-f0-9]{32}$/.test(state))return <main style={{padding:32}}>Start linking from your Concert Passport.</main>;
 const back='/passport-link?state='+state;
 return <main style={{maxWidth:580,margin:'12vh auto',padding:28,color:'#eee',background:'#171324',borderRadius:18,fontFamily:'system-ui'}}>
 <p>TRAMATIC CONCERT PASSPORT</p><h1>Link your original collection</h1>
 <p>Copy your Songbook profile, sticker book, awards and music note balance to Passport. Your original Songbook records will stay in place.</p>
 {user?<form method="post" action="/passport-link/approve"><input type="hidden" name="state" value={state}/><button style={{padding:'12px 20px',background:'#63e5d1',border:0,borderRadius:8}}>Approve collection copy</button></form>:<a href={chatGPTSignInPath(back)} target="_top">Sign in to your original Songbook</a>}
 <p>{passportOrigin()&&<a href={passportOrigin()!}>Return to Passport</a>}</p>
 </main>
}
