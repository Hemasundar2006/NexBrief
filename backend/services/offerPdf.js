import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';
import { buffer } from 'node:stream/consumers';

const asset = name => fileURLToPath(new URL(name,import.meta.url));
export const hiringEmail = 'nexbrief@zohomail.in';
export const indiaDay = () => new Date(Date.now()+19800000).toISOString().slice(0,10);
const date = day => new Date(day).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});

export async function offerPdf(person,v){
  const doc=new PDFDocument({size:'A4',margin:0,info:{
    Title:'Internship Offer Letter',Author:'NexBrief',CreationDate:new Date(v.issued)
  }});
  const w=doc.page.width,h=doc.page.height,x=68,width=w-2*x;
  const reference='NB-INT-'+v.issued.slice(0,4)+'-'+String(person._id).toUpperCase();
  const clean=value=>String(value).replaceAll('₹','INR ').replace(/[\r\n\t ]+/g,' ').trim();
  const rows=[
    ['Subject: Internship offer for '+person.role,true],
    ['Dear '+person.name+','],
    ['We are pleased to offer you the position of '+person.role+' at NexBrief. You will join our '+v.team+' team to work on '+v.project+'.'],
    ['Internship details',true],
    ['Period: '+date(v.start)+' to '+date(v.end)+'\nWork arrangement: '+v.mode+'\nSchedule: '+v.schedule+'\nStipend: '+v.stipend+'\nReporting to: '+v.supervisor],
    [v.responsibilities],
    ['To accept, please email '+hiringEmail+' by '+date(v.deadline)+' (IST). Include your offer reference and confirm that you can start on '+date(v.start)+'.'],
    ['We look forward to working with you.'],
    ['Sincerely,']
  ];
  const contact=[person.name,person.email,person.college,person.course].filter(Boolean).map(clean).join('\n');
  const sender=['Hemasundar Maroti','Founder, NexBrief',hiringEmail,'www.nexbrief.in'].join('\n');
  const text=s=>s.split('\n').map(clean).join('\n');
  // Built-in PDF fonts use WinAnsi. Never issue a signed letter with corrupted glyphs.
  if(/[^\x20-\x7e\u00a0-\u00ff\n‘’“”–—…€]/u.test([contact,...rows.map(([s])=>text(s))].join(' ')))
    throw new Error('Use Latin characters for the PDF and INR for rupee amounts.');
  function frame(){
    doc.polygon([0,0],[150,0],[0,53]).fill('#183eaa');
    doc.polygon([w-88,0],[w,0],[w,24]).fill('#143282');
    doc.polygon([0,h-64],[w,h-1],[w,h],[0,h]).fill('#10276b');
    doc.polygon([220,h-42],[w,h-76],[363,h-25]).fill('#4979fc');
    doc.polygon([363,h-19],[w,h-68],[w,h],[520,h]).fill('#2358ec');
    doc.fillColor('#15171d');
  }
  frame();
  doc.image(asset('./certificate-logo.jpeg'),w-x-56,37,{width:60});
  doc.font('Helvetica-Bold').fontSize(28).text('Internship Offer Letter',x,66);
  doc.font('Helvetica').fontSize(10).text(date(v.issued),x,121);
  doc.fontSize(9).fillColor('#35466a').text(reference,x,138);
  const opts={width:258,lineGap:2};
  doc.fillColor('#16181c').fontSize(11).text(contact,x,160,opts);
  const end=doc.y;
  doc.text(sender,w-x-194,121,{width:194,align:'right',lineGap:3});
  let y=Math.max(end,doc.y)+20;
  const style={width,lineGap:3};
  const setFont=bold=>doc.font(bold?'Helvetica-Bold':'Helvetica').fontSize(bold?12:11.5);
  for(const [value,bold] of rows){
    const body=text(value);
    const height=setFont(bold).heightOfString(body,style);
    const reserve=value==='Sincerely,'?90:bold?38:0;
    if(y+height+reserve>h-82){doc.addPage();frame();y=76;}
    setFont(bold).text(body,x,y,style);
    y=doc.y+11;
  }
  doc.image(asset('./certificate-signature.png'),x-20,y-13,{width:143});
  doc.font('Helvetica-Bold').fontSize(11).text('Hemasundar Maroti',x,y+48);
  doc.font('Helvetica').text('Founder, NexBrief',x,y+63);
  doc.end();
  return buffer(doc);
}
