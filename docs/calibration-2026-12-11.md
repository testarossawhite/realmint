# Calibration sweep — 18 live tickers, before the UI existed

Rules in `lib.mjs` were drafted from a one-morning spike, then run against
18 diverse live tickers on **2026-12-11** (majors, established memes, a
same-day crowded memecoin, colliding tickers, a quiet old token, nonsense)
and judged by eye before any threshold was locked. Two rules exist because
of this sweep, and both are recorded here rather than hidden:

1. **SOL refused itself.** Native SOL has no `platforms` entry and wrapped
   SOL carries `coingecko_coin_id: wrapped-solana`, so the first pass
   refused the chain's own asset while two fake SOL mints reported
   $1.6B and $2.2B of reserve on 5 and 2 traders. Fix: wrapped SOL is the
   one hard-coded chain constant in the repo, symbol still verified on the
   CoinGecko token row.
2. **MOONCAT's listing is dormant.** The spike assumed no anchor; in fact a
   rank-9,657 coin anchors MOONCAT to a mint with 7 unique traders in 24h,
   next to an unlisted mint with 11,378 across 5 pools. Anchoring blindly
   would hand an agent the dormant mint. Fix: weak anchors (rank below
   1,500) can be overridden in the open by a full-margin crowd leader at
   20x the listed mint's crowd when the listed mint is dormant (<50
   traders); if both are awake, listing-vs-crowd is a refusal.

Verdicts judged correct on inspection: all 11 established tickers anchored
to their known mints (USDC, SOL, USDT, BONK, WIF, JUP, ORCA, TRUMP, POPCAT,
FARTCOIN, PUMP) plus quiet SAMO; PEPE and DOGE refused (the real coins are
not on Solana; 15 and 7 local mints claim them, including a DOGE mint
reporting $837,978,368 of reserve on 2 traders); CAT refused as a genuine
anchor conflict (Simon's Cat rank 1,121 vs Catcoin rank 2,408 — a human
asking for "CAT" has not said which); AI refused with its only exact mint
tripping spoof patterns; MOONCAT crowd leader with the listing overridden
in the open; nonsense not found. No established ticker was misresolved, so
the crowd path was kept rather than narrowed to anchored-only — but it is
one morning and 18 tickers, and the thresholds stay printed everywhere.

Cold cost per resolution in this sweep: 4–20 CoinGecko calls, 1.5–8.9 s,
then a 5-minute cache.

Full sweep output (live numbers, 2026-12-11, they will have moved):

```
# RealMint calibration — 2026-12-11T10:46:47.847Z

## USDC -> anchored  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
   CoinGecko's best-ranked exact-symbol coin (usd-coin, rank 4) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 2 exact mints, 14 Solana pools of 60 returned; 13 calls, 8166ms cold
   anchors: usd-coin#4->EPjFWdd5…(platforms.solana) | upside-down-cat#13204->F3UfckxL…(platforms.solana)
   chosen: USD Coin pools=0 quote=14 traders=0 vol=$0 maxReserve=$0 holders=9653030 coinId=usd-coin
   cand F3UfckxL… UpSide Down Cat pools=0 traders=0 vol=$0 res=$0 totalRes=$3,027 gt=46.5 oldest=undefined []
   near USDC-ERC20 Htgg8GCZ… traders=2 res=$309,506,101 [spoof_reserve,reserve_inconsistency]
   near USDC-SOL 59MXhaEA… traders=2 res=$209,712,718 [spoof_reserve,reserve_inconsistency]
   near USDC-TRC20 75ZTNHej… traders=2 res=$209,624,177 [spoof_reserve,reserve_inconsistency]
   naive: biggest reported reserve=USDC-ERC20/Htgg8GCZ… $309,506,101 (WRONG/different) | biggest 24h volume=USDC-BSC/RF5QFRL8… $126,412 (WRONG/different) | highest gt_score=USDC-ERC20/Htgg8GCZ… 65.8 (WRONG/different) | most unique traders=USDC-ERC20/Htgg8GCZ… 2 (WRONG/different)
   ! A far lower-ranked coin (upside-down-cat, rank 13204) also lists a Solana mint for this ticker; it is named in the anchors, not hidden, but it does not make the primary ambiguous.
   ! The anchored mint never appears as a base token in the first 3 search pages (14 appearances, all as the quote side). An agent that takes the top search result buys something else.

## SOL -> anchored  So11111111111111111111111111111111111111112
   CoinGecko's best-ranked exact-symbol coin (solana, rank 7) anchors this ticker to one Solana mint via native chain constant (wrapped SOL), symbol verified onchain.
   coverage: 3 exact mints, 27 Solana pools of 60 returned; 11 calls, 8853ms cold
   anchors: solana#7->So111111…(native chain constant (wrapped SOL), symbol verified onchain)
   chosen: Wrapped SOL pools=11 quote=2 traders=20528 vol=$140,707,172 maxReserve=$14,090,725 holders=3919740 coinId=wrapped-solana
   cand 5vhw96LZ… Solana pools=1 traders=5 vol=$160,490 res=$1,615,090,907 totalRes=$145 gt=61.1 oldest=2026-08-13 [spoof_reserve,reserve_inconsistency]
   cand AyiQP43h… Solana pools=1 traders=2 vol=$160,791 res=$2,182,389,272 totalRes=$98 gt=61.1 oldest=2026-10-23 [spoof_reserve,reserve_inconsistency]
   near Solana 6Dyz9eEB… traders=8 res=$1,550,675,289 [reserve_inconsistency]
   near SOL-USDC G557w7eM… traders=3 res=$995,449,464 [spoof_reserve,reserve_inconsistency]
   near SOL-USDT 2KMWPNXY… traders=2 res=$313,544,471 [spoof_reserve,reserve_inconsistency]
   naive: biggest reported reserve=SOL/AyiQP43h… $2,182,389,272 (WRONG/different) | biggest 24h volume=SOL/So111111… $140,707,172 (same) | highest gt_score=SOL/So111111… 89.6 (same) | most unique traders=SOL/So111111… 20,528 (same)

## USDT -> anchored  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB
   CoinGecko's best-ranked exact-symbol coin (tether, rank 3) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 1 exact mints, 18 Solana pools of 60 returned; 11 calls, 5602ms cold
   anchors: tether#3->Es9vMFrz…(platforms.solana)
   chosen: USDT pools=4 quote=0 traders=11820 vol=$14,357,078 maxReserve=$3,066,290 holders=2954443 coinId=tether
   near TRC20-USDT 5fyacM7D… traders=7 res=$1,001,404,414 [reserve_inconsistency]
   near USDT-TRC20 4xzgPhMT… traders=2 res=$323,792,019 [spoof_reserve,reserve_inconsistency]
   near USDT-TRC20 8Fo2XiNH… traders=2 res=$323,745,880 [spoof_reserve,reserve_inconsistency]
   naive: biggest reported reserve=TRC20-USDT/5fyacM7D… $1,001,404,414 (WRONG/different) | biggest 24h volume=USDT/Es9vMFrz… $14,357,078 (same) | highest gt_score=USDT/Es9vMFrz… 79.2 (same) | most unique traders=USDT/Es9vMFrz… 11,820 (same)

## BONK -> anchored  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
   CoinGecko's best-ranked exact-symbol coin (bonk, rank 159) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 8 exact mints, 46 Solana pools of 60 returned; 18 calls, 7743ms cold
   anchors: bonk#159->DezXAZ8z…(platforms.solana)
   chosen: Bonk pools=26 quote=8 traders=2387 vol=$371,696 maxReserve=$188,076 holders=1015527 coinId=bonk
   cand 7bAkjyqx… Bonk pools=1 traders=151 vol=$15,280 res=$2,007 totalRes=$2,025 gt=34.9 oldest=2026-12-10 []
   cand J5zdHWnP… Bonk pools=1 traders=54 vol=$5,443 res=$1,069 totalRes=$1,084 gt=32.4 oldest=2026-12-10 []
   cand BZZuUYHA… Bonk pools=1 traders=23 vol=$2,101 res=$1,980 totalRes=$2,029 gt=29.9 oldest=2026-12-10 []
   cand DAqFQV5w… BONK COIN pools=1 traders=5 vol=$1,300 res=$2,401 totalRes=$2,429 gt=? oldest=2026-12-11 []
   cand ikkkPeHp… bonkcoin pools=1 traders=5 vol=$54 res=$1,823 totalRes=$1,682 gt=? oldest=2026-12-09 []
   near LetsBONK CDBdbNqm… traders=16 res=$79,446 []
   near BONKAI hqYtLoxv… traders=4 res=$32,803 []
   near Bonkyo oha3mwwm… traders=3 res=$8,966 []
   naive: biggest reported reserve=Bonk/BonkUg9t… $1,666,873 (WRONG/different) | biggest 24h volume=Bonk/DezXAZ8z… $371,696 (same) | highest gt_score=LetsBONK/CDBdbNqm… 66.2 (WRONG/different) | most unique traders=Bonk/DezXAZ8z… 2,387 (same)

## WIF -> anchored  EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm
   CoinGecko's best-ranked exact-symbol coin (dogwifcoin, rank 204) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 5 exact mints, 44 Solana pools of 60 returned; 16 calls, 6218ms cold
   anchors: dogwifcoin#204->EKpQGSJt…(platforms.solana)
   chosen: dogwifhat pools=11 quote=3 traders=1212 vol=$328,522 maxReserve=$3,249,151 holders=264956 coinId=dogwifcoin
   cand HSwBnbLR… catwifhat pools=1 traders=219 vol=$23,844 res=$1,321 totalRes=$1,284 gt=50.4 oldest=2026-12-10 []
   cand knf6hbsT… catino wif hat pools=1 traders=25 vol=$1,965 res=$1,328 totalRes=$1,301 gt=45.5 oldest=2026-12-10 []
   cand FbVP4c4E… Shiba wif hat pools=1 traders=4 vol=$2,053 res=$2,461 totalRes=$2,534 gt=33.8 oldest=2026-12-10 []
   cand FbL8ZVYw… Cat Wif Armor pools=1 traders=4 vol=$871 res=$2,476 totalRes=$2,547 gt=14.5 oldest=2026-12-10 []
   near KWIF 6Rwcmkz9… traders=5 res=$41,964 []
   near WIFE 4y3oUrsJ… traders=3 res=$28,036 []
   near SWIF 9hdynudA… traders=2 res=$26,320 []
   naive: biggest reported reserve=$WIF/EKpQGSJt… $3,249,151 (same) | biggest 24h volume=$WIF/EKpQGSJt… $328,522 (same) | highest gt_score=$WIF/EKpQGSJt… 78.1 (same) | most unique traders=$WIF/EKpQGSJt… 1,212 (same)

## JUP -> anchored  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN
   CoinGecko's best-ranked exact-symbol coin (jupiter-exchange-solana, rank 82) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 1 exact mints, 59 Solana pools of 60 returned; 10 calls, 4438ms cold
   anchors: jupiter-exchange-solana#82->JUPyiwrY…(platforms.solana)
   chosen: Jupiter pools=42 quote=1 traders=1638 vol=$2,557,004 maxReserve=$1,325,196 holders=824519 coinId=jupiter-exchange-solana
   near JupUSD JuprjznT… traders=897 res=$6,958,164 [extreme_repetition]
   near JupSOL jupSoLaH… traders=443 res=$223,119 []
   near JUPCAT AaEhFTX4… traders=20 res=$24,129 []
   naive: biggest reported reserve=JupUSD/JuprjznT… $6,958,164 (WRONG/different) | biggest 24h volume=JupUSD/JuprjznT… $2,716,349 (WRONG/different) | highest gt_score=JUP/JUPyiwrY… 89.6 (same) | most unique traders=JUP/JUPyiwrY… 1,638 (same)

## ORCA -> anchored  orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE
   CoinGecko's best-ranked exact-symbol coin (orca, rank 318) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 4 exact mints, 59 Solana pools of 60 returned; 13 calls, 6228ms cold
   anchors: orca#318->orcaEKTd…(platforms.solana)
   chosen: Orca pools=49 quote=3 traders=169 vol=$291,764 maxReserve=$571,649 holders=82929 coinId=orca
   cand 8MiZbdaQ… ORCA pools=1 traders=66 vol=$5,073 res=$1,278 totalRes=$1,322 gt=30.0 oldest=2026-12-10 []
   cand CgaxTmfN… ORCA pools=1 traders=7 vol=$269 res=$2,550 totalRes=$1,279 gt=46.5 oldest=2026-01-11 []
   cand Hwpe1fU4… Orca pools=1 traders=2 vol=$3 res=$4,110,534 totalRes=$0 gt=42.9 oldest=2026-12-09 [spoof_reserve,reserve_inconsistency]
   near xORCA xorcaYqb… traders=29 res=$33,207 []
   near orcaSOL orcaSo6g… traders=1 res=$207 []
   naive: biggest reported reserve=ORCA/Hwpe1fU4… $4,110,534 (WRONG/different) | biggest 24h volume=ORCA/orcaEKTd… $291,764 (same) | highest gt_score=ORCA/orcaEKTd… 70.5 (same) | most unique traders=ORCA/orcaEKTd… 169 (same)

## TRUMP -> anchored  6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN
   CoinGecko's best-ranked exact-symbol coin (official-trump, rank 128) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 4 exact mints, 43 Solana pools of 60 returned; 14 calls, 7313ms cold
   anchors: official-trump#128->6p6xgHyF…(platforms.solana)
   chosen: OFFICIAL TRUMP pools=15 quote=1 traders=1699 vol=$1,360,125 maxReserve=$3,280,132 holders=694327 coinId=official-trump
   cand BSTRcHww… Special Agent Trump pools=1 traders=116 vol=$16,482 res=$2,347 totalRes=$2,412 gt=35.4 oldest=2026-12-10 []
   cand HaP8r3ks… MAGA (Wormhole) pools=1 traders=5 vol=$175 res=$4,965 totalRes=$98,576 gt=42.9 oldest=2024-01-21 []
   cand H7wBAbrm… Trump45_Trump47 pools=1 traders=2 vol=$2 res=$1,495 totalRes=$692 gt=16.6 oldest=2024-11-18 []
   near TRUMP2028 5vPZArAv… traders=18 res=$67,664 []
   near TrumpCoin F4GpAFr6… traders=3 res=$21,454 []
   near TRUMPTY 26uqr1EA… traders=12 res=$17,566 []
   naive: biggest reported reserve=TRUMP/6p6xgHyF… $3,280,132 (same) | biggest 24h volume=TRUMP/6p6xgHyF… $1,360,125 (same) | highest gt_score=TRUMP/6p6xgHyF… 87.0 (same) | most unique traders=TRUMP/6p6xgHyF… 1,699 (same)

## POPCAT -> anchored  7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr
   CoinGecko's best-ranked exact-symbol coin (popcat, rank 625) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 13 exact mints, 56 Solana pools of 60 returned; 13 calls, 5256ms cold
   anchors: popcat#625->7GCihgDB…(platforms.solana)
   chosen: POPCAT pools=34 quote=2 traders=759 vol=$189,213 maxReserve=$1,927,256 holders=137131 coinId=popcat
   cand 586az2T8… Popcat pools=1 traders=51 vol=$21 res=$1,281 totalRes=$1,281 gt=44.2 oldest=2026-11-30 []
   cand 6RLhPtPZ… POPCAT pools=1 traders=24 vol=$74 res=$212,429,245 totalRes=$1 gt=49.1 oldest=2026-05-25 [reserve_inconsistency]
   cand 88dJCtsY… Popcat pools=1 traders=7 vol=$1,209 res=$15,684 totalRes=$15,691 gt=49.6 oldest=2026-12-08 []
   cand A7oeQTEi… PopCat pools=1 traders=1 vol=$1 res=$2,109 totalRes=$1,080 gt=? oldest=2026-09-07 []
   cand FTEKWxpC… POPCATSOLANA pools=1 traders=0 vol=$0 res=$0 totalRes=$0 gt=? oldest=2024-01-02 []
   near POPCAT2 AWDSAZM2… traders=0 res=$3 []
   near POPCAT2 CfuYrWeq… traders=0 res=$1 []
   near POPCATAI 5S3YfRQZ… traders=0 res=$0 []
   naive: biggest reported reserve=POPCAT/6RLhPtPZ… $212,429,245 (WRONG/different) | biggest 24h volume=POPCAT/7GCihgDB… $189,213 (same) | highest gt_score=POPCAT/7GCihgDB… 89.2 (same) | most unique traders=POPCAT/7GCihgDB… 759 (same)

## FARTCOIN -> anchored  9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump
   CoinGecko's best-ranked exact-symbol coin (fartcoin, rank 344) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 8 exact mints, 55 Solana pools of 60 returned; 16 calls, 6327ms cold
   anchors: fartcoin#344->9BB6NFEc…(platforms.solana)
   chosen: Fartcoin pools=42 quote=3 traders=875 vol=$347,063 maxReserve=$3,485,904 holders=187974 coinId=fartcoin
   cand 6b4xxh6H… Fartcoin pools=1 traders=239 vol=$22,323 res=$1,315 totalRes=$1,332 gt=50.4 oldest=2026-12-10 []
   cand 65Hk91WJ… Fartcoin pools=1 traders=155 vol=$18,567 res=$1,308 totalRes=$1,308 gt=50.4 oldest=2026-12-10 []
   cand 66nXH7xt… Fartcoin pools=1 traders=28 vol=$2,060 res=$1,382 totalRes=$1,364 gt=45.5 oldest=2026-12-10 []
   cand 6SYzg9w6… Fartcoin pools=1 traders=13 vol=$1,063 res=$1,288 totalRes=$1,324 gt=? oldest=2026-12-10 []
   cand HnXDnwTa… Fartcoin pools=1 traders=10 vol=$1,212 res=$24,936 totalRes=$13,146 gt=53.2 oldest=2025-11-27 []
   near FART FqNUcgaY… traders=60 res=$4,159 []
   near Fart DNCgQD7f… traders=19 res=$1,368 []
   near FART J7xEkutJ… traders=11 res=$1,281 []
   naive: biggest reported reserve=Fartcoin/9BB6NFEc… $3,485,904 (same) | biggest 24h volume=Fartcoin/9BB6NFEc… $347,063 (same) | highest gt_score=Fartcoin/9BB6NFEc… 68.6 (same) | most unique traders=Fartcoin/9BB6NFEc… 875 (same)

## PUMP -> anchored  pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn
   CoinGecko's best-ranked exact-symbol coin (pump-fun, rank 70) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 2 exact mints, 58 Solana pools of 60 returned; 12 calls, 8030ms cold
   anchors: pump-fun#70->pumpCmXq…(platforms.solana)
   chosen: Pump pools=31 quote=18 traders=8148 vol=$10,688,635 maxReserve=$17,538,484 holders=473804 coinId=pump-fun
   cand 9593dFjs… Pump.fun pools=1 traders=2 vol=$160,495 res=$2,067,305 totalRes=$77 gt=63.2 oldest=2026-08-02 [spoof_reserve,reserve_inconsistency]
   near PUMPFILES CZykDcK4… traders=20 res=$709,759 []
   near PUMPCADE Eg2ymQ2a… traders=108 res=$359,841 []
   near PUMPCHAN CZkCS3eB… traders=1938 res=$133,185 [reserve_inconsistency,extreme_repetition]
   naive: biggest reported reserve=PUMP/pumpCmXq… $17,538,484 (same) | biggest 24h volume=PUMPCHAN/CZkCS3eB… $15,371,382 (WRONG/different) | highest gt_score=PUMP/pumpCmXq… 94.8 (same) | most unique traders=PUMP/pumpCmXq… 8,148 (same)

## PEPE -> refused_no_solana_anchor
   The token this ticker means (pepe, rank 49) is listed on ethereum, avalanche, binance-smart-chain, arbitrum-one — not Solana. 15 Solana mints claim the symbol anyway. None of them is it, so RealMint refuses to hand an agent one of them.
   coverage: 15 exact mints, 27 Solana pools of 60 returned; 20 calls, 8762ms cold
   anchors: pepecoin-on-solana#3646->8jzRznet…(platforms.solana) | pepe-sol#3669->B5WTLaRw…(platforms.solana)
   cand B5WTLaRw… Pepe pools=1 traders=32 vol=$928 res=$142,588 totalRes=$116,608 gt=49.1 oldest=2024-05-25 []
   cand 8jzRznet… PEPE pools=0 traders=0 vol=$0 res=$0 totalRes=$2,580 gt=49.6 oldest=undefined []
   cand 2drbqrDA… Pepecoin pools=1 traders=973 vol=$208,595 res=$3,871 totalRes=$2,839 gt=44.5 oldest=2026-12-11 []
   cand PEPEqnuu… Pepe pools=4 traders=741 vol=$265,522 res=$78,044 totalRes=$336,490 gt=61.0 oldest=2026-09-18 []
   cand S4aci7Ba… Pepecoin pools=1 traders=174 vol=$29,099 res=$2,590 totalRes=$2,641 gt=40.1 oldest=2026-12-11 []
   near PEPECAT CRAMvzDs… traders=106 res=$179,234 []
   near PEPENOM EpEfnZxQ… traders=49 res=$51,167 []
   naive: biggest reported reserve=PEPE/FapHHLT2… $3,900,848 (WRONG/different) | biggest 24h volume=PEPE/PEPEqnuu… $265,522 (WRONG/different) | highest gt_score=PEPECAT/CRAMvzDs… 74.9 (WRONG/different) | most unique traders=PEPE/2drbqrDA… 973 (WRONG/different)
   ! A far lower-ranked coin (pepecoin-on-solana, rank 3646) also lists a Solana mint for this ticker; it is named in the anchors, not hidden, but it does not make the primary ambiguous.
   ! A far lower-ranked coin (pepe-sol, rank 3669) also lists a Solana mint for this ticker; it is named in the anchors, not hidden, but it does not make the primary ambiguous.
   ! Lower-ranked exact-symbol coins do list Solana mints (pepecoin-on-solana rank 3646, pepe-sol rank 3669); they are in the candidate table, labelled, not silently promoted.

## DOGE -> refused_no_solana_anchor
   The token this ticker means (dogecoin, rank 13) is listed on its own chain — not Solana. 7 Solana mints claim the symbol anyway. None of them is it, so RealMint refuses to hand an agent one of them.
   coverage: 7 exact mints, 13 Solana pools of 60 returned; 15 calls, 5889ms cold
   anchors: department-of-government-efficiency#3866->KQijDbNJ…(platforms.solana)
   cand KQijDbNJ… Department Of Governm (Wormhole) pools=0 traders=0 vol=$0 res=$0 totalRes=$7,442 gt=44.9 oldest=undefined []
   cand DoGEV7LA… Dogecoin pools=4 traders=456 vol=$267,977 res=$112,257 totalRes=$447,202 gt=57.5 oldest=2026-09-07 []
   cand Ci11wAJV… Dogecoin pools=1 traders=4 vol=$160,604 res=$74,003,258 totalRes=$80 gt=58.0 oldest=2026-08-20 [spoof_reserve,reserve_inconsistency]
   cand 7jLnAzio… DOGE pools=1 traders=2 vol=$160,529 res=$71,928,174 totalRes=$111 gt=58.0 oldest=2026-07-19 [spoof_reserve,reserve_inconsistency]
   cand EhD6AjTz… DOGE pools=1 traders=2 vol=$160,186 res=$837,978,368 totalRes=$101 gt=58.0 oldest=2026-06-22 [spoof_reserve,reserve_inconsistency]
   near OGDOGE utLyQQCP… traders=143 res=$74,128 []
   near DOGECAT k9cataHX… traders=1 res=$19,002 []
   near DOGEAI 9UYAYvVS… traders=15 res=$16,480 []
   naive: biggest reported reserve=DOGE/EhD6AjTz… $837,978,368 (WRONG/different) | biggest 24h volume=DOGE/DoGEV7LA… $267,977 (WRONG/different) | highest gt_score=DOGE/Ci11wAJV… 58.0 (WRONG/different) | most unique traders=DOGE/DoGEV7LA… 456 (WRONG/different)
   ! A far lower-ranked coin (department-of-government-efficiency, rank 3866) also lists a Solana mint for this ticker; it is named in the anchors, not hidden, but it does not make the primary ambiguous.
   ! Lower-ranked exact-symbol coins do list Solana mints (department-of-government-efficiency rank 3866); they are in the candidate table, labelled, not silently promoted.

## CAT -> refused_anchor_conflict
   Two comparably ranked exact-symbol coins anchor this ticker to different Solana mints (simon-s-cat rank 1121, catcoin-6 rank 2408). Picking one quietly would be a coin flip dressed as an answer.
   coverage: 4 exact mints, 33 Solana pools of 60 returned; 14 calls, 7516ms cold
   anchors: simon-s-cat#1121->3joMReCC…(platforms.solana) | catcoin-6#2408->9i3NFMa9…(platforms.solana)
   cand 3joMReCC… Simon's Cat pools=0 traders=0 vol=$0 res=$0 totalRes=$22,821 gt=24.5 oldest=undefined []
   cand 9i3NFMa9… Catcoin pools=0 traders=0 vol=$0 res=$0 totalRes=$37,197 gt=37.9 oldest=undefined []
   cand 8erE7Rkk… Catching Absolute Tops pools=1 traders=36 vol=$67 res=$5,776 totalRes=$7,078 gt=41.8 oldest=2026-09-21 []
   cand 7hWcHohz… Catcoin pools=1 traders=9 vol=$136 res=$37,444 totalRes=$22,252 gt=67.8 oldest=2023-12-28 []
   near CASHCAT 9ivuoJSH… traders=2 res=$203,509,680 [spoof_reserve,reserve_inconsistency]
   near CATE 8xinopVJ… traders=2 res=$141,273,404 [spoof_reserve,reserve_inconsistency]
   near CATE 6FcGsrQr… traders=2 res=$79,279,397 [spoof_reserve,reserve_inconsistency]
   naive: biggest reported reserve=CASHCAT/9ivuoJSH… $203,509,680 (WRONG/different) | biggest 24h volume=CATE/Ai66LHZG… $607,075 (WRONG/different) | highest gt_score=CAT/7hWcHohz… 67.8 (WRONG/different) | most unique traders=CATE/Ai66LHZG… 870 (WRONG/different)

## MOONCAT -> crowd_leader_listing_overridden  HrXVHg2C2ckdaKtVL9N1Ls8BjTi5v9gkV4XhXErcETCH
   A listing exists and RealMint is overriding it in the open. The best-ranked exact-symbol coin (mooncat, rank 9657) anchors to a mint with 7 unique traders in 24h — dormant. This mint has 11,382 unique traders in 24h across 5 pools on 3 DEXes, 3.3x the nearest eligible rival (3,447), and trips no impersonator pattern. That is 1,626x the listed mint's crowd, so the ticker as the market uses it today is this mint, not the listing.
   coverage: 34 exact mints, 39 Solana pools of 60 returned; 16 calls, 6159ms cold
   anchors: mooncat#9657->FNP2Dw2G…(platforms.solana)
   chosen: MOONCAT pools=5 quote=1 traders=11382 vol=$5,364,121 maxReserve=$67,514 holders=? coinId=null
   cand FNP2Dw2G… Mooncat pools=1 traders=7 vol=$708 res=$14,187 totalRes=$23,798 gt=56.4 oldest=2025-06-28 []
   cand 4hn249bQ… MOONCAT pools=1 traders=3447 vol=$1,209,905 res=$6,607 totalRes=$4,236 gt=49.4 oldest=2026-12-11 []
   cand EtQGb488… MOONCAT pools=1 traders=2188 vol=$929,145 res=$22 totalRes=$0 gt=38.0 oldest=2026-12-11 [hollow_volume,metadata_links_rival]
   cand 3DNDM1nH… MOONCAT pools=1 traders=2182 vol=$838,799 res=$17,671 totalRes=$8,565 gt=52.8 oldest=2026-12-11 [metadata_links_rival]
   cand 2kMNogah… MOONCAT pools=1 traders=2076 vol=$957,275 res=$35,894 totalRes=$18,244 gt=? oldest=2026-12-11 []
   near MOONCATINU Ga5kib4Z… traders=1 res=$1,820 []
   naive: biggest reported reserve=MOONCAT/FoioRByM… $268,927 (WRONG/different) | biggest 24h volume=MOONCAT/CUWh1whg… $6,922,427 (WRONG/different) | highest gt_score=MOONCAT/QrrPFUEt… 73.5 (WRONG/different) | most unique traders=MOONCAT/HrXVHg2C… 11,382 (same)
   ! Listing overridden: if you meant the obscure listed coin, its mint is in the candidate table, labelled as the anchor. This verdict answers what the ticker trades as now, with the conflict printed, not buried.
   ! Unique traders can be sybilled; the margin, multi-pool and disqualifier rules reduce that risk, they do not delete it.

## AI -> refused_all_candidates_rejected
   Every exact-symbol mint in coverage trips a mechanical impersonator pattern. There is nothing here an agent should act on.
   coverage: 1 exact mints, 15 Solana pools of 60 returned; 8 calls, 3206ms cold
   anchors: none
   cand 47fwKU1U… Gensyn pools=1 traders=2 vol=$160,379 res=$33,964,354 totalRes=$90 gt=58.0 oldest=2026-07-01 [spoof_reserve,reserve_inconsistency]
   near 67AI 2ADt3scA… traders=2 res=$3,686,627 [spoof_reserve,reserve_inconsistency]
   near FIGUREAI PreZad18… traders=5 res=$140,923 [spoof_reserve]
   near ZAI 8vwqxHGz… traders=141 res=$62,815 []
   naive: biggest reported reserve=AI/47fwKU1U… $33,964,354 (WRONG/different) | biggest 24h volume=67AI/2ADt3scA… $160,628 (WRONG/different) | highest gt_score=AI/47fwKU1U… 58.0 (WRONG/different) | most unique traders=ZAI/8vwqxHGz… 141 (WRONG/different)

## SAMO -> anchored  7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU
   CoinGecko's best-ranked exact-symbol coin (samoyedcoin, rank 2522) anchors this ticker to one Solana mint via platforms.solana, and the mint carries the same coingecko_coin_id back.
   coverage: 17 exact mints, 56 Solana pools of 60 returned; 15 calls, 6707ms cold
   anchors: samoyedcoin#2522->7xKXtg2C…(platforms.solana)
   chosen: Samoyed Coin pools=11 quote=1 traders=50 vol=$5,868 maxReserve=$74,757 holders=70234 coinId=samoyedcoin
   cand EGukZEtg… Samoyed Coin pools=1 traders=1 vol=$3 res=$0 totalRes=$0 gt=8.3 oldest=2024-01-02 []
   cand C4dSgG2i… Samoyedcoin pools=1 traders=1 vol=$3 res=$0 totalRes=$0 gt=12.5 oldest=2024-01-15 []
   cand i8bDCWqB… Samoyed pools=1 traders=1 vol=$2 res=$1 totalRes=$0 gt=16.6 oldest=2024-01-18 []
   cand 4jhcy9pP… Samoyed Coin pools=1 traders=1 vol=$0 res=$0 totalRes=$0 gt=? oldest=2025-10-06 []
   cand FJXcP3or… Samoyed Coin pools=1 traders=0 vol=$0 res=$0 totalRes=$0 gt=? oldest=2025-02-04 []
   near SAMOWIF GS1VjXDZ… traders=11 res=$13,301 []
   near SAMOCOOKIE xPNBkzn4… traders=1 res=$19 []
   near SAMOWIFHAT Co2o75qe… traders=0 res=$9 []
   naive: biggest reported reserve=SAMO/7xKXtg2C… $74,757 (same) | biggest 24h volume=SAMO/7xKXtg2C… $5,868 (same) | highest gt_score=SAMO/7xKXtg2C… 64.1 (same) | most unique traders=SAMO/7xKXtg2C… 50 (same)
   ! The anchoring coin is obscure (rank 2522). A listing is a claim, not onchain proof, and a louder unlisted crowd may be what a human meant — the candidates below show both.

## ZZQXNOPE12345 -> not_found
   Nothing exact, nothing similar, no anchor. Either the ticker does not exist on Solana or it lives beyond the first 3 search pages.
   coverage: 0 exact mints, 0 Solana pools of 0 returned; 4 calls, 1458ms cold
   anchors: none
   naive: 

```
