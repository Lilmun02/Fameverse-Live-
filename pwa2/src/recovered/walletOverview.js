import { auth } from '../auth.js';
import { loadWalletOverview as readWallet } from './wallet-read.js';

export const loadWalletOverview=(userId,options)=>readWallet(auth,userId,options);
