import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createViewerCountHandler } from "./handler.ts";

Deno.serve(createViewerCountHandler((name) => Deno.env.get(name)));
