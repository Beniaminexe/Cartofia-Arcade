(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const paths = {
    phone:'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z M10 18h4',
    session:'M4 3h16a1 1 0 0 1 1 1v11H3V4a1 1 0 0 1 1-1z M2 18h20v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z',
    moderation:'M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6z M12 7v6m0 3v1',
    overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    visitors:'M2 12h5l3-9 4 18 3-9h5',
    users:'M3 21v-2a6 6 0 0 1 12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4a4 4 0 0 1 0 7m1 3q4 1 4 6',
    games:'M7 6h10q3 0 4 6l1 5q0 5-5 1l-2-2H9l-2 2q-5 4-5-1l1-5q1-6 4-6z M6 11h4m-2-2v4m7-1h.1m2-2h.1',
    forum:'M3 4h18v13H9l-6 4z M8 9h8M8 13h5',
    archive:'M3 4h18v5H3z M5 9v11h14V9 M10 13h4',
    minecraft:'M12 2 2 7v10l10 5 10-5V7z M2 7l10 5 10-5M12 12v10',
    staff:'M12 2l9 4v5c0 6-5 9-9 11-4-2-9-5-9-11V6z M8 12l3 3 5-6',
    settings:'M3 6h8m4 0h6M3 12h3m4 0h11M3 18h11m4 0h3 M11 4h4v4h-4zM6 10h4v4H6zM14 16h4v4h-4z',
    audit:'M3 11a9 9 0 1 1 2 7M3 5v6h5m4-4v6l4 2',
    back:'M10 5l-7 7 7 7M3 12h18', refresh:'M21 11a9 9 0 1 0-2 7M21 4v7h-7',
    menu:'M3 5h18M3 12h18M3 19h18',
  };
  const sections = {overview:'Overview',visitors:'Visitors',users:'Users',games:'Games',forum:'Forum',
    archive:'Archive',minecraft:'Minecraft',moderation:'Moderation',settings:'Site settings',staff:'Staff & permissions',audit:'Audit log'};
  const allowed = key => auth?.rights?.[key] === true;
  const roleName = slug => nice(slug.replace(/^cartofia_/, ''));
  function sameAccess(next) {
    return next.name===auth.name && JSON.stringify(next.rights)===JSON.stringify(auth.rights)
      && JSON.stringify(next.roles)===JSON.stringify(auth.roles);
  }
  let auth, section, epoch = 0, timer, pending = false, busy = false;
  const compact = matchMedia('(max-width:900px)');
  const root = $('content');
  function el(tag, cls, ...children) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...children.filter(x => x !== undefined && x !== null && x !== false));
    return node;
  }
  const div = (cls,...kids) => el('div',cls,...kids);
  const small = text => el('small','',text);
  const strong = text => el('strong','',text);
  const empty = text => div('empty',text);
  const chip = (text,warn=false) => el('span',warn?'chip warn':'chip',text);
  const line = (...kids) => div('line',...kids);
  const label = (text,field) => el('label','',text,field);
  const nice = s => String(s ?? 'Unknown').replaceAll('_',' ').replace(/^./,x=>x.toUpperCase());
  const count = n => Number(n).toLocaleString('en-GB');
  const date = t => t ? new Date(t.replace(' ','T') + (/^[\d-]+[ T][\d:.]+$/.test(t)?'Z':'')).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}) : 'Never';
  const duration = n => n == null ? 'Unrecorded' : n<60 ? Math.floor(n)+'s' : n<3600 ? Math.floor(n/60)+'m' : Math.floor(n/3600)+'h '+Math.floor(n/60%60)+'m';
  function size(bytes) {
    const i = Math.min(4,Math.floor(Math.log(Math.max(bytes,1))/Math.log(1024)));
    return +(bytes/1024**i).toFixed(1)+' '+['B','KB','MB','GB','TB'][i];
  }
  function icon(key) {
    const node = document.createElementNS('http://www.w3.org/2000/svg','svg');
    node.setAttribute('viewBox','0 0 24 24');
    node.setAttribute('aria-hidden','true');
    node.innerHTML = '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="'+paths[key]+'"/>';
    return node;
  }
  function link(title,url,cls='') {
    const a = el('a',cls,title);
    a.href = url;
    return a;
  }
  function btn(text,fn,cls='') {
    const b = el('button',cls,text);
    b.type = 'button';
    b.onclick = () => run(fn);
    return b;
  }
  function select(options, value, name) {
    const box = el('select');
    box.setAttribute('aria-label',name);
    for (const [id,title] of Object.entries(options)) box.add(new Option(title,id));
    box.value = value;
    return box;
  }
  function input(placeholder) {
    const field = el('input');
    field.placeholder = placeholder;
    field.setAttribute('aria-label',placeholder);
    return field;
  }
  function panel(title,body,action) {
    return div('panel',div('title',el('h2','',title),action),body);
  }
  function metric(title,value,caption,key) {
    return div('metric',div('row',title,icon(key)),strong(value),small(caption));
  }
  function person(name,sub,slug) {
    const title = name || slug || 'Player';
    return div('person',el('span','avatar',Array.from(title)[0]?.toUpperCase()),
      div('',slug?link(title,'/u/'+encodeURIComponent(slug)):strong(title),small(sub)));
  }
  function gameName(slug) {
    const img = el('img','art');
    img.alt = '';
    img.src = '/assets/games/'+slug+(slug==='cartopoly'||slug==='spudlands'?'.webp':'.svg');
    return div('person',img,auth.catalog[slug]||nice(slug));
  }
  function feedback(text='',error=false) {
    $('feedback').hidden = !text;
    $('feedback').className = error?'error':'';
    $('feedback').textContent = text;
  }
  function clear(message,signin=false) {
    redraw = null;
    for (const key of Object.keys(queries)) delete queries[key];
    ++epoch;
    setMenu(false);
    clearInterval(timer);
    auth = null;
    section = null;
    selectedGame = 'chess';
    document.title = 'Admin · Cartofia';
    document.querySelector('h1').textContent = '';
    $('updated').className = '';
    consoleHistory.main.length = consoleHistory.public.length = 0;
    $('dashboard').hidden = true;
    $('gate').hidden = false;
    $('gate').replaceChildren(message,signin?link('Sign in','/account/#login'):btn('Retry',start));
    $('dashboard').querySelector('nav').replaceChildren();
    for (const id of ['content','identity','detail','feedback','actions','section','dialogTitle','updated']) $(id).replaceChildren();
    $('dashboard').querySelector('dialog').close();
  }
  async function api(path,method='GET',body) {
    const res = await fetch(path.startsWith('/') ? path : '/api/admin/'+path,{
      cache:'no-store',method,signal:AbortSignal.timeout(method==='GET'?15000:215000),
      headers:body ? {'Content-Type':'application/json','X-Cartofia-Admin':'1'} : {},
      body:body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 || (res.status === 403 && !body)) {
      clear(res.status === 401?'Sign in to open Admin.':'Admins only.',res.status===401);
      throw Error('Access changed.');
    }
    const data = await res.json();
    if (res.status===403 && body && auth) {
      // A protected target can also cause a 403. Only discard the screen on access loss.
      await verifyAccess();
    }
    if (!res.ok || data.ok === false) throw Error(data.error || data.msg || 'Request failed.');
    return data;
  }
  async function verifyAccess() {
    const previous=auth;
    if (!previous) return false;
    const fresh=await api('access').catch(()=>null);
    if (auth!==previous) return false;
    if (fresh && sameAccess(fresh)) return true;
    clear(fresh?'Your access has changed.':'Unable to verify access.');
    return false;
  }
  async function run(fn) {
    try { await fn(); } catch (e) {
      if (auth) {
        if (root.firstChild?.textContent==='Loading…') root.replaceChildren(btn('Retry',show));
        feedback(e.message || 'Connection lost. Refresh to check the result.',true);
        if (document.querySelector('dialog').open) $('detail').prepend(div('warning',e.message));
      }
    }
  }
  function dialog(title,...items) {
    $('dialogTitle').textContent = title;
    $('detail').replaceChildren(...items);
    document.querySelector('dialog').showModal();
    document.querySelector('dialog').scrollTop=0;
  }
  function confirmAction(title,description,fn,required='',explain=false) {
    const reason = input('Why is this action needed?');
    reason.maxLength = 240;
    const field = input('Enter '+required);
    const valid = () => (!required || field.value===required) && (!explain || Array.from(reason.value.trim()).length>=3);
    const yes = btn(title,async () => {
      if (busy || !valid()) return;
      busy = true;
      const version = epoch;
      document.querySelector('dialog').close();
      feedback('Working…');
      try {
        const result = await fn(reason.value.trim());
        if (version !== epoch) return;
        await show();
        feedback(result || 'Changes saved.');
      } finally { busy = false; }
    },'primary');
    yes.disabled = !valid();
    field.oninput = reason.oninput = () => { yes.disabled = !valid(); };
    dialog(title,el('p','',description),...(required?[label('Type '+required+' to confirm',field)]:[]),
      explain && label('Reason for the audit log · 3–240 characters',reason),
      div('actions',btn('Cancel',()=>document.querySelector('dialog').close()),yes));
    if (required) field.focus();
    else if (explain) reason.focus();
  }
  function setMenu(open) {
    document.body.classList.toggle('open',open);
    document.querySelector('main').inert = compact.matches && open;
    if (open) document.querySelector('nav [aria-current]')?.focus();
    $('menu').setAttribute('aria-expanded',String(compact.matches?open:!document.body.classList.contains('collapsed')));
  }
  function sidebar() {
    const nav = document.querySelector('nav');
    nav.replaceChildren();
    let group;
    for (const [key,name] of Object.entries(sections)) {
      if (!allowed(key)) continue;
      const category = ['overview','visitors'].includes(key)?'Dashboard':
        ['settings','staff','audit'].includes(key)?'System':'Manage';
      if (category!==group) nav.append(small(category));
      group=category;
      const a = link(el('span','',name),'#'+key);
      a.title = name;
      a.setAttribute('aria-label',name);
      a.prepend(icon(key));
      a.onclick = () => setMenu(false);
      nav.append(a);
    }
    $('identity').replaceChildren(el('span','avatar',auth.name.charAt(0).toUpperCase()),
      div('',strong(auth.name),small(auth.roles.map(roleName).join(' · '))));
    $('back').replaceChildren(icon('back'),el('span','','Back to site'));
    setMenu(false);
  }
  function roomList(data) {
    const cards = [];
    for (const [slug,game] of Object.entries(data.games)) for (const room of game.rooms) {
      cards.push(div('line',gameName(slug),div('',strong(room.code || 'Match'),
        small([room.preset,room.state,room.spectators+' watching'].filter(Boolean).join(' · '))),
        div('',...room.seats.map(s=>small(s.name+(s.kind==='bot'?' · bot':!s.connected?' · disconnected':''))))));
    }
    return div('',...cards.length?cards:[empty('No live rooms right now.')]);
  }
  function visitors(data,q='',kind='all',limit=Infinity) {
    const rows = data.visitors.filter(v=>(kind==='all'||v.kind===kind) &&
      [v.display_name,v.username,...v.pages].join(' ').toLowerCase().includes(q.toLowerCase()));
    return div('',...rows.length ? rows.slice(0,limit).map(v=>line(
      person(v.display_name,v.pages.join(' · '),v.username && v.profile_url?v.username:null),
      div('',chip(duration((data.generated_at-v.first_seen_ms)/1000)+' online'),
        small('Seen '+duration(Math.max(0,(data.generated_at-v.last_seen_ms)/1000))+' ago')))) : [empty('No matching visitors.')]);
  }
  function chart(games) {
    const maximum = Math.max(1,...games.map(x=>x.plays));
    return div('',...games.length?games.map(game=>{
      const bar = el('span');
      bar.style.width = (100*game.plays/maximum)+'%';
      return div('bar',gameName(game.game),div('track',bar),el('b','',count(game.plays)));
    }):[empty('Recorded games will appear here.')]);
  }
  function historyChart(data) {
    const peak = Math.max(1,...data.map(x=>x.peak));
    const graph = div('hist');
    graph.setAttribute('aria-label', 'Hourly visitor peaks over the past day');
    const end = Math.floor(Date.now()/3600000);
    for (let hour=end-23;hour<=end;hour++) {
      const value = data.find(x=>x.hour===hour)?.peak;
      const bar = el('i');
      bar.style.height = ((value||0)*100/peak)+'%';
      const mark = el('span','',bar);
      mark.title = new Date(hour*3600000).getHours()+':00 · '+(value??'No sample');
      mark.setAttribute('aria-label', mark.title);
      graph.append(mark);
    }
    return div('',graph,div('row',small('23h ago'),small('Hourly peaks'),small('Now')));
  }
  function activity(items) {
    return div('',...items.length?items.map(item=>line(div('',strong(item.display_name || 'Player'),
      small(nice(item.event_type))),small(date(item.created_at)))):[empty('No recent activity.')]);
  }
  function auditEntry(r) {
    return line(div('',strong(nice(r.action)+' · '+r.target),small(r.actor+' · '+date(r.created_at)),
      r.reason && el('p','audit-reason',r.reason)),
      chip(nice(r.outcome),r.outcome!=='success'));
  }
  const status = mc => mc.running==null?'Unknown':mc.running?'Running':'Stopped';
  function overview(d,online,mc) {
    const rooms = Object.values(online.games).reduce((n,g)=>n+g.rooms.length,0);
    const plays = d.games.reduce((n,g)=>n+g.plays,0);
    const seconds = d.games.reduce((n,g)=>n+(g.seconds||0),0);
    $('actions').replaceChildren(d.maintenance?chip('Maintenance notice on',true):chip('Live overview'));
    root.replaceChildren(div('metrics',
      metric('Online now',count(online.total),online.signed_in+' signed in · '+online.guests+' guests','visitors'),
      metric('Users',count(d.users),'Registered profiles','users'),
      metric('Games played',count(plays),duration(seconds)+' recorded','games'),
      metric('Live rooms',count(rooms),'Across four games','minecraft')),
      div('columns',div('stack',
        panel('Who’s online',visitors(online,'','all',5),link('View all →','#visitors')),
        panel('Most played',chart(d.games.slice(0,5)),link('View games →','#games')),
        panel('Recent activity',activity(d.activity))),
        div('stack',
          panel('Visitors · 24 hours',historyChart(d.history),chip('Peak '+Math.max(0,...d.history.map(x=>x.peak)))),
          panel('Services',div('',
            line(link('Minecraft','#minecraft'),chip(status(mc),!mc.running)),
            line(link('Archive','#archive'),strong(size(d.storage.bytes)+' · '+d.storage.files+' files')))),
          panel('Admin activity',div('',...d.recent.length?d.recent.map(auditEntry):[empty('No actions recorded.')]),link('Audit log →','#audit')))));
  }
  let redraw;
  function visitorView(data) {
    const q = input('Search name or page');
    const kind = select({all:'Everyone',user:'Signed in',guest:'Guests'},'all','Visitor type');
    const list = div(''), rooms = div(''), totals = div('metrics');
    let latest = data;
    const filter = () => list.replaceChildren(visitors(latest,q.value,kind.value));
    q.oninput = kind.onchange = filter;
    redraw = fresh => {
      latest = fresh;
      totals.replaceChildren(metric('Online',fresh.total,'Last three minutes','visitors'),
        metric('Signed in',fresh.signed_in,'Unique accounts','users'),
        metric('Guests',fresh.guests,'Anonymous visitors','users'));
      if (allowed('games')) totals.append(metric('Live rooms',Object.values(fresh.games).reduce((n,g)=>n+g.rooms.length,0),'Matches and lobbies','games'));
      filter();
      if (allowed('games')) rooms.replaceChildren(roomList(fresh));
    };
    const people=panel('People',div('',div('toolbar',q,kind),list));
    if (!allowed('games')) totals.classList.add('three');
    root.replaceChildren(totals,allowed('games')?div('columns',people,panel('Live rooms',rooms)):people);
    redraw(data);
  }

  const areaName = {site:'Site-wide',user:'Community',forum:'Forum',arcade:'Arcade',archive:'Archive',minecraft:'Minecraft'};
  const actionName = {warn:'Warning',kick:'Kick',mute:'Mute',ban:'Ban',note:'Staff note',report:'Report',
    resolve:'Resolve report',dismiss:'Dismiss report',lift:'Lift restriction',accept:'Accept appeal',decline:'Decline appeal'};
  const decisions = {accept:'Appeal accepted',decline:'Appeal declined',resolve:'Report resolved',dismiss:'Report dismissed'};
  const hourName = {1:'1 hour',24:'24 hours',168:'7 days',720:'30 days',0:'Indefinite'};
  const when = n => date(new Date(n*1000).toISOString());
  function playerCases(username) {
    queries.moderation = {player:username};
    if (section==='moderation') return show();
    location.hash='moderation';
  }
  function newCase(player,preferred) {
    const caption=player.standalone?player.minecraft:'@'+player.username;
    const confirmation=player.standalone?player.minecraft:player.username;
    const options=player.options;
    const areas=Object.keys(options);
    const scope=select(Object.fromEntries(areas.map(k=>[k,areaName[k]])),areas.includes('forum')?'forum':areas[0],'Area');
    const action=select({},'','Action'), hours=select({},'','Duration');
    const reason=el('textarea'), evidence=input('Private reference, link or context');
    reason.placeholder='Explain the decision in one line';
    reason.onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
    reason.maxLength=240;
    evidence.maxLength=500;
    const help=div('notice'), period=label('Duration',hours), reasonField=label('Reason',reason);
    const next=btn('Review action',()=>{
      const body={scope:scope.value,kind:action.value,reason:reason.value.trim(),evidence:evidence.value.trim()};
      if (body.scope==='minecraft' && ['kick','ban','mute'].includes(body.kind)) body.binding=options.minecraft.binding;
      if (!period.hidden) body.hours=Number(hours.value);
      const title=actionName[body.kind]+' · '+areaName[body.scope];
      const text=caption+' · '+(period.hidden?'':hourName[body.hours]+' · ')+help.textContent+' “'+body.reason+'”';
      confirmAction(title,text,async()=>{
        const result=await api('moderation/'+encodeURIComponent(player.username),'POST',body);
        queries.moderation={player:player.username};
        if (result.minecraft_pending) return 'Case saved. Minecraft enforcement is waiting for the server. Delivery will retry automatically.';
        if (body.binding) return 'Case #'+result.id+' saved. Minecraft confirmed the action.';
        return 'Case #'+result.id+' saved.'+(body.kind==='kick'?' '+result.closed+' game connections closed. '+result.signed_out+' sessions revoked.':'');
      },['kick','ban'].includes(body.kind)?confirmation:'');
    },'primary');
    function update() {
      const k=action.value, s=scope.value;
      const impact={
        warn:'Sends an account notice. Access stays unchanged.',
        note:'Only authorised staff can read this note.',
        kick:s==='site'?'Signs out all Cartofia sessions and disconnects signed-in games. The player can sign back in.':
          'Disconnects signed-in arcade games. The player can rejoin.',
        mute:s==='forum'?'Blocks posting, editing and deleting forum content. Reading stays available.':
          'Blocks account profile changes, friend actions and invitations.',
        ban:s==='site'?'Blocks account changes, staff tools, Archive, server controls and signed-in play. Public pages and appeals stay available.':
          s==='archive'?'Blocks Archive browsing, uploads and downloads.':'Blocks signed-in online games, invitations and result submissions.',
      };
      const game={kick:'Disconnects this player from Minecraft. They can reconnect.',
        ban:'Disconnects this player and prevents joining any gameplay world.',
        mute:'Blocks chat and private messages in all gameplay worlds. The player can still play.'};
      help.textContent=s!=='minecraft'?impact[k]:game[k]?'Minecraft · '+player.minecraft+' · '+game[k]:
        impact[k]+(player.minecraft?' No in-game action.':' No verified Minecraft link. Only warnings and notes are available.');
      period.hidden=!['mute','ban'].includes(k);
      reasonField.firstChild.textContent=k==='note'?'Private note':player.standalone?'Reason visible after linking':'Reason shown to player';
      next.disabled=Array.from(reason.value.trim()).length<3 || /[\r\n]/.test(reason.value.trim());
    }
    scope.onchange=()=>{
      const opt=options[scope.value];
      action.replaceChildren(...opt.actions.map(k=>new Option(actionName[k],k)));
      hours.replaceChildren(...opt.hours.map(k=>new Option(hourName[k],k)));
      update();
    };
    action.onchange=reason.oninput=update;
    scope.onchange();
    if (preferred) {action.value=preferred;update();}
    dialog('New case · '+caption,div('tiles',label('Area',scope),label('Action',action)),help,period,
      reasonField,label('Staff evidence · optional',evidence),div('actions',next));
  }
  function caseRow(item) {
    const area=areaName[item.scope], kind=actionName[item.kind], caption=item.game_name||'@'+item.username;
    const status=item.pending?(item.appeal?'Appeal waiting':'Awaiting review'):item.lifted?'Lifted':
      item.active?'Active':item.expires?'Expired':decisions[item.decision]||'Recorded';
    const buttons=div('actions');
    function review(action){
      const effect=action==='accept' && item.active?' Accepting also lifts this restriction.':'';
      const visibility=item.kind==='report'?' Staff can see the reason.':' The player will see your reason.';
      return btn(actionName[action],()=>confirmAction(actionName[action],
        'Case #'+item.id+' · '+caption+' · '+kind+'.'+effect+visibility,
        async reason=>{
          const result=await api('moderation/cases/'+item.id,'POST',{action,reason});
          if (result.minecraft_pending) return 'Review saved. Waiting for Minecraft to confirm the change.';
        },'',true));
    }
    if (item.can_review) buttons.append(...(item.appeal?['accept','decline']:['resolve','dismiss']).map(review));
    if (item.can_lift && !item.pending) buttons.append(review('lift'));
    const meta=small('#'+item.id+' · '+area+' · '+when(item.created)+' · '+(item.kind==='report'?'Reported by ':'By ')+'@'+item.actor);
    return div('case-row',
      div('case-title',btn(caption,()=>playerCases(item.username),'case-user'),strong(kind),
        chip(status,!!item.pending||!!item.active)),
      meta,el('p','copy',item.reason),
      !!item.evidence && small('Staff evidence · '+item.evidence),
      !!item.active && small(item.expires?'Ends '+when(item.expires):'No automatic expiry'),
      !!item.appeal && div('notice',strong('Appeal · '+when(item.appealed)),el('p','',item.appeal)),
      !!item.decision && small(decisions[item.decision]+' by @'+item.reviewer+' · '+when(item.reviewed)+' · '+item.response),
      !!item.lifted && item.decision!=='accept' && small('Lifted by @'+item.lifted_by+' · '+when(item.lifted)+' · '+item.lift_reason),
      !!buttons.childElementCount && buttons);
  }
  async function centre() {
    const state=queries.moderation ||= {};
    const v=epoch;
    const data=await api('moderation?'+new URLSearchParams(state));
    if(v!==epoch)return;
    const search=input(allowed('minecraft')?'Search Cartofia or Minecraft name':'Find a player by name or username');
    search.value=state.q||'';
    const form=el('form','toolbar',search,el('button','primary','Find player'));
    form.onsubmit=e=>{e.preventDefault();queries.moderation={q:search.value.trim()};run(show);};
    const scope=select({'':'All my areas',...Object.fromEntries(auth.scopes.map(s=>[s,areaName[s]]))},state.scope||'','Filter area');
    scope.onchange=()=>{state.scope=scope.value;state.offset=0;run(show);};
    const counts=data.counts;
    const filters=div('case-tabs');
    for (const [key,title,count] of [['all','History',counts.total],['active','Active',counts.active],
      ['reports','Reports',counts.reports],['appeals','Appeals',counts.appeals]]) {
      const tab=btn(title,()=>{state.state=key;state.offset=0;return show();});
      tab.setAttribute('aria-pressed',String(key===(state.state||'all')));
      tab.append(el('span','',count));
      filters.append(tab);
    }
    const top=div('panel case-search',form);
    if (data.players) top.append(...(data.players.length?data.players.map(p=>line(person(p.name,'@'+p.username+(p.minecraft?' · Minecraft '+p.minecraft:'')),
      btn('View history',()=>playerCases(p.username)))):[empty('No matching players.')]));
    if (data.player) {
      const p=data.player;
      top.replaceChildren(div('case-title',person(p.name,p.standalone?'Unlinked Minecraft player':'@'+p.username+(p.minecraft?' · Minecraft '+p.minecraft:''),p.standalone?undefined:p.username),
        Object.keys(p.options).length?btn('New case',()=>newCase(p),'primary'):chip('Protected account'),
        btn('All players',()=>{queries.moderation={};return show();})));
    }
    if (data.minecraft_pending) top.append(div('warning','Minecraft has not confirmed the latest restrictions. Delivery will retry automatically.'));
    const list=div('case-list',...data.items.map(caseRow));
    if (!data.items.length) list.append(empty(({reports:'No reports waiting for review.',appeals:'No appeals waiting for review.',
      active:'No active restrictions.'})[state.state]||'No cases recorded. Find a player to review their history or open a case.'));
    const turn=n=>{state.offset=data.offset+n;return show();};
    if(data.offset||data.more)list.append(div('actions',!!data.offset&&btn('Previous',()=>turn(-25)),data.more&&btn('Next',()=>turn(25))));
    root.replaceChildren(top,panel(data.player?'Player history':'Case history',div('',filters,list),scope));
  }

  function sessionPanel(key, devices) {
    const end = d => {
      const title=d?'Sign out session':'Sign out all sessions';
      const target=d?d.device+' (last used '+date(d.last_used)+')':'every Cartofia browser session';
      confirmAction(title,'Sign @'+key+' out of '+target+'? This closes any games using '+
        (d?'this session.':'these sessions.')+' They can sign in again through Authentik.',async reason=>{
        const result=await api('users/'+encodeURIComponent(key)+(d?'/revoke-session':'/revoke'),
          'POST',d?{reason,ref:d.ref}:{reason});
        return (d?'Session signed out.':result.revoked+' sessions revoked.')+
          (result.closed?' Game connections closed · '+result.closed:'');
      },!d && devices.length>1?key:'',true);
    };
    const list=div('session-list');
    for(const device of devices){
      const title=device.device;
      const signout=btn('Sign out',()=>end(device),'danger session-end');
      signout.setAttribute('aria-label','Sign out '+title+' last used '+date(device.last_used));
      list.append(div('session-entry',
        div('session-marker',icon(/iPhone|iPad|Android/.test(title)?'phone':'session')),
        div('session-description',strong(title),small('Last used '+date(device.last_used)),
          small('Signed in '+date(device.created)),small('Expires '+date(device.expires))),signout));
    }
    if(!devices.length)list.append(empty('No unexpired Cartofia sessions.'));
    if(devices.length>1)list.append(div('session-footer',btn('Sign out all sessions',()=>end(null),'danger end-all')));
    return panel('Browser sessions · '+devices.length,list);
  }
  async function inspect(key) {
    const v = epoch;
    const data = await api('users/'+encodeURIComponent(key));
    if (v!==epoch || document.hidden) return;
    const actions = div('actions',link('View profile','/u/'+encodeURIComponent(key),'button'),
      allowed('moderation') && key!==auth.name && btn('Case history',()=>playerCases(key)));
    const summary=div('session-description',
      small('@'+key+' · Joined '+date(data.joined)),small('Last seen '+date(data.last_seen)),
      data.bio && el('p','copy',data.bio));
    const canManage=allowed('revoke') && !data.protected && Array.isArray(data.devices);
    dialog(data.name||key,summary,actions,
      canManage?sessionPanel(key,data.devices):div('staff-source',icon('session'),
        div('',strong(data.sessions+' active '+(data.sessions===1?'session':'sessions')),
          small(data.protected?'Protected account.':'Only user administrators can manage sessions.'))),
      panel('Games',div('',...data.games.length?data.games.map(x=>line(gameName(x.game),x.plays+' plays · '+x.wins+' wins'+(x.score!=null?' · Best '+x.score:''))):[empty('No games recorded.')])),
      panel('Achievements · '+data.achievements.length,div('',...data.achievements.map(a=>line(nice(a.achievement_id),small(date(a.unlocked_at)))))),
      panel('Recent activity',activity(data.activity)));
  }
  function moderation(item,field,on,off) {
    const verb = item[field]?off:on;
    const file = item.kind==='file';
    const path = (file?'archive/':'forum/'+item.kind+'/')+item.id;
    return btn(verb,()=>confirmAction(verb+' '+item.kind,
      verb+' “'+(item.name||item.title)+'” ('+item.kind+' #'+item.id+')?',
      async reason=>{await api(path,'PATCH',{field,value:!item[field],reason});},'',true),verb==='Hide'?'danger':'');
  }
  function entry(key,r) {
    if (key==='audit') return auditEntry(r);
    if (key==='users') return line(person(r.display_name,'@'+r.username+' · '+r.visibility),
      small(r.sessions+' active '+(r.sessions===1?'session':'sessions')),small('Joined '+date(r.created_at)),btn('Inspect',()=>inspect(r.username)));
    if (key==='archive') return line(div('',strong(r.name),small(r.uploaded_by+' · '+size(r.size_bytes)+' · '+date(r.uploaded_at))),
      div('actions',chip(r.hidden?'Hidden':'Visible',r.hidden),moderation({...r,kind:'file'},'hidden','Hide','Restore')));
    return line(div('',div('actions',strong(r.title),chip(nice(r.kind)),!!r.hidden && chip('Hidden',true),
      !!r.locked && chip('Locked',true),!!r.pinned && chip('Pinned')),
      small((r.display_name||'Player')+' · '+date(r.created_at)),el('p','copy',r.body)),
      div('actions',r.username && r.username!==auth.name && btn('Case history',()=>playerCases(r.username)),
        r.kind==='thread' && moderation(r,'locked','Lock','Unlock'),
        allowed('pin') && r.kind==='thread' && moderation(r,'pinned','Pin','Unpin'),moderation(r,'hidden','Hide','Restore')));
  }
  const queries = {};
  async function directory(key) {
    const state = queries[key] ||= {q:'',offset:0};
    const v = epoch;
    const q = input({audit:'Search actor, action, date or outcome',users:'Search username or display name',
      archive:'Search file or uploader',forum:'Search titles, replies or authors'}[key]);
    q.value = state.q;
    const form = el('form','toolbar',q,el('button','primary','Search'));
    if (key==='users') {
      const filter=select({all:'All accounts',active:'Signed in',multiple:'Multiple sessions',none:'No sessions'},
        state.sessions||'all','Filter by browser sessions');
      filter.onchange=()=>{state.sessions=filter.value;form.requestSubmit();};
      form.insertBefore(filter,form.lastChild);
    }
    const list = div(''), pages = div('line');
    let serial = 0;
    async function load(offset) {
      const token = ++serial;
      const data = await api(key+'?'+new URLSearchParams({...state,offset}));
      if (v!==epoch || token!==serial) return;
      state.offset = offset;
      list.replaceChildren(...data.items.length?data.items.map(r=>entry(key,r)):[empty('No matching records.')]);
      pages.replaceChildren(small('Page '+(offset/25+1)),div('actions',offset>0 && btn('Previous',()=>load(offset-25)),
        data.more && btn('Next',()=>load(offset+25))));
    }
    form.onsubmit = e => {e.preventDefault(); state.q=q.value; run(()=>load(0));};
    root.replaceChildren(form,div('panel',list,pages));
    await load(state.offset);
  }
  let selectedGame = 'chess';
  async function games() {
    const v = epoch;
    const game = select(auth.catalog,selectedGame,'Game');
    game.onchange = () => {selectedGame=game.value; run(show);};
    $('actions').replaceChildren(game);
    const data = await api('games?game='+selectedGame);
    if (v!==epoch) return;
    const rooms = div('');
    redraw = fresh => rooms.replaceChildren(roomList(fresh));
    redraw(data);
    const title = auth.catalog[selectedGame];
    root.replaceChildren(div('columns',div('stack',
      panel('Popularity · player games',chart(data.totals)),
      panel('Playtime',div('',...data.totals.length?data.totals.map(x=>line(gameName(x.game),duration(x.seconds))):[empty('No playtime recorded.')])),
      panel('All live rooms',rooms)),
      div('stack',panel(title+' · Leaders',div('',...data.leaders.length?data.leaders.map((r,i)=>line(
        person(r.display_name,'#'+(i+1)+' · '+r.plays+' played',r.username),chip(r.wins+' wins'+(r.score==null?'':' · '+r.score+' best')))):[empty('No ranked players yet.')])),
      panel(title+' · Latest results',div('',...data.results.length?data.results.map(r=>line(
        div('',strong(r.display_name||title),small(date(r.created_at)+' · '+duration(r.duration_seconds))),
        chip(nice(r.result)+(r.score==null?'':' · '+r.score)))):[empty('No results recorded.')])))));
  }
  const capabilities = {
    moderation:'Review cases in assigned areas', overview:'View site overview', visitors:'See live visitors', users:'Inspect accounts', revoke:'Revoke user sessions',
    games:'Inspect games and rooms', forum:'Moderate forum content', pin:'Pin threads', archive:'Moderate files',
    minecraft:'View worlds', server_control:'Manage servers', settings:'Publish site settings',
    staff:'Review staff access', audit:'Read audit history', owner:'Use owner console and delete eligible worlds',
  };
  function grants(keys) {
    const list=el('ul','grants');
    for (const [id,title] of Object.entries(capabilities)) {
      if (keys.includes(id)) list.append(el('li','',title));
    }
    return list.childElementCount?list:empty('No dashboard permissions.');
  }
  function staff(data) {
    const roles=Object.keys(data.role_permissions).sort((a,b)=>{
      const tier=key=>key==='cartofia_owner'?0:key==='cartofia_global_admin'?1:2;
      return tier(a)-tier(b)||a.localeCompare(b);
    });
    const summary=div('staff-source', icon('staff'), div('',strong('Last known access'),
      small('Based on Cartofia sign-ins and permission checks. Manage memberships in Authentik.')));
    const guide=btn('Role guide',()=>{
      const list=div('role-guide');
      for (const role of roles) {
        const row=el('details','',el('summary','',roleName(role)),small(role),grants(data.role_permissions[role]));
        if (role==='cartofia_owner') row.append(small('Ownership also requires the configured owner account.'));
        list.append(row);
      }
      dialog('Role guide',list);
    });
    guide.classList.add('guide-button');
    guide.prepend(icon('staff'));
    $('actions').append(guide);

    const query=input('Search staff');
    const filter=select({all:'All roles', ...Object.fromEntries(roles.map(k=>[k,roleName(k)]))},'all','Filter by role');
    const resultCount=chip('');
    const members=div('staff-list');
    const directory=panel('Staff accounts',div('',div('toolbar',query,filter),members),resultCount);
    const details=div('staff-details');
    const split=div('staff-split',directory,details);
    root.replaceChildren(summary,split);

    let selected;
    function choose(member,scroll=false) {
      selected=member;
      for (const button of members.children) button.setAttribute('aria-pressed',String(button.dataset.user===member.username));
      const profile=panel('Effective permissions',grants(member.permissions));
      profile.prepend(div('staff-header',
        person(member.name,'@'+member.username,member.username),
        div('actions',...member.roles.map(role=>chip(roleName(role)))),
        small('Last seen · '+date(member.last_seen_at))));
      details.replaceChildren(profile, panel('Recent actions',div('',
        ...member.recent.length?member.recent.map(auditEntry):[empty('No actions recorded.')])));
      if (scroll && compact.matches) details.scrollIntoView({block:'start'});
    }
    function matches() {
      const term=query.value.trim().toLowerCase();
      const results=data.items.filter(m=>(filter.value==='all'||m.roles.includes(filter.value)) &&
        [m.name,'@'+m.username,...m.roles.map(roleName)].join(' ').toLowerCase().includes(term));
      members.replaceChildren();
      resultCount.textContent=results.length===data.items.length?count(results.length):results.length+' of '+data.items.length;
      details.hidden=!results.length;
      if (!results.length) {
        members.append(empty(data.items.length?'No matching staff accounts.':'No staff accounts recorded yet.'));
        details.replaceChildren();
        return;
      }
      for (const member of results) {
        const b=btn('',()=>choose(member,true),'staff-picker');
        b.dataset.user=member.username;
        b.title='@'+member.username;
        b.append(el('span','avatar',Array.from(member.name || member.username)[0]?.toUpperCase()),
          el('span','',strong(member.name || member.username),small(member.roles.map(roleName).join(' · '))));
        members.append(b);
      }
      choose(results.includes(selected)?selected:results[0]);
    }
    query.oninput=filter.onchange=matches;
    matches();
  }

  function settings(data) {
    const announcement = el('textarea'), warning = el('textarea'), enabled = el('input');
    announcement.maxLength=warning.maxLength=240;
    announcement.value=data.announcement;
    warning.value=data.warning;
    enabled.type='checkbox';
    enabled.checked=data.maintenance;
    const slots = data.featured.map((s,i)=>select(auth.catalog,s,'Game '+(i+1)));
    const preview = div('stack');
    const value = () => ({revision:data.revision,announcement:announcement.value.trim(),maintenance:enabled.checked,
      warning:warning.value.trim(),featured:slots.map(s=>s.value)});
    function update() {
      const state=value();
      preview.replaceChildren(div('stack',state.maintenance&&div('warning','Maintenance · '+state.warning),
        state.announcement&&div('notice',state.announcement),
        !state.maintenance&&!state.announcement&&small('No notices will be shown.')),
        el('h3','','Homepage games'),div('tiles',...state.featured.map(gameName)));
    }
    for (const field of [announcement,enabled,warning,...slots]) field.oninput=update;
    update();
    const save = btn('Publish changes',()=>{
      const state=value();
      if (new Set(state.featured).size!==6) throw Error('Select six different games.');
      if (state.maintenance&&!state.warning) throw Error('Add a warning message.');
      confirmAction('Publish changes','Update notices and featured games for everyone?',async()=>{
        await api('settings','PUT',state);
        return 'Published. Open pages update within a minute.';
      });
    },'primary');
    root.replaceChildren(div('columns',div('stack',
      panel('Site notices',div('stack',label('Announcement',announcement),small('Clear the announcement to remove it.'),
        el('label','actions',enabled,'Show maintenance warning'),label('Warning text',warning),
        small('Everyone can keep using the site and playing games.'))),
      pollPanel(),
      panel('Featured games',div('tiles',...slots.map((s,i)=>label('Position '+(i+1),s))))),
      div('stack',panel('Preview',preview),div('actions',save,btn('Reset edits',()=>settings(data))))));
  }
  // Questions in the announcement bar: everybody answers once, then it is gone for them.
  function pollPanel() {
    const question=input('Which game would you want next?'), guests=el('input'), rows=div('stack'), past=div('stack'), left=small('');
    question.maxLength=140;
    guests.type='checkbox'; guests.checked=true;
    const fields=[];
    function field(value='') {
      const box=input('Answer '+(fields.length+1));
      box.maxLength=60; box.value=value; box.setAttribute('aria-label','Answer '+(fields.length+1));
      fields.push(box); rows.append(box); more.disabled=fields.length>=6;
      return box;
    }
    const more=btn('Add an answer',()=>field().focus());
    field(); field();
    const yesno=btn('Yes / No',()=>{fields.forEach((f,i)=>{f.value=['Yes','No'][i]||'';});});
    const send=btn('Ask everybody',()=>{
      const body={question:question.value.trim(),options:fields.map(f=>f.value.trim()).filter(Boolean),guests:guests.checked};
      if (!body.question) throw Error('Write a question.');
      if (body.options.length<2) throw Error('Give at least two answers.');
      confirmAction('Ask everybody','Show "'+body.question+'" on every page? The question before it closes.',async()=>{
        show((await api('polls','POST',body)).items);
        question.value=''; fields.forEach(f=>{f.value='';});
        return 'Asked. It appears on open pages within a minute.';
      });
    },'primary');
    function show(items) {
      past.replaceChildren(...items.map(p=>div('stack',
        el('h3','',p.question), small((p.closed_at?'Closed':'Open now')+' · '+p.votes+(p.votes===1?' answer':' answers')+(p.guests?'':' · members only')),
        el('ul','',...p.answers.map(a=>el('li','',a.text+': '+(a.members+a.guests)+(p.votes?' ('+Math.round((a.members+a.guests)*100/p.votes)+'%)':'')+(a.guests?', '+a.guests+' of them guests':'')))),
        ...(p.closed_at?[]:[btn('Close this question',()=>confirmAction('Close this question','Nobody will see it any more. The answers stay here.',async()=>{show((await api('polls/'+p.id+'/close','POST',{})).items); return 'Closed.';}))]))));
      left.textContent=items.length?'':'No questions yet.';
    }
    const v=epoch;
    api('polls').then(d=>{if (v===epoch) show(d.items);}).catch(e=>{left.textContent=e.message;});
    return panel('Ask a question',div('stack',small('It stands where announcements stand. Everybody answers once, sees the result for a moment, and then it is gone.'),
      label('Question',question),rows,div('actions',more,yesno),el('label','actions',guests,'People without an account may answer too'),div('actions',send),left,past));
  }
  const consoleHistory={main:[],public:[]};
  function mainAccess() {
    const body=div('mc-policy');
    const modes={survival:'Survival',adventure:'Adventure',spectator:'Spectator',creative:'Creative'};
    const visitors={spectator:'Spectator','no-entry':'No entry'};
    const reload=btn('View access',async()=>{
      const v=epoch;
      reload.disabled=true;
      try {
        const policy=await api('minecraft/main-access');
        if (v!==epoch) return;
        reload.textContent='Reload';
        display(policy);
      } finally {reload.disabled=false;}
    });
    function display(policy) {
      const name=input('Minecraft username');
      name.maxLength=16;
      const mode=select(modes,'survival','Game mode');
      const guest=select(visitors,policy.visitors,'Visitor access');
      function change(action,player,next) {
        const visitor=action==='visitors';
        const previous=visitor?policy.visitors:Object.hasOwn(policy.grants,player.toLowerCase())?policy.grants[player.toLowerCase()]:null;
        if (next===previous) throw Error('Choose a different setting.');
        const title=visitor?'Change visitor access':next?'Set game mode':'Remove grant';
        const impact=visitor?'Visitors without a grant will have '+visitors[next].toLowerCase()+' access.':
          next?'Set '+player+' to '+modes[next]+' on Main.':'Return '+player+' to the visitor policy on Main.';
        confirmAction(title,impact+' Affected players on Main may need to reconnect.',async reason=>{
          await api('minecraft/main-access','POST',{action,name:player,mode:next,previous,reason});
          return 'Main access updated and verified.';
        },visitor?'':player,true);
      }
      const grants=Object.entries(policy.grants);
      body.replaceChildren(line(div('',strong('Visitors'),small('Applies to anyone without a personal grant.')),
        div('actions',guest,btn('Apply',()=>change('visitors',null,guest.value)))),
        ...grants.map(([player,value])=>line(div('',strong(player),small(modes[value])),
          div('actions',btn('Edit',()=>{name.value=player;mode.value=value;mode.focus();}),
            btn('Remove',()=>change('remove',player,null))))),
        div('toolbar mc-create',name,mode,btn('Set mode',()=>{
          const player=name.value.trim();
          if (!/^[a-z0-9_]{1,16}$/i.test(player)) throw Error('Enter a registered Minecraft name.');
          change('add',player,mode.value);
        },'primary')),small('Use the registered Minecraft name. Changes apply to Main only.'));
    }
    body.append(small('Manage visitor access and individual game modes on Main.'));
    return panel('Main access',body,reload);
  }
  function terminal() {
    const target=select({main:'Main',public:'Public'},'main','World');
    const command=input('Enter a command');
    const out=el('pre');
    const render=()=>{out.textContent=consoleHistory[target.value].join('\n\n')||'Command output will appear here.';out.scrollTop=out.scrollHeight;};
    target.onchange=render;
    render();
    const send=el('button','primary','Run');
    const form=el('form','toolbar',target,command,send);
    form.onsubmit=e=>{
      e.preventDefault();
      const world=target.value, text=command.value.trim(), v=epoch;
      if (!text||send.disabled) return;
      send.disabled=true;
      run(async()=>{
        try {
          const reply=await api('minecraft/console','POST',{world,command:text});
          if (epoch!==v) return;
          consoleHistory[world].push('> '+text+'\n'+(reply.output||'Command completed.'));
          if (consoleHistory[world].length>50) consoleHistory[world].shift();
          command.value='';
          render();
        } finally {send.disabled=false;}
      });
    };
    return panel('Owner console',div('',form,out),chip('Owner only'));
  }
  async function waitForStop(data) {
    const url=data.status_url;
    if (!/^\/api\/(minecraft|admin\/minecraft\/(?:worlds\/\d+|public))\/stop\/[a-f0-9]{32}$/.test(url)) throw Error('Unknown stop job.');
    for (let n=0;n<100;n++) {
      const job=data.job;
      if (job.state==='completed'&&job.save_verified&&job.exited) return 'World saved and stopped.';
      if (job.state==='already_stopped'&&job.exited) return 'World was already stopped.';
      if (job.state==='failed') throw Error(job.error||'Could not verify the stop.');
      feedback(job.state==='stopping'?'Save verified. Stopping…':'Saving the world…');
      await new Promise(done=>setTimeout(done,2000));
      if (!auth) return;
      data=await api(url);
    }
    throw Error('Stop still unconfirmed. Check server status before retrying.');
  }
  function control(action,world,shared='main') {
    const target=world?.slug||shared;
    const path=world?'worlds/'+world.id:shared;
    const destroy=action==='delete';
    return btn(nice(action),()=>confirmAction(nice(action)+' world',
      nice(action)+' '+target+(world?' for @'+(world.owner||'unknown'):'')+'?'+(destroy?' This permanently removes the world.':''),
      async reason=>{
        const data=await api('minecraft/'+path+'/'+action,'POST',destroy?{confirm:target,reason}:{});
        return action==='stop'?waitForStop(data):nice(action)+' confirmed for '+target+'.';
      },destroy?target:'',destroy),destroy?'danger':'');
  }
  const worldTitle=key=>key.startsWith('personal-')?'Personal · '+key.slice(9):nice(key);
  function operatorOverview() {
    const summary=small(''), list=div('mc-operators');
    const labels={on_join:'OP on join',removing:'Removal pending',stale:'Registration changed',unverified:'Registration unavailable'};
    function serverRow(server) {
      const names=div('mc-op-names');
      if (!server.players) names.append(chip('Unavailable',true));
      else if (!server.players.length) names.append(small('No operators'));
      else for (const {name,state} of server.players) {
        const text=labels[state];
        const flag=state==='removing'||state==='stale'||state==='unverified';
        names.append(el('span','mc-op-name'+(flag?' review':''),strong(name),text&&small(text)));
      }
      return div('mc-op-server',el('h3','',worldTitle(server.world)),names);
    }
    return {
      element:panel('Operators by server',list,summary),
      refresh(servers) {
        summary.textContent=servers?.length?servers.length+(servers.length===1?' server':' servers'):'';
        list.replaceChildren(...(servers?.length?servers.map(serverRow):
          [div('warning','Operator lists unavailable. Retrying on the next refresh.')]));
      }
    };
  }
  async function operatorAccess(player) {
    const epochAtOpen=epoch;
    const path='minecraft/operators/'+encodeURIComponent(player.operator_ref);
    const current=await api(path);
    if (epochAtOpen!==epoch||!allowed('owner')) return;
    if (current.name!==player.minecraft) throw Error('Minecraft registration changed. Refresh the directory.');
    const name=current.name;
    function worldRow(w) {
      const title=worldTitle(w.world);
      const label=w.stale?'Registration changed':w.conflict?'Name conflict':
        w.enabled?(w.native?'Operator':'OP on join'):w.native?'Removal pending':'Player';
      const op=w.enabled?'revoke':'grant';
      const verb=w.enabled?'Remove OP':'Grant OP';
      const text=w.enabled?'Remove operator access for '+name+' on '+title+'? This applies when the world is running.':
        'Grant '+name+' full Minecraft operator permissions on '+title+'? This includes destructive commands and the ability to make other players operators. Applies while this registered player is in that world.';
      const apply=()=>confirmAction(verb+' · '+title,text,async reason=>{
        const result=await api(path,'POST',{action:op,world:w.world,revision:w.revision,confirm:name,reason});
        if (!result.saved) throw Error('Change not confirmed. Reload access.');
        return name+' · '+title+' · '+(w.enabled?'Removal saved. Paper applies it when running.':'OP saved. Applies on a verified session in this world.');
      },name,true);
      return line(div('mc-owner',strong(title),small(label)),
        !w.enabled&&player.restriction?small('Restriction active'):!w.enabled&&w.conflict?small('Check operator list'):
          btn(verb,apply,w.enabled?'mc-ban':''));
    }
    dialog('Operator access · '+name,div('notice','Owner only · OP gives full command access in the selected world. It does not grant website or Authentik permissions.'),
      div('mc-op-list',...current.worlds.map(worldRow)));
  }
  function playerDirectory() {
    const search=input('Search players');
    search.setAttribute('aria-label','Search by Minecraft or Cartofia name');
    search.type='search';
    const filter=select({all:'All players',online:'Online',offline:'Offline',unlinked:'Unlinked',restricted:'Restricted'},'all','Player status');
    const summary=small(''), rows=div('mc-directory'), nav=div('line');
    let players=[], pending=false, offset=0;
    const limit=6;
    function row(player) {
      const id=player.key, nick=player.minecraft, options=player.options;
      const buttons=div('actions');
      if (id) buttons.append(btn('History',()=>playerCases(id)));
      if (allowed('owner')&&player.operator_ref) buttons.append(btn('OP access',()=>operatorAccess(player),'mc-op'));
      const entry={username:id,standalone:!player.username,minecraft:nick,options};
      for (const action of options.minecraft?.actions||[]) {
        buttons.append(btn(actionName[action],()=>newCase(entry,action),action==='ban'?'mc-ban':''));
      }
      return line(div('mc-player',div('row',strong(nick),chip(player.online?'Online':'Offline',!player.online)),
        small(player.username?'@'+player.username:'Unlinked')),
        player.protected&&chip('Protected'),player.restriction&&chip(player.restriction==='ban'?'Banned':'Muted',true),buttons);
    }
    function render() {
      nav.replaceChildren();
      if (!players) {
        summary.textContent='Unavailable';
        rows.replaceChildren(div('warning','Cannot verify registered players. Actions will return when the directory refreshes.'));
        return;
      }
      const query=search.value.trim().replace(/^@/,'').toLowerCase();
      const filtered=players.filter(p=>(p.minecraft+' '+(p.username||'')).toLowerCase().includes(query)&&
        ({all:true,online:p.online,offline:!p.online,unlinked:!p.username,restricted:!!p.restriction})[filter.value]);
      summary.textContent=players.filter(p=>p.online).length+' online · '+players.length+' registered';
      if (offset>=filtered.length) offset=0;
      rows.replaceChildren(...(pending?[div('warning','Waiting for Minecraft to confirm the latest restrictions.')]:[]),
        ...(filtered.length?filtered.slice(offset,offset+limit).map(row):[empty('No matching players.')]));
      if (filtered.length>limit) {
        const move=step=>{offset+=step;render();};
        const previous=btn('Previous',()=>move(-limit)), next=btn('Next',()=>move(limit));
        previous.disabled=!offset;next.disabled=offset+limit>=filtered.length;
        nav.append(previous,small((offset+1)+'–'+Math.min(offset+limit,filtered.length)+' of '+filtered.length),next);
      }
    }
    search.oninput=filter.onchange=()=>{offset=0;render();};
    return {
      element:panel('Registered players',div('',div('toolbar',search,filter),rows,nav),summary),
      refresh(data) {players=data?.players;pending=data?.pending;render();}
    };
  }
  function minecraft(mc,data,rosterData) {
    const directory=playerDirectory();
    const operators=allowed('owner')?operatorOverview():null;
    const network=div('mc-grid'), storage=div('mc-storage'), personal=div('');
    const search=input('Search world or owner');
    const filter=select({all:'All worlds',live:'Running',off:'Stopped',other:'Needs attention'},'all','World status');
    const user=input('Cartofia username');
    const create=div('toolbar mc-create',user,createButton(user,'Create world'));
    const access=small('');
    const canManage=allowed('server_control');
    function roster(p) {
      if (!p) return small('Player count unknown');
      const names=p.names||[];
      const missing=p.online-names.length;
      return div('mc-players',strong(count(p.online)+' / '+count(p.max)+' players'),
        p.online>0 && small(names.length?names.join(', ')+(missing>0?' · '+missing+' more':''):'Names unavailable'));
    }
    function actions(w,active,players,target='main') {
      if (!canManage || (w&&!w.manageable) || active==null) return;
      if (active && players?.online!==0) return small(players?'Occupied · stop locked':'Waiting for player count');
      return div('actions',control(active?'stop':'start',w,target),
        !active && w && allowed('owner') && w.deletable && control('delete',w));
    }
    function service(key,title,info,d) {
      const row=d?.health?.services[key];
      const state=row?.state||'unknown', up=state==='active', off=state==='inactive';
      const gateway=key==='proxy', game=key==='main'||key==='public';
      const p=row?.players;
      const label=up?(gateway||p?'Online':'No ping'):off?(game?'Asleep':'Offline'):nice(state);
      const node=div('mc-service',div('row',el('h3','',title),chip(label,label!=='Online')),
        small({main:info.version||'Shared world',public:'Shared world slot',hub:'Arrival lobby',proxy:'Velocity'}[key]));
      if (up) {
        node.append(div('mc-stats',...[
          ['Uptime',row.uptime==null?'—':duration(row.uptime)],
          ['RAM',row.memory==null?'—':size(row.memory)],
          ['CPU',row.cpu==null?'—':row.cpu+'%']
        ].map(([name,value])=>div('row',small(name),strong(value)))));
        if (!gateway) node.append(roster(p));
      } else if (off && game) {
        node.append(small('Starts on demand'));
      } else if (key==='main' && !row && info.players) {
        node.append(roster(info.players));
      } else if (!row) {
        node.append(small('Service data unavailable'));
      }
      if (game && (up||off)) {
        const controls=actions(null,up,p,key);
        if (controls) node.append(controls);
      }
      return node;
    }
    function renderWorlds() {
      const q=search.value.trim().replace(/^@/,'').toLowerCase();
      const items=(data?.worlds||[]).filter(w=>{
        const state=w.state!=='ready'||w.running==null?'other':w.running?'live':'off';
        return (filter.value==='all'||filter.value===state) && (w.slug+' '+(w.owner||'')).toLowerCase().includes(q);
      });
      personal.replaceChildren(...(data?.unavailable?[div('warning','World status unavailable. Controls are paused.')]:[]),
        ...items.map(w=>{
          const ready=w.state==='ready';
          return line(div('mc-owner',strong(w.slug),small('@'+(w.owner||'unknown')+(w.address?' · '+w.address:'')),
            small('Created '+date(w.created_at)+' · Last active '+date(w.last_active_at))),
            w.running===true && roster(w.players),chip(ready?status(w):nice(w.state),!w.running),
            !data.unavailable && ready && actions(w,w.running,w.players),
            !data.unavailable && w.state==='pending' && w.owner && w.manageable && data.creation && createButton(w.owner,'Retry creation'));
        }),...(!items.length?[empty(data?.worlds.length?'No matching worlds.':'No personal worlds.')]:[]));
    }
    function update(info,d,directoryData) {
      directory.refresh(directoryData);
      operators?.refresh(directoryData?.operators);
      data=d;
      network.replaceChildren(...Object.entries({main:'Main',public:'Public',hub:'Hub',proxy:'Proxy'})
        .map(([key,title])=>service(key,title,info,d)));
      const disk=d?.health?.disk;
      storage.replaceChildren();
      if (disk) {
        const bar=el('span');
        bar.style.width=(100-100*disk.free/disk.total)+'%';
        storage.append(strong('Storage'),div('track',bar),small(size(disk.free)+' free of '+size(disk.total)));
      }
      if (!d?.health) storage.append(div('warning','Service metrics unavailable. Main and Public controls are paused.'));
      create.hidden=!d?.creation||d.unavailable||!canManage;
      access.textContent=!canManage?'View only. Minecraft admins manage worlds.':!d?.creation?'World creation is paused.':'';
      renderWorlds();
    }
    function createButton(name,title) {
      return btn(title,async()=>{
        const key=typeof name==='string'?name:name.value.trim().replace(/^@/,'');
        if (!key) throw Error('Enter an existing username.');
        confirmAction('Create world','Create and start a personal world for @'+key+'?',async()=>{
          const result=await api('minecraft/create/'+encodeURIComponent(key),'POST',{});
          return 'Created '+result.server.slug+(result.start_error?' · '+result.start_error:'.');
        });
      },'primary');
    }
    search.type='search';
    search.oninput=filter.onchange=renderWorlds;
    redraw=update;
    update(mc,data,rosterData);
    root.replaceChildren(panel('Network health',div('',network,storage,small('CPU uses 100% per core. Player names may be incomplete.')),
      small('Refreshes every 10s')),...(operators?[operators.element]:[]),
      directory.element,panel('Personal worlds',div('',div('toolbar',search,filter),personal,access,canManage && create)));
    if (allowed('owner')) root.append(mainAccess(),terminal());
  }
  const mcInfo=()=>api('/api/minecraft/info');
  const gamePlayers=()=>allowed('minecraft')?api('minecraft/players').catch(()=>null):null;
  const worlds=()=>auth.rights.minecraft?api('minecraft'):null;
  async function show() {
    if (!auth) return;
    const v=++epoch;
    $('updated').textContent='Updating…';
    $('updated').className='';
    const requested=location.hash.slice(1);
    section=Object.hasOwn(sections,requested) && allowed(requested)?requested:Object.keys(sections).find(allowed);
    if (!section) return clear('No dashboard sections are available for this account.');
    if (requested!==section) history.replaceState(null,'','#'+section);
    for (const a of document.querySelectorAll('nav a')) {
      if (a.hash==='#'+section) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    document.querySelector('dialog').close();
    $('detail').replaceChildren();
    $('section').textContent=document.querySelector('h1').textContent=sections[section];
    document.title=sections[section]+' · Cartofia Admin';
    $('actions').replaceChildren();
    root.replaceChildren(empty('Loading…'));
    feedback();
    redraw=null;
    window.scrollTo(0,0);
    if (['users','forum','archive','audit'].includes(section)) await directory(section);
    else if (section==='moderation') await centre();
    else if (section==='games') await games();
    else if (section==='staff') {
      const data=await api('staff');
      if (v===epoch) staff(data);
    } else if (section==='overview') {
      const result=await Promise.all([api('overview'),api('online'),mcInfo()]);
      if (v===epoch) overview(...result);
    } else if (section==='minecraft') {
      const result=await Promise.all([mcInfo(),worlds(),gamePlayers()]);
      if (v===epoch) minecraft(...result);
    } else {
      const data=await api(section==='visitors'?'online':'settings');
      if (v===epoch) (section==='visitors'?visitorView:settings)(data);
    }
    if (v===epoch) updated();
  }
  function updated() {
    $('updated').className='live';
    $('updated').textContent='Updated '+new Date().toLocaleTimeString('en-GB');
  }
  async function poll(verified=false) {
    if (document.hidden||!auth||pending) return;
    pending=true;
    const v=epoch;
    try {
      if ((!verified && !await verifyAccess()) || v!==epoch) return;
      if (section==='overview') {
        const data=await Promise.all([api('overview'),api('online'),mcInfo()]);
        if (v===epoch) overview(...data);
      } else if (section==='visitors'||section==='games') {
        const online=await api(section==='games'?'rooms':'online');
        if (v===epoch) redraw?.(online);
      } else if (section==='minecraft') {
        const data=await Promise.all([mcInfo(),worlds(),gamePlayers()]);
        if (v===epoch) redraw?.(...data);
      } else return;
      if (v===epoch) updated();
    } catch {
      if (v===epoch) { $('updated').textContent='Update failed'; $('updated').className=''; }
    } finally {pending=false;}
  }
  async function start() {
    const v=++epoch;
    try {
      const access=await api('access');
      if (v!==epoch) return;
      auth=access;
      sidebar();
      $('dashboard').style.visibility='';
      $('dashboard').hidden=false;
      $('gate').hidden=true;
      clearInterval(timer);
      timer=setInterval(poll,10000);
      await run(show);
    } catch { if (v===epoch) clear('Unable to connect to Cartofia.'); }
  }
  $('refresh').append(icon('refresh'));
  $('menu').append(icon('menu'));
  $('refresh').onclick=()=>run(async()=>{if(await verifyAccess()) await show();});
  $('menu').onclick=()=>{
    if (!compact.matches) document.body.classList.toggle('collapsed');
    setMenu(compact.matches&&!document.body.classList.contains('open'));
  };
  $('shade').onclick=()=>setMenu(false);
  $('close').onclick=()=>document.querySelector('dialog').close();
  $('close-menu').onclick=()=>{setMenu(false);$('menu').focus();};
  document.addEventListener('keydown',e=>{if (e.key==='Escape') setMenu(false);});
  compact.addEventListener('change',()=>setMenu(false));
  window.addEventListener('hashchange',()=>run(show));
  // Hide the previous account's data until the cookie has been checked again.
  document.addEventListener('visibilitychange',async()=>{
    if (!auth) return;
    if (document.hidden) {
      $('dashboard').style.visibility='hidden';
      document.querySelector('dialog').close();
      $('detail').replaceChildren();
      return;
    }
    if (await verifyAccess() && !document.hidden) {
      $('dashboard').style.visibility='';
      poll(true);
    }
  });
  window.addEventListener('pagehide',()=>clear('Checking access…'));
  window.addEventListener('pageshow',e=>{if(e.persisted) start();});
  start();
})();
