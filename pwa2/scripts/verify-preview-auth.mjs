import {publicAuthConfig} from '../src/config.mjs';

// Vercel previews must not ship an application that cannot even show its sign-in form.
// The same public-config validator is used by the app. Never log credentials.
if(process.env.VERCEL_ENV==='preview'&&!publicAuthConfig(process.env)){
  console.error('PWA2 preview blocked: valid VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required.');
  process.exitCode=1;
}
