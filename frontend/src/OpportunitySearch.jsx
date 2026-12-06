import {useEffect,useRef,useState} from 'react';
import {Search,ArrowUpRight,LoaderCircle} from 'lucide-react';
export default function OpportunitySearch({video}){
 const [query,setQuery]=useState('');
 const [searching,setSearching]=useState(false);
 const searchTimer=useRef(null);
 useEffect(()=>()=>window.clearTimeout(searchTimer.current),[]);
 const items=video?[['Studio North','YouTube editing','$1,800'],['Daily Frame','Short-form video','$900'],['Bright Stories','Podcast editing','$2,400']]:[['Bright Dental','Website redesign','$3,500'],['Oak & Pine','Portfolio website','$5,200'],['Northstar Fitness','Landing page','$1,800']];
 const results=items.filter(x=>x.join(' ').toLowerCase().includes(query.toLowerCase()));
 const submitSearch=e=>{
  e.preventDefault();
  if(searching)return;
  setSearching(true);
  searchTimer.current=window.setTimeout(()=>{
   setSearching(false);
   document.getElementById('opportunity-results')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'center'});
  },450);
 };
 return <div className="opportunity-search"><form onSubmit={submitSearch} aria-busy={searching}><Search size={20}/><input aria-label="Search sample opportunities" value={query} onChange={e=>setQuery(e.target.value)} placeholder={video?'Try “YouTube editing”':'Try “website redesign”'}/><button type="submit" disabled={searching}>{searching?<><LoaderCircle className="opportunity-search-spinner" size={16} aria-hidden="true"/>Finding…</>:'Find opportunities'}{!searching&&<ArrowUpRight size={17}/>}</button></form><div className="search-meta"><span><i/> Explore a sample pipeline</span><span role="status" aria-live="polite">{searching?'Checking sample matches…':`${results.length} matching opportunities`}</span></div><div id="opportunity-results" className="opportunity-results">{results.map(([name,service,value])=><a href="/app" key={name}><span className="opportunity-avatar">{name.split(' ').map(x=>x[0]).join('')}</span><div><b>{name}</b><small>{service}</small></div><strong>{value}</strong><ArrowUpRight size={15}/></a>)}{!results.length&&<p>No matches in this demo. Try a different service.</p>}</div><small className="sample-note">Sample data · Search filters these examples, not a live lead database</small></div>
}
