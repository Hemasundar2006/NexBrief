import {useEffect,useRef,useState} from 'react';
import {api} from './api.js';
import {InternshipCertificate} from './AdminCertificateGenerator.jsx';
import './certificateVerification.css';

export default function CertificateVerificationPage(){
  const id=window.location.pathname.split('/').filter(Boolean).pop();
  const [state,setState]=useState({});
  const certificateRef=useRef(null);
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
  function saveAsPdf(){
    const svg=certificateRef.current?.querySelector('svg');
    if(!svg)return;
    const printWindow=window.open('','_blank','width=1200,height=850');
    if(!printWindow)return;
    printWindow.document.write(`<html><head><title>${c.certificateId}</title><style>@page{size:A4 landscape;margin:0}body{margin:0;display:grid;place-items:center}svg{width:100vw;height:100vh}</style></head><body>${svg.outerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.onload=()=>{printWindow.print();};
  }
  function saveAsImage(){
    const svg=certificateRef.current?.querySelector('svg');
    if(!svg)return;
    const source=new XMLSerializer().serializeToString(svg);
    const image=new Image();
    const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml;charset=utf-8'}));
    image.onload=()=>{
      const canvas=document.createElement('canvas'); canvas.width=1780; canvas.height=1258;
      const context=canvas.getContext('2d'); context.fillStyle='#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(image,0,0,canvas.width,canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(blob=>{if(!blob)return;const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=`${c.certificateId}.png`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);},'image/png');
    };
    image.src=url;
  }
  return <main className="certificate-verification">
      <div className="verification-page-content">
      <div className={'verification-card '+c.status} style={{overflowWrap:'anywhere'}}>
      <span className="verification-brand">NEXBRIEF · INTERNSHIP PROGRAM</span>
      <h1>{c.status==='active'?'Certificate verified':'Certificate revoked'}</h1>
      <p className="verification-recipient">{c.recipient}</p>
      <div className="verification-detail">{rows.filter(([,v])=>v).flatMap(([label,value])=>[
        <span key={label}>{label}</span>,<strong key={label+'Value'}>{value}</strong>
      ])}</div>
      <div className="verification-actions">
        <button type="button" onClick={saveAsPdf}>Save certificate as PDF</button>
        <button type="button" className="verification-secondary" onClick={saveAsImage}>Download certificate image</button>
      </div>
      </div>
      <div className="verification-certificate-preview" ref={certificateRef} aria-label="Certificate preview">
        <InternshipCertificate record={c} url={window.location.href}/>
      </div>
    </div>
  </main>;
}
