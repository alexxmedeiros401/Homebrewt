import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { DAY, isId, landingTouch, nextJourney, parseJourney, publicPage, tag } from '../../shared/analytics';
import { measure } from '../lib/page-measurement';
import { useAuth } from '../context/AuthContext';

const preference = 'hb_metrics_preference';
const journeyKey = 'hb_metrics_journey';
const sessionKey = 'hb_metrics_session';

function cookie(name: string, data: string, age: number) {
  document.cookie = name + '=' + encodeURIComponent(data) + '; Max-Age=' + age +
    '; Path=/api; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
}
function clear() {
  cookie('hb_acquisition', '', 0);
  cookie('hb_metrics', '', 0);
  try {
    localStorage.removeItem(journeyKey);
    localStorage.removeItem(sessionKey);
  } catch { /* Storage unavailable. */ }
}

function preferenceValue() {
  try {
    const saved = localStorage.getItem(preference);
    return saved === 'yes-v2' ? 'yes' : saved === 'no' ? 'no' : null;
  } catch { return 'no'; }
}

function track(firstPage: boolean) {
  try {
    if (preferenceValue() !== 'yes') return;
    const url = new URL(location.href);
    const touch = landingTouch(url, firstPage ? document.referrer : '');
    if (!touch) return;
    const now = Date.now();
    const old = parseJourney(localStorage.getItem(journeyKey), now);
    const next = nextJourney(old, touch, now, crypto.randomUUID());
    const journey = JSON.stringify(next);
    const prev = JSON.parse(localStorage.getItem(sessionKey) || '{}');
    const session = isId(prev?.id) && prev.at <= now && now - prev.at < 1800000 ? prev.id : crypto.randomUUID();
    localStorage.setItem(journeyKey, journey);
    localStorage.setItem(sessionKey, JSON.stringify({ id: session, at: now }));
    cookie('hb_acquisition', journey, Math.floor((next.since + DAY * 30 - now) / 1000));
    cookie('hb_metrics', 'v2', 180 * 86400);
    const id = crypto.randomUUID();
    return measure(touch.landing, firstPage, stats => {
      if (preferenceValue() !== 'yes' || navigator.doNotTrack === '1' ||
          (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
      void fetch('/api/analytics/collect', {
        method: 'POST', credentials: 'omit', referrerPolicy: 'origin', keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, journey, session, views: 1, stats }),
      }).catch(() => undefined);
    });
  } catch { /* Optional analytics must never interrupt navigation or sign-in. */ }
}

export function AnalyticsChoice() {
  const { site, user, loading } = useAuth();
  const route = useLocation();
  const [choice, setChoice] = useState(preferenceValue);
  const [editing, setEditing] = useState(false);
  const [confirmed, setConfirmed] = useState('');
  const initial = useRef(location.pathname);
  const blocked = navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
  const active = site.analytics_enabled && !loading && !user?.role_meta.isStaff;
  const path = route.pathname;
  const page = publicPage(path);
  const params = new URLSearchParams(route.search);
  const eligible = page && (!/^\/(t|f)\//.test(path) || confirmed === path) &&
    !params.has('q') && params.get('order') !== 'following' && !params.has('hbAuth');
  const key = JSON.stringify([path, tag(params.get('page')), landingTouch(new URL(location.href), '')]);

  useEffect(() => {
    const sync = () => setChoice(preferenceValue());
    const ready = (event: Event) => setConfirmed((event as CustomEvent<string>).detail);
    window.addEventListener('storage', sync);
    window.addEventListener('hb-public-page', ready);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('hb-public-page', ready);
    };
  }, []);
  useEffect(() => {
    if (blocked || choice !== 'yes') { clear(); return; }
    if (!active || !eligible) return;
    // React StrictMode may mount and immediately dispose this effect.
    let finish: ReturnType<typeof track>;
    const start = setTimeout(() => {
      finish = track(initial.current === path);
      initial.current = '';
    }, 0);
    return () => { clearTimeout(start); finish?.(); };
  }, [active, blocked, choice, eligible, key, path]);

  if (!active) return null;
  function choose(value: string) {
    try { localStorage.setItem(preference, value === 'yes' ? 'yes-v2' : value); } catch { clear(); }
    setChoice(preferenceValue());
    setEditing(false);
  }
  return <>
    <button className="cursor-pointer hover:text-white" onClick={() => setEditing(true)}>Analytics privacy</button>
    {(editing || (!choice && eligible && !blocked)) && (
      <aside aria-label="Analytics privacy" className="fixed bottom-4 left-4 right-4 z-[70] max-w-md rounded-xl border border-[#404453] bg-[#191a20] p-4 text-left text-sm normal-case leading-relaxed text-slate-300 shadow-2xl">
        <strong className="text-white">Help us understand how people find Homebrewt</strong>
        <p className="my-2 text-xs leading-relaxed">
          {blocked ? 'Your browser privacy signal turns off optional analytics.' :
            'Allow cookies and local storage to connect public visits, campaign tags and signups? We measure device and country, page speed, time, scroll, click counts and signup steps. We keep visit details for about 30 days. Signup source and participation stats stay with your account. Change this anytime in the footer.'}
        </p>
        <p className="mb-3 text-xs">We count registrations and review automated traffic separately. No advertising trackers.</p>
        <div className="flex gap-2">
          <button onClick={() => choose('no')} className="rounded-md border border-slate-500 px-3 py-2 text-xs font-bold text-white cursor-pointer">{blocked ? 'Close' : 'Decline'}</button>
          {!blocked && <button onClick={() => choose('yes')} className="rounded-md bg-[#c2f538] px-3 py-2 text-xs font-bold text-black cursor-pointer">Allow analytics</button>}
        </div>
      </aside>
    )}
  </>;
}
