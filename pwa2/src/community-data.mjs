import { rankingArgs, normalizeRankings } from './rankings.mjs';
import { normalizeTapReceipt } from './live-taps.mjs';
import { publishStory } from './story-publish.mjs';

function validCount(value){const n=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;return Number.isSafeInteger(n)&&n>=0?n:null;}
const profileFields = 'id,username,display_name,bio,avatar_url,created_at';
function gifterProgress(total,level){
  const coins=validCount(total),current=validCount(level);
  if(coins===null||current===null||current<1||current>99)return null;
  if(current===99)return {percent:100,currentCoins:coins,nextCoins:null};
  const start=(current-1)**2*100,next=current**2*100;
  return {percent:Math.min(100,Math.max(0,Math.round((coins-start)/(next-start)*100))),currentCoins:coins,nextCoins:next};
}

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

async function verifyAccount(client, userId) {
  const { data, error } = await client.auth.getSession();
  const session = data?.session;
  if (error || session?.user?.id !== userId || !session.access_token) throw Error('Session changed');
  return session.access_token;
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

export function createCommunityData(client, userId) {
  async function read(query, signal) {
    const token = await verifyAccount(client, userId);
    if (signal?.aborted) throw Error('Cancelled');
    const result = await query().abortSignal(signal);
    if (signal?.aborted || await verifyAccount(client, userId) !== token) throw Error('Session changed');
    if (result.error) throw result.error;
    return result.data;
  }
  async function requireAccepted(signal) {
    const raw = await read(() => client.rpc('get_my_fameverse_policy_status', { p_policy_version: '2026-10' }), signal);
    const row = Array.isArray(raw) ? raw[0] : raw;
    if (row?.user_id !== userId || row.policy_version !== '2026-10' || row.decision !== 'accepted') throw Error('Current policy acceptance required');
  }
  async function connections(id, signal) {
    // Page explicitly; PostgREST's default row cap must not undercount large profiles.
    async function collect(column, filter) {
      const ids = new Set();
      for (let offset = 0; offset < 100000; offset += 500) {
        const rows = await read(() => client.from('follows').select(column).eq(filter, id).order(column).range(offset, offset + 499), signal);
        if (!Array.isArray(rows)) throw Error('Connections unavailable');
        for (const row of rows) {
          if (typeof row[column] !== 'string') throw Error('Invalid connection');
          ids.add(row[column]);
        }
        if (rows.length < 500) return ids;
      }
      throw Error('Connection count exceeds safe limit');
    }
    const [followers, following] = await Promise.all([collect('follower_id','following_id'), collect('following_id','follower_id')]);
    return { followers: followers.size, following: following.size, friends: [...followers].filter(id => following.has(id)).length };
  }
  async function relationship(id, signal) {
    if (id === userId) return false;
    const row = await read(() => client.from('follows').select('following_id').eq('follower_id',userId).eq('following_id',id).maybeSingle(),signal);
    return row?.following_id === id;
  }
  return {
    connections,
    relationship,
    async followingIds(signal) {
      const ids=new Set();
      for(let offset=0;offset<100000;offset+=500){
        const rows=await read(()=>client.from('follows').select('following_id').eq('follower_id',userId).order('following_id').range(offset,offset+499),signal);
        if(!Array.isArray(rows))throw Error('Following unavailable');
        for(const row of rows){if(typeof row.following_id!=='string')throw Error('Invalid connection');ids.add(row.following_id);}
        if(rows.length<500)return ids;
      }
      throw Error('Following exceeds safe limit');
    },
    async discoverCreators(query,signal) {
      if(!query){
        const rows=await read(()=>client.rpc('get_recommended_creators_v2',{p_exclude_user_id:userId,p_limit:12}),signal);
        return (rows||[]).flatMap(row=>{const profile=profileFromRow(row);return profile?[{...profile,followerCount:validCount(row.follower_count)}]:[];});
      }
      const profiles=await this.searchCreators(query,signal);
      const result=[];
      // Bound concurrency and request only exact count, not other users' connections.
      for(let i=0;i<profiles.length;i+=5){
        const chunk=await Promise.all(profiles.slice(i,i+5).map(async profile=>{
          const token=await verifyAccount(client,userId);
          if(signal?.aborted)throw Error('Cancelled');
          const response=await client.from('follows').select('follower_id',{count:'exact',head:true}).eq('following_id',profile.id).abortSignal(signal);
          if(signal?.aborted||await verifyAccount(client,userId)!==token||response.error)throw Error('Count unavailable');
          return {...profile,followerCount:validCount(response.count)};
        }));
        result.push(...chunk);
      }
      return result;
    },
    async liveDraft(signal) {
      await requireAccepted(signal);
      const row = await read(() => client.from('creator_live_drafts').select('user_id,title,goal').eq('user_id',userId).maybeSingle(),signal);
      if (row === null) return { title:'', goal:'' };
      if (row?.user_id !== userId) throw Error('Wrong draft account');
      return normalizeLiveDraft(row);
    },
    async saveLiveDraft(fields, signal) {
      const changes = normalizeLiveDraft(fields);
      await requireAccepted(signal);
      // Update only title and goal; preserve native wishlist_gift_ids.
      const payload = { ...changes, updated_at:new Date().toISOString() };
      const update = () => read(() => client.from('creator_live_drafts').update(payload).eq('user_id',userId).select('user_id,title,goal').maybeSingle(),signal);
      let row = await update();
      if (row === null) {
        await requireAccepted(signal);
        row = await read(() => client.from('creator_live_drafts').upsert({user_id:userId,...payload},{onConflict:'user_id',ignoreDuplicates:true,defaultToNull:false}).select('user_id,title,goal').maybeSingle(),signal);
        if (row === null) {
          await requireAccepted(signal);
          row = await update();
        }
      }
      if (row?.user_id !== userId || row.title !== changes.title || row.goal !== changes.goal) throw Error('Draft save not verified');
      return normalizeLiveDraft(row);
    },
    async toggleFollow(id, following, signal) {
      if (!id || id === userId || typeof following !== 'boolean') throw Error('Invalid follow target');
      await requireAccepted(signal);
      if (following) {
        await read(() => client.from('follows').upsert({follower_id:userId,following_id:id},{onConflict:'follower_id,following_id',ignoreDuplicates:true}),signal);
      } else {
        await read(() => client.from('follows').delete().eq('follower_id',userId).eq('following_id',id),signal);
      }
      if (await relationship(id,signal) !== following) throw Error('Follow change not verified');
    },
    async saveProfile(fields, signal) {
      const changes = normalizeProfileEdit(fields);
      await requireAccepted(signal);
      const row = await read(() => client.from('profiles').update(changes).eq('id',userId).select(profileFields).single(),signal);
      if (row?.id !== userId || row.display_name !== changes.display_name || row.username !== changes.username || (row.bio || '') !== changes.bio) throw Error('Profile save not verified');
      return profileFromRow(row);
    },
    async profileRecognition(id,signal){
      const [role,verification,awards]=await Promise.allSettled([
        read(()=>client.from('account_roles').select('role').eq('user_id',id).maybeSingle(),signal),
        read(()=>client.from('creator_verification_requests').select('status').eq('user_id',id).maybeSingle(),signal),
        read(()=>client.from('profile_recognition_awards').select('award_code').eq('user_id',id),signal)
      ]);
      if(signal.aborted)throw Error('Cancelled');
      const codes=awards.status==='fulfilled'&&Array.isArray(awards.value)?awards.value.map(row=>row.award_code):[];
      return {owner:role.status==='fulfilled'&&role.value?.role==='owner',verified:verification.status==='fulfilled'&&verification.value?.status==='verified',appreciation:codes.includes('appreciation'),pioneer:codes.includes('verse_pioneer')};
    },
    async profile(id, signal) {
      const row = await read(() => client.from('profiles').select(profileFields).eq('id', id).maybeSingle(), signal);
      return profileFromRow(row);
    },
    async liveCommentProfile(id, signal) {
      const profile = await this.profile(id, signal);
      if (profile?.id !== id) throw Error('Profile unavailable');
      // Level comes from the existing server-maintained gifter record, never comment payloads.
      try {
        const row = await read(() => client.from('gifter_stats').select('user_id,level,total_coins_sent').eq('user_id',id).maybeSingle(),signal);
        if (row !== null && (row?.user_id !== id || !Number.isSafeInteger(row.level) || row.level < 0)) throw Error('Invalid gifter level');
        return {...profile,gifterLevel:row?.level ?? 0,gifterProgress:gifterProgress(row?.total_coins_sent,row?.level)};
      } catch(error) {
        if(signal?.aborted)throw error;
        // Missing badge data must not stall comment delivery or invent a level.
        await verifyAccount(client,userId);
        return {...profile,gifterLevel:null,gifterProgress:null};
      }
    },
    async liveMiniProfile(id, signal) {
      const [profile,following,friend,policy] = await Promise.all([
        this.liveCommentProfile(id,signal),relationship(id,signal),
        read(()=>client.from('follows').select('follower_id').eq('follower_id',id).eq('following_id',userId).maybeSingle(),signal),
        this.policy(signal),
      ]);
      return {...profile,following,friend:friend?.follower_id===id,canFollow:id!==userId&&policy==='accepted'&&friend?.follower_id!==id};
    },
    async searchCreators(query, signal) {
      const needle = query.trim().replace(/^@/, '');
      if (!needle || needle.length > 80 || needle.includes('*')) return [];
      // Separate column filters avoid interpolating user text into PostgREST OR syntax.
      const pattern = '%' + needle.replace(/[\\%_]/g, char => '\\' + char) + '%';
      const find = column => read(() => client.from('profiles').select(profileFields)
        .neq('id', userId).ilike(column, pattern).order('id').limit(50), signal);
      const [names, handles] = await Promise.all([find('display_name'), find('username')]);
      if (!Array.isArray(names) || !Array.isArray(handles)) throw Error('Search unavailable');
      const unique = new Map();
      for (const row of [...handles, ...names]) {
        const profile = profileFromRow(row);
        if (profile && profile.id !== userId && filterCreators([profile], needle).length) unique.set(profile.id, profile);
      }
      return [...unique.values()].slice(0, 50);
    },
    async liveTapTotal(roomId,signal){
      const row=await read(()=>client.from('live_tap_totals').select('raw_taps').eq('room_id',roomId).maybeSingle(),signal);
      if(row===null)return 0;
      const value=validCount(row?.raw_taps);
      if(value===null)throw Error('Invalid live tap count');
      return value;
    },
    async recordLiveTaps(roomId,batch,signal){
      await requireAccepted(signal);
      if(!roomId||typeof batch?.id!=='string'||!Array.isArray(batch.times)||!batch.times.length||batch.times.length>100||
        batch.times.some((t,i)=>!Number.isFinite(t)||t<0||(i>0&&t<batch.times[i-1])))throw Error('Invalid tap batch');
      return normalizeTapReceipt(await read(()=>client.rpc('record_live_tap_batch',{p_room_id:roomId,p_batch_id:batch.id,p_timestamps:batch.times}),signal));
    },
    async rankings(category, period, signal) {
      const args = rankingArgs(category, period);
      const rows = await read(() => client.rpc('get_fameverse_rankings_v2', args), signal);
      return normalizeRankings(rows);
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
    async stories(signal){
      const rows=await read(()=>client.rpc('list_active_creator_stories'),signal);
      if(!Array.isArray(rows))throw Error('Stories unavailable');
      return rows.flatMap(row=>{
        const id=row.story_id||row.id, owner=row.creator_user_id,path=row.media_path;
        if(!id||!owner||typeof path!=='string'||!path.startsWith(owner+'/')||!['photo','video'].includes(row.media_type)||!(Date.parse(row.expires_at)>Date.now()))return [];
        const {data}=client.storage.from('fameverse-stories').getPublicUrl(path);
        if(!data?.publicUrl)return [];
        return [{id,owner,name:row.display_name||'Fameverse Creator',avatar:row.avatar_url||null,media:data.publicUrl,type:row.media_type,caption:row.caption||'',created:row.created_at,viewed:row.viewed_by_me===true,mine:row.is_mine===true}];
      });
    },
    async publishStory(file,caption,signal){
      return publishStory({client,userId,file,caption,requireAccepted:()=>requireAccepted(signal),verifyAccount:async()=>{
        if(signal.aborted)throw Error('Cancelled');
        return verifyAccount(client,userId);
      }});
    },
    async viewStory(id,signal){
      return read(()=>client.rpc('record_creator_story_view',{p_story_id:id}),signal);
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
