import { useEffect, useState } from 'react';
import { Copy, Download, RefreshCw } from 'lucide-react';
import { type AnalyticsReport, type Breakdown, type CampaignField, publicPage, campaignFields, campaignTag, campaignUrl, breakdownLabels as labels } from '../../shared/analytics';
import { Visits } from './Visits';
import { apiFetch } from '../lib/api';
import { estimateCredits } from '../../shared/analytics-cost';

const control = 'rounded-lg border border-[#393d49] bg-[#15161b] px-3 py-2 text-xs font-semibold text-slate-200 focus:border-[#c2f538]';
const action = control + ' inline-flex gap-2 items-center cursor-pointer hover:bg-[#282b33]';
const rate = (n: number, d: number) => d ? (100 * n / d).toFixed(1) + '%' : 'N/A';
function CampaignLinks() {
  const [values, setValues] = useState<Partial<Record<CampaignField,string>>>({});
  const [path, setPath] = useState('/');
  const [copied, setCopied] = useState('');
  const url = campaignUrl(path, values);
  const fields = campaignFields.map(([key, param, label, example]) => {
    const invalid = !!values[key] && !campaignTag(key, values[key]);
    return <label key={key} className="grid gap-1">{label}
      <input className={control + ' w-full'} value={values[key] || ''} placeholder={example} aria-invalid={invalid}
        onChange={e => { setValues({ ...values, [key]: e.target.value.trim() }); setCopied(''); }} />
      <span className={invalid ? 'text-rose-300' : 'text-slate-400'}>{param}{invalid && ' (invalid tag)'}</span>
    </label>;
  });
  return <details className="hb-card p-4 text-xs">
    <summary className="cursor-pointer text-sm font-bold text-white">Create a campaign link</summary>
    <p className="my-3 text-slate-400">Use a public path and short tags with letters, numbers, hyphens or underscores. Core tags allow 48 characters, optional tags 28. Leave out personal details, search queries and click IDs.</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <label className="grid gap-1">Path
        <input className={control + ' w-full'} value={path} placeholder="/guides" aria-invalid={!publicPage(path)}
          onChange={e => { setPath(e.target.value.trim()); setCopied(''); }} />
        <span className={publicPage(path) ? 'text-slate-400' : 'text-rose-300'}>Public path only</span>
      </label>
      {fields.slice(0,3)}
    </div>
    <details className="mt-4">
      <summary className="cursor-pointer font-semibold">Optional campaign, creative and placement fields</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{fields.slice(3)}</div>
    </details>
    {url && <div className="mt-3 flex flex-wrap items-center gap-2">
      <input aria-label="Campaign URL" readOnly onClick={e => e.currentTarget.select()} className={control + ' min-w-0 flex-1'} value={url} />
      <button className={action} onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied('Copied'); }
        catch { setCopied('Select the URL to copy'); }
      }}><Copy size={14}/>{copied || 'Copy link'}</button>
    </div>}
  </details>;
}

function Counts({ title, counts, empty }: { title: string; counts: Record<string,number>; empty: string }) {
  return <div className="hb-card p-4 space-y-2">
    <h3 className="text-sm font-bold text-white">{title}</h3>
    {!Object.keys(counts).length && <p className="text-slate-400">{empty}</p>}
    {Object.entries(counts).map(([key, n]) => <div key={key} className="flex justify-between gap-4">
      <span className="capitalize">{key}</span><b className="text-white">{n.toLocaleString()}</b>
    </div>)}
  </div>;
}

function downloadCsv(group: string, data: AnalyticsReport, headings: string[], rows: (string|number)[][]) {
  const csv = [headings, ...rows].map(row => row.map(value =>
    '"' + String(value).replace(/^[=+@\-\s]/, c => "'" + c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = 'homebrewt-' + group + '-' + data.from + '-' + data.to + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function PageDetails({ data }: { data: AnalyticsReport }) {
  const headers = ['Public page', 'Views', 'Avg seconds', '10s+', '75% scroll', 'Clicks', 'Outbound',
    'Join form', 'Submits', 'Google', 'Apple', 'Form errors', 'TTFB p75', 'FCP p75'];
  const rows = data.pages.map(p => [p.name, p.views, (p.seconds / p.views).toFixed(1), rate(p.engaged,p.views),
    rate(p.deep,p.views), p.clicks, p.outbound, p.joins, p.submissions, p.google, p.apple, p.errors,
    p.ttfb === null ? 'N/A' : p.ttfb + ' ms', p.fcp === null ? 'N/A' : p.fcp + ' ms']);
  return <details className="hb-card p-4 text-xs">
    <summary className="cursor-pointer text-sm font-bold text-white">Page activity, signup steps and load times</summary>
    <p className="mt-3 leading-relaxed text-slate-400">One summary per public view, up to 60 visible seconds. Scroll depth requires scrolling.
      Signup steps count views with each action. Google and Apple clicks may include returning members.
      Time to first byte and first contentful paint use the 75th percentile of available full page loads.</p>
    {rows.length ? <>
      <button className={action + ' my-3'} onClick={() => downloadCsv('pages', data, headers, rows)}><Download size={14}/> Export page CSV</button>
      <div className="overflow-x-auto max-h-96">
        <table className="w-full whitespace-nowrap text-right tabular-nums">
          <thead className="sticky top-0 bg-[#22242c] text-slate-400"><tr>{headers.map(title =>
            <th key={title} className="p-2 first:text-left">{title}</th>)}</tr></thead>
          <tbody>{rows.map(row => <tr key={row[0]} className="border-t border-[#292c37]">
            {row.map((value,i) => <td key={i} className="p-2 first:text-left">{value}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </> : <p className="mt-3 text-slate-400">No page activity yet.</p>}
  </details>;
}

function BreakdownTable({ data }: { data: AnalyticsReport }) {
  const [group, setGroup] = useState<Breakdown>('channel');
  const [filter, setFilter] = useState('');
  const entries = data.rows[group].filter(row => row.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const headings = [labels[group], 'Visitors', 'Sessions', 'Views', 'Signups', 'New visitors', 'Conversion', '10s+ visitors', 'Join form', 'Submitted', 'Posted', 'Started thread', 'Got reply', 'Reacted', 'Uploaded', 'Voted', 'Day 7', 'Day 30'];
  const rows = entries.map(r => [r.name, r.visitors, r.sessions, r.views, r.signups, r.acquired, rate(r.converted,r.acquired),
    r.engaged, r.join, r.submitted, r.posted, r.started, r.replied, r.reacted, r.uploaded, r.voted, rate(r.day7,r.eligible7), rate(r.day30,r.eligible30)]);
  return <div className="hb-card overflow-hidden">
    <div className="flex flex-wrap items-center gap-3 p-4">
      <h3 className="text-sm font-bold text-white mr-auto">Acquisition and participation</h3>
      <input aria-label="Filter breakdown" placeholder="Filter rows" type="search" value={filter} onChange={e => setFilter(e.target.value)} className={control + ' w-32'} />
      <select aria-label="Group by" className={control} value={group} onChange={e => { setGroup(e.target.value as Breakdown); setFilter(''); }}>
        {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <button onClick={() => downloadCsv(group, data, headings, rows)} disabled={!rows.length} className={action + ' disabled:opacity-40'}><Download size={14}/> Export CSV</button>
    </div>
    {data.truncated.includes(group) && <p className="px-4 pb-3 text-amber-300">Labels beyond the first 100 are grouped under Other values.</p>}
    <div className="overflow-x-auto max-h-96">
      <table className="w-full whitespace-nowrap text-right tabular-nums">
        <thead className="sticky top-0 bg-[#22242c] text-slate-400"><tr>{headings.map(h =>
          <th key={h} className="px-3 py-3 first:text-left">{h}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row[0]} className="border-b border-[#292c37] hover:bg-white/5">
          {row.map((cell, i) => <td key={i} className={'px-3 py-3 first:text-left first:text-white ' + (i === 4 ? 'font-bold text-[#c2f538]' : '')}>{cell}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {!entries.length && <p className="p-5 text-center text-slate-400">No matching visits or registrations.</p>}
    <p className="p-4 text-slate-400 leading-relaxed">
      Conversion is the share of new tracked visitors who signed up during their 30-day window so far. Unmatched signups stay in totals.
      Join form and submitted count tracked visitors. Participation covers public activity by new members. Time to signup groups matched visitors by outcome. Return rates use consenting members who reached the target UTC day. Recent cohorts are incomplete.
    </p>
  </div>;
}

function Budget({ data }: { data: AnalyticsReport }) {
  const [inputs, setInputs] = useState({
    requests: '100000', milliseconds: '200', bandwidth: '0', other: '0', deploys: '0', spare: '',
  });
  const names = {
    requests: 'Collector requests', milliseconds: 'Average duration (ms)', bandwidth: 'Extra bandwidth (GB)',
    other: 'Other compute (GB-hours)', deploys: 'Extra production deploys', spare: 'Spare team credits',
  };
  const { requests, milliseconds, bandwidth, other, deploys, spare } = inputs;
  const valid = Object.values(inputs).every(value => Number.isFinite(+value) && +value >= 0);
  const { credits, packs } = estimateCredits(+requests, +milliseconds, +bandwidth, +other, +deploys, +spare);
  const count = data.trend.reduce((n,r) => n + r.views + r.bots, 0);
  return <details className="hb-card p-4 text-xs">
    <summary className="cursor-pointer text-sm font-bold text-white">Estimate Netlify costs</summary>
    <p className="mt-3 leading-relaxed text-slate-400">Illustrative monthly scenario for Netlify Personal with 1 GB functions. Enter your team's remaining allowance after other projects.
      The report shows {count.toLocaleString()} views and bot requests in the selected period. Failed and dropped requests can still use credits.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {(Object.keys(inputs) as Array<keyof typeof inputs>).map(k =>
        <label className="grid gap-1" key={k}>{names[k]}
          <input type="number" min="0" step={k === 'requests' || k === 'deploys' ? 1 : 'any'} className={control + ' min-w-0 w-full'}
            placeholder={k === 'spare' ? 'Check Usage & billing' : '0'} value={inputs[k]}
            onChange={e => setInputs({ ...inputs, [k]: e.target.value })}/>
        </label>)}
    </div>
    <p className="mt-3 text-sm font-semibold text-[#c2f538]" aria-live="polite">
      {valid ? credits.toFixed(1) + ' credits' + (spare === '' ? ' · Enter spare credits to estimate extra cost'
        : ' · $' + packs * 5 + ' in additional packs needed') : 'Use positive values or zero.'}
    </p>
    <p className="mt-1 text-slate-400">Each pack adds 500 credits for $5. Estimates exclude unentered usage. No account access or purchases.</p>
  </details>;
}

function History({ data }: { data: AnalyticsReport }) {
  return <details className="hb-card p-4 text-xs">
    <summary className="cursor-pointer font-bold text-sm text-white">Monthly history and return rates</summary>
    <p className="my-3 text-slate-400">Last 12 months through yesterday UTC. Visits use archived days. Return rates are grouped by signup month and include completed days only. An asterisk marks a storage limit.</p>
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-right tabular-nums">
        <thead><tr>{['Month', 'Archived days', 'Views', 'Automation', 'Signups', 'Day 7', 'Day 30'].map(label =>
          <th key={label} className="p-2 first:text-left text-slate-400">{label}</th>)}</tr></thead>
        <tbody>{data.history.map(row => <tr key={row.month} className="border-t border-[#292c37]">
          <td className="p-2 text-left">{row.month}{row.capped && '*'}</td>
          <td className="p-2">{row.days}</td><td className="p-2">{row.views}</td><td className="p-2">{row.bots}</td>
          <td className="p-2 text-[#c2f538]">{row.signups}</td>
          <td className="p-2">{rate(row.day7, row.eligible7)}</td><td className="p-2">{rate(row.day30, row.eligible30)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {!data.history.length && <p className="p-2 text-slate-400">No completed days yet.</p>}
  </details>;
}

function Overview({ data }: { data: AnalyticsReport }) {
  const { total: t, trend } = data;
  const [metric, setMetric] = useState<'views'|'signups'|'bots'>('views');
  const peak = Math.max(1, ...trend.map(row => row[metric]));
  const [selected, setSelected] = useState('');
  const point = trend.find(row => row.day === selected) || trend[trend.length - 1];
  const bots = trend.reduce((n, r) => n + r.bots, 0);
  const signals = Object.entries(data.signals);
  return <>
    {!data.enabled && <p className="text-amber-300">Collection is disabled. Only previously collected activity is shown.</p>}
    {data.capped && <p className="text-amber-300">A daily storage partition filled up. Visit and automated request counts may be incomplete.</p>}
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
      {[['Visitors',t.visitors],['Sessions',t.sessions],['Signups',t.signups],['Conversion',rate(t.converted,t.acquired)],
        ['Unattributed',data.missing],['Automated requests',bots]].map(([label,n]) =>
        <div key={label} className="hb-card px-4 py-3"><div className="text-slate-400">{label}</div>
          <div className={'mt-1 text-xl font-bold tabular-nums ' + (label === 'Signups' ? 'text-[#c2f538]' : 'text-white')}>{n.toLocaleString()}</div>
        </div>)}
    </div>
    <Visits from={data.from} to={data.to}/>
    <div className="hb-card p-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex gap-1">{(['views','signups','bots'] as const).map(m =>
          <button key={m} aria-pressed={metric === m} className={'capitalize px-3 py-2 rounded-md cursor-pointer ' + (metric === m ? 'bg-[#c2f538] font-bold text-black' : 'text-slate-300')}
            onClick={() => setMetric(m)}>{m === 'bots' ? 'Automation' : m}</button>)}</div>
        <span>{point.day} UTC <strong className="ml-2 text-white">{point[metric].toLocaleString()}</strong></span>
      </div>
      <div className="flex h-28 items-end gap-1 mt-4 border-b border-[#353845]">
        {trend.map(row => <button key={row.day} title={row.day + ' • ' + row[metric]} aria-label={row.day + ', ' + row[metric] + ' ' + metric}
          onMouseEnter={() => setSelected(row.day)} onFocus={() => setSelected(row.day)} onClick={() => setSelected(row.day)}
          className="flex h-full flex-1 items-end justify-center cursor-pointer">
          <span style={{ height: Math.max(2, row[metric] / peak * 100) + '%' }}
            className={'block w-full max-w-16 rounded-t-sm ' + (!row[metric] ? 'bg-[#383b45]' : row === point ? 'bg-[#c2f538]' : 'bg-[#799e33]')}/>
        </button>)}
      </div>
      <div className="mt-2 flex justify-between text-slate-400"><span>{data.from}</span><span>{data.to}</span></div>
    </div>
    <BreakdownTable data={data} />
    <PageDetails data={data} />
    <History data={data} />
    <Budget data={data} />
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      <Counts title="Registration methods" counts={data.methods} empty="No new accounts."/>
      <Counts title="Declared bot names" counts={data.bots} empty="No recognized names."/>
      <Counts title="Automated requests" counts={Object.fromEntries(signals.filter(([key]) => /crawlers|previews|agents/.test(key)))}
        empty={data.edge ? 'No declared bots observed.' : 'Edge collection is off.'}/>
      <Counts title="Review signals" counts={Object.fromEntries(signals.filter(([key]) => !/crawlers|previews|agents/.test(key)))} empty="No unusual activity flagged."/>
    </div>
    <p className="leading-relaxed text-slate-400">
      {data.edge && data.enabled ? 'Edge monitoring configured.' : 'Edge monitoring off.'} Bot labels are self-reported. Failed attempts and bursts are review hints only. No accounts are blocked.
      {' '}Today, {data.todayEvents.toLocaleString()} of up to {data.dailyLimit.toLocaleString()} events stored. Netlify bills for usage even after storage fills.
    </p>
  </>;
}

export default function AnalyticsPanel() {
  const [days, setDays] = useState(30);
  const [model, setModel] = useState('first');
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<AnalyticsReport | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setData(null);
    apiFetch<AnalyticsReport>('/api/admin/analytics?days=' + days + '&model=' + model, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [days, model, reload]);
  return <section className="space-y-4 min-w-0 text-xs text-slate-300">
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="mr-auto text-lg font-black text-white">Forum analytics</h2>
      <select aria-label="Date range" className={control} value={days} onChange={e => setDays(Number(e.target.value))}>
        <option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="31">Last 31 days</option>
      </select>
      <select aria-label="Attribution" className={control} value={model} onChange={e => setModel(e.target.value)}>
        <option value="first">First touch</option><option value="last">Last non-direct touch</option>
      </select>
      <button className={action} onClick={() => setReload(n => n + 1)}><RefreshCw size={14}/> Refresh</button>
    </div>
    {error ? <p role="alert" className="text-rose-300">{error}</p> : data ? <Overview data={data} /> : <p role="status">Loading analytics...</p>}
    <CampaignLinks />
  </section>;
}
