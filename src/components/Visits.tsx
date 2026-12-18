import { useEffect, useState } from 'react';
import { ChevronDown, Monitor, Smartphone, Tablet } from 'lucide-react';
import { DAY, utcDay } from '../../shared/analytics';
import type { VisitHistory, VisitProfile, VisitResults, VisitRow } from '../../shared/visits';
import { apiFetch } from '../lib/api';

const field = 'w-full min-w-0 rounded-lg border border-[#393d49] bg-[#15161b] px-2 py-2 text-xs text-white focus:border-[#c2f538]';
const button = 'rounded-lg border border-[#393d49] px-3 py-2 font-bold text-white cursor-pointer hover:bg-white/5 disabled:opacity-40';
const dateTime = (time: number) => new Date(time).toISOString().slice(0,19).replace('T', ' ') + ' UTC';
const duration = (ms: number) => {
  if (ms > 0 && ms < 1000) return '<1s';
  const s = Math.round(ms / 1000);
  return (s >= 3600 ? Math.floor(s / 3600) + 'h ' : '') +
    (s >= 60 ? Math.floor(s / 60) % 60 + 'm ' : '') + s % 60 + 's';
};
function useVisits<T>(query: string) {
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    setResult({});
    apiFetch<T>('/api/admin/analytics/visits?' + query, { cache: 'no-store', signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ data }); })
      .catch(err => { if (!controller.signal.aborted) setResult({ error: err.message }); });
    return () => controller.abort();
  }, [query]);
  return result;
}

function Profile({ p }: { p: VisitProfile }) {
  const items = [
    ['IP address', p.ip], ['City', p.city], ['Region', p.region], ['Country', [p.countryName,p.country].filter(Boolean).join(' · ')],
    ['Device', p.device], ['OS and version', [p.os,p.osVersion].join(' ')],
    ['Browser and version', [p.browser,p.browserVersion].join(' ')], ['Screen size', p.screen.replace('x',' × ')],
    ['Language', p.language], ['Time zone', p.timezone], ['Member username', p.username || 'Guest'],
    ['Referring domain', p.domain || 'Direct'], ['UTM source', p.source], ['UTM medium', p.medium], ['UTM campaign', p.campaign],
    ['Referrer', p.referrer || 'Direct'], ['User agent', p.agent],
  ];
  return <dl className="grid grid-cols-1 gap-x-4 gap-y-3 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
    {items.map(([key,value]) => <div key={key} className={['User agent','Referrer'].includes(key) ? 'col-span-full' : 'min-w-0'}>
      <dt className="text-slate-400">{key}</dt>
      <dd className="mt-1 text-slate-100 [overflow-wrap:anywhere]">{value || 'Not available'}</dd>
    </div>)}
  </dl>;
}

function History({ row, from, to }: { row: VisitRow; from: string; to: string }) {
  const [page, setPage] = useState(1);
  const { data, error } = useVisits<VisitHistory>(new URLSearchParams({ from, to, session: row.session, page: String(page) }).toString());
  return <div className="space-y-2">
    <h4 className="font-bold text-white">Pages viewed in order</h4>
    {error ? <p role="alert">{error}</p> : !data ? <p>Loading pages...</p> : <>
      <ol className="space-y-1">
        {data.pages.map((p,i) => <li key={p.started + ':' + i}>
          <details className="rounded-md bg-black/20 px-3">
            <summary className="cursor-pointer py-2 [overflow-wrap:anywhere]">
              <span className="mr-2 text-slate-400">{(page-1)*50+i+1}.</span>
              <span className="font-semibold text-white">{p.path}</span>
              <span className="ml-2 text-slate-400">{dateTime(p.started)}</span>
            </summary>
            <div className="border-t border-white/10 py-3"><Profile p={p}/></div>
          </details>
        </li>)}
      </ol>
      {data.total > 50 && <Pager page={page} pages={Math.ceil(data.total/50)} change={setPage}/>}
    </>}
  </div>;
}

function Pager({ page, pages, change }: { page: number; pages: number; change: (n: number) => void }) {
  return <div className="flex items-center justify-between gap-2 pt-3">
    <button className={button} disabled={page === 1} onClick={() => change(page-1)}>Previous</button>
    <span>{page} of {pages}</span>
    <button className={button} disabled={page >= pages} onClick={() => change(page+1)}>Next</button>
  </div>;
}

function Visit({ row, from, to }: { row: VisitRow; from: string; to: string }) {
  const [open, setOpen] = useState(false);
  const p = row.profile;
  const Device = p?.device === 'Mobile' ? Smartphone : p?.device === 'Tablet' ? Tablet : Monitor;
  const status = row.bot ? 'Bot · ' + row.bot : p?.returning ? 'Returning' : 'New';
  return <details onToggle={e => setOpen(e.currentTarget.open)} className="group border-t border-white/10">
    <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-2 py-3 hover:bg-white/5 md:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <strong className="text-white">{p?.username || (row.bot ? 'Automated request' : 'Visitor')}</strong>
        <div className="mt-1 text-slate-400">{dateTime(row.start)}</div>
      </div>
      {p ? <>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <div className={row.bot ? 'text-amber-300' : 'text-[#c2f538]'}>{status}</div>
          <div className="mt-1 flex items-center gap-1"><Device size={13}/>{p.device}</div>
        </div>
        <div className="min-w-0 [overflow-wrap:anywhere]">{[p.city, p.countryName || p.country].filter(Boolean).join(', ') || 'Location unknown'}
          <div className="mt-1 text-slate-400">{p.domain || 'Direct'}</div></div>
        <span className="flex flex-wrap items-center gap-1"><ChevronDown size={13} className="group-open:rotate-180 md:hidden"/>{row.views} {row.views === 1 ? 'view' : 'views'} · {duration(row.end-row.start)}</span>
      </> : <span className="md:col-span-3 text-slate-400 [overflow-wrap:anywhere]">no detail recorded</span>}
      <ChevronDown size={16} className="hidden group-open:rotate-180 md:block"/>
    </summary>
    {open && (p ? <div className="mb-3 space-y-4 rounded-lg border border-white/10 bg-[#121318] p-3 leading-relaxed [overflow-wrap:anywhere] sm:p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ['Session ID',row.session],['Session start',dateTime(row.start)],['Session end',dateTime(row.end)],
          ['Duration',duration(row.end-row.start)],['Page views',row.views],['Visitor type',status],
          ['Landing page',row.landing],['Exit page',row.exit],
        ].map(([label,value]) => <div key={label}><div className="text-slate-400">{label}</div><div className="text-white">{value}</div></div>)}
      </div>
      <div className="border-t border-white/10 pt-4"><Profile p={p}/></div>
      <History row={row} from={from} to={to}/>
    </div> : <p className="pb-4">This visit predates visitor profiles. There was no detail recorded.</p>)}
  </details>;
}

function Ranking({ title, rows }: { title: string; rows: [string,number][] }) {
  return <div className="min-w-0 rounded-lg bg-black/20 p-3">
    <h4 className="mb-2 font-bold text-white">{title}</h4>
    {rows.length ? rows.map(([label,n]) => <div key={label} className="mt-1 flex justify-between gap-1">
      <span className="[overflow-wrap:anywhere]">{label}</span><b className="tabular-nums text-white">{n}</b>
    </div>) : <p>No data</p>}
  </div>;
}

export function Visits({ from, to }: { from: string; to: string }) {
  const initial = { from, to, country: '', device: '', referrer: '' };
  const [draft, setDraft] = useState(initial);
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1);
  const { data, error } = useVisits<VisitResults>(new URLSearchParams({ ...filters, page: String(page) }).toString());
  const min = utcDay(Date.parse(to) - 30 * DAY);
  return <section aria-label="Visits" className="hb-card min-w-0 space-y-4 p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base font-bold text-white">Visits {data && <span className="text-[#c2f538]">{data.total}</span>}</h3>
      <span className="text-slate-400">Admin only · Times in UTC</span>
    </div>
    <form className="grid grid-cols-2 items-end gap-2 sm:grid-cols-3 xl:grid-cols-6" onSubmit={e => {
      e.preventDefault(); setPage(1); setFilters(draft);
    }}>
      {(['from','to'] as const).map(key => <label key={key} className="grid min-w-0 gap-1">{key === 'from' ? 'From' : 'To'}
        <input type="date" required className={field} value={draft[key]} min={key === 'from' ? min : draft.from} max={to}
          onChange={e => setDraft({ ...draft, [key]: e.target.value })}/>
      </label>)}
      <label className="grid min-w-0 gap-1">Country<input className={field} placeholder="Country" maxLength={100} value={draft.country}
        onChange={e => setDraft({ ...draft, country: e.target.value })}/></label>
      <label className="grid min-w-0 gap-1">Device<select className={field} value={draft.device} onChange={e => setDraft({ ...draft, device: e.target.value })}>
        <option value="">All devices</option><option>Desktop</option><option>Mobile</option><option>Tablet</option>
      </select></label>
      <label className="grid min-w-0 gap-1">Referrer<input className={field} placeholder="Domain" maxLength={220} value={draft.referrer}
        onChange={e => setDraft({ ...draft, referrer: e.target.value })}/></label>
      <div className="flex items-center gap-2"><button className={button + ' bg-[#c2f538]/10'}>Apply</button>
        <button type="button" className="cursor-pointer text-slate-300 underline" onClick={() => {
          setPage(1); setDraft(initial); setFilters(initial);
        }}>Reset</button></div>
    </form>
    {error ? <p role="alert" className="text-rose-300">{error}</p> : !data ? <p>Loading visits...</p> : <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Ranking title="Top countries" rows={data.countries}/>
        <Ranking title="Top referrers" rows={data.referrers}/>
        <Ranking title="Device split" rows={data.devices}/>
        <div className="rounded-lg bg-black/20 p-3"><h4 className="font-bold text-white">Avg session duration</h4>
          <p className="mt-2 text-xl font-bold text-[#c2f538]">{data.average === null ? 'No data' : duration(data.average)}</p></div>
      </div>
      <p className="leading-relaxed text-slate-400">Select a visit for details. Summaries count human sessions with profiles.
        Session end is the last observed activity. Locations are approximate. Versions reflect what the browser reports.</p>
      {data.capped && <p className="text-amber-300">Storage limits may have left some visits out.</p>}
      <div>{data.rows.length ? data.rows.map(row => <Visit key={row.session} row={row} from={filters.from} to={filters.to}/>) :
        <p>No visits match these filters.</p>}</div>
      {data.pages > 1 && <Pager page={data.page} pages={data.pages} change={setPage}/>}
    </>}
  </section>;
}
