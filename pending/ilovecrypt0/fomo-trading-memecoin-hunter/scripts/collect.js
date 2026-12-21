async () => {
  const cfg = __SETTINGS__;
  const API = 'https://prod-api.fomo.family/v2/clans';
  const DETAILS = 'https://mobula-api.fomo.family/api/2/token/details';
  const CHAINS = { 1: 'ethereum', 56: 'bnb', 143: 'monad', 4663: 'robinhood', 5042: 'arc', 8453: 'base', 99901: 'elysium', 1399811149: 'solana' };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const notes = [];
  let calls = 0;

  const get = async (url) => {
    if (calls >= 220) throw new Error('request budget used up');
    calls++;
    await pause(300);
    const r = await fetch(url, { credentials: 'include', headers: { accept: 'application/json' } });
    if (r.status === 401 || r.status === 403) throw new Error('not signed in to Fomo (' + r.status + ')');
    if (!r.ok) throw new Error('Fomo answered ' + r.status);
    return r.json();
  };

  if (location.hostname !== 'fomo.family') return { error: 'open https://fomo.family first' };

  const signature = JSON.stringify(cfg);
  const old = window.__fomoMemecoinHunt;
  if (old && old.signature === signature && Date.now() - old.started < 600000) {
    return old.done ? old.result : { running: true, progress: old.progress, requests: old.calls() };
  }
  const job = { signature, started: Date.now(), done: false, progress: 'reading the clan ranking', result: null, calls: () => calls };
  window.__fomoMemecoinHunt = job;

  const work = async () => {
    const windows = [cfg.timeframe, 'ALL', '7D', '30D'].map((w) => String(w).toLowerCase()).filter((w, i, a) => a.indexOf(w) === i);
    const clans = [];
    try {
      for (const w of windows) {
        if (clans.length >= cfg.max_clans) break;
        const j = await get(API + '/leaderboard?window=' + w + '&limit=50');
        const list = (j.responseObject && j.responseObject.leaderboard) || [];
        let big = 0;
        for (const c of list) {
          if (c.memberCount < cfg.min_clan_members) continue;
          big++;
          if (clans.length >= cfg.max_clans || clans.some((x) => x.id === c.id)) continue;
          clans.push({ id: c.id, name: c.name, members: c.memberCount, window: w, rank: c.rank, pnl: Math.round(c.pnl) });
        }
        notes.push(w + ' ranking: ' + list.length + ' clans, ' + big + ' with ' + cfg.min_clan_members + '+ members');
      }

      const rows = [];
      for (const clan of clans) {
        job.progress = 'reading holdings of clan ' + (clans.indexOf(clan) + 1) + ' of ' + clans.length;
        let cursor = null;
        let seen = 0;
        let total = null;
        for (let page = 0; page < 12; page++) {
          const j = await get(API + '/' + clan.id + '/holdings?limit=50' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
          const ro = j.responseObject || {};
          const list = ro.holdings || [];
          total = ro.totalCount;
          seen += list.length;
          for (const h of list) {
            if (h.memberCount < cfg.min_holders) continue;
            if (h.percentagePnl > cfg.max_pnl_pct) continue;
            if (h.value < cfg.min_position_usd) continue;
            rows.push({ clan: clan.name, clan_members: clan.members, symbol: h.symbol, name: h.name, holders: h.memberCount, position_usd: Math.round(h.value), pnl_pct: Math.round(h.percentagePnl * 10) / 10, net: h.networkId, address: h.tokenAddress });
          }
          const last = list[list.length - 1];
          if (!ro.hasNextPage || !last) break;
          cursor = last.tokenAddress + ':' + last.networkId;
        }
        clan.holdings_read = seen;
        clan.holdings_total = total;
        if (total != null && seen < total) notes.push(clan.name + ': read ' + seen + ' of ' + total + ' holdings');
      }

      const details = {};
      for (const row of rows) {
        job.progress = 'reading market caps, ' + (rows.indexOf(row) + 1) + ' of ' + rows.length;
        const key = row.net + ':' + row.address;
        if (!(key in details)) {
          details[key] = null;
          try {
            const chain = row.net === 1399811149 ? 'solana' : 'evm:' + row.net;
            const j = await get(DETAILS + '?address=' + row.address + '&chainId=' + encodeURIComponent(chain));
            const d = j.data || {};
            details[key] = { mc: d.marketCapUSD, liq: d.liquidityUSD, ch: d.priceChange24hPercentage };
          } catch (e) {
            if (/budget|signed in/.test(e.message)) throw e;
          }
        }
        const d = details[key];
        const slug = CHAINS[row.net];
        row.token_url = slug ? 'https://fomo.family/tokens/' + slug + '/' + row.address : null;
        if (!slug) notes.push('unknown network ' + row.net + ' for ' + row.symbol);
        if (d && d.mc > 0) row.market_cap = Math.round(d.mc);
        if (d && d.liq > 0) row.liquidity_usd = Math.round(d.liq);
        if (d && typeof d.ch === 'number') row.change_24h_pct = Math.round(d.ch * 10) / 10;
        delete row.net;
        delete row.address;
      }
      return { settings: cfg, requests: calls, clans, notes, rows };
    } catch (e) {
      return { error: e.message, requests: calls, clans, notes };
    }
  };

  work().then((result) => {
    job.result = result;
    job.done = true;
  });
  return { started: true, note: 'run this same function again in a few seconds to get the result; stay on this page' };
}
