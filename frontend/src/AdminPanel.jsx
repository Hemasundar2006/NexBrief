import {useCallback, useEffect, useMemo, useState} from 'react';
import {Activity, ArrowRight, BriefcaseBusiness, Check, Clock3, FileText, LockKeyhole, Plus, Search, ShieldCheck, UserRound, Users, WalletCards, X} from 'lucide-react';
import {api} from './api';
import {initials, money} from './workspaceUtils';
import {previewAudit, previewPermissionCatalog, previewRoles, previewTeam} from './adminPreview';
import './admin.css';
import { PageSkeleton } from './SkeletonLoader';

const serviceNames={'web-developer':'Web developer','video-editor':'Video editor','custom-service':'Custom service'};
const permissionNames={
 'leads:read':'View leads','leads:write':'Create and edit leads','pipeline:read':'View pipeline and activity','pipeline:write':'Update pipeline','outreach:generate':'Create AI drafts',
 'proposals:read':'View proposals','proposals:write':'Create and update proposals','payments:read':'View and record payment status','team:read':'View team',
 'team:manage':'Manage team','roles:manage':'Manage roles','audit:read':'View audit log','workspace:manage':'Manage workspace',
};
const displayDate=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Never';
const roleName=(roles,key)=>roles.find(role=>role.key===key)?.name||key||'Unknown role';

export default function AdminPanel({view='Admin overview',previewMode=false,leads=[],proposals=[],onNavigate=()=>{}}){
 const[users,setUsers]=useState([]),[roles,setRoles]=useState([]),[catalog,setCatalog]=useState([]),[events,setEvents]=useState([]);
 const[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const[selectedUserId,setSelectedUserId]=useState(''),[selectedRoleKey,setSelectedRoleKey]=useState(''),[selectedEventId,setSelectedEventId]=useState('');
 const[showCreate,setShowCreate]=useState(false),[editingRole,setEditingRole]=useState(null),[permissions,setPermissions]=useState([]),[query,setQuery]=useState('');

 const load=useCallback(async()=>{
  setLoading(true);setError('');
  if(previewMode){setUsers(previewTeam);setRoles(previewRoles);setCatalog(previewPermissionCatalog);setEvents(previewAudit);setLoading(false);return;}
  try{
   const[team,roleResult,audit]=await Promise.all([api('/admin/users'),api('/admin/roles'),api('/admin/audit?limit=200')]);
   setUsers(team.data||[]);setRoles(roleResult.data||[]);setCatalog(roleResult.permissionCatalog||[]);setEvents(audit.data||[]);
  }catch(problem){setError(problem.message||'Admin data could not be loaded.');}
  finally{setLoading(false);}
 },[previewMode]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{setQuery('');setError('');setNotice('')},[view]);

 const selectedUser=users.find(item=>item.id===selectedUserId)||users[0];
 const selectedRole=roles.find(item=>item.key===selectedRoleKey)||roles[0];
 const filteredEvents=useMemo(()=>events.filter(item=>`${item.action} ${item.entityType||''} ${users.find(user=>user.id===String(item.actorId))?.name||''}`.toLowerCase().includes(query.toLowerCase())),[events,users,query]);
 const selectedEvent=filteredEvents.find(item=>item._id===selectedEventId)||filteredEvents[0];
 const activeCount=users.filter(item=>item.status==='active').length;
 const customCount=roles.filter(item=>!item.builtIn).length;
 const memberCount=users.filter(item=>item.accountType==='member').length;

 async function addUser(event){event.preventDefault();if(previewMode)return;const form=event.currentTarget;setBusy(true);setError('');try{const data=Object.fromEntries(new FormData(form));await api('/admin/users',{method:'POST',body:JSON.stringify(data)});form.reset();setShowCreate(false);setNotice('Team account created. Share the temporary password securely.');await load();}catch(problem){setError(problem.message)}finally{setBusy(false)}}
 async function updateUser(id,changes){if(previewMode)return;if(changes.status==='suspended'&&!window.confirm('Suspend this account? The member will lose workspace access.'))return;setBusy(true);setError('');try{await api(`/admin/users/${id}`,{method:'PATCH',body:JSON.stringify(changes)});setNotice('Team member updated.');await load();}catch(problem){setError(problem.message)}finally{setBusy(false)}}
 async function saveRole(event){event.preventDefault();if(previewMode)return;setBusy(true);setError('');const data=Object.fromEntries(new FormData(event.currentTarget));const creating=editingRole?.new;const body={name:data.name,description:data.description,permissions};if(creating)body.key=data.key;try{await api(creating?'/admin/roles':`/admin/roles/${encodeURIComponent(editingRole.key)}`,{method:creating?'POST':'PATCH',body:JSON.stringify(body)});setNotice(creating?'Role created.':'Role updated.');setEditingRole(null);setPermissions([]);setSelectedRoleKey(editingRole?.key||data.key);await load();}catch(problem){setError(problem.message)}finally{setBusy(false)}}
 async function removeRole(role){if(previewMode||role.builtIn)return;if(!window.confirm(`Remove “${role.name}”? Members must be moved to another role first.`))return;setBusy(true);setError('');try{await api(`/admin/roles/${encodeURIComponent(role.key)}`,{method:'DELETE'});setSelectedRoleKey('');setNotice('Role removed.');await load();}catch(problem){setError(problem.message)}finally{setBusy(false)}}
 function beginRoleEdit(role){setEditingRole(role);setPermissions(role.permissions||[])}

 return <div className="admin-panel">
  {error&&<div className="admin-message is-error" role="alert">{error}<button onClick={()=>setError('')} aria-label="Dismiss error"><X size={15}/></button></div>}
  {notice&&<div className="admin-message" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss message"><X size={15}/></button></div>}
  {loading?<PageSkeleton cards={4} rows={4}/>:<>
   {view==='Admin overview'&&<>
    <section className="admin-summary-grid" aria-label="Admin summary">
     <Summary Icon={Users} label="Team members" value={`${memberCount} / 4`} note={`${activeCount} active accounts`}/>
     <Summary Icon={ShieldCheck} label="Access roles" value={roles.length} note={`${customCount} custom`}/>
     <Summary Icon={BriefcaseBusiness} label="Workspace leads" value={leads.length} note={`${proposals.length} proposals tracked`}/>
     <Summary Icon={Activity} label="Audit events" value={events.length} note="Latest 200 recorded"/>
    </section>
    <div className="admin-overview-grid">
     <section className="admin-surface"><SectionTitle title="Team access" description="Know who can enter this workspace and what service they handle." action="Manage team" onAction={()=>onNavigate('Team members')}/><div className="admin-person-list">{users.slice(0,5).map(person=><div className="admin-person" key={person.id}><span className="admin-avatar">{initials(person.name)}</span><span><strong>{person.name}</strong><small>{roleName(roles,person.role)} · {serviceNames[person.serviceRole]||'Service not set'}</small></span><span className={`admin-status ${person.status==='active'?'is-active':'is-suspended'}`}>{person.status}</span></div>)}</div></section>
     <section className="admin-surface"><SectionTitle title="Recent changes" description="Administrative and CRM events recorded by the server." action="Open audit log" onAction={()=>onNavigate('Audit log')}/><div className="admin-event-list">{events.slice(0,6).map(item=><div className="admin-event-row" key={item._id}><span className="admin-event-dot"/><span><strong>{humanAction(item.action)}</strong><small>{users.find(user=>user.id===String(item.actorId))?.name||'Workspace member'}</small></span><time>{displayDate(item.createdAt)}</time></div>)}{!events.length&&<EmptyText>No events recorded yet.</EmptyText>}</div></section>
    </div>
    <section className="admin-surface admin-admin-map"><SectionTitle title="What the admin can manage" description="All data here belongs to this workspace."/><div><button onClick={()=>onNavigate('Team members')}><Users size={19}/><strong>Team accounts</strong><span>Create accounts, set service focus, and suspend access.</span><ArrowRight size={16}/></button><button onClick={()=>onNavigate('Roles & access')}><ShieldCheck size={19}/><strong>Roles & permissions</strong><span>Create custom roles and choose what members can use.</span><ArrowRight size={16}/></button><button onClick={()=>onNavigate('Audit log')}><Activity size={19}/><strong>Audit history</strong><span>Review who changed CRM and access records.</span><ArrowRight size={16}/></button><button onClick={()=>onNavigate('Overview')}><BriefcaseBusiness size={19}/><strong>Client work</strong><span>View leads, proposals, and deposit status.</span><ArrowRight size={16}/></button></div></section>
   </>}

   {view==='Team members'&&<>
    <section className="admin-surface"><SectionTitle title="Team directory" description={`${memberCount} of 4 member seats used · ${users.length} total accounts including the owner`} action={showCreate?'Close form':memberCount>=4?'Team full':'Add team member'} onAction={()=>memberCount<4||showCreate?setShowCreate(!showCreate):null} actionIcon={showCreate?X:Plus}/>
     {showCreate&&<form className="admin-create-form" onSubmit={addUser}><div className="admin-form-grid"><label>Full name<input name="name" required minLength={2} maxLength={100} placeholder="Alex Morgan"/></label><label>Email address<input name="email" type="email" required placeholder="alex@example.com"/></label><label>Temporary password<input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password"/></label><label>Access role<select name="role" required defaultValue=""><option value="" disabled>Select a role</option>{roles.map(role=><option value={role.key} key={role.key}>{role.name}</option>)}</select></label><label>Service focus<select name="serviceRole" defaultValue="custom-service">{Object.entries(serviceNames).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label></div><p className="admin-helper">Give the new member their temporary password through a secure channel.</p><button className="ws-button ws-primary" disabled={busy||previewMode}>Create account <ArrowRight size={16}/></button></form>}
     <div className="admin-team-layout"><div className="admin-team-list"><div className="admin-team-head"><span>MEMBER</span><span>ROLE</span><span>STATUS</span></div>{users.map(person=><button key={person.id} className={`admin-team-row ${selectedUser?.id===person.id?'is-selected':''}`} onClick={()=>setSelectedUserId(person.id)}><span className="admin-person-name"><span className="admin-avatar">{initials(person.name)}</span><span><strong>{person.name}</strong><small>{person.email}</small></span></span><span>{roleName(roles,person.role)}</span><span className={`admin-status ${person.status==='active'?'is-active':'is-suspended'}`}>{person.status}</span></button>)}{!users.length&&<EmptyText>No team accounts yet.</EmptyText>}</div>
      {selectedUser&&<aside className="admin-detail"><span className="admin-detail-kicker">MEMBER DETAILS</span><div className="admin-detail-person"><span className="admin-avatar is-large">{initials(selectedUser.name)}</span><span><h3>{selectedUser.name}</h3><p>{selectedUser.email}</p></span></div><dl className="admin-detail-facts"><div><dt>Account type</dt><dd>{selectedUser.accountType==='owner'?'Workspace owner':'Team member'}</dd></div><div><dt>Created</dt><dd>{displayDate(selectedUser.createdAt)}</dd></div><div><dt>Last sign in</dt><dd>{displayDate(selectedUser.lastLoginAt)}</dd></div></dl><div className="admin-detail-controls"><label>Access role<select value={selectedUser.role} disabled={busy||previewMode||selectedUser.accountType==='owner'} onChange={event=>updateUser(selectedUser.id,{role:event.target.value})}>{roles.map(role=><option value={role.key} key={role.key}>{role.name}</option>)}</select></label><label>Service focus<select value={selectedUser.serviceRole||'custom-service'} disabled={busy||previewMode||selectedUser.accountType==='owner'} onChange={event=>updateUser(selectedUser.id,{serviceRole:event.target.value})}>{Object.entries(serviceNames).map(([key,name])=><option value={key} key={key}>{name}</option>)}</select></label><label>Account status<select value={selectedUser.status} disabled={busy||previewMode||selectedUser.accountType==='owner'} onChange={event=>updateUser(selectedUser.id,{status:event.target.value})}><option value="active">Active</option><option value="suspended">Suspended</option></select></label></div><div className="admin-granted"><strong>Role permissions</strong><p>{roles.find(role=>role.key===selectedUser.role)?.permissions?.map(permission=>permissionNames[permission]||permission).join(' · ')||'No permissions assigned.'}</p></div></aside>}
     </div>
    </section>
   </>}

   {view==='Roles & access'&&<>
    <section className="admin-surface"><SectionTitle title="Access roles" description="Built-in roles cover web developers, video editors, custom services, and admins." action={editingRole?'Cancel edit':'New role'} onAction={()=>{setEditingRole(editingRole?null:{new:true});setPermissions([])}} actionIcon={editingRole?X:Plus}/>
     <div className="admin-role-layout"><div className="admin-role-list">{roles.map(role=><button key={role.key} className={`admin-role-row ${selectedRole?.key===role.key?'is-selected':''}`} onClick={()=>{setSelectedRoleKey(role.key);setEditingRole(null)}}><span className="admin-role-icon"><ShieldCheck size={18}/></span><span><strong>{role.name}</strong><small>{role.builtIn?'Built in role':'Custom role'} · {role.permissions.length} permissions</small></span><ArrowRight size={16}/></button>)}</div>
      <div className="admin-role-content">{editingRole?<form className="admin-role-form" key={editingRole.key||'new'} onSubmit={saveRole}><span className="admin-detail-kicker">{editingRole.new?'CREATE ROLE':'EDIT ROLE'}</span><h3>{editingRole.new?'New access role':editingRole.name}</h3>{editingRole.new&&<label>Role key<input name="key" required minLength={2} maxLength={80} pattern="[a-z0-9-]+" placeholder="sales-assistant"/></label>}<label>Role name<input name="name" required minLength={2} maxLength={100} defaultValue={editingRole.new?'':editingRole.name}/></label><label>Description<input name="description" maxLength={300} defaultValue={editingRole.new?'':editingRole.description}/></label><fieldset><legend>Allowed actions</legend><div className="admin-permission-grid">{catalog.map(permission=><label key={permission}><input type="checkbox" checked={permissions.includes(permission)} onChange={event=>setPermissions(current=>event.target.checked?[...current,permission]:current.filter(item=>item!==permission))}/>{permissionNames[permission]||permission}</label>)}</div></fieldset><div className="admin-form-actions"><button className="ws-button ws-primary" disabled={busy||previewMode}>{editingRole.new?'Create role':'Save changes'} <ArrowRight size={15}/></button><button type="button" className="ws-button ws-secondary" onClick={()=>setEditingRole(null)}>Cancel</button></div></form>:selectedRole?<div className="admin-role-detail"><span className="admin-detail-kicker">{selectedRole.builtIn?'BUILT IN ROLE':'CUSTOM ROLE'}</span><h3>{selectedRole.name}</h3><p>{selectedRole.description||'No description provided.'}</p><div className="admin-role-tags">{selectedRole.permissions.map(permission=><span key={permission}><Check size={13}/>{permissionNames[permission]||permission}</span>)}</div>{!selectedRole.builtIn&&<div className="admin-form-actions"><button className="ws-button ws-secondary" disabled={previewMode} onClick={()=>beginRoleEdit(selectedRole)}>Edit role</button><button className="ws-button ws-secondary is-danger" disabled={previewMode||busy} onClick={()=>removeRole(selectedRole)}>Remove role</button></div>}</div>:<EmptyText>No roles available.</EmptyText>}</div>
     </div>
    </section>
   </>}

   {view==='Audit log'&&<section className="admin-surface"><SectionTitle title="Audit log" description="Server-recorded changes to this workspace. Showing the latest 200 events." action="Refresh" onAction={load}/><label className="admin-audit-search"><Search size={17}/><input aria-label="Search audit events" placeholder="Search action, target, or team member" value={query} onChange={event=>setQuery(event.target.value)}/></label><div className="admin-audit-layout"><div className="admin-audit-list"><div className="admin-audit-head"><span>ACTION</span><span>MEMBER</span><span>WHEN</span></div>{filteredEvents.map(item=><button key={item._id} className={`admin-audit-row ${selectedEvent?._id===item._id?'is-selected':''}`} onClick={()=>setSelectedEventId(item._id)}><span><strong>{humanAction(item.action)}</strong><small>{item.entityType||'Workspace'} · {item.entityId||'—'}</small></span><span>{users.find(user=>user.id===String(item.actorId))?.name||'Workspace member'}</span><time>{displayDate(item.createdAt)}</time></button>)}{!filteredEvents.length&&<EmptyText>No matching events.</EmptyText>}</div>{selectedEvent&&<aside className="admin-detail"><span className="admin-detail-kicker">EVENT DETAILS</span><h3>{humanAction(selectedEvent.action)}</h3><dl className="admin-detail-facts"><div><dt>Recorded at</dt><dd>{displayDate(selectedEvent.createdAt)}</dd></div><div><dt>Member</dt><dd>{users.find(user=>user.id===String(selectedEvent.actorId))?.name||String(selectedEvent.actorId||'Unknown')}</dd></div><div><dt>Target</dt><dd>{selectedEvent.entityType||'Workspace'} · {selectedEvent.entityId||'—'}</dd></div></dl>{selectedEvent.metadata&&Object.keys(selectedEvent.metadata).length>0&&<div className="admin-granted"><strong>Change details</strong><dl>{Object.entries(selectedEvent.metadata).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{typeof value==='object'?JSON.stringify(value):String(value)}</dd></div>)}</dl></div>}</aside>}</div></section>}
  </>}
 </div>;
}

function Summary({Icon,label,value,note}){return <article className="admin-summary"><span><Icon size={18}/></span><small>{label}</small><strong>{value}</strong><p>{note}</p></article>}
function SectionTitle({title,description,action,onAction,actionIcon:Icon=ArrowRight}){return <header className="admin-section-title"><div><h2>{title}</h2><p>{description}</p></div>{action&&<button className="ws-button ws-secondary" onClick={onAction}>{action}<Icon size={15}/></button>}</header>}
function EmptyText({children}){return <p className="admin-empty">{children}</p>}
function humanAction(value=''){return value.split('.').map(part=>part.charAt(0).toUpperCase()+part.slice(1)).join(' · ')||'Workspace event'}
