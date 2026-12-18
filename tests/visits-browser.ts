// Run after npm run build. All browser requests are intercepted. No production credentials or live API calls.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getStore, setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import { DAY, utcDay } from '../shared/analytics.ts';

if (process.env.HB_VISIT_FIXTURE) {
  process.chdir(process.env.HB_VISIT_FIXTURE);
  const { db, initLocalDb } = await import('../server/lib/db.ts');
  const { seedIfEmpty } = await import('../server/lib/seed.ts');
  await initLocalDb();
  seedIfEmpty();
  for (const [i,role] of ['admin','member','moderator'].entries()) {
    db.prepare('INSERT INTO users (username,email,password_hash,role) VALUES (?,?,?,?)')
      .run('Fixture'+role,role+'@example.test','disabled',role);
    db.prepare("INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,datetime('now','+1 day'))")
      .run(String(i+1).repeat(64),i+1);
  }
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
} else {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
  const root = mkdtempSync(path.join(tmpdir(),'homebrewt-visits-'));
  const blobs = new BlobsServer({ directory:root, token:'test-only' });
  const browser = await chromium.launch({ channel:'chrome', headless:true });
  try {
    const child = spawnSync(process.execPath,['--import','tsx',import.meta.filename],{
      encoding:'utf8', env:{...process.env, NETLIFY:'', AWS_LAMBDA_FUNCTION_NAME:'', HB_VISIT_FIXTURE:root}
    });
    assert.equal(child.status,0,child.stderr);
    const { port } = await blobs.start();
    const base = 'http://127.0.0.1:'+port, origin='https://homebrewt.test';
    setEnvironmentContext({ siteID:'example',token:'test-only',edgeURL:base,uncachedEdgeURL:base,apiURL:base });
    Object.assign(process.env,{ NETLIFY:'true', HB_ANALYTICS:'1', HB_ANALYTICS_EDGE_KEY:'fixture-only', CONTEXT:'production', HOMEBREWT_ORIGIN:origin });
    await getStore({name:'homebrewt-db',consistency:'strong'}).set('homebrewt-v1.sqlite',
      new Uint8Array(readFileSync(path.join(root,'data/homebrewt.db'))).buffer);
    const { default: api } = await import('../netlify/functions/api.ts');
    const { default: collect } = await import('../netlify/functions/collect.ts');
    const { append, readDay } = await import('../server/lib/analytics-store.ts');
    const errors:string[] = [];
    const today = utcDay(Date.now()), yesterday = utcDay(Date.now()-DAY);
    const endpoint = '/api/admin/analytics/visits?from='+yesterday+'&to='+today;
    const get = (url:string, token=0) => api(new Request(origin+url,{ headers:{ cookie:token?'hb_session='+String(token).repeat(64):'' } }),{ ip:'127.0.0.1' });
    for(const as of [0,2,3]) for(const route of [endpoint,endpoint+'&session='+'a'.repeat(32),'/api/admin/analytics']){
      const denied=await get(route,as);
      assert.equal(denied.status,403);
      assert.deepEqual(Object.keys(await denied.json()),['error']);
    }
    assert.equal((await get(endpoint+'&from=wrong',1)).status,400);
    const devices = [
      { name:'Desktop',width:1360,ua:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.12.3 Safari/537.36',
        city:'Boston',region:'Massachusetts',code:'US',country:'United States',ref:'news.example.org',ip:'192.0.2.1' },
      { name:'Mobile',width:390,ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1',
        city:'London',region:'England',code:'GB',country:'United Kingdom',ref:'social.example.org',ip:'2001:db8::2' },
      { name:'Tablet',width:768,ua:'Mozilla/5.0 (Linux; Android 14; Tablet) Chrome/131.0.3.1 Safari/537.36',
        city:'Toronto',region:'Ontario',code:'CA',country:'Canada',ref:'video.example.org',ip:'192.0.2.3' },
    ];
    const makePage=async(d:typeof devices[number],token=0)=>{
      const viewport={width:d.width,height:900};
      const p=await browser.newPage({viewport,screen:viewport,userAgent:d.ua,locale:'en-US',timezoneId:'America/New_York',isMobile:d.width<800,hasTouch:d.width<800,serviceWorkers:'block'});
      p.setDefaultTimeout(8000);
      if(token)await p.context().addCookies([{url:origin,name:'hb_session',value:String(token).repeat(64),httpOnly:true,secure:true}]);
      p.on('pageerror',(e:Error)=>errors.push(e.message));
      await p.route('**/*',async (r:any)=>{
        const req=r.request(), url=new URL(req.url());
        if(url.origin!==origin)return r.abort();
        const pathname=url.pathname;
        try {
          if(pathname.startsWith('/api/')){
            const headers=await req.allHeaders();
            const request=new Request(url,{method:req.method(),headers,body:req.postDataBuffer()||undefined});
            const response=pathname==='/api/analytics/collect' ?
              await collect(request,{ip:d.ip,geo:{city:d.city,subdivision:{name:d.region},country:{code:d.code,name:d.country}}}) :
              await api(request,{ip:d.ip});
            if(response.status>=500)errors.push(pathname+' '+response.status);
            if(pathname==='/api/analytics/collect')assert.equal(response.status,204);
            return await r.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
          }
          const file=path.join('dist',req.resourceType()==='document'?'index.html':pathname);
          return await (existsSync(file)?r.fulfill({path:file}):r.abort());
        } catch(e){errors.push(String(e));await r.abort().catch(()=>{});}
      });
      return p;
    };
    const waitEvent=(p:any)=>p.waitForResponse((r:any)=>r.url().endsWith('/analytics/collect'));
    const navigate=async(p:any,route:string)=>{
      const event=waitEvent(p);
      await p.evaluate((dest:string)=>{history.pushState({},'',dest);window.dispatchEvent(new PopStateEvent('popstate'));},route);
      await event;
      await p.waitForTimeout(200);
    };
    for (const d of devices){
      const p=await makePage(d,d.name==='Mobile'?2:0);
      await p.goto(origin+'/guides?utm_source=newsletter&utm_medium=email&utm_campaign=launch',{referer:'https://'+d.ref+'/article?private=secret'});
      await p.getByRole('button',{name:'Allow analytics'}).waitFor();
      const initial=waitEvent(p);
      await p.getByRole('button',{name:'Allow analytics'}).click();
      await initial;
      await navigate(p,'/about');
      await navigate(p,'/settings');
      if(d.name==='Desktop'){
        await p.evaluate(()=>{
          const k='hb_metrics_session',v=JSON.parse(localStorage.getItem(k)!);
          localStorage.setItem(k,JSON.stringify({...v,at:Date.now()-1900000}));
        });
        await navigate(p,'/guides');
        await navigate(p,'/settings');
      }
      await p.close();
    }
    const decline=await makePage(devices[0]);
    await decline.addInitScript(()=>localStorage.setItem('hb_metrics_preference','yes-v2'));
    await decline.goto(origin+'/guides');
    await decline.getByRole('button',{name:'Decline'}).click();
    await decline.close();
    const activity=(await readDay(today)).events;
    assert.equal(activity.length,7,JSON.stringify({errors,count:activity.length}));
    assert(!JSON.stringify(activity).includes('secret'));
    assert(!JSON.stringify(activity).includes('/settings'));
    const view=activity.find(e=>'visitor' in e)!;
    assert('visitor' in view);
    await append({...view,profile:undefined,at:Date.now()-DAY,id:randomUUID(),session:'f'.repeat(32)});
    await collect(new Request(origin+'/api/analytics/collect',{method:'POST',headers:{'content-type':'application/json','x-hb-edge':'fixture-only'},
      body:JSON.stringify({agent:'Googlebot/2.1',category:'crawler',path:'/guides',network:{ip:'192.0.2.45'}})}),{ip:'192.0.2.99'});
    const response=await get(endpoint,1);
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control')!,/private, no-store/);
    const report=await response.json();
    assert.equal(report.total,6);
    assert.equal(report.devices.length,3);
    assert.equal(report.rows.filter((r:any)=>r.profile?.returning).length,1);
    assert(report.average>0);
    for(const d of devices){
      const row=report.rows.find((r:any)=>r.profile?.ip===d.ip && !r.profile.returning);
      assert(row);
      assert.equal(row.views,2);
      assert.equal(row.landing,'/guides');
      assert.equal(row.exit,'/about');
      assert.equal(row.profile.domain,d.ref);
      assert.equal(row.profile.city,d.city);
      assert.equal(row.profile.region,d.region);
      assert.equal(row.profile.device,d.name);
      assert.equal(row.profile.username,d.name==='Mobile'?'Fixturemember':'');
      assert.equal(row.profile.screen,d.width+'x900');
      assert(row.profile.osVersion && row.profile.browserVersion);
      const history=await (await get(endpoint+'&session='+row.session,1)).json();
      assert.deepEqual(history.pages.map((p:any)=>p.path),['/guides','/about']);
    }
    assert.equal(report.rows.find((r:any)=>r.bot)?.profile.ip,'192.0.2.45');
    assert(!JSON.stringify(await (await get('/api/admin/analytics',1)).json()).includes('192.0.2.1'));
    for(const width of [1360,390,320]){
      const p=await makePage({...devices[0],width},1);
      await p.goto(origin+'/admin?tab=analytics');
      const section=p.getByRole('region',{name:'Visits'});
      await section.getByText('no detail recorded',{exact:true}).waitFor();
      await section.getByText(/Bot .*Search crawlers/).waitFor();
      await section.getByText('Fixturemember',{exact:true}).click();
      await section.getByText('/about',{exact:true}).last().waitFor();
      await section.locator('ol li:nth-child(2) summary').click();
      for(const expected of ['2001:db8::2','London','England','iOS 18.1','Safari 18.1','390 × 900','en-US','America/New_York','newsletter','email','launch','social.example.org','Fixturemember','Pages viewed in order']){
        assert((await section.innerText()).includes(expected),expected);
      }
      assert(await section.evaluate((el:HTMLElement)=>el.scrollWidth<=el.clientWidth+1),width+' section overflow');
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' page overflow');
      if(process.env.VISIT_SCREENSHOTS)await section.screenshot({path:path.join(process.env.VISIT_SCREENSHOTS,'visits-'+width+'.png')});
      await section.getByLabel('Country').fill('GB');
      await section.getByRole('combobox',{name:'Device'}).selectOption('Mobile');
      await section.getByLabel('Referrer').fill('social.example');
      await section.getByLabel('From',{exact:true}).fill(today);
      await section.getByRole('button',{name:'Apply'}).click();
      await section.getByText('Visits 1',{exact:true}).waitFor();
      await section.getByText('Fixturemember',{exact:true}).waitFor();
      await section.getByRole('button',{name:'Reset'}).click();
      await section.getByText('Visits 6',{exact:true}).waitFor();
      await p.close();
      console.log(width,'admin visits OK');
    }
    assert.deepEqual(errors,[]);
    console.log('Guest, member, moderator and admin checks passed. Consent, attribution, timing, geo, crawlers and returning sessions passed.');
  } finally {
    await browser.close();
    await blobs.stop();
    rmSync(root,{recursive:true,force:true});
  }
}
