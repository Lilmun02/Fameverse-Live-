import test from 'node:test';
import {buildRecipientAccount,buildRecipientOnboardingLink} from './stripe-us-payout-v2-recipient.mjs';
const actor="00000000-0000-4000-8000-000000000001";
const args={"actor":"00000000-0000-4000-8000-000000000001","email":"creator@example.com","approvedResponsibilities":{"fees_collector":"application","losses_collector":"application"}};
test('v2 contract 1',()=>{const v=buildRecipientAccount(args);if(v.path!=="/v2/core/accounts"||"type" in v.body||!v.body.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested)throw Error("v2 payload mismatch")});
test('v2 contract 2',()=>{let blocked=false;try{buildRecipientAccount({...args,approvedResponsibilities:{fees_collector:"application",losses_collector:"stripe"}})}catch{blocked=true}if(!blocked)throw Error("Unsupported risk combination accepted")});
test('v2 contract 3',()=>{let blocked=false;try{buildRecipientAccount({...args,approvedResponsibilities:undefined})}catch{blocked=true}if(!blocked)throw Error("No explicit approval gate")});
test('v2 contract 4',()=>{const v=buildRecipientOnboardingLink({account:"acct_TESTFIXTURE",returnUrl:"https://fameverse-pwa.vercel.app/",refreshUrl:"https://fameverse-pwa.vercel.app/?payout=retry"});if(v.path!=="/v2/core/account_links"||v.body.use_case.account_onboarding.configurations[0]!=="recipient")throw Error("Link format mismatch")});
test('v2 contract 5',()=>{let blocked=false;try{buildRecipientOnboardingLink({account:"acct_TESTFIXTURE",returnUrl:"https://example.com",refreshUrl:"https://fameverse-pwa.vercel.app/"})}catch{blocked=true}if(!blocked)throw Error("External redirect accepted")});
