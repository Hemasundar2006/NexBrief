import {useId, useState} from 'react';
import certificateLogo from './certificate-logo.jpeg?inline';
import certificateSignature from './certificate-signature.png?inline';
import {createPortal} from 'react-dom';
import {QRCodeSVG} from 'qrcode.react';
import {api} from './api.js';
import './adminCertificate.css';

const blank = () => ({
  recipient:'', internshipRole:'', startDate:'', endDate:'',
  issueDate:new Date().toLocaleDateString('sv-SE'), udyam:'',
  signer:'Hemasundar Maroti', role:'Proprietor / Authorized Signatory'
});

export function dateLabel(value) {
  return value ? new Date(value).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}) : '[DD MMM YYYY]';
}

function Line({x=445,y,size=15,width=780,children,anchor='middle',...attrs}) {
  const length = String(children).length;
  const fit = length * size * .58 > width ? {textLength:width,lengthAdjust:'spacingAndGlyphs'} : {};
  return <text x={x} y={y} fontSize={size} textAnchor={anchor} {...fit} {...attrs}>{children}</text>;
}

export function InternshipCertificate({record:r,url}) {
  const logoClip = useId();
  const ink='#171717', gold='#a37d39';
  const field=(x,y,width,label,value)=> <g>
    <Line x={x} y={y} anchor="start" size={10} letterSpacing="1" fill="#655331">{label}</Line>
    <Line x={x} y={y+19} anchor="start" size={13} width={width} fontWeight="600">{value}</Line>
  </g>;
  return <svg viewBox="0 0 890 629" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="NexBrief internship certificate" fontFamily="Arial, sans-serif" fill={ink}>
    <rect width="890" height="629" fill="white"/>
    <rect x="16" y="16" width="858" height="597" fill="none" stroke={ink}/>
    <rect x="22" y="22" width="846" height="585" fill="none" stroke="#d4bf99"/>
    {[0,180].map(angle=><g key={angle} transform={`rotate(${angle} 445 314.5)`}>
      <path d="M0 0H143L0 119Z"/>
      <path d="M0 125L150 0H164L0 137Z" fill={gold}/>
    </g>)}
    <clipPath id={logoClip}><circle cx="445" cy="71" r="44"/></clipPath>
    <image href={certificateLogo} x="386.4" y="20.8" width="104" height="104" clipPath={`url(#${logoClip})`}/>
    <path d="M300 127H345M545 127H590M64 447H826M343 521H547" stroke={gold}/>
    <Line y={131} size={11} letterSpacing="2" fill="#795921">INTERNSHIP PROGRAM</Line>
    <Line y={185} size={45} fontFamily="Georgia,serif">Certificate of Completion</Line>
    <Line y={217} size={15} fill="#555">This is to certify that</Line>
    <Line y={264} size={r.recipient.length>32?28:39} width={720} fontFamily="Georgia,serif" fontStyle="italic" fill="#876326">{r.recipient||'[Student Full Name]'}</Line>
    <Line y={301}>has successfully completed an internship with NexBrief in the role of</Line>
    <Line y={332} size={21} width={700} fontWeight="600">{r.internshipRole||'[Internship Role]'}</Line>
    {field(268,362,174,'START DATE',dateLabel(r.startDate))}
    {field(508,362,174,'END DATE',dateLabel(r.endDate))}
    <Line y={417} size={13} fill="#555">We recognize their commitment to learning and their contributions throughout the program.</Line>
    {field(64,470,252,'CERTIFICATE ID',r.certificateId||'[Assigned on issue]')}
    {field(64,522,252,'UDYAM REGISTRATION NO.',r.udyam||'[Actual Udyam Number]')}
    <Line x={445} y={470} size={10} letterSpacing="1" fill="#655331">AUTHORIZED SIGNATURE</Line>
    <image href={certificateSignature} x="355" y="472" width="180" height="50" preserveAspectRatio="xMidYMid meet"/>
    <path d="M343 528H547" stroke={ink}/>
    <Line x={445} y={547} width={205} size={14} fontWeight="600">{r.signer}</Line>
    <Line x={445} y={563} width={205} size={11}>{r.role}</Line>
    {field(584,470,132,'DATE OF ISSUE',dateLabel(r.issueDate))}
    {field(584,522,132,'VERIFICATION',url?'Scan QR code':'Draft')}
    {url && <a href={url} target="_blank" rel="noreferrer" aria-label="Scan to verify this certificate"><QRCodeSVG value={url} x={726} y={458} size={100} marginSize={4} bgColor="#ffffff" fgColor="#171717"/></a>}
    <a href={url||undefined}><Line y={576} width={640} size={11}>{url||'nexbrief.in · Verification link available after issuance'}</Line></a>
    <Line y={594} size={10} fill="#555">Valid only after authorized issuance and confirmation against the issuer’s records.</Line>
  </svg>;
}

export default function AdminCertificateGenerator({preview=false}) {
  const [form,setForm]=useState(blank);
  const [saved,setSaved]=useState(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const url=saved ? window.location.origin+'/verify-certificate/'+saved.certificateId : '';
  async function submit(event){
    event.preventDefault();
    if(preview||busy||saved)return;
    setBusy(true);
    setMessage('');
    try {
      const result=await api('/platform/certificates',{method:'POST',body:JSON.stringify(form)});
      setSaved(result.data);
      setMessage('Certificate issued. Keep a PDF copy before starting another.');
    } catch(error){setMessage(error.message);}
    finally{setBusy(false);}
  }
  function input(key,label,maxLength,props={}){
    return <label>{label}<input required maxLength={maxLength} value={form[key]} {...props}
      onChange={e=>setForm({...form,[key]:key==='udyam'?e.target.value.toUpperCase():e.target.value})}/></label>;
  }
  const certificate=<InternshipCertificate record={saved||form} url={url}/>;
  return <section className="admin-certificate-page">
    <h1>Internship certificates</h1>
    <div className="certificate-layout">
      <form onSubmit={submit}>
        <fieldset disabled={busy||!!saved}>
          {input('recipient','Student full name',60)}
          {input('internshipRole','Internship role',55)}
          {input('startDate','Start date',undefined,{type:'date',max:form.endDate})}
          {input('endDate','End date',undefined,{type:'date',min:form.startDate,max:form.issueDate})}
          {input('issueDate','Date of issue',undefined,{type:'date',min:form.endDate})}
          {input('udyam','Udyam registration number',19,{pattern:'UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}',placeholder:'UDYAM-XX-00-0000000'})}
          {input('signer','Signatory name',44)}
          {input('role','Designation',44)}
        </fieldset>
        {!saved&&<><p>Anyone with the verification link can view these details. Check them before issuing.</p>
          <button disabled={preview||busy}>{busy?'Issuing…':'Issue certificate'}</button></>}
      </form>
      <div>{certificate}
        <p role="status">{message||'Draft preview · ID and QR appear after issuance.'}</p>
        {saved&&<div className="certificate-actions">
          <button onClick={()=>window.print()}>Print / Save PDF</button>
          <button onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage('Verification link copied.');}catch{setMessage(url);}}}>Copy verification link</button>
          <button onClick={()=>{setForm({...blank(),udyam:saved.udyam,signer:saved.signer,role:saved.role});setSaved(null);setMessage('');}}>New certificate</button>
        </div>}
      </div>
    </div>
    {saved&&createPortal(<div className="nb-print-certificate">{certificate}</div>,document.body)}
  </section>;
}
