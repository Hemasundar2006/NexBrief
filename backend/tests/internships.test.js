import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';

process.env.RESEND_API_KEY='test-only';
process.env.EMAIL_FROM='test@example.com';
process.env.REDIS_URL='';
const {publicInternships,adminInternships,groups,actions,application}=await import('../routes/internships.js');
const student={name:'Test Student',email:'TEST@example.com',phone:'9876543210',college:'Test College',course:'BTech',role:groups.Technical[0],motivation:'I built a web app.',consent:true};
const invite={link:'https://meet.google.com/abc-defg-hij',day:'2099-06-23',time:'15:30',note:'<img src=x>'};
const offer={start:'2099-07-01',end:'2099-08-01',mode:'Remote',stipend:'Test amount',signatory:'Test Founder'};

test('15 roles, input validation and interview links',()=>{
  assert.equal(new Set(Object.values(groups).flat()).size,15);
  for(const change of [{consent:false},{email:'wrong'},{portfolio:'javascript:alert(1)'},{phone:'abcdefg'}])
    assert.equal(application.safeParse({...student,...change}).success,false);
  for(const change of [{day:'2020-01-01'},{link:'https://meet.google.com.example.org/abc-defg-hij'},{time:'25:00'}])
    assert.equal(actions.invite.safeParse({...invite,...change}).success,false);
  assert.equal(actions.offer.safeParse({...offer,end:'2099-05-01'}).success,false);
});

test('HTTP application → invite → shortlist → offer with isolated storage and mail',async t=>{
  const app=express();
  app.use(express.json());
  app.use('/public',publicInternships);
  app.use('/platform',(await import('../routes/platformRoutes.js')).default);
  app.use('/admin',adminInternships);
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const request=global.fetch;
  const call=(path,data)=>request('http://127.0.0.1:'+server.address().port+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
  const id='abcdef123456abcdef123456';
  const route='/admin/'+id+'/';
  const model=mongoose.model('InternshipApplication');
  let row,fail=true;
  const mails=[];
  t.mock.method(global,'fetch',async(url,opts)=>{
    assert.equal(url,'https://api.resend.com/emails');
    if(fail)return Response.json({message:'failed'},{status:500});
    mails.push(JSON.parse(opts.body));
    return Response.json({id:'mock'});
  });
  t.mock.method(mongoose.model('InternshipRoles'),'findById',()=>({lean:()=>null}));
  t.mock.method(model,'create',async data=>{
    if(row)throw Object.assign(new Error(),{code:11000});
    return row={...data,_id:id,status:'Applied'};
  });
  t.mock.method(model,'findById',()=>({lean:()=>row}));
  t.mock.method(model,'findOneAndUpdate',async(filter,update)=>{
    if(filter.status&&row.status!==filter.status||filter.$or&&row.sendingAt)return null;
    Object.assign(row,update.$set);
    if(update.$unset)delete row.sendingAt;
    return row;
  });
  t.mock.method(model,'updateOne',async()=>{delete row.sendingAt;});
  t.mock.method(model,'find',filter=>({sort(){return this},skip(){return this},limit(){return this},lean(){return filter.shortlistedAt&&!row.shortlistedAt?[]:[row]}}));
  t.mock.method(model,'countDocuments',()=>1);
  assert.equal((await call('/platform/internships')).status,401);
  assert.equal((await call('/platform/internships/'+id+'/invite',invite)).status,401);
  assert.equal((await (await call('/public')).json()).data.length,15);
  assert.equal((await call('/public',{...student,role:'Unknown'})).status,400);
  for(let i=0;i<2;i++)assert.equal((await call('/public',student)).status,201);
  assert.equal((await (await call('/admin')).json()).data[0].name,student.name);
  assert.equal((await call(route+'offer',offer)).status,409);
  assert.equal((await call(route+'invite',invite)).status,502);
  assert.equal(row.status,'Applied');
  fail=false;
  assert.equal((await call(route+'invite',invite)).status,200);
  assert.equal((await call(route+'invite',invite)).status,409);
  assert.match(mails[0].html,/Join Google Meet/);
  assert.match(mails[0].text,/15:30 IST/);
  assert.ok(!mails[0].html.includes('<img'));
  assert.equal((await call(route+'shortlist',{completed:false})).status,400);
  assert.equal((await call(route+'shortlist',{completed:true})).status,200);
  assert.equal((await (await call('/admin?shortlist=true')).json()).data[0].role,student.role);
  assert.equal((await call(route+'offer',offer)).status,200);
  assert.equal((await call(route+'offer',offer)).status,409);
  assert.equal(mails.length,2);
  assert.deepEqual(mails[1].to,['test@example.com']);
  assert.ok(mails[1].text.includes(student.role));
  assert.equal(row.status,'Offer sent');

  row=null;
  const manual={name:student.name,email:student.email,role:student.role};
  assert.equal((await call('/platform/internships/manual',manual)).status,401);
  assert.equal((await call('/public',manual)).status,400);
  assert.equal((await call('/admin/manual',{...manual,status:'Shortlisted'})).status,400);
  assert.equal((await call('/admin/manual',{...manual,role:'Closed'})).status,400);
  assert.equal((await call('/admin/manual',manual)).status,201);
  assert.equal(row.source,'email');
  assert.equal((await call('/admin/manual',manual)).status,409);
  assert.equal(mails.length,2);
  const message={subject:'Your résumé',body:'Thanks for sharing <sample>.'};
  assert.equal((await call('/platform/internships/'+id+'/message',message)).status,401);
  assert.equal((await call(route+'message',{...message,to:'other@example.com'})).status,400);
  fail=true;
  assert.equal((await call(route+'message',message)).status,502);
  assert.equal(row.lastMessage,undefined);
  fail=false;
  assert.equal((await call(route+'message',message)).status,200);
  assert.equal(row.lastMessage.subject,message.subject);
  assert.equal(row.status,'Applied');
  assert.deepEqual(mails[2].to,['test@example.com']);
  assert.match(mails[2].html,/&lt;sample&gt;/);
  assert.equal((await call(route+'invite',invite)).status,200);
  assert.equal(row.status,'Invited');
});
