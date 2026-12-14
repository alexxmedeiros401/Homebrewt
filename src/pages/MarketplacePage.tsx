import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  Lock,
  Package,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { RolePill, UsernameLink } from '../components/UserBadge';
import type { MarketplaceListing } from '../../shared/types';

export function MarketplacePage() {
  const { user, openAuthModal, toast } = useAuth();
  const [status, setStatus] = useState<any>(null);
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState('');
  const [q, setQ] = useState('');

  // Founding Seller Waitlist form
  const [wlEmail, setWlEmail] = useState('');
  const [wlType, setWlType] = useState('3D / PBR Asset Creator');
  const [wlPortfolio, setWlPortfolio] = useState('');
  const [wlOffering, setWlOffering] = useState('');
  const [wlSubmitted, setWlSubmitted] = useState(false);

  // Listing detail & inquiry modal
  const [activeListing, setActiveListing] = useState<MarketplaceListing | null>(null);
  const [inquiryText, setInquiryText] = useState('');

  // Stage / Submit New Listing modal
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('3D & 2D Asset Packs');
  const [newSummary, setNewSummary] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrice, setNewPrice] = useState('49');
  const [newDelivery, setNewDelivery] = useState('Instant Download');
  const [newReviewCopies, setNewReviewCopies] = useState('3');

  const loadStatus = async () => {
    const st = await apiFetch('/api/marketplace/status');
    setStatus(st);
    if (user?.email && !wlEmail) setWlEmail(user.email);
    return st;
  };

  const loadListings = async (isPreview: boolean) => {
    try {
      const params = new URLSearchParams();
      if (isPreview) params.set('preview', '1');
      if (catFilter) params.set('category', catFilter);
      if (q.trim()) params.set('q', q.trim());
      const res = await apiFetch(`/api/marketplace/listings?${params.toString()}`);
      setListings(res.listings || []);
    } catch {
      setListings([]);
    }
  };

  useEffect(() => {
    setLoading(true);
    loadStatus()
      .then((st) => {
        if (st.is_live || previewMode) {
          return loadListings(!st.is_live && previewMode);
        }
      })
      .finally(() => setLoading(false));
  }, [user?.id, user?.role, previewMode, catFilter]);

  const submitWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/marketplace/waitlist', {
        method: 'POST',
        body: JSON.stringify({
          email: wlEmail,
          seller_type: wlType,
          portfolio_url: wlPortfolio,
          planned_offering: wlOffering,
        }),
      });
      setWlSubmitted(true);
      toast(res.message, 'success');
      await loadStatus();
    } catch (err: any) {
      toast(err.message, 'error');
    }
  };

  const submitNewListing = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/marketplace/listings', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          category: newCategory,
          summary: newSummary,
          description: newDesc,
          price_usd: Number(newPrice),
          delivery_time: newDelivery,
          review_copies_total: Number(newReviewCopies),
        }),
      });
      toast(res.message, 'success');
      setShowCreate(false);
      setNewTitle('');
      setNewSummary('');
      setNewDesc('');
      await loadListings(!status?.is_live);
    } catch (err: any) {
      toast(err.message, 'error');
    }
  };

  if (loading || !status) {
    return <div className="h-96 rounded-xl bg-[#17171a] border border-[#2a2d38] animate-pulse" />;
  }

  const showCatalog = status.is_live || (previewMode && status.can_admin_preview);

  return (
    <div className="space-y-6">
      {/* HERO BANNER — Clearly differentiates NOT LIVE (Pre-Launch Vault) vs LIVE */}
      <section
        className={`rounded-2xl border p-6 sm:p-8 ${
          status.is_live
            ? 'border-[#c2f538]/40 bg-gradient-to-br from-[#191f16] via-[#17171a] to-[#13161d]'
            : 'border-amber-500/40 bg-gradient-to-br from-[#211b12] via-[#17171a] to-[#14151c]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex items-center gap-2 flex-wrap">
              {status.is_live ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c2f538] px-3 py-1 text-xs font-black uppercase tracking-wider text-[#141518]">
                  <ShoppingBag className="w-3.5 h-3.5" /> Marketplace Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-xs font-black uppercase tracking-wider text-[#141518]">
                  <Lock className="w-3.5 h-3.5" /> Pre-Launch Vault • Not Live Yet
                </span>
              )}
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-slate-300">
                BHW-Grade Moderated BST System
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Homebrewt AI Game Dev Marketplace
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {status.is_live
                ? 'Every asset pack, custom LoRA, shader toolkit, local-LLM NPC kit, and studio service is manually vetted by Homebrewt Staff before going live.'
                : 'Our entire BHW-style Marketplace — complete with Seller Verification, Mandatory Staff Review Copies, Escrow Safety, and Dispute Resolution — is built and pre-staged, but intentionally locked until launch day so our founding community establishes trust first.'}
            </p>
          </div>

          <div className="flex flex-col gap-2 shrink-0 min-w-[240px]">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg border border-white/10 bg-black/30 p-3">
                <div className="text-xl font-black text-amber-300">{status.staged_count}</div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Staged BSTs</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/30 p-3">
                <div className="text-xl font-black text-[#c2f538]">{status.waitlist_count}</div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Seller Waitlist</div>
              </div>
            </div>

            {!status.is_live && status.can_admin_preview && (
              <div className="flex flex-col gap-1.5 pt-1">
                <button
                  onClick={() => setPreviewMode((v) => !v)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  {previewMode ? 'Exit Admin Sandbox Preview' : 'Admin Preview Built Marketplace'}
                </button>
                <Link
                  to="/admin"
                  className="text-center text-[11px] font-semibold text-slate-400 hover:text-[#c2f538]"
                >
                  Manage Launch Gate in Admin ACP →
                </Link>
              </div>
            )}

            {showCatalog && (
              <button
                onClick={() => (user ? setShowCreate(true) : openAuthModal('login'))}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] hover:bg-[#d2ff57] cursor-pointer"
              >
                <Plus className="w-4 h-4" /> {status.is_live ? 'Submit BST Listing' : 'Stage Draft Listing (Staff)'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* PRE-LAUNCH VAULT VIEW (Default for all public visitors & members!) */}
      {!showCatalog && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Built Categories + BHW Safety Architecture */}
          <div className="lg:col-span-7 space-y-5">
            <div className="hb-card p-5 space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-400" /> Built Marketplace Sections (Staged for Launch)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {status.forums.map((f: any) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-[#2d3140] bg-[#13151c] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{f.name}</span>
                      <span className="rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                        Staged
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{f.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="hb-card p-5 space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#c2f538]" /> How Homebrewt Marketplace Protects Developers (BHW Standard)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-[#2a2e3c] bg-[#13151c] p-3 space-y-1">
                  <div className="font-bold text-[#c2f538] flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5" /> Jr. VIP / Verified Studio Gate
                  </div>
                  <p className="text-slate-400">
                    No fly-by-night scammers. Sellers must hold Jr. VIP (100+ posts, 60+ days) or Verified Studio status.
                  </p>
                </div>
                <div className="rounded-lg border border-[#2a2e3c] bg-[#13151c] p-3 space-y-1">
                  <div className="font-bold text-[#c2f538] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mandatory Staff Review Testing
                  </div>
                  <p className="text-slate-400">
                    Every BST listing undergoes hands-on technical verification by Homebrewt Staff before approval.
                  </p>
                </div>
                <div className="rounded-lg border border-[#2a2e3c] bg-[#13151c] p-3 space-y-1">
                  <div className="font-bold text-[#c2f538] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Community Review Copies
                  </div>
                  <p className="text-slate-400">
                    Sellers can allocate verified review copies to Senior Brewers for candid public benchmarks.
                  </p>
                </div>
                <div className="rounded-lg border border-[#2a2e3c] bg-[#13151c] p-3 space-y-1">
                  <div className="font-bold text-[#c2f538] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" /> Dispute Resolution Center
                  </div>
                  <p className="text-slate-400">
                    Built-in accountability & mediation board modeled on BHW's legendary Dispute Resolution system.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Founding Seller Waitlist Form */}
          <div className="lg:col-span-5 hb-card p-5 border-amber-500/35 space-y-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                Early Access Queue
              </span>
              <h2 className="text-lg font-black text-white mt-0.5">Apply for Founding Seller Status</h2>
              <p className="text-xs text-slate-400 mt-1">
                Building AI game dev tools, clean LoRA packs, PBR pipelines, NPC kits, or Steam growth services? Get pre-verified before launch day.
              </p>
            </div>

            {status.my_application || wlSubmitted ? (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2 text-xs">
                <div className="font-black text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Waitlist Application Recorded!
                </div>
                <p className="text-slate-300">
                  Status:{' '}
                  <strong className="uppercase text-white">
                    {status.my_application?.status || 'PENDING REVIEW'}
                  </strong>
                </p>
                <p className="text-slate-400">
                  Keep building your post count and reputation on the forum — Founding Sellers with Jr. VIP get Day-1 placement!
                </p>
              </div>
            ) : (
              <form onSubmit={submitWaitlist} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Contact Email</label>
                  <input
                    required
                    type="email"
                    value={wlEmail}
                    onChange={(e) => setWlEmail(e.target.value)}
                    placeholder="founder@studio.dev"
                    className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Primary Offering Category</label>
                  <select
                    value={wlType}
                    onChange={(e) => setWlType(e.target.value)}
                    className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
                  >
                    <option>3D / PBR Asset Creator</option>
                    <option>Custom LoRA / ComfyUI Workflow Author</option>
                    <option>Game Engine Plugin / AI NPC Developer</option>
                    <option>AI Audio / Voice / SFX Producer</option>
                    <option>Steam Marketing / Capsule / QA Studio</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Portfolio / GitHub / Steam Link</label>
                  <input
                    value={wlPortfolio}
                    onChange={(e) => setWlPortfolio(e.target.value)}
                    placeholder="https://github.com/yourstudio"
                    className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">What do you plan to sell at launch?</label>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={wlOffering}
                    onChange={(e) => setWlOffering(e.target.value)}
                    placeholder="Describe your pack, plugin, workflow, or service..."
                    className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-amber-400 py-2.5 text-xs font-black text-[#141518] hover:bg-amber-300 cursor-pointer"
                >
                  Join Founding Seller Waitlist
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* FULL BUILT MARKETPLACE CATALOG (Visible in Admin Sandbox Preview OR once flipped Live!) */}
      {showCatalog && (
        <div className="space-y-4">
          {!status.is_live && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200 flex items-center justify-between flex-wrap gap-2">
              <span>
                <strong>ADMIN SANDBOX PREVIEW ACTIVE:</strong> Regular members still see the Pre-Launch Vault (Marketplace is NOT live). Purchasing/Inquiries remain strictly disabled until you flip the Launch Gate in Admin ACP.
              </span>
              <Link to="/admin" className="font-black text-[#c2f538] hover:underline">
                Open Admin Launch Gate →
              </Link>
            </div>
          )}

          {/* Filter Bar */}
          <div className="hb-card p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {['', '3D & 2D Asset Packs', 'Custom LoRAs & Workflows', 'Engine Plugins & NPCs', 'Dev & Marketing Services'].map((c) => (
                <button
                  key={c || 'all'}
                  onClick={() => setCatFilter(c)}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    catFilter === c ? 'bg-[#c2f538] text-[#141518]' : 'bg-[#20232d] text-slate-300 hover:text-white'
                  }`}
                >
                  {c || 'All Categories'}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadListings(!status.is_live);
              }}
              className="relative"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search BST listings..."
                className="rounded-md border border-[#323646] bg-[#111218] pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </form>
          </div>

          {/* BST Listings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {listings.map((item) => (
              <div
                key={item.id}
                className="hb-card overflow-hidden flex flex-col justify-between hover:border-[#c2f538]/50 transition-colors"
              >
                <div>
                  {item.media[0] && (
                    <div className="h-44 bg-black relative overflow-hidden">
                      <img src={item.media[0]} alt={item.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                      <div className="absolute top-2.5 left-2.5 flex gap-1.5">
                        <span className="rounded bg-black/80 border border-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                          {item.category}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                            item.status === 'pending_review'
                              ? 'bg-amber-400 text-[#141518]'
                              : 'bg-emerald-400 text-[#141518]'
                          }`}
                        >
                          {item.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="absolute bottom-2.5 right-2.5 rounded-lg bg-[#c2f538] px-3 py-1 text-sm font-black text-[#141518] shadow-xl">
                        ${item.price_usd}
                      </div>
                    </div>
                  )}

                  <div className="p-4 space-y-2.5">
                    <h3 className="text-sm font-black text-white leading-snug">{item.title}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>

                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-[#222530] border border-[#323646] px-2 py-0.5 text-[10px] font-semibold text-slate-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>

                    {item.mod_review_notes && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.07] px-3 py-2 text-[11px] text-emerald-200">
                        <strong className="text-emerald-300">🛡️ Staff Review:</strong> {item.mod_review_notes}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-[#262a36] bg-[#14161c] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {item.seller && (
                      <>
                        <UsernameLink username={item.seller.username} role={item.seller.role} isVerifiedDev={item.seller.is_verified_dev} />
                        <RolePill role={item.seller.role} compact />
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-amber-300 font-bold inline-flex items-center gap-0.5">
                      <Star className="w-3.5 h-3.5 fill-current" /> {item.rating_avg.toFixed(1)}
                    </span>
                    <button
                      onClick={() => {
                        setActiveListing(item);
                        setInquiryText('');
                      }}
                      className="rounded-md bg-[#c2f538] px-3 py-1.5 text-xs font-black text-[#141518] hover:bg-[#d2ff57] cursor-pointer"
                    >
                      Inspect BST
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inspect BST Listing Modal */}
      {activeListing && (
        <div className="fixed inset-0 z-[95] bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl hb-card p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#c2f538]">
                  {activeListing.category} • {activeListing.delivery_time}
                </span>
                <h2 className="text-lg font-black text-white mt-0.5">{activeListing.title}</h2>
              </div>
              <span className="rounded-lg bg-[#c2f538] px-3 py-1.5 text-lg font-black text-[#141518] shrink-0">
                ${activeListing.price_usd}
              </span>
            </div>

            <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{activeListing.description}</p>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border border-[#2d3140] bg-[#12141a] p-2.5">
                <div className="font-black text-white flex items-center justify-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#c2f538]" /> {activeListing.delivery_time}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">Delivery</div>
              </div>
              <div className="rounded-lg border border-[#2d3140] bg-[#12141a] p-2.5">
                <div className="font-black text-sky-300">
                  {activeListing.review_copies_left} / {activeListing.review_copies_total}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">Review Copies Left</div>
              </div>
              <div className="rounded-lg border border-[#2d3140] bg-[#12141a] p-2.5">
                <div className="font-black text-emerald-300">Escrow Ready</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Buyer Protection</div>
              </div>
            </div>

            {status.is_live ? (
              <div className="space-y-2 pt-2 border-t border-[#292d3a]">
                <textarea
                  rows={3}
                  value={inquiryText}
                  onChange={(e) => setInquiryText(e.target.value)}
                  placeholder="Ask the seller about licensing, engine compatibility, or request a review copy..."
                  className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-xs text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setActiveListing(null)}
                    className="rounded-lg border border-[#353a4c] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        const r = await apiFetch(`/api/marketplace/listings/${activeListing.id}/inquire`, {
                          method: 'POST',
                          body: JSON.stringify({ message: inquiryText }),
                        });
                        toast(r.message, 'success');
                        setActiveListing(null);
                      } catch (e: any) {
                        toast(e.message, 'error');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Send Buy Inquiry
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#292d3a]">
                <span className="text-xs text-amber-300 font-semibold flex items-center gap-1.5">
                  <Lock className="w-4 h-4" /> Checkout & Inquiries locked (Marketplace is Pre-Launch / Not Live)
                </span>
                <button
                  onClick={() => setActiveListing(null)}
                  className="rounded-lg border border-[#353a4c] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Close Preview
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Stage BST Listing Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-[95] bg-black/85 flex items-center justify-center p-4">
          <form onSubmit={submitNewListing} className="w-full max-w-xl hb-card p-5 space-y-3">
            <h3 className="text-sm font-black text-white">Submit New BST Marketplace Listing (Staff Reviewed)</h3>
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Listing Title"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="rounded-lg border border-[#323646] bg-[#111218] px-2.5 py-2 text-xs text-white"
              >
                <option>3D & 2D Asset Packs</option>
                <option>Custom LoRAs & Workflows</option>
                <option>Engine Plugins & NPCs</option>
                <option>Dev & Marketing Services</option>
              </select>
              <input
                type="number"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="Price USD"
                className="rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                value={newReviewCopies}
                onChange={(e) => setNewReviewCopies(e.target.value)}
                placeholder="Review copies"
                className="rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
              />
            </div>
            <input
              value={newDelivery}
              onChange={(e) => setNewDelivery(e.target.value)}
              placeholder="Delivery Time (e.g. Instant Download)"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            <input
              required
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="1-line pitch summary"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            <textarea
              required
              rows={4}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Full deliverables, commercial license terms, engine compatibility..."
              className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-[#353a4c] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer"
              >
                Submit to Review Queue
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
