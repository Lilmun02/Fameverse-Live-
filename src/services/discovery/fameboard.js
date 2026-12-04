import {supabase} from '../supabase.js'

export async function readFameboard(kind,period,signal){
  if(!['supporters','pulse','creators'].includes(kind)||!['24h','7d'].includes(period))throw Error('Unknown Fameboard selection')
  const {data,error}=await supabase.rpc('get_fameverse_rankings_v2',{p_kind:kind,p_window:period,p_limit:100}).abortSignal(signal)
  if(error||!Array.isArray(data))throw Error('Fameboard could not refresh right now.')
  return data
}
