// Same ceiling as the existing native beta gift RPC and ledger constraint.
export const MAX_GIFT_QUANTITY=100000;
export function giftQuantity(value){
  const n=typeof value==='string'&&/^[1-9]\d*$/.test(value)?Number(value):value;
  return Number.isSafeInteger(n)&&n>=1&&n<=MAX_GIFT_QUANTITY?n:null;
}
export function giftTotal(cost,quantity){
  const n=giftQuantity(quantity);
  if(n===null||!Number.isSafeInteger(cost)||cost<1)return null;
  const total=cost*n;
  return Number.isSafeInteger(total)?total:null;
}
