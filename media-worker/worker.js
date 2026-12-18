import { PART_BYTES, mediaMatches } from '../shared/media.ts';

const utf8 = new TextEncoder();
function decode(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_','/')), c => c.charCodeAt(0));
}
async function ticket(url, secret) {
  if (!secret) return null;
  const [data, mac] = (url.searchParams.get('ticket') || '').split('.');
  if (!data || !mac || data.length > 4096) return null;
  try {
    const key = await crypto.subtle.importKey('raw', utf8.encode(secret), {name:'HMAC',hash:'SHA-256'},false,['verify']);
    if (!await crypto.subtle.verify('HMAC',key,decode(mac),utf8.encode(data))) return null;
    const claims = JSON.parse(new TextDecoder().decode(decode(data)));
    return claims.exp > Date.now() && url.pathname === '/' + claims.action + '/' + claims.key ? claims : null;
  } catch { return null; }
}
function failure(status) { return new Response(null,{status,headers:{'Cache-Control':'no-store'}}); }

async function serve(bucket, key, request, isPublic) {
  const head = await bucket.head(key);
  if (!head) return failure(404);
  const size = head.size;
  const headers = new Headers({
    'Content-Type':head.httpMetadata.contentType,
    'Accept-Ranges':'bytes', 'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; sandbox",
    'Cache-Control':isPublic ? 'public, max-age=86400' : 'private, no-store',
    'ETag':head.httpEtag,
  });
  const range = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/);
  let start=0, end=size-1, status=200;
  if (request.method==='GET' && range && (range[1] || range[2]) &&
      (!request.headers.has('if-range') || request.headers.get('if-range')===head.httpEtag)) {
    start=range[1] ? Number(range[1]) : Math.max(0,size-Number(range[2]));
    if (range[1] && range[2]) end=Math.min(end,Number(range[2]));
    if (start>end || start>=size) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
    status=206;
  }
  headers.set('Content-Length',String(end-start+1));
  if (request.method==='HEAD') return new Response(null,{headers});
  const obj = await bucket.get(key,{range:{offset:start,length:end-start+1}});
  return obj ? new Response(obj.body,{status,headers}) : failure(404);
}

async function handle(request,env) {
  const url=new URL(request.url), bucket=env.MEDIA;
  const read=['GET','HEAD'].includes(request.method);
  if (read && /^\/(avatars\/avatar-\d+-[a-f0-9-]{36}\.png|legacy\/[\w.-]+)$/.test(url.pathname)) {
    return serve(bucket,url.pathname.slice(1),request,true);
  }
  const t=await ticket(url,env.MEDIA_SECRET);
  if (!t) return failure(403);
  if (t.action==='read' && read) return serve(bucket,t.key,request,false);
  if (t.action==='remove' && request.method==='DELETE') {
    await bucket.delete(t.key);
    return new Response(null,{status:204});
  }
  if (t.action==='avatar' && request.method==='PUT') {
    const bytes=await request.arrayBuffer();
    if (bytes.byteLength>120000 || !mediaMatches(new Uint8Array(bytes),'image/png')) return failure(400);
    await bucket.put(t.key,bytes,{httpMetadata:{contentType:'image/png'}});
    return new Response(null,{status:201});
  }
  if (t.action==='begin' && request.method==='POST') {
    const upload=await bucket.createMultipartUpload(t.key,{httpMetadata:{contentType:t.type}});
    return Response.json({id:upload.uploadId});
  }
  const upload=bucket.resumeMultipartUpload(t.key,t.id);
  const count=Math.ceil(t.size/PART_BYTES);
  if (t.action==='part' && request.method==='PUT') {
    const n=Number(url.searchParams.get('part'));
    if (!Number.isInteger(n) || n<1 || n>count) return failure(400);
    const expected=Math.min(PART_BYTES,t.size-(n-1)*PART_BYTES);
    if (Number(request.headers.get('content-length'))!==expected) return failure(413);
    const bytes=await request.arrayBuffer();
    if (bytes.byteLength!==expected || (n===1 && !mediaMatches(new Uint8Array(bytes),t.type))) return failure(415);
    return Response.json(await upload.uploadPart(n,bytes));
  }
  if (t.action==='complete' && request.method==='POST') {
    const parts=await request.json();
    if (!Array.isArray(parts) || parts.length!==count || parts.some((p,i)=>p.partNumber!==i+1 || typeof p.etag!=='string')) return failure(400);
    const result=await upload.complete(parts);
    if (result.size!==t.size) { await bucket.delete(t.key); return failure(400); }
    return Response.json({size:result.size});
  }
  return failure(405);
}
export default {
  async fetch(request,env) {
    const origin=request.headers.get('origin');
    if (origin && origin!==env.ORIGIN && request.method!=='GET' && request.method!=='HEAD') return failure(403);
    let result;
    try {
      result=request.method==='OPTIONS' ? new Response(null,{status:204}) : await handle(request,env);
    } catch { result=failure(502); }
    if (origin===env.ORIGIN) {
      result.headers.set('Access-Control-Allow-Origin',env.ORIGIN);
      result.headers.set('Access-Control-Allow-Methods','PUT, GET, HEAD, OPTIONS');
      result.headers.set('Access-Control-Allow-Headers','Content-Type, Range');
      result.headers.set('Access-Control-Max-Age','3600');
    }
    return result;
  },
};
