import {useEffect,useState} from 'react';
import {api} from './api.js';
import './certificateVerification.css';

export default function CertificateVerificationPage(){
  const id=window.location.pathname.split('/').filter(Boolean).pop();
  const [state,setState]=useState({});
  useEffect(()=>{
    api('/public/certificates/'+id,{skipAuth:true,skipAuthRefresh:true})
      .then(result=>setState({data:result.data}))
      .catch(error=>setState({error:error.status===404?'Certificate not found':'Unable to verify right now. Please try again.'}));
  },[id]);
  const c=state.data;
  if(!c)return <main className="certificate-verification"><p>{state.error||'Checking certificate…'}</p></main>;
  const rows=[
    ['Certificate',c.title],['Achievement',c.achievement],
    ['Start date',c.startDate],['End date',c.endDate],
    ['Issued',c.issueDate.slice(0,10)],['Certificate ID',c.certificateId],
    ['Udyam number',c.udyam],['Signatory',c.signer+' · '+c.role]
  ];
  return <main className="certificate-verification">
      <div className={'verification-card '+c.status} style={{overflowWrap:'anywhere'}}>
      <span className="verification-brand">NEXBRIEF · INTERNSHIP PROGRAM</span>
      <h1>{c.status==='active'?'Certificate verified':'Certificate revoked'}</h1>
      <p className="verification-recipient">{c.recipient}</p>
      <div className="verification-detail">{rows.filter(([,v])=>v).flatMap(([label,value])=>[
        <span key={label}>{label}</span>,<strong key={label+'Value'}>{value}</strong>
      ])}</div>
    </div>
  </main>;
}
