// Authenticated account IDs verified against existing owner roles; never use display names.
export const CEO_ACCOUNT_IDS=Object.freeze(['7380401f-ee3a-4d06-a2e9-5248c56c9d6c','f947360f-38dc-4aa4-a68d-099b72522941']);
export const isCeoAccount=id=>CEO_ACCOUNT_IDS.includes(id);
