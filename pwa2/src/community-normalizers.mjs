export function validCount(value){const n=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;return Number.isSafeInteger(n)&&n>=0?n:null;}

export function profileFromRow(row, prefix = '') {
  const id = prefix ? row?.host_user_id : row?.id;
  if (typeof id !== 'string' || !id) return null;
  const name = row[prefix + 'display_name'];
  const username = row[prefix + 'username'];
  return {
    id, name: name?.trim() || username?.trim() || 'Fameverse creator',
    username: username || '', bio: row[prefix + 'bio'] || '',
    avatar: row[prefix + 'avatar_url'] || null,
  };
}

export function normalizeRooms(rows) {
  return rows.flatMap(row => {
    const host = profileFromRow(row, 'host_');
    if (!host || typeof row.room_id !== 'string' || !row.room_id) return [];
    return [{ id: row.room_id, title: row.title?.trim() || 'Live on Fameverse', host, taps:validCount(row.fame_taps) }];
  });
}

export function filterCreators(creators, query) {
  const needle = query.trim().toLowerCase().replace(/^@/, '');
  return creators.filter(p => !needle || [p.name, p.username].some(s => s.toLowerCase().includes(needle)));
}

export function normalizeLiveDraft(fields) {
  if (typeof fields?.title !== 'string' || typeof fields?.goal !== 'string') throw Error('Invalid live draft');
  const title = fields.title.trim(), goal = fields.goal.trim();
  if (title.length > 80 || goal.length > 60) throw Error('Live draft exceeds limits');
  return { title, goal };
}

export function normalizeProfileEdit(fields) {
  const display_name = String(fields.display_name ?? '').trim();
  const username = String(fields.username ?? '').trim().toLowerCase();
  const bio = String(fields.bio ?? '').trim();
  if (!display_name || display_name.length > 40 || bio.length > 160 || (username && !/^[a-z0-9_]{3,24}$/.test(username))) throw Error('Invalid profile fields');
  return { display_name, username: username || null, bio };
}

