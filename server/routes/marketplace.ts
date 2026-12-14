import { Router } from 'express';
import { db, isMarketplaceLive, queryAll, queryOne, safeJsonParse, slugify } from '../lib/db.ts';
import { type AuthedRequest, requireAuth, serializeUser } from '../lib/auth.ts';

const router = Router();

function hydrateListings(rows: Record<string, any>[]) {
  return rows.map((r) => ({
    id: Number(r.id),
    forum_id: Number(r.forum_id),
    seller_id: Number(r.seller_id),
    seller: serializeUser({
      id: r.seller_id,
      username: r.seller_username,
      role: r.seller_role,
      custom_title: r.seller_custom_title,
      post_count: r.seller_post_count,
      reaction_score: r.seller_reaction_score,
      reputation_score: r.seller_reputation_score,
      is_verified_dev: r.seller_is_verified_dev,
      created_at: r.seller_created_at,
      last_active_at: r.seller_last_active_at,
    }),
    title: String(r.title),
    slug: String(r.slug),
    category: String(r.category),
    summary: String(r.summary),
    description: String(r.description),
    price_usd: Number(r.price_usd),
    pricing_model: String(r.pricing_model),
    delivery_time: String(r.delivery_time),
    review_copies_total: Number(r.review_copies_total || 0),
    review_copies_left: Number(r.review_copies_left || 0),
    demo_url: r.demo_url ?? null,
    tags: safeJsonParse<string[]>(r.tags_json, []),
    media: safeJsonParse<string[]>(r.media_json, []),
    status: r.status,
    mod_review_notes: r.mod_review_notes ?? null,
    rating_avg: Number(r.rating_avg || 5.0),
    sales_count: Number(r.sales_count || 0),
    created_at: String(r.created_at),
  }));
}

// GET /api/marketplace/status — Always accessible: shows Pre-Launch Vault info & staged metrics
router.get('/status', (req: AuthedRequest, res) => {
  const live = isMarketplaceLive();
  const stagedCount = Number(
    (queryOne<{ c: number }>('SELECT COUNT(*) as c FROM marketplace_listings') || { c: 0 }).c,
  );
  const approvedStagedCount = Number(
    (
      queryOne<{ c: number }>(
        "SELECT COUNT(*) as c FROM marketplace_listings WHERE status IN ('approved_staged', 'live')",
      ) || { c: 0 }
    ).c,
  );
  const waitlistCount = Number(
    (queryOne<{ c: number }>('SELECT COUNT(*) as c FROM marketplace_waitlist') || { c: 0 }).c,
  );
  const forums = queryAll(
    'SELECT id, name, slug, description, icon FROM forums WHERE is_marketplace = 1 ORDER BY sort_order ASC',
  );

  let myApplication = null;
  if (req.user) {
    myApplication = queryOne(
      'SELECT * FROM marketplace_waitlist WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
      req.user.id,
    );
  }

  res.json({
    is_live: live,
    can_admin_preview: Boolean(req.user?.role_meta.isStaff),
    staged_count: stagedCount,
    approved_staged_count: approvedStagedCount,
    waitlist_count: waitlistCount,
    forums,
    my_application: myApplication,
    seller_requirements: {
      min_role: 'Jr. VIP or Verified Studio',
      min_posts: 100,
      min_account_days: 60,
      mandatory_staff_review: true,
      escrow_supported: true,
    },
  });
});

// POST /api/marketplace/waitlist — Founding Seller Waitlist (open during Pre-Launch!)
router.post('/waitlist', (req: AuthedRequest, res) => {
  const email = String(req.body?.email || req.user?.email || '').trim().toLowerCase();
  const sellerType = String(req.body?.seller_type || '').trim().slice(0, 80);
  const portfolioUrl = String(req.body?.portfolio_url || '').trim().slice(0, 200);
  const plannedOffering = String(req.body?.planned_offering || '').trim().slice(0, 500);

  if (!email.includes('@') || !sellerType || plannedOffering.length < 10) {
    res.status(400).json({ error: 'Please fill in your email, seller category, and planned offering (10+ chars).' });
    return;
  }

  db.prepare(
    `INSERT INTO marketplace_waitlist (user_id, email, seller_type, portfolio_url, planned_offering)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(req.user?.id ?? null, email, sellerType, portfolioUrl || null, plannedOffering);

  res.status(201).json({
    ok: true,
    message: 'Application received! You are on the Founding Seller Waitlist and will be notified before the Marketplace flips live.',
  });
});

// GET /api/marketplace/listings — Gated when NOT LIVE (unless Admin/Staff explicitly passes ?preview=1)
router.get('/listings', (req: AuthedRequest, res) => {
  const live = isMarketplaceLive();
  const isPreview = req.query.preview === '1' && Boolean(req.user?.role_meta.isStaff);

  if (!live && !isPreview) {
    res.status(403).json({
      error: 'The Homebrewt Marketplace is built and staged, but NOT LIVE yet.',
      is_live: false,
      can_admin_preview: Boolean(req.user?.role_meta.isStaff),
    });
    return;
  }

  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const whereParts = [isPreview ? '1=1' : "ml.status IN ('approved_staged', 'live')"];
  const params: unknown[] = [];

  if (category) {
    whereParts.push('ml.category = ?');
    params.push(category);
  }
  if (q) {
    whereParts.push('(ml.title LIKE ? OR ml.summary LIKE ? OR ml.tags_json LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const rows = queryAll<Record<string, any>>(
    `SELECT ml.*,
            u.username as seller_username, u.role as seller_role, u.custom_title as seller_custom_title,
            u.post_count as seller_post_count, u.reaction_score as seller_reaction_score,
            u.reputation_score as seller_reputation_score, u.is_verified_dev as seller_is_verified_dev,
            u.created_at as seller_created_at, u.last_active_at as seller_last_active_at
     FROM marketplace_listings ml
     JOIN users u ON u.id = ml.seller_id
     WHERE ${whereParts.join(' AND ')}
     ORDER BY ml.created_at DESC`,
    ...params,
  );

  res.json({
    is_live: live,
    preview_mode: isPreview && !live,
    listings: hydrateListings(rows),
  });
});

// POST /api/marketplace/listings — Submit BST Listing (Live OR Staff Pre-Launch Staging)
router.post('/listings', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const live = isMarketplaceLive();

  if (!live && !u.role_meta.isStaff) {
    res.status(403).json({
      error: 'Marketplace is currently in Pre-Launch Vault mode (not live yet). Submit the Founding Seller Waitlist instead!',
    });
    return;
  }
  if (!['jr_vip', 'exec_vip', 'verified_studio', 'moderator', 'admin'].includes(u.role)) {
    res.status(403).json({ error: 'Only Jr. VIP, Verified Studios, and Staff may submit Marketplace BST listings.' });
    return;
  }

  const title = String(req.body?.title || '').trim();
  const category = String(req.body?.category || '3D & 2D Asset Packs').trim();
  const summary = String(req.body?.summary || '').trim();
  const description = String(req.body?.description || '').trim();
  const priceUsd = Math.max(0, Number(req.body?.price_usd || 0));
  const deliveryTime = String(req.body?.delivery_time || 'Instant Download').trim();
  const reviewCopies = Math.max(0, Math.min(20, Number(req.body?.review_copies_total || 0)));
  const tags = Array.isArray(req.body?.tags) ? req.body.tags.map(String).slice(0, 8) : [];
  const media = Array.isArray(req.body?.media) ? req.body.media.map(String).slice(0, 6) : [];

  if (title.length < 6 || summary.length < 10 || description.length < 20) {
    res.status(400).json({ error: 'Provide a clear title, summary, and detailed description.' });
    return;
  }

  const defaultForum = queryOne<{ id: number }>("SELECT id FROM forums WHERE is_marketplace = 1 ORDER BY sort_order ASC LIMIT 1");
  const forumId = Number(req.body?.forum_id || defaultForum?.id || 1);

  const result = db
    .prepare(
      `INSERT INTO marketplace_listings (
        forum_id, seller_id, title, slug, category, summary, description, price_usd,
        pricing_model, delivery_time, review_copies_total, review_copies_left,
        demo_url, tags_json, media_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review')`,
    )
    .run(
      forumId,
      u.id,
      title,
      `${slugify(title)}-${Date.now().toString(36)}`,
      category,
      summary,
      description,
      priceUsd,
      String(req.body?.pricing_model || 'one_time'),
      deliveryTime,
      reviewCopies,
      reviewCopies,
      req.body?.demo_url ? String(req.body.demo_url) : null,
      JSON.stringify(tags),
      JSON.stringify(media),
    );

  res.status(201).json({
    id: Number(result.lastInsertRowid),
    status: 'pending_review',
    message: 'Listing queued for Staff Technical Verification (BHW-style review process).',
  });
});

// POST /api/marketplace/listings/:id/inquire — Strictly disabled until Marketplace is LIVE!
router.post('/listings/:id/inquire', requireAuth, (req: AuthedRequest, res) => {
  if (!isMarketplaceLive()) {
    res.status(403).json({
      error: 'Marketplace transactions & inquiries are locked while the Marketplace is in Pre-Launch (Not Live) mode.',
    });
    return;
  }

  const listingId = Number(req.params.id);
  const message = String(req.body?.message || '').trim();
  if (message.length < 5) {
    res.status(400).json({ error: 'Please include an inquiry message.' });
    return;
  }

  const listing = queryOne<Record<string, any>>('SELECT * FROM marketplace_listings WHERE id = ?', listingId);
  if (!listing) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }

  db.prepare(
    'INSERT INTO marketplace_inquiries (listing_id, buyer_id, seller_id, message) VALUES (?, ?, ?, ?)',
  ).run(listingId, req.user!.id, listing.seller_id, message);

  res.status(201).json({ ok: true, message: 'Inquiry sent to seller!' });
});

export default router;
