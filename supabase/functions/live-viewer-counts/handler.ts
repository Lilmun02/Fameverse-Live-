import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { viewerCount } from "./viewer-count.mjs";

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function serverToken(secret: string) {
  const encoder = new TextEncoder();
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify({ server: true, iat: now - 30, exp: now + 60 })));
  const unsigned = header + "." + payload;
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(unsigned));
  return unsigned + "." + base64Url(new Uint8Array(signature));
}

export function createViewerCountHandler(
  env: (name: string) => string | undefined,
  transport: typeof fetch = fetch,
) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json(405, { error: "method-not-allowed" });
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json(401, { error: "missing-auth" });
    const url = env("SUPABASE_URL");
    const anon = env("SUPABASE_ANON_KEY");
    const key = env("STREAM_API_KEY");
    const secret = env("STREAM_API_SECRET");
    const serviceRole = env("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !key || !secret || !serviceRole) return json(503, { error: "not-configured" });

    try {
      const client = createClient(url, anon, {
        global: { fetch: transport, headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: { user }, error: authError } = await client.auth.getUser();
      if (authError || !user) return json(401, { error: "invalid-auth" });

      // Use the existing authenticated discovery RPC, never arbitrary client IDs.
      const { data, error } = await client.rpc("get_active_live_rooms_v2", {
        p_exclude_user_id: user.id,
        p_heartbeat_cutoff: new Date(Date.now() - 45000).toISOString(),
        p_limit: 100,
      });
      if (error || !Array.isArray(data)) return json(503, { error: "discovery-unavailable" });
      const allowed = new Map<string, { roomId: string; hostId: string }>();
      for (const room of data.slice(0, 100)) {
        if (typeof room.room_id !== "string" || typeof room.host_user_id !== "string") continue;
        if (!/^[0-9a-f-]{36}$/i.test(room.room_id)) continue;
        allowed.set("livestream:fv_" + room.room_id, {
          roomId: room.room_id, hostId: room.host_user_id,
        });
      }
      if (!allowed.size) return json(200, { counts: {} });
      // Co-host permissions do not change Stream's participant role. Read only
      // the authorized discovery rooms' current leases; never expose identities.
      const privileged = createClient(url, serviceRole, {
        global: { fetch: transport },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: cohosts, error: cohostError } = await privileged
        .from("live_room_cohosts")
        .select("room_id,cohost_user_id")
        .in("room_id", [...allowed.values()].map((room) => room.roomId))
        .not("activated_at", "is", null)
        .gt("updated_at", new Date(Date.now() - 60000).toISOString());
      if (cohostError || !Array.isArray(cohosts)) {
        return json(503, { error: "cohost-count-unavailable" });
      }
      const activeCohosts = new Map<string, string>();
      for (const row of cohosts) {
        if (typeof row.room_id !== "string" || typeof row.cohost_user_id !== "string") {
          return json(503, { error: "invalid-cohost-record" });
        }
        activeCohosts.set(row.room_id, row.cohost_user_id);
      }
      const token = await serverToken(secret);
      const cids = [...allowed.keys()];
      const counts: Record<string, number> = {};
      // Bounded batches; no per-room join, no user token or secret returned.
      const batches: string[][] = [];
      for (let i = 0; i < cids.length; i += 25) batches.push(cids.slice(i, i + 25));
      await Promise.all(batches.map(async (batch) => {
        try {
          const endpoint = new URL("https://video.stream-io-api.com/api/v2/video/calls");
          endpoint.searchParams.set("api_key", key);
          const response = await transport(endpoint, {
            method: "POST",
            headers: { Authorization: token, "stream-auth-type": "jwt", "Content-Type": "application/json" },
            body: JSON.stringify({ filter_conditions: { cid: { $in: batch }, ongoing: { $eq: true }, backstage: { $eq: false } }, limit: batch.length }),
            signal: AbortSignal.timeout(2500),
          });
          if (!response.ok) return;
          const payload = await response.json();
          if (!Array.isArray(payload.calls)) return;
          for (const item of payload.calls) {
            const call = item?.call;
            if (!batch.includes(call?.cid)) continue;
            const room = allowed.get(call.cid);
            if (!room) continue;
            const count = viewerCount(call, room.hostId, activeCohosts.get(room.roomId));
            if (count !== null) counts[room.roomId] = count;
          }
        } catch {
          // A provider failure must not fabricate zero or block room discovery.
        }
      }));
      return json(200, { counts });
    } catch {
      return json(503, { error: "counts-unavailable" });
    }
  };
}
