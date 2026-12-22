// Private account updates. User-entered text is always rendered as text nodes.
(() => {
  'use strict';
  const panel=document.getElementById('safety');
  const list=document.getElementById('safetyUpdates');
  const status=document.getElementById('safetyStatus');
  const report=document.getElementById('playerReport');
  const areas={site:'Site-wide',user:'Community',forum:'Forum',arcade:'Arcade',archive:'Archive',minecraft:'Minecraft'};
  const names={kick:'Kick',warn:'Warning',mute:'Mute',ban:'Ban'};
  const stamp=t=>new Date(t*1000).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
  const node=(tag,text)=>{
    const el=document.createElement(tag);
    if (text) el.textContent=text;
    return el;
  };
  let serial=0;
  async function api(body, path='me') {
    const res=await fetch('/api/safety/'+path,{method:body?'POST':'GET',cache:'no-store',
      headers:body?{'Content-Type':'application/json','X-Cartofia-Safety':'1'}:{},
      body:body?JSON.stringify(body):undefined});
    const json=await res.json();
    if(!res.ok)throw Error(json.error||'Unable to load account safety.');
    return json;
  }
  function submit(form, payload) {
    form.onsubmit=async event=>{
      event.preventDefault();
      const send=form.querySelector('button');
      if (send.disabled)return;
      send.disabled=true;
      status.textContent='Sending…';
      try {
        await api({...payload,...Object.fromEntries(new FormData(form))});
        form.reset();
        form.closest('details').open=false;
        status.textContent=payload.action==='report'?'Report sent to staff.':'Appeal sent for review.';
        await refresh();
      } catch(err){status.textContent=err.message;}
      finally {send.disabled=false;status.scrollIntoView({block:'nearest'});}
    };
  }
  function notice(item){
    const card=node('article');
    card.append(node('strong',areas[item.scope]+' · '+names[item.kind]+' #'+item.id),
      node('small',stamp(item.created)),node('p',item.reason));
    if(item.lifted)card.append(node('p','Lifted '+stamp(item.lifted)+' · '+item.lift_reason));
    else if(item.active)card.append(node('b',item.expires?'Active until '+stamp(item.expires):'Active until lifted'));
    else if(item.expires)card.append(node('small','Expired '+stamp(item.expires)));
    if(item.appeal){
      card.append(node('p','Your appeal · '+item.appeal));
      if (!item.decision)card.append(node('b','Waiting for staff review'));
      else if(!item.lifted || item.decision!=='accept')
        card.append(node('p',(item.decision==='accept'?'Appeal accepted':'Appeal declined')+' · '+item.response));
    } else if(!item.lifted && (!item.expires || item.active)){
      const detail=node('details'), form=node('form');
      const field=node('input');
      field.name='message'; field.required=true; field.minLength=8; field.maxLength=600;
      field.placeholder='What should staff reconsider?';
      field.setAttribute('aria-label','Appeal for case '+item.id);
      const send=node('button','Send appeal');
      send.className='btn btn-coral btn-sm';
      form.append(field,send);
      detail.append(node('summary','Appeal this decision'),node('small','One appeal per case. Include relevant context in 8–600 characters.'),form);
      submit(form,{action:'appeal',case:item.id});
      card.append(detail);
    }
    return card;
  }
  async function refresh(){
    const v=++serial;
    try{
      const data=await api();
      if(v!==serial)return;
      list.replaceChildren(...data.items.map(notice));
      if(!data.items.length)list.append(node('small','No warnings or restrictions on your account.'));
      report.hidden=data.items.some(i=>i.active && i.scope==='site');
    }catch(err){if(v===serial)list.replaceChildren(node('p',err.message));}
  }
  function focus(){
    if(location.hash!=='#safety')return;
    const name=new URLSearchParams(location.search).get('report');
    if(name){
      report.open=true;
      report.querySelector('[name=player]').value=name;
    }
    (report.open ? report : panel).scrollIntoView({behavior:'instant',block:report.open?'center':'start'});
  }
  submit(report.querySelector('form'),{action:'report'});
  addEventListener('hashchange',()=>{if(location.hash==='#safety')refresh().then(focus);});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){serial++;list.replaceChildren();}
    else refresh();
  });
  const sessions=document.getElementById('ownSessions');
  const devices=document.getElementById('personalDevices');
  const message=document.getElementById('deviceStatus');
  const date=t=>new Date(t).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
  let requestId=0;
  function deviceCard(d){
    const card=node('article');
    card.append(node('strong',d.device),node('small','Last used '+date(d.last_used)),
      node('small','Signed in '+date(d.created)),node('small','Expires '+date(d.expires)));
    if(d.current){
      card.prepend(node('b','This browser'));
      return card;
    }
    const end=node('button','Sign out');
    end.className='btn btn-ghost btn-sm';
    end.type='button';
    end.setAttribute('aria-label','Sign out '+d.device+' last used '+date(d.last_used));
    end.onclick=()=>{
      const confirm=node('div');
      const yes=node('button','Sign out session'), back=node('button','Cancel');
      yes.className='btn btn-danger-soft btn-sm';
      back.className='btn btn-ghost btn-sm';
      confirm.append(node('p','Close this session and any games using it?'),yes,back);
      back.onclick=()=>{confirm.replaceWith(end);end.focus();};
      yes.onclick=async()=>{
        const v=requestId;
        yes.disabled=back.disabled=true;
        try{
          await api({ref:d.ref},'sessions');
          if(v!==requestId)return;
          message.textContent='Session signed out.';
          card.remove();
        }catch(err){
          if(v!==requestId)return;
          message.textContent=err.message;
          confirm.replaceWith(end);
        }
      };
      end.replaceWith(confirm);
      back.focus();
    };
    card.append(end);
    return card;
  }
  async function loadDevices(){
    const v=++requestId;
    devices.replaceChildren();
    message.textContent='';
    if(!sessions.open || document.hidden)return;
    message.textContent='Loading sessions…';
    try{
      const data=await api(null,'sessions');
      if(requestId!==v)return;
      devices.replaceChildren(...data.devices.map(deviceCard));
      message.textContent='';
    }catch(err){
      if(requestId===v)message.textContent=err.message;
    }
  }
  sessions.addEventListener('toggle',loadDevices);
  document.addEventListener('visibilitychange',loadDevices);
  addEventListener('pagehide',()=>{sessions.open=false;requestId++;devices.replaceChildren();});
  const dash=document.getElementById('dashView');
  const ready=new MutationObserver(start);
  function start() {
    if (dash.classList.contains('acct-hidden'))return;
    ready.disconnect();
    refresh().then(focus);
  }
  ready.observe(dash,{attributes:true,attributeFilter:['class']});
  start();
})();
