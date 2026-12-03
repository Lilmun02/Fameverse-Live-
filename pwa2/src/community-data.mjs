const profileFields = 'id,username,display_name,bio,avatar_url,created_at';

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
    return [{ id: row.room_id, title: row.title?.trim() || 'Live on Fameverse', host }];
  });
}

export function filterCreators(creators, query) {
  const needle = query.trim().toLowerCase().replace(/^@/, '');
  return creators.filter(p => !needle || [p.name, p.username].some(s => s.toLowerCase().includes(needle)));
}

async function verifyAccount(client, userId) {
  const { data, error } = await client.auth.getSession();
  const session = data?.session;
  if (error || session?.user?.id !== userId || !session.access_token) throw Error('Session changed');
  return session.access_token;
}

export function createCommunityData(client, userId) {
  async function read(query, signal) {
    const token = await verifyAccount(client, userId);
    if (signal?.aborted) throw Error('Cancelled');
    const result = await query().abortSignal(signal);
    if (signal?.aborted || await verifyAccount(client, userId) !== token) throw Error('Session changed');
    if (result.error) throw result.error;
    return result.data;
  }
  return {
    async profile(id, signal) {
      const row = await read(() => client.from('profiles').select(profileFields).eq('id', id).maybeSingle(), signal);
      return profileFromRow(row);
    },
    async creators(signal) {
      const rows = await read(() => client.rpc('get_recommended_creators_v2', {
        p_exclude_user_id: userId, p_limit: 12,
      }), signal);
      return (rows || []).map(row => profileFromRow(row)).filter(Boolean);
    },
    async rooms(signal) {
      const rows = await read(() => client.rpc('get_active_live_rooms_v2', {
        p_exclude_user_id: userId, p_heartbeat_cutoff: new Date(Date.now() - 45000).toISOString(), p_limit: 100,
      }), signal);
      return normalizeRooms(rows || []);
    },
    async notices(signal) {
      return await read(() => client.from('app_update_notices')
        .select('id,title,summary,version_label,published_at')
        .eq('active', true).order('published_at', { ascending: false }).limit(25), signal) || [];
    },
    async policy(signal) {
      const raw = await read(() => client.rpc('get_my_fameverse_policy_status', { p_policy_version: '2026-10' }), signal);
      const row = Array.isArray(raw) ? raw[0] : raw;
      return row?.user_id === userId && row?.policy_version === '2026-10' &&
        ['accepted', 'declined', 'unsigned'].includes(row.decision) ? row.decision : 'unavailable';
    },
  };
}
