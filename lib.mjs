// RealMint decision rules — pure functions, zero dependencies, no I/O.
//
// The whole product is in this file: given what CoinGecko says about a
// ticker (the coin search, the platforms of the exact-symbol coins, three
// pages of onchain pool search, token rows, token info), decide which
// Solana mint the evidence supports — or refuse to decide, with the
// mechanical reasons printed per mint.
//
// These are RealMint's own decision rules, not a CoinGecko field. Every
// threshold is in RULES below, is printed in the UI and README, and was
// calibrated post-hoc: first from a one-morning spike (2026-12-11, the
// $209M fake USDC, 34 MOONCAT mints, PEPE with no Solana anchor), then
// checked against 18 diverse live tickers before the UI was built (see
// docs/calibration-2026-12-11.md). There is no 0–100 magic score and no
// model in the loop: identity is not a thing to hallucinate.
//
// CoinGecko's gt_score is carried through and displayed as CoinGecko data,
// but it is deliberately NOT a judge here. In the spike, the MOONCAT echo
// mint (7,694 sells from 25 wallets, ~$0 total reserve) scored 73.5
// against the crowd mint's 55.3. A ready-made score picks the wrong cat.

export const RULES = {
  // Coverage, stated exactly: onchain pool search is cross-network,
  // 20 pools per page, no total count. We read 3 pages and keep Solana.
  searchPages: 3,
  poolsPerPage: 20,
  // Exact-symbol coins whose platforms we actually check (best rank first).
  coinsChecked: 5,
  // A coin ranked at or above this with no Solana mint means "the token
  // this ticker means is not on Solana" — refuse, however loud the local
  // crowd is. Below it, the listing is too obscure to veto the crowd.
  establishedRank: 1500,
  // A second Solana anchor only creates a conflict if it is anywhere near
  // the primary in rank. USDC (rank 4) is not made ambiguous by a rank
  // 4,741 coin that also calls itself USDC; two anchors within 3x rank
  // (or 500 places) of each other are a real conflict.
  anchorConflictFactor: 3,
  anchorConflictPlaces: 500,
  // Impersonator-pattern disqualifiers (per mint, reasons printed).
  spoofReserveUsd: 100_000,     // a pool reporting >= this…
  spoofPoolTraders: 5,          // …with <= this many 24h traders in it…
  spoofMintTraders: 25,         // …and no pool of the mint above this
  reserveGapFactor: 100,        // pool reserve vs token total reserve
  reserveGapMinUsd: 10_000,
  hollowVolumeUsd: 100_000,     // >= this 24h volume…
  hollowReserveUsd: 100,        // …sitting on < this reported reserve
  repetitionLimit: 150,         // sells per seller (or buys per buyer)
  repetitionMinVolumeUsd: 50_000,
  newbornHours: 1,              // every pool younger than this…
  establishedPoolHours: 12,     // …while a rival has a pool this old
  establishedPoolTraders: 100,  // …with at least this crowd
  // Crowd leader, only with a margin. Unanchored is always labelled
  // unanchored: "best supported by the evidence now", never "the real one".
  crowdMargin: 3,               // unique traders vs nearest eligible rival
  crowdMinTraders: 200,
  crowdMinPools: 2,             // >= 2 pools (2 DEXes implies 2 pools)
  crowdMinReserveUsd: 1_000,
  // A weak anchor (rank below establishedRank) is a claim, not a crown.
  // MOONCAT, 2026-12-11: a rank-9,657 listing with 7 traders in 24h sat
  // next to an unlisted mint with 11,375. If the listed mint is dormant
  // and an eligible crowd leader clears the full margin bar at 20x its
  // crowd, the crowd wins and the verdict says the listing was overridden.
  // If the listed mint is awake, listing-vs-crowd is a refusal, not a guess.
  dormantAnchorTraders: 50,
  listingOverrideFactor: 20,
};

// The one hard-coded mint in the repo. Native SOL has no platforms entry
// and its wrapped mint carries no coingecko_coin_id (verified live
// 2026-12-11, when the rules first refused SOL itself). Wrapped SOL is a
// chain constant, not a listing claim; the symbol is still verified on
// the CoinGecko token row before it anchors anything.
export const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

export const VERDICTS = {
  anchored: "anchored",
  crowd: "crowd_leader_unanchored",
  crowdOverListing: "crowd_leader_listing_overridden",
  ambiguous: "refused_ambiguous",
  noSolanaAnchor: "refused_no_solana_anchor",
  anchorConflict: "refused_anchor_conflict",
  allRejected: "refused_all_candidates_rejected",
  notFound: "not_found",
};

const num = (v) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
export const isSolanaAddress = (s) => typeof s === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const isTicker = (s) => typeof s === "string" && /^[A-Za-z0-9.$_-]{1,24}$/.test(s);
// Exact symbol = identical after case-folding. No unicode lookalike folding:
// a homoglyph impersonator is a different symbol and lands in near misses
// at best. That limit is stated in the UI, not papered over.
export const sameSymbol = (a, b) => typeof a === "string" && typeof b === "string" &&
  a.trim().toUpperCase() === b.trim().toUpperCase();

// ---------- parsing CoinGecko shapes ----------

export function parsePool(p) {
  const a = p?.attributes ?? {};
  const rel = p?.relationships ?? {};
  const strip = (id) => (typeof id === "string" ? id.replace(/^solana_/, "") : null);
  const tx = a.transactions?.h24 ?? {};
  return {
    address: a.address ?? null,
    name: a.name ?? null,
    dex: rel.dex?.data?.id ?? null,
    baseMint: strip(rel.base_token?.data?.id),
    quoteMint: strip(rel.quote_token?.data?.id),
    createdAt: a.pool_created_at ?? null,
    reserveUsd: num(a.reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    basePriceUsd: num(a.base_token_price_usd),
    fdvUsd: num(a.fdv_usd),
    tx24h: {
      buys: tx.buys ?? 0, sells: tx.sells ?? 0,
      buyers: tx.buyers ?? 0, sellers: tx.sellers ?? 0,
      uniqueTraders: tx.unique_traders ?? 0,
    },
  };
}

export function parseToken(t) {
  const a = t?.attributes ?? {};
  return {
    mint: a.address ?? null,
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    coingeckoCoinId: a.coingecko_coin_id ?? null,
    priceUsd: num(a.price_usd),
    fdvUsd: num(a.fdv_usd),
    totalReserveUsd: num(a.total_reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    imageUrl: a.image_url ?? null,
  };
}

export function parseInfo(json) {
  const a = json?.data?.attributes;
  if (!a) return null;
  return {
    coingeckoCoinId: a.coingecko_coin_id ?? null,
    gtScore: num(a.gt_score),
    gtVerified: a.gt_verified ?? null,
    holders: a.holders?.count ?? null,
    websites: Array.isArray(a.websites) ? a.websites : [],
    description: a.description ?? null,
    twitterHandle: a.twitter_handle ?? null,
    mintAuthority: a.mint_authority ?? null,
    freezeAuthority: a.freeze_authority ?? null,
  };
}

// ---------- candidate assembly ----------

function aggregate(mint, pools, token, info, quoteAppearances) {
  const mine = pools.filter((p) => p.baseMint === mint);
  const byReserve = [...mine].sort((x, y) => (y.reserveUsd ?? 0) - (x.reserveUsd ?? 0));
  const prices = mine.map((p) => p.basePriceUsd).filter((v) => v > 0);
  const rep = (n, d) => (d > 0 ? n / d : null);
  const reps = mine.flatMap((p) => [
    { kind: "sells per seller", value: rep(p.tx24h.sells, p.tx24h.sellers), volume24hUsd: p.volume24hUsd ?? 0 },
    { kind: "buys per buyer", value: rep(p.tx24h.buys, p.tx24h.buyers), volume24hUsd: p.volume24hUsd ?? 0 },
  ]).filter((r) => r.value != null);
  const created = mine.map((p) => p.createdAt).filter(Boolean).sort();
  return {
    mint,
    symbol: token?.symbol ?? null,
    name: token?.name ?? null,
    coingeckoCoinId: token?.coingeckoCoinId ?? info?.coingeckoCoinId ?? null,
    poolsInSearch: mine.length,
    dexes: [...new Set(mine.map((p) => p.dex).filter(Boolean))],
    quoteAppearances,
    maxUniqueTraders24h: mine.reduce((m, p) => Math.max(m, p.tx24h.uniqueTraders), 0),
    volume24hUsd: mine.reduce((s, p) => s + (p.volume24hUsd ?? 0), 0),
    maxPoolReserveUsd: byReserve[0]?.reserveUsd ?? null,
    biggestPoolTraders24h: byReserve[0]?.tx24h.uniqueTraders ?? null,
    totalReserveUsd: token?.totalReserveUsd ?? null,
    tokenVolume24hUsd: token?.volume24hUsd ?? null,
    priceUsd: token?.priceUsd ?? null,
    fdvUsd: token?.fdvUsd ?? null,
    oldestPoolAt: created[0] ?? null,
    newestPoolAt: created[created.length - 1] ?? null,
    priceSpreadAcrossPools: prices.length > 1
      ? Math.max(...prices) / Math.min(...prices) : null,
    worstRepetition: reps.sort((x, y) => y.value - x.value)[0] ?? null,
    holders: info?.holders ?? null,
    gtScore: info?.gtScore ?? null,          // CoinGecko data, not our judge
    gtVerified: info?.gtVerified ?? null,
    websites: info?.websites ?? [],
    imageUrl: token?.imageUrl ?? null,
    pools: mine.map((p) => ({
      address: p.address, name: p.name, dex: p.dex, createdAt: p.createdAt,
      reserveUsd: p.reserveUsd, volume24hUsd: p.volume24hUsd,
      uniqueTraders24h: p.tx24h.uniqueTraders, quoteMint: p.quoteMint,
    })),
    _info: info ?? null,
  };
}

// Which mints are worth a token-info call: the loudest by each naive
// shortcut (traders, volume, reserve), every anchor, capped. Info is where
// holders, gt_score and the metadata that sometimes links the real mint live.
export function pickInfoMints(candidates, nearMisses, anchorMints, cap = 8) {
  const picked = new Set(anchorMints.filter(Boolean));
  const top = (rows, key, n) => [...rows]
    .sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0)).slice(0, n)
    .forEach((r) => picked.add(r.mint));
  top(candidates, "maxUniqueTraders24h", 4);
  top(candidates, "volume24hUsd", 3);
  top(candidates, "maxPoolReserveUsd", 3);
  top(nearMisses, "maxPoolReserveUsd", 2);
  return [...picked].slice(0, cap + anchorMints.length);
}

const hoursBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 3_600_000;
const usd = (n) => n == null ? "?" : "$" + Math.round(n).toLocaleString("en-US");

// Mechanical impersonator-pattern reasons. The word "scam" is never used:
// these are patterns with numbers attached, and a legitimate wrapped or
// bridged mint can trip one — which is why a strong anchor is never
// disqualified by activity patterns, only annotated.
export function disqualifiers(c, allExact, nowIso, rules = RULES) {
  const reasons = [];
  if (c.maxPoolReserveUsd >= rules.spoofReserveUsd &&
      c.biggestPoolTraders24h <= rules.spoofPoolTraders &&
      c.maxUniqueTraders24h <= rules.spoofMintTraders) {
    reasons.push({
      code: "spoof_reserve",
      text: `reports ${usd(c.maxPoolReserveUsd)} of pool reserve with ${c.biggestPoolTraders24h} unique traders in 24h — a reserve nobody trades against`,
    });
  }
  if (c.maxPoolReserveUsd >= rules.reserveGapMinUsd && c.totalReserveUsd != null &&
      c.maxPoolReserveUsd >= rules.reserveGapFactor * Math.max(c.totalReserveUsd, 0.000001)) {
    reasons.push({
      code: "reserve_inconsistency",
      text: `its biggest pool reports ${usd(c.maxPoolReserveUsd)} reserve while CoinGecko's token total is ${usd(c.totalReserveUsd)} — the two numbers disagree by ${c.totalReserveUsd > 0 ? Math.round(c.maxPoolReserveUsd / c.totalReserveUsd).toLocaleString("en-US") + "x" : "an unbounded factor"}`,
    });
  }
  if (c.volume24hUsd >= rules.hollowVolumeUsd &&
      (c.maxPoolReserveUsd ?? 0) < rules.hollowReserveUsd) {
    reasons.push({
      code: "hollow_volume",
      text: `${usd(c.volume24hUsd)} of 24h volume sitting on ${usd(c.maxPoolReserveUsd ?? 0)} of reported reserve — volume with nothing underneath it`,
    });
  }
  const r = c.worstRepetition;
  if (r && r.value >= rules.repetitionLimit && r.volume24hUsd >= rules.repetitionMinVolumeUsd) {
    reasons.push({
      code: "extreme_repetition",
      text: `${Math.round(r.value)} ${r.kind} in 24h in a pool reporting ${usd(r.volume24hUsd)} of volume — a handful of wallets wearing a crowd costume`,
    });
  }
  const meta = [...(c._info?.websites ?? []), c._info?.description ?? ""].join(" ");
  const linked = allExact.find((o) => o.mint !== c.mint && meta.includes(o.mint));
  if (linked) {
    reasons.push({
      code: "metadata_links_rival",
      text: `its own token metadata links a different candidate mint (${linked.mint.slice(0, 8)}…) — the copy points at the original`,
      linkedMint: linked.mint,
    });
  }
  if (c.newestPoolAt && c.oldestPoolAt &&
      hoursBetween(c.oldestPoolAt, nowIso) < rules.newbornHours) {
    const elder = allExact.find((o) => o.mint !== c.mint && o.oldestPoolAt &&
      hoursBetween(o.oldestPoolAt, nowIso) >= rules.establishedPoolHours &&
      o.maxUniqueTraders24h >= rules.establishedPoolTraders);
    if (elder) {
      reasons.push({
        code: "newborn_next_to_established",
        text: `every pool is under ${rules.newbornHours}h old while a rival mint has traded for ${Math.floor(hoursBetween(elder.oldestPoolAt, nowIso))}h+ with ${elder.maxUniqueTraders24h.toLocaleString("en-US")} unique traders`,
      });
    }
  }
  return reasons;
}

// ---------- the decision ----------

// inputs: {
//   ticker, fetchedAtUtc,
//   coins: [{id, symbol, name, rank, platforms|null, checked}]  exact-symbol,
//   pools: [raw CoinGecko pool rows, Solana only],
//   poolsReturned,                       // across all networks, for coverage
//   tokens: [raw token rows],            // base + quote + anchor mints
//   infos: { mint: raw info json },
// }
export function resolveFromInputs(inputs, rules = RULES) {
  const { ticker, fetchedAtUtc } = inputs;
  const pools = (inputs.pools ?? []).map(parsePool).filter((p) => p.baseMint);
  const tokens = new Map((inputs.tokens ?? []).map(parseToken)
    .filter((t) => t.mint).map((t) => [t.mint, t]));
  const infos = new Map(Object.entries(inputs.infos ?? {})
    .map(([m, j]) => [m, parseInfo(j)]).filter(([, v]) => v));
  const quoteCount = new Map();
  for (const p of pools) if (p.quoteMint) quoteCount.set(p.quoteMint, (quoteCount.get(p.quoteMint) ?? 0) + 1);

  const coins = [...(inputs.coins ?? [])]
    .sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
  const primary = coins[0] ?? null;

  // Anchors: a checked coin's platforms.solana, plus any searched mint
  // CoinGecko itself tags with that coin id (this is how native SOL is
  // found: no platforms entry, but the wrapped mint carries the coin id).
  const anchors = [];
  for (const coin of coins.filter((c) => c.checked)) {
    let mint = coin.platforms?.solana ?? null;
    let via = mint ? "platforms.solana" : null;
    if (!mint) {
      const tagged = [...tokens.values()].find((t) => t.coingeckoCoinId === coin.id);
      if (tagged) { mint = tagged.mint; via = "coingecko_coin_id on the mint"; }
    }
    if (!mint && coin.id === "solana" && sameSymbol(tokens.get(WRAPPED_SOL)?.symbol, "SOL")) {
      mint = WRAPPED_SOL; via = "native chain constant (wrapped SOL), symbol verified onchain";
    }
    if (mint && isSolanaAddress(mint)) {
      anchors.push({ coinId: coin.id, name: coin.name, rank: coin.rank, mint, via,
        coinIdOnMint: tokens.get(mint)?.coingeckoCoinId ?? infos.get(mint)?.coingeckoCoinId ?? null });
    }
  }
  const anchorMints = [...new Set(anchors.map((a) => a.mint))];

  // Exact-symbol base candidates, symbol verified on the token row, not
  // trusted from the pool name. Anchor mints join even with zero base pools
  // (real USDC appears in its own search only as the quote side).
  const baseMints = [...new Set(pools.map((p) => p.baseMint))];
  const build = (mint) => aggregate(mint, pools, tokens.get(mint), infos.get(mint), quoteCount.get(mint) ?? 0);
  const exactMints = new Set(baseMints.filter((m) => sameSymbol(tokens.get(m)?.symbol, ticker)));
  for (const m of anchorMints) exactMints.add(m);
  const candidates = [...exactMints].map(build);
  const nearMisses = baseMints
    .filter((m) => !exactMints.has(m))
    .map(build)
    .filter((c) => c.symbol && (c.symbol.toUpperCase().includes(ticker.toUpperCase()) ||
      ticker.toUpperCase().includes(c.symbol.toUpperCase())))
    .sort((a, b) => (b.maxPoolReserveUsd ?? 0) - (a.maxPoolReserveUsd ?? 0))
    .slice(0, 8);

  for (const c of [...candidates, ...nearMisses]) {
    c.reasons = disqualifiers(c, candidates, fetchedAtUtc, rules);
    c.isAnchor = anchorMints.includes(c.mint);
    delete c._info;
  }
  candidates.sort((a, b) =>
    (b.isAnchor - a.isAnchor) || (b.maxUniqueTraders24h - a.maxUniqueTraders24h) ||
    (b.volume24hUsd - a.volume24hUsd));

  const warnings = [];
  const primaryAnchor = primary ? anchors.find((a) => a.coinId === primary.id) : null;
  const otherAnchors = anchors.filter((a) => a !== primaryAnchor && a.mint !== primaryAnchor?.mint);
  const near = (a) => primary?.rank != null && a.rank != null &&
    (a.rank <= primary.rank * rules.anchorConflictFactor ||
     a.rank - primary.rank <= rules.anchorConflictPlaces);
  const conflicting = otherAnchors.filter(near);
  for (const a of primaryAnchor ? otherAnchors.filter((x) => !conflicting.includes(x)) : []) {
    warnings.push(`A far lower-ranked coin (${a.coinId}, rank ${a.rank ?? "unranked"}) also lists a Solana mint for this ticker; it is named in the anchors, not hidden, but it does not make the primary ambiguous.`);
  }

  let verdict, mint = null, basis;
  const eligible = candidates.filter((c) => c.reasons.length === 0 && c.poolsInSearch > 0);
  const crowd = crowdDecision(eligible, rules);

  const anchorRow = primaryAnchor ? candidates.find((c) => c.mint === primaryAnchor.mint) : null;
  const weakAnchor = primaryAnchor && (primary.rank ?? 1e9) > rules.establishedRank;
  const crowdRival = weakAnchor && crowd.leader && crowd.leader.mint !== primaryAnchor.mint
    ? crowd.leader : null;
  if (primaryAnchor && conflicting.length === 0 && crowdRival &&
      (anchorRow?.maxUniqueTraders24h ?? 0) < rules.dormantAnchorTraders &&
      crowdRival.maxUniqueTraders24h >= rules.listingOverrideFactor * Math.max(anchorRow?.maxUniqueTraders24h ?? 0, 1)) {
    verdict = VERDICTS.crowdOverListing;
    mint = crowdRival.mint;
    basis = `A listing exists and RealMint is overriding it in the open. The best-ranked exact-symbol coin (${primary.id}, rank ${primary.rank ?? "unranked"}) anchors to a mint with ${anchorRow?.maxUniqueTraders24h ?? 0} unique traders in 24h — dormant. ${crowd.basis} That is ${Math.round(crowdRival.maxUniqueTraders24h / Math.max(anchorRow?.maxUniqueTraders24h ?? 0, 1)).toLocaleString("en-US")}x the listed mint's crowd, so the ticker as the market uses it today is this mint, not the listing.`;
    warnings.push("Listing overridden: if you meant the obscure listed coin, its mint is in the candidate table, labelled as the anchor. This verdict answers what the ticker trades as now, with the conflict printed, not buried.");
    warnings.push("Unique traders can be sybilled; the margin, multi-pool and disqualifier rules reduce that risk, they do not delete it.");
  } else if (primaryAnchor && conflicting.length === 0 && crowdRival) {
    verdict = VERDICTS.anchorConflict;
    basis = `The listing and the crowd point at different mints, and both are awake: ${primary.id} (rank ${primary.rank ?? "unranked"}) anchors to a mint with ${anchorRow?.maxUniqueTraders24h ?? 0} unique traders in 24h, while an unlisted mint leads the crowd with ${crowdRival.maxUniqueTraders24h.toLocaleString("en-US")}. A human has to say which one they meant.`;
  } else if (primaryAnchor && conflicting.length === 0 &&
      (primaryAnchor.coinIdOnMint == null || primaryAnchor.coinIdOnMint === primary.id ||
       primaryAnchor.via.startsWith("native chain constant"))) {
    verdict = VERDICTS.anchored;
    mint = primaryAnchor.mint;
    basis = `CoinGecko's best-ranked exact-symbol coin (${primary.id}, rank ${primary.rank ?? "unranked"}) anchors this ticker to one Solana mint via ${primaryAnchor.via}` +
      (primaryAnchor.coinIdOnMint === primary.id ? ", and the mint carries the same coingecko_coin_id back." : ".");
    const chosen = candidates.find((c) => c.mint === mint);
    if (chosen?.reasons.length) {
      warnings.push("The anchored mint's own pools trip activity patterns listed on its row. Activity does not unmake identity, so the anchor stands — but look before you act.");
      chosen.activityNotes = chosen.reasons; chosen.reasons = [];
    }
    if (chosen && chosen.poolsInSearch === 0) {
      warnings.push(`The anchored mint never appears as a base token in the first ${rules.searchPages} search pages (${chosen.quoteAppearances} appearances, all as the quote side). An agent that takes the top search result buys something else.`);
    }
    if ((primary.rank ?? 1e9) > rules.establishedRank) {
      warnings.push(`The anchoring coin is obscure (rank ${primary.rank ?? "unranked"}). A listing is a claim, not onchain proof, and a louder unlisted crowd may be what a human meant — the candidates below show both.`);
    }
  } else if (primaryAnchor && conflicting.length > 0) {
    verdict = VERDICTS.anchorConflict;
    basis = `Two comparably ranked exact-symbol coins anchor this ticker to different Solana mints (${[primaryAnchor, ...conflicting].map((a) => `${a.coinId} rank ${a.rank}`).join(", ")}). Picking one quietly would be a coin flip dressed as an answer.`;
  } else if (primary && primary.checked && !primaryAnchor &&
             (primary.rank ?? 1e9) <= rules.establishedRank && candidates.length > 0) {
    verdict = VERDICTS.noSolanaAnchor;
    const plats = Object.keys(primary.platforms ?? {}).filter(Boolean);
    basis = `The token this ticker means (${primary.id}, rank ${primary.rank}) is listed on ${plats.length ? plats.join(", ") : "its own chain"} — not Solana. ${candidates.length} Solana mint${candidates.length === 1 ? "" : "s"} claim${candidates.length === 1 ? "s" : ""} the symbol anyway. None of them is it, so RealMint refuses to hand an agent one of them.`;
    if (anchors.length) warnings.push(`Lower-ranked exact-symbol coins do list Solana mints (${anchors.map((a) => `${a.coinId} rank ${a.rank ?? "?"}`).join(", ")}); they are in the candidate table, labelled, not silently promoted.`);
  } else if (candidates.length === 0) {
    verdict = VERDICTS.notFound;
    basis = nearMisses.length
      ? `No exact-symbol Solana mint in the first ${rules.searchPages} search pages and no Solana anchor. Near misses are listed for context; a similar symbol is a different token.`
      : `Nothing exact, nothing similar, no anchor. Either the ticker does not exist on Solana or it lives beyond the first ${rules.searchPages} search pages.`;
  } else if (eligible.length === 0) {
    verdict = VERDICTS.allRejected;
    basis = `Every exact-symbol mint in coverage trips a mechanical impersonator pattern. There is nothing here an agent should act on.`;
  } else if (crowd.leader) {
    verdict = VERDICTS.crowd;
    mint = crowd.leader.mint;
    basis = `No usable anchor, so the crowd decides — with a margin. ${crowd.basis}`;
    warnings.push("Unanchored: this is the mint best supported by the evidence right now, not a certificate that it is the original. Unique traders can be sybilled; the margin, multi-pool and disqualifier rules reduce that risk, they do not delete it.");
    if (primary && !primaryAnchor) warnings.push(`An obscure exact-symbol coin exists (${primary.id}, rank ${primary.rank ?? "unranked"}) without a usable Solana anchor; it was too weak to veto the crowd and too weak to crown a mint.`);
  } else {
    verdict = VERDICTS.ambiguous;
    basis = crowd.basis;
  }

  const chosen = mint ? candidates.find((c) => c.mint === mint) ?? null : null;
  if (chosen) candidates.sort((a, b) => (b === chosen) - (a === chosen));
  return {
    ticker,
    verdict,
    mint,
    act: Boolean(mint),   // the one bit a calling agent must respect
    confidenceBasis: basis,
    fetchedAtUtc,
    coverage: {
      searchPages: rules.searchPages, poolsPerPage: rules.poolsPerPage,
      poolsReturned: inputs.poolsReturned ?? pools.length,
      solanaPools: pools.length,
      exactSymbolMints: candidates.length,
      note: `Exact-symbol mints in the first ${rules.searchPages} pages of CoinGecko onchain pool search (${rules.poolsPerPage} pools per page, cross-network, no total count) — not "in existence".`,
    },
    anchors,
    coinsChecked: coins.map((c) => ({ id: c.id, name: c.name, rank: c.rank,
      checked: Boolean(c.checked), platforms: c.checked ? Object.keys(c.platforms ?? {}).filter(Boolean) : undefined })),
    chosen,
    candidates,
    rejected: candidates.filter((c) => c.reasons.length > 0)
      .map((c) => ({ mint: c.mint, symbol: c.symbol, reasons: c.reasons })),
    nearMisses,
    naiveAgent: naivePicks(candidates, nearMisses, mint),
    warnings,
    rules,
    attribution: "Data by CoinGecko. Verdicts and thresholds are RealMint's own decision rules, not a CoinGecko field.",
  };
}

export function crowdDecision(eligible, rules = RULES) {
  const ranked = [...eligible].sort((a, b) =>
    (b.maxUniqueTraders24h - a.maxUniqueTraders24h) || (b.volume24hUsd - a.volume24hUsd));
  const [top, rival] = ranked;
  if (!top) return { leader: null, basis: "No eligible candidate." };
  const margin = rival ? top.maxUniqueTraders24h / Math.max(rival.maxUniqueTraders24h, 1) : Infinity;
  const fails = [];
  if (top.maxUniqueTraders24h < rules.crowdMinTraders)
    fails.push(`the busiest mint has only ${top.maxUniqueTraders24h.toLocaleString("en-US")} unique traders in 24h (floor ${rules.crowdMinTraders})`);
  if (margin < rules.crowdMargin)
    fails.push(`the top two eligible mints are ${top.maxUniqueTraders24h.toLocaleString("en-US")} vs ${rival.maxUniqueTraders24h.toLocaleString("en-US")} unique traders — a ${margin.toFixed(1)}x margin, not the ${rules.crowdMargin}x RealMint requires`);
  if (top.poolsInSearch < rules.crowdMinPools)
    fails.push(`the busiest mint trades in only ${top.poolsInSearch} pool in coverage (needs ${rules.crowdMinPools}+)`);
  if ((top.maxPoolReserveUsd ?? 0) < rules.crowdMinReserveUsd)
    fails.push(`the busiest mint's biggest pool reports ${usd(top.maxPoolReserveUsd ?? 0)} of reserve`);
  if (fails.length) {
    return { leader: null, margin: Number.isFinite(margin) ? margin : null,
      basis: `No anchor, and the crowd does not clear the bar: ${fails.join("; ")}. Refusing is the answer.` };
  }
  return {
    leader: top, margin: Number.isFinite(margin) ? margin : null,
    basis: `This mint has ${top.maxUniqueTraders24h.toLocaleString("en-US")} unique traders in 24h across ${top.poolsInSearch} pools on ${top.dexes.length} DEX${top.dexes.length === 1 ? "" : "es"}` +
      (rival ? `, ${margin.toFixed(1)}x the nearest eligible rival (${rival.maxUniqueTraders24h.toLocaleString("en-US")})` : ", with no eligible rival in coverage") +
      `, and trips no impersonator pattern.`,
  };
}

// What the shortcuts would have bought. Computed over exact candidates plus
// near misses, because a naive agent reading search results does not know
// USDC-SOL is not USDC — that is rather the point.
export function naivePicks(candidates, nearMisses, verdictMint) {
  const rows = [...candidates, ...nearMisses].filter((c) => c.poolsInSearch > 0);
  const pick = (label, key, fmt) => {
    const best = [...rows].filter((c) => c[key] != null)
      .sort((a, b) => b[key] - a[key])[0];
    if (!best) return null;
    return { shortcut: label, mint: best.mint, symbol: best.symbol, name: best.name,
      value: best[key], valueText: fmt(best[key]),
      uniqueTraders24h: best.maxUniqueTraders24h,
      maxPoolReserveUsd: best.maxPoolReserveUsd, totalReserveUsd: best.totalReserveUsd,
      sameAsVerdict: verdictMint != null && best.mint === verdictMint,
      rejectedReasons: best.reasons?.map((r) => r.code) ?? [] };
  };
  return [
    pick("biggest reported reserve", "maxPoolReserveUsd", usd),
    pick("biggest 24h volume", "volume24hUsd", usd),
    pick("highest gt_score", "gtScore", (v) => v.toFixed(1)),
    pick("most unique traders", "maxUniqueTraders24h", (v) => v.toLocaleString("en-US")),
  ].filter(Boolean);
}
