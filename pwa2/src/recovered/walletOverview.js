import { auth } from '../auth.js';
import { loadWalletOverview as readWallet } from './wallet-read.js';

export const loadWalletOverview=userId=>readWallet(auth,userId);
