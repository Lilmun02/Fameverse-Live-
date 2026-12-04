import {describe,it,expect,vi} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import FeedHome from '../../src/components/home/FeedHome.jsx'
import DiscoverScreen from '../../src/components/discover/DiscoverScreen.jsx'
vi.mock('../../src/services/supabase.js',()=>({supabase:{}}))
const feed={rooms:[],ranks:[],ready:true,ranksReady:true}
const followNetwork={followers:[],following:[]}
describe('real community screens',()=>{
 it('opens Home on live feed and offers Following and Stories without inventing streams',()=>{
   const html=renderToStaticMarkup(<FeedHome feed={feed} followNetwork={followNetwork}/>)
   for(const label of ['FAMEVERSE','Live feed','Following','Stories','Nobody is live right now.'])expect(html).toContain(label)
 })
 it('lists every supplied creator, suppresses self-follow, and puts ranks before search',()=>{
   const creators=Array.from({length:15},(_,i)=>({id:String(i),displayName:'Fixture '+i,followerCount:null}))
   const html=renderToStaticMarkup(<DiscoverScreen feed={feed} currentProfile={{id:'0'}} followNetwork={followNetwork} creatorDiscovery={{creators}}/>)
   expect(html).toContain('Fixture 14')
   expect(html.match(/>Follow<\/button>/g)).toHaveLength(15) // one tab plus fourteen actions
   expect(html).toContain('>Ranks</span>')
   expect(html.indexOf('>Ranks</span>')).toBeLessThan(html.indexOf('Search creators or live titles'))
   expect(html).toContain('aria-haspopup="dialog"')
   expect(html).not.toContain('fv-rank-strip')
 })
})
