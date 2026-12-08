import {privateHeaders} from '../../../../lib/owner';
import {readPersonalQueue} from '../../../../lib/personal-queue-store';
export const dynamic='force-dynamic';
export async function GET(request:Request){return Response.json(await readPersonalQueue(request),{headers:privateHeaders});}
