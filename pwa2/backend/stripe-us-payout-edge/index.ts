import {createLivePayoutEndpoint} from '../stripe-us-payout-endpoint.mjs';
Deno.serve(createLivePayoutEndpoint(Deno.env.toObject()));
