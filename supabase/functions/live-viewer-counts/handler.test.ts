import assert from "node:assert/strict";
import { createViewerCountHandler } from "./handler.ts";

const roomId = "11111111-1111-4111-8111-111111111111";
const foreignRoom = "22222222-2222-4222-8222-222222222222";
const hostId = "host-fixture";
const viewerId = "viewer-fixture";
const cid = "livestream:fv_" + roomId;
const settings: Record<string, string> = {
  SUPABASE_URL: "https://fixture.supabase.co",
  SUPABASE_ANON_KEY: "public-test-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-test-key",
  STREAM_API_KEY: "stream-test-key",
  STREAM_API_SECRET: "stream-test-secret",
};
const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

function fixture(options: { invalidAuth?: boolean; emptyRooms?: boolean; cohostFailure?: boolean; providerFailure?: boolean } = {}) {
  const requests: string[] = [];
  const transport: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    requests.push(url.pathname);
    if (url.pathname === "/auth/v1/user") {
      assert.equal(request.headers.get("Authorization"), "Bearer fixture-token");
      return options.invalidAuth ? reply({ message: "unauthorized" }, 401) : reply({ id: viewerId, aud: "authenticated", role: "authenticated" });
    }
    if (url.pathname === "/rest/v1/rpc/get_active_live_rooms_v2") {
      assert.equal(request.headers.get("Authorization"), "Bearer fixture-token");
      const params = await request.json();
      assert.equal(params.p_exclude_user_id, viewerId);
      assert.equal(params.p_limit, 100);
      return reply(options.emptyRooms ? [] : [{ room_id: roomId, host_user_id: hostId }]);
    }
    if (url.pathname === "/rest/v1/live_room_cohosts") {
      assert.equal(request.headers.get("Authorization"), "Bearer service-test-key");
      assert.equal(url.searchParams.get("room_id"), "in.(" + roomId + ")");
      assert.equal(url.searchParams.get("activated_at"), "not.is.null");
      return options.cohostFailure ? reply({ message: "unavailable" }, 500) : reply([]);
    }
    if (url.hostname === "video.stream-io-api.com" && url.pathname === "/api/v2/video/calls") {
      assert.equal(url.searchParams.get("api_key"), "stream-test-key");
      assert.equal(request.headers.get("stream-auth-type"), "jwt");
      const jwt = request.headers.get("Authorization")!.split(".");
      assert.equal(jwt.length, 3);
      const claims = JSON.parse(atob(jwt[1].replaceAll("-", "+").replaceAll("_", "/")));
      assert.equal(claims.server, true);
      assert.deepEqual((await request.json()).filter_conditions, {
        cid: { $in: [cid] }, ongoing: { $eq: true }, backstage: { $eq: false },
      });
      if (options.providerFailure) return reply({}, 502);
      const call = {
        cid, type: "livestream", backstage: false, created_by: { id: hostId },
        current_session_id: "active-session", session: {
          id: "active-session", participants_count_by_role: { host: 1, user: 3 },
          anonymous_participant_count: 0,
        },
      };
      return reply({ calls: [{ call }, { call: { ...call, cid: "livestream:fv_" + foreignRoom } }] });
    }
    throw new Error("Unexpected outbound request: " + url.pathname);
  };
  return { requests, handler: createViewerCountHandler((key) => settings[key], transport) };
}
function request(auth = true, method = "POST") {
  return new Request("https://fixture.supabase.co/functions/v1/live-viewer-counts", {
    method, headers: auth ? { Authorization: "Bearer fixture-token" } : {},
    body: method === "POST" ? JSON.stringify({ room_id: foreignRoom }) : undefined,
  });
}
Deno.test("authenticated endpoint only returns counts for discovered rooms", async () => {
  const { handler, requests } = fixture();
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await response.json(), { counts: { [roomId]: 3 } });
  assert.equal(requests.length, 4);
});
Deno.test("missing or invalid authentication never reaches privileged queries", async () => {
  const { handler, requests } = fixture({ invalidAuth: true });
  assert.equal((await handler(request(false))).status, 401);
  assert.deepEqual(requests, []);
  assert.equal((await handler(request())).status, 401);
  assert.deepEqual(requests, ["/auth/v1/user"]);
});
Deno.test("empty discovery avoids privileged and provider traffic", async () => {
  const { handler, requests } = fixture({ emptyRooms: true });
  assert.deepEqual(await (await handler(request())).json(), { counts: {} });
  assert.equal(requests.length, 2);
});
Deno.test("co-host read failure cannot emit a misleading count", async () => {
  const { handler, requests } = fixture({ cohostFailure: true });
  const result = await handler(request());
  assert.equal(result.status, 503);
  assert.equal(requests.length, 3);
});
Deno.test("provider failure is unknown rather than a fabricated zero", async () => {
  const { handler } = fixture({ providerFailure: true });
  const result = await handler(request());
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { counts: {} });
});
Deno.test("unsupported method makes no upstream request", async () => {
  const { handler, requests } = fixture();
  assert.equal((await handler(request(true, "GET"))).status, 405);
  assert.deepEqual(requests, []);
});
