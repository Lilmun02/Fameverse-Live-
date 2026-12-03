// Map approved display categories to the existing backend contract.
const kinds = Object.freeze({creators:'creators', pulse:'supporters', taps:'pulse'});
const windows = Object.freeze({daily:'daily', weekly:'weekly'});

export function rankingArgs(category, period) {
  if (!Object.hasOwn(kinds, category) || !Object.hasOwn(windows, period)) throw Error('Unsupported ranking selection');
  return {p_kind:kinds[category],p_window:windows[period],p_limit:100};
}

export function nextRankingReset(period, now = new Date()) {
  if (!Object.hasOwn(windows, period) || !(now instanceof Date) || !Number.isFinite(now.getTime())) throw Error('Invalid ranking time');
  const midnight = Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
  const days = period === 'daily' ? 1 : 7 - now.getUTCDay();
  return midnight + days * 86400000;
}

export function rankingCountdown(period, now = new Date()) {
  const seconds = Math.max(0, Math.ceil((nextRankingReset(period,now)-now.getTime())/1000));
  return {days:Math.floor(seconds/86400),hours:Math.floor(seconds/3600)%24,minutes:Math.floor(seconds/60)%60,seconds:seconds%60};
}

export function normalizeRankings(rows) {
  if (!Array.isArray(rows) || rows.length > 100) throw Error('Invalid ranking response');
  const users = new Set(), positions = new Set();
  const ranked = rows.map(row => {
    const rank = row?.rank_position;
    const id = row?.user_id;
    // Retain integer scores without rounding bigint strings.
    const score = typeof row?.score === 'number' && Number.isSafeInteger(row.score) ? String(row.score) : row?.score;
    if (!Number.isInteger(rank) || rank < 1 || rank > 100 || typeof id !== 'string' || !id ||
        users.has(id) || positions.has(rank) || typeof score !== 'string' || !/^[1-9][0-9]*$/.test(score)) throw Error('Invalid ranking entry');
    users.add(id); positions.add(rank);
    const username = typeof row.username === 'string' ? row.username : '';
    const display = typeof row.display_name === 'string' ? row.display_name.trim() : '';
    return {rank,id,score,name:display || username || 'Fameverse user',username,avatar:typeof row.avatar_url === 'string' ? row.avatar_url : null};
  });
  return ranked.sort((a,b)=>a.rank-b.rank);
}
