// Client-ID der App aus dem Spotify Developer Dashboard.
const CLIENT_ID='35c6431b5c904c9aa57aa1507cd906c8';

const $=s=>document.querySelector(s);
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const REDIRECT=location.origin+location.pathname;
const SCOPES='streaming user-read-email user-read-private playlist-read-private playlist-read-collaborative user-library-read user-modify-playback-state user-read-playback-state';
const MULT={5:1.5,10:1.2,20:1};
const MIN_POINTS=100;
// Alle Spotify-Befehle laufen über dieselbe Kette. Dadurch kann ein später
// gestarteter Song nicht von einer älteren Play-Anfrage überschrieben werden.
let hasLib=false,token=null,player=null,deviceId=null,pool=[],sel=new Set(),game={},playbackQueue=Promise.resolve(),playbackGeneration=0;
function setSuggestionsVisible(visible){
  const box=$('#sug');
  box.hidden=!visible;
  $('#send').disabled=visible;
  $('#skip').disabled=visible;
}
// Entfernt die Playlist-Auswahl sowohl aus dem Zustand als auch aus der Ansicht.
function clearPlaylistSelection(){
  sel.clear();
  document.querySelectorAll('#pls button').forEach(button=>button.setAttribute('aria-pressed','false'));
  $('#start').disabled=true;
}

const show=id=>document.querySelectorAll('section').forEach(s=>s.hidden=s.id!==id);
const err=m=>{const e=$('#err');e.textContent=m;e.style.display='block';clearTimeout(err.t);err.t=setTimeout(()=>e.style.display='none',6000)};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const label=t=>t.name+' – '+t.artists.map(a=>a.name).join(', ');
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\(.*?\)|\[.*?\]|\s-\s.*$/g,'').replace(/[^a-z0-9]/g,'');
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

/* ---------- Login (PKCE) ---------- */
async function login(){
  const id=CLIENT_ID;
  if(!crypto.subtle)return err('Login braucht http://127.0.0.1 oder https://.');
  const v=b64(crypto.getRandomValues(new Uint8Array(48)));LS.set('ver',v);
  const ch=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
  location.href='https://accounts.spotify.com/authorize?'+new URLSearchParams({client_id:id,response_type:'code',redirect_uri:REDIRECT,scope:SCOPES,code_challenge_method:'S256',code_challenge:ch});
}
async function tokenReq(p){
  const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:CLIENT_ID,...p})});
  const j=await r.json();
  if(!r.ok)throw new Error(j.error_description||'Login fehlgeschlagen');
  token=j.access_token;hasLib=(j.scope||'').includes('user-library-read');if(j.refresh_token)LS.set('ref',j.refresh_token);
  clearTimeout(tokenReq.t);tokenReq.t=setTimeout(()=>tokenReq({grant_type:'refresh_token',refresh_token:LS.get('ref')}).catch(()=>{}),(j.expires_in-60)*1000);
}
async function api(path,opt={}){
  const r=await fetch('https://api.spotify.com/v1'+path,{...opt,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
  if(r.status===204)return null;
  const j=await r.json().catch(()=>null);
  if(!r.ok)throw new Error((j&&j.error&&j.error.message)||('Fehler '+r.status));
  return j;
}
const rel=u=>u.replace('https://api.spotify.com/v1','');

/* ---------- Player ---------- */
function startPlayer(){
  if(player)return;
  window.onSpotifyWebPlaybackSDKReady=()=>{
    player=new Spotify.Player({name:'Spotify Song Guesser',getOAuthToken:cb=>cb(token),volume:(+$('#vol').value||80)/100});
    player.addListener('ready',e=>{deviceId=e.device_id;$('#dev').textContent='Player bereit. Wähle eine oder mehrere Playlists.'});
    player.addListener('account_error',()=>err('Für die Wiedergabe ist Spotify Premium nötig.'));
    ['authentication_error','initialization_error'].forEach(n=>player.addListener(n,e=>err(e.message)));
    player.connect();
  };
  const s=document.createElement('script');s.src='https://sdk.scdn.co/spotify-player.js';document.body.appendChild(s);
}

/* ---------- Playlists ---------- */
async function home(){
  show('home');startPlayer();
  clearPlaylistSelection();
  try{
    const me=await api('/me');
    let url='/me/playlists?limit=50',list=[];
    while(url){const j=await api(url);list.push(...j.items.filter(Boolean));url=j.next?rel(j.next):null}
    const total=list.length;
    list=list.filter(p=>p.collaborative||(p.owner&&p.owner.id===me.id));
    list.unshift({id:'liked',name:'Lieblingssongs'});
    $('#hide').textContent=total>list.length?`${total-list.length} Playlists anderer Ersteller sind ausgeblendet, weil Spotify das Auslesen nur bei eigenen Playlists erlaubt. Kopiere deren Songs in eine eigene Playlist, um sie zu nutzen.`:'';
    const box=$('#pls');box.innerHTML='';
    if(!list.length)box.innerHTML='<p>Keine Playlists gefunden. Lege in Spotify eine an und lade die Seite neu.</p>';
    list.forEach(p=>{
      const b=document.createElement('button');b.setAttribute('aria-pressed','false');
      const img=p.images&&p.images[0]?Object.assign(document.createElement('img'),{src:p.images[0].url,alt:''}):Object.assign(document.createElement('div'),{className:'ph'+(p.id==='liked'?' liked':'')});
      const n=document.createElement('b');n.textContent=p.name;
      const c=document.createElement('small');const tot=(p.tracks||p.items||{}).total;c.textContent=tot!=null?tot+' Songs':'';
      b.append(img,n,c);
      b.onclick=()=>{sel.has(p.id)?sel.delete(p.id):sel.add(p.id);b.setAttribute('aria-pressed',sel.has(p.id));$('#start').disabled=!sel.size};
      box.appendChild(b);
    });
  }catch(e){err(e.message)}
}
async function loadLiked(){
  const keep=x=>{const t=x&&x.track;return t&&t.uri&&t.type==='track'&&!t.is_local&&t.is_playable!==false};
  for(const lim of [50,20,10]){
    try{
      const q=o=>`/me/tracks?limit=${lim}&offset=${o}&market=from_token`;
      const first=await api(q(0));
      let offs=[];for(let o=lim;o<first.total;o+=lim)offs.push(o);
      offs=shuffle(offs).slice(0,Math.ceil(500/lim)-1);
      const pages=[first,...await Promise.all(offs.map(o=>api(q(o))))];
      return pages.flatMap(j=>j.items.filter(keep).map(x=>x.track));
    }catch(e){if(lim===10)throw e}
  }
}
async function loadTracks(id){
  if(id==='liked')return loadLiked();
  for(const base of ['items','tracks']){
    try{
      let url=`/playlists/${id}/${base}?limit=100&market=from_token`,out=[];
      while(url){const j=await api(url);
        for(const x of j.items){const t=x&&(x.track||x.item);if(t&&t.uri&&t.type==='track'&&!t.is_local&&t.is_playable!==false)out.push(t)}
        url=j.next?rel(j.next):null}
      return out;
    }catch(e){if(base==='tracks')throw e}
  }
}

/* ---------- Spiel ---------- */
async function start(){
  if(!deviceId)return err('Der Player ist noch nicht bereit. Einen Moment bitte.');
  player.activateElement();
  const btn=$('#start');btn.disabled=true;btn.textContent='Lade Songs …';
  try{
    let all=[],bad=0;
    for(const id of sel){try{all.push(...await loadTracks(id))}catch(e){bad++}}
    if(bad)err(bad+' Playlist(s) konnten nicht gelesen werden. Spotify erlaubt das nur für eigene Playlists.');
    pool=[...new Map(all.map(t=>[t.id,t])).values()];
    if(pool.length<4)throw new Error('Die Auswahl braucht mindestens 4 Songs.');
    const rounds=Math.min(+$('#rounds').value,pool.length);
    game={order:shuffle(pool).slice(0,rounds),i:0,score:0,clip:+$('#clip').value,mode:$('#mode').value,bad:new Set(),retry:0,results:[]};
    round();
  }catch(e){err(e.message)}
  btn.disabled=false;btn.textContent='Spiel starten';
}
// Setzt den aktuellen Song zurück und startet anschließend den Ausschnitt.
function round(){
  const t=game.t=game.order[game.i];
  const len=game.clip*1000;
  game.pos=Math.floor(t.duration_ms*.15+Math.random()*Math.max(0,t.duration_ms*.55-len));
  game.t0=0;game.tries=0;
  show('play');
  $('#prog').textContent=`Song ${game.i+1} von ${game.order.length}`;$('#score').textContent=game.score+' Punkte';
  $('#reveal').hidden=true;$('#guess').hidden=false;$('#msg').textContent='';$('#ans').value='';setSuggestionsVisible(false);
  const mc=game.mode==='mc';$('#typeBox').hidden=mc;$('#mcBox').hidden=!mc;
  if(mc){
    const box=$('#mcBox');box.innerHTML='';
    shuffle([t,...shuffle(pool.filter(x=>x.id!==t.id)).slice(0,3)]).forEach(x=>{
      const b=document.createElement('button');b.textContent=label(x);b.onclick=()=>answer(x.id===t.id,label(x));box.appendChild(b)});
  }else $('#ans').focus();
  playClip();
}
async function playClip(){
  clearTimeout(game.tm);
  const len=game.clip*1000,t=game.t;
  try{
    await stopPlayback();
    await playTrack(t.uri,game.pos);
  }
  catch(e){
    game.bad.add(t.id);
    const spare=shuffle(pool).find(x=>!game.order.includes(x)&&!game.bad.has(x.id));
    if(spare&&game.retry++<5){game.order[game.i]=spare;return round()}
    return err(e.message);
  }
  if(!game.t0)game.t0=Date.now();
  game.start=Date.now();game.remain=len;game.playing=true;$('#toggle').textContent='Pause';
  const ring=$('#ring');ring.style.transition='none';ring.style.strokeDashoffset='0';ring.getBoundingClientRect();
  ring.style.transition=`stroke-dashoffset ${len}ms linear`;ring.style.strokeDashoffset='716.3';
  $('#vinyl').classList.add('spin');
  game.tm=setTimeout(stop,len);
}
function freezeRing(){const r=$('#ring'),cur=getComputedStyle(r).strokeDashoffset;r.style.transition='none';r.style.strokeDashoffset=cur}
// Aktualisiert nur die Oberfläche sofort; der echte Spotify-Pause-Befehl
// wird danach über stopPlayback() geordnet an Spotify gesendet.
function updateStoppedState(){
  clearTimeout(game.tm);if(player)player.pause().catch(()=>{});
  freezeRing();$('#vinyl').classList.remove('spin');
  game.playing=false;game.remain=0;$('#toggle').textContent='Nochmal hören';
}
// Veraltete Wiedergabeoperationen werden durch die Generation ungültig.
function queuePlayback(operation){
  const next=playbackQueue.then(operation);
  playbackQueue=next.catch(()=>{});
  return next;
}
function stopPlayback(){
  playbackGeneration++;
  updateStoppedState();
  return queuePlayback(()=>api('/me/player/pause?device_id='+deviceId,{method:'PUT'}).catch(e=>{
    if(e.message!=='Player command failed: Restriction violated')err(e.message);
  }));
}
function playTrack(uri,position_ms=0){
  const generation=playbackGeneration;
  return queuePlayback(async()=>{
    if(generation!==playbackGeneration)return;
    await api('/me/player/play?device_id='+deviceId,{method:'PUT',body:JSON.stringify({uris:[uri],position_ms})});
  });
}
async function playRevealTrack(t){
  try{await playTrack(t.uri)}catch(e){err(e.message)}
}
function stop(){
  stopPlayback();
}
function replayClip(){
  if(!game.t)return;
  playClip();
}
async function toggle(){
  if(game.playing){
    clearTimeout(game.tm);
    game.remain=Math.max(0,game.remain-(Date.now()-game.start));
    player.pause().catch(()=>{});
    freezeRing();$('#vinyl').classList.remove('spin');
    game.playing=false;$('#toggle').textContent='Weiter';
  }else if(game.remain>0){
    try{await player.resume()}catch(e){return err(e.message)}
    game.start=Date.now();game.playing=true;$('#toggle').textContent='Pause';
    const ring=$('#ring');ring.style.transition=`stroke-dashoffset ${game.remain}ms linear`;ring.style.strokeDashoffset='716.3';
    $('#vinyl').classList.add('spin');
    game.tm=setTimeout(stop,game.remain);
  }else playClip();
}
function submit(){
  setSuggestionsVisible(false);
  const v=$('#ans').value.trim();if(!v)return;
  const t=game.t,hit=pool.find(x=>label(x)===v);
  const ok=hit?hit.id===t.id:norm(v)===norm(t.name);
  if(ok)return answer(true,v);
  game.tries++;
  if(game.tries>=3)return answer(false,v);
  $('#msg').textContent=`Leider falsch. Noch ${3-game.tries} ${3-game.tries===1?'Versuch':'Versuche'}.`;
  $('#ans').select();
}
function answer(ok,submittedAnswer='Übersprungen'){
  stop();
  const secs=(Date.now()-game.t0)/1000;
  const basePoints=Math.max(0,Math.round(1000*(1-secs/30)));
  const pts=ok?Math.max(MIN_POINTS,Math.round(basePoints*MULT[game.clip])):0;
  game.score+=pts;
  const t=game.t;
  game.results.push({title:t.name,artist:t.artists.map(a=>a.name).join(', '),answer:submittedAnswer,ok,uri:t.uri});
  $('#guess').hidden=true;$('#reveal').hidden=false;
  $('#cimg').src=(t.album.images[0]||{}).url||'';
  $('#ctitle').textContent=t.name;$('#cart').textContent=t.artists.map(a=>a.name).join(', ');
  $('#cpts').textContent=ok?`+${pts} Punkte`:'Keine Punkte';
  $('#cpts').style.color=ok?'var(--ac)':'var(--bad)';
  $('#score').textContent=game.score+' Punkte';
  $('#next').textContent=game.i+1>=game.order.length?'Ergebnis ansehen':'Nächster Song';
  // Der letzte Song darf beim Öffnen der Ergebnisansicht nicht starten.
  if(game.i+1<game.order.length)playRevealTrack(t);
}
async function next(){
  // Vor dem Wechsel wird auch ein bereits angeforderter Reveal-Song beendet.
  await stopPlayback();
  game.i++;game.retry=0;
  if(game.i<game.order.length)return round();
  const best=Math.max(game.score,+LS.get('best')||0);
  $('#final').textContent=game.score;
  const correct=game.results.filter(r=>r.ok).length;
  $('#correct').textContent=`${correct} von ${game.results.length} Songs richtig erraten`;
  $('#best').textContent=game.score>=best&&game.score>0?'Neuer Highscore!':`Dein Highscore: ${best}`;
  const results=$('#results');
  results.innerHTML='';
  game.results.forEach(result=>{
    const item=document.createElement('li');
    item.className=result.ok?'result ok':'result bad';
    const info=document.createElement('div');
    info.className='result-info';
    const title=document.createElement('strong');
    title.textContent=result.title;
    const artist=document.createElement('span');
    artist.textContent=result.artist;
    const answer=document.createElement('span');
    answer.textContent=`Deine Antwort: ${result.answer}`;
    info.append(title,artist,answer);
    const actions=document.createElement('div');
    actions.className='result-actions';
    const status=document.createElement('b');
    status.textContent=result.ok?'Richtig':'Falsch';
    const play=document.createElement('button');
    play.className='ghost result-play';
    play.type='button';
    play.textContent='▶ Abspielen';
    play.onclick=()=>playResult(result.uri);
    actions.append(status,play);
    item.append(info,actions);
    results.appendChild(item);
  });
  LS.set('best',best);show('end');
}
async function playResult(uri){
  try{await stopPlayback();await playTrack(uri)}catch(e){err(e.message)}
}

function logout(){
  clearTimeout(tokenReq.t);
  clearTimeout(game.tm);
  if(player){
    stopPlayback();
    player.disconnect();
  }
  token=null;
  hasLib=false;
  player=null;
  deviceId=null;
  pool=[];
  sel.clear();
  game={};
  LS.del('ref');
  LS.del('ver');
  location.replace(REDIRECT);
}

function suggest(){
  const q=norm($('#ans').value),box=$('#sug');
  box.innerHTML='';
  const hits=q?pool.filter(t=>norm(label(t)).includes(q)).slice(0,6):[];
  hits.forEach(t=>{
    const li=document.createElement('li');li.textContent=label(t);li.setAttribute('role','option');
    li.onpointerdown=e=>e.stopPropagation();
    li.ontouchstart=e=>e.stopPropagation();
    li.onclick=e=>{e.stopPropagation();$('#ans').value=label(t);setSuggestionsVisible(false)};
    box.appendChild(li);
  });
  setSuggestionsVisible(!!hits.length);
}

/* ---------- Start ---------- */
$('#login').onclick=login;
$('#start').onclick=start;
$('#send').onclick=submit;
$('#ans').onkeydown=e=>{if(e.key==='Enter')submit()};
$('#ans').oninput=suggest;
$('#toggle').onclick=toggle;
$('#replay').onclick=replayClip;
function setVolume(value){
  LS.set('vol',value);
  $('#vol').value=value;
  $('#endVol').value=value;
  if(player)player.setVolume(value/100);
}
$('#vol').oninput=e=>setVolume(e.target.value);
$('#endVol').oninput=e=>setVolume(e.target.value);
$('#skip').onclick=()=>answer(false,'Übersprungen');
$('#next').onclick=next;
$('#again').onclick=async()=>{
  await stopPlayback();
  clearPlaylistSelection();
  home();
};
$('#logout').onclick=logout;
$('#logoutPlay').onclick=logout;
$('#logoutEnd').onclick=logout;

(async function init(){
    if(location.protocol==='file:')err('Bitte die Seite über http://127.0.0.1 oder https:// öffnen, nicht direkt als Datei.');
  setVolume(LS.get('vol')||80);
  const code=new URLSearchParams(location.search).get('code');
  try{
    if(code){
      await tokenReq({grant_type:'authorization_code',code,redirect_uri:REDIRECT,code_verifier:LS.get('ver')});
      history.replaceState({},'',REDIRECT);
    }else if(LS.get('ref')&&CLIENT_ID){
      await tokenReq({grant_type:'refresh_token',refresh_token:LS.get('ref')});
    }
  }catch(e){err(e.message)}
  if(token&&!hasLib){token=null;LS.del('ref');err('Für die Lieblingssongs ist eine neue Berechtigung nötig. Bitte erneut mit Spotify verbinden.')}
  if(token)home();else show('connect');
})();
