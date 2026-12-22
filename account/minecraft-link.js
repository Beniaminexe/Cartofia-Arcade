(() => {
  'use strict';
  const get=id=>document.getElementById(id);
  const card=get('minecraft'), status=get('mcLinkStatus'), text=get('mcLinkText');
  const button=get('mcLinkButton'), form=get('mcLinkForm'), field=get('mcLinkCode');
  const reset=get('mcLinkReset');
  let pending='';
  function render(data) {
    pending=data.pending||'';
    card.hidden=false;
    field.value='';
    form.hidden=!!data.linked;
    field.hidden=!!pending;
    field.required=!pending;
    reset.hidden=!pending;
    button.textContent=pending?'Finish linking':'Verify code';
    text.textContent=data.linked?'Linked to '+data.name+'.':
      pending?'Check that you are playing as '+pending+'. Only if the Cartofia username in the game is yours, type /cartofialink confirm there. Then finish here.':
      'Sign in to the Minecraft server and type /cartofialink. Enter the private code here within 3 minutes. Keep it secret.';
    status.textContent='';
  }
  async function request(body) {
    button.disabled=reset.disabled=true;
    try {
      const res=await fetch('/api/minecraft/link',{method:body?'POST':'GET',cache:'no-store',
        headers:body?{'X-Cartofia-Link':'1','Content-Type':'application/json'}:{},
        body:body?JSON.stringify(body):undefined});
      const data=await res.json();
      if (!res.ok) {
        if (res.status===401) {card.hidden=true;return;}
        throw Error(data.error||'Could not verify your Minecraft account.');
      }
      render(data);
      if (location.hash==='#minecraft') card.scrollIntoView({behavior:'instant',block:'center'});
    } catch(e) {
      card.hidden=false;
      status.textContent=e.message||'Refresh and try again.';
    } finally {button.disabled=reset.disabled=false;}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if (button.disabled) return;
    const code=field.value.trim();
    field.value='';
    request(pending?{action:'finish',name:pending}:{action:'pair',code});
  };
  reset.onclick=()=>{render({});field.focus();};
  request();
})();
