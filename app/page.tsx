"use client";
import {useEffect,useRef,useState} from "react";
import {mergeMessages,visibleMessages} from "../lib/chat-client.mjs";
import {MessageCircle,Sparkles,LockKeyhole,Copy,LogOut,Send,Users,ShieldCheck,Check,Plus} from "lucide-react";
type Msg={id:number;nickname:string;role:string;text:string;created_at:number;mine:boolean;client_id:string;status?:"sending"|"failed";error?:string};
type Pending=Msg&{status:"sending"|"failed"};
type Room={path:string;maxMembers:number;cursor:number;aiPending:boolean;aiNotice:string;title:string;nickname:string;messages:Msg[];members:{nickname:string;online:boolean}[];aiBusy:boolean;aiPaused:boolean;aiCount:number;model:string};
type ApiError=Error&{status?:number};
async function api<T=Room>(path:string,data?:unknown,owner?:string):Promise<T>{
 const res=await fetch("/api/"+path,{method:data===undefined?"GET":"POST",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{"Content-Type":"application/json",...(owner&&owner!=="session"?{Authorization:"Bearer "+owner}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})});
 const body=await res.json() as {error?:string};if(!res.ok){const e:ApiError=new Error(body.error||"연결하지 못했어요.");e.status=res.status;throw e;}return body as T;
}
function Brand(){return <a className="brand" href="/" aria-label="우리들의 대화 처음으로"><span className="brand-mark"><MessageCircle size={22}/></span><span>우리들의 대화<span className="brand-sub">FRIENDS & GEMINI</span></span></a>;}
type AdminProps={adminStatus?:"owner"|"anonymous"|"denied";adminSignInPath?:string;adminSignOutPath?:string};
export default function Home({adminStatus,adminSignInPath,adminSignOutPath}:AdminProps={}){
 const[roomId,setRoomId]=useState(""),[owner,setOwner]=useState(adminStatus==="owner"?"session":""),[ready,setReady]=useState(false),[room,setRoom]=useState<Room|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const[nickname,setNickname]=useState(""),[password,setPassword]=useState(""),[key,setKey]=useState(""),[title,setTitle]=useState("우리의 수다방"),[free,setFree]=useState(false);
 const[maxMembers,setMaxMembers]=useState(2);
 const[linking,setLinking]=useState(false);
 const[busy,setBusy]=useState(false),[draft,setDraft]=useState(""),[link,setLink]=useState(""),[checking,setChecking]=useState(true),[connected,setConnected]=useState(true),[outbox,setOutbox]=useState<Pending[]>([]);
 const bottom=useRef<HTMLDivElement>(null),composer=useRef<HTMLTextAreaElement>(null),lastMessages=useRef(""),latestCursor=useRef(0),inFlight=useRef(new Set<string>());
 function acceptSnapshot(snapshot:Room){
  latestCursor.current=Math.max(latestCursor.current,snapshot.cursor||0);
  setRoom(current=>current?{...snapshot,messages:mergeMessages(current.messages,snapshot.messages)}:snapshot);
  const ids=new Set(snapshot.messages.map(m=>m.client_id));
  setOutbox(current=>current.filter(m=>!ids.has(m.client_id)));
  setConnected(true);
 }
 useEffect(()=>{let cancelled=false;void(async()=>{const u=new URL(location.href);const recoveryToken=new URLSearchParams(u.hash.slice(1)).get("setup");if(recoveryToken&&u.pathname==="/admin"){setLinking(true);try{await api("admin/link",{},recoveryToken);if(!cancelled){setOwner("session");setNotice("관리자 계정을 연결했어요. 다음부터는 /admin으로 바로 들어오세요.");}}catch(e){if(!cancelled){setOwner("");setError((e as Error).message);}}finally{if(!cancelled)setLinking(false);}}else{setOwner(recoveryToken||(adminStatus==="owner"?"session":""));}if(u.hash)history.replaceState(null,"",u.pathname+u.search);let id=u.searchParams.get("room")||"";const slug=u.pathname.match(/^\/rooms\/([^/]+)\/?$/)?.[1];if(!id&&slug){try{const resolved=await api<{room:string}>("resolve/"+slug);id=resolved.room;}catch(e){if(!cancelled)setError((e as Error).message);}}if(!cancelled){setRoomId(id);setReady(true);}})();return()=>{cancelled=true;};},[]);
 useEffect(()=>{
  if(!ready||!roomId){setChecking(false);return;}
  let cancelled=false,refreshing=false;
  const refresh=async()=>{
   if(document.hidden||refreshing)return;
   refreshing=true;
   try{
    const snapshot=await api("rooms/"+roomId+"?after="+latestCursor.current);
    if(!cancelled)acceptSnapshot(snapshot);
   }catch(e){
    if(cancelled)return;
    if((e as ApiError).status===401)setRoom(null);
    else{setConnected(false);if(!room)setError((e as Error).message);}
   }finally{refreshing=false;if(!cancelled)setChecking(false);}
  };
  void refresh();
  const timer=setInterval(refresh,1000);
  document.addEventListener("visibilitychange",refresh);
  return()=>{cancelled=true;clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
 },[ready,roomId]);
 useEffect(()=>{
  const ids=(room?visibleMessages(room.messages,outbox):[]).map((m:Msg)=>m.client_id||m.id).join(",");
  if(ids!==lastMessages.current){bottom.current?.scrollIntoView({behavior:"smooth",block:"end"});lastMessages.current=ids;}
 },[room?.messages,outbox]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),3500);return()=>clearTimeout(t);},[notice]);
 async function join(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError("");
  try{await api("rooms/"+roomId+"/join",{nickname,password});setPassword("");latestCursor.current=0;acceptSnapshot(await api("rooms/"+roomId));}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function setup(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError("");
  try{const r=await api<{room:string;path:string}>("setup",{title,password,key,freeConfirmed:free,maxMembers},owner);setKey("");setPassword("");setLink(location.origin+r.path);}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function deliver(item:Pending){
  if(inFlight.current.has(item.client_id))return;
  inFlight.current.add(item.client_id);
  setOutbox(current=>current.map(m=>m.client_id===item.client_id?{...m,status:"sending",error:undefined}:m));
  try{
   const result=await api<{message:Msg}>("rooms/"+roomId+"/messages",{text:item.text,clientId:item.client_id});
   setRoom(current=>current?{...current,messages:mergeMessages(current.messages,[result.message]),aiPending:true}:current);
   setOutbox(current=>current.filter(m=>m.client_id!==item.client_id));
   setConnected(true);
  }catch(e){
   setOutbox(current=>current.map(m=>m.client_id===item.client_id?{...m,status:"failed",error:(e as Error).message}:m));
   if((e as ApiError).status===401)setError("입장 정보가 만료됐어요. 다시 입장해 주세요.");
  }finally{inFlight.current.delete(item.client_id);}
 }
 function send(e:React.FormEvent){
  e.preventDefault();
  const text=draft.trim();if(!text||!room)return;
  const item:Pending={id:-Date.now(),client_id:crypto.randomUUID(),nickname:room.nickname,role:"human",text,created_at:Date.now(),mine:true,status:"sending"};
  setDraft("");setError("");
  setOutbox(current=>[...current,item]);
  void deliver(item);
  composer.current?.focus();
 }
 async function copy(value:string){try{await navigator.clipboard.writeText(value);setNotice("초대 링크를 복사했어요. 카톡으로 보내 주세요.");}catch{setNotice("주소를 길게 눌러 복사해 주세요.");}}
 async function leave(){try{await api("rooms/"+roomId+"/leave",{});setRoom(null);setOutbox([]);latestCursor.current=0;setNotice("채팅방에서 나왔어요.");}catch(e){setError((e as Error).message);}}
 const displayed:Msg[]=room?visibleMessages(room.messages,outbox):[];
 if(!ready||checking||linking)return <main className="loading"><Brand/><p>{linking?"관리자 계정을 연결하고 있어요…":"대화할 자리를 준비하고 있어요…"}</p></main>;
 return <div className={room?"app-shell":"welcome-shell"}>
 <header className="site-header"><Brand/><div className="header-actions"><span className="header-note"><LockKeyhole size={14}/> 우리만의 작은 대화 공간</span>{owner==="session"?<a className="admin-entry" href={adminSignOutPath} target="_top">관리자 로그아웃</a>:<a className="admin-entry" href="/admin"><LockKeyhole size={14}/> 관리자</a>}</div></header>
 {error&&!roomId&&!owner&&<div className="entry-error" role="alert">{error}</div>}
 {notice&&<div className="toast" role="status"><Check size={17}/>{notice}</div>}
 {room?<main className="chat-layout">
 <aside className="sidebar"><div className="section-label">OUR LITTLE ROOM</div><h1>{room.title}</h1><p className="sidebar-copy">함께 나누는 이야기에<br/>새로운 생각 하나를 더해 봐요.</p><div className="member-heading"><Users size={16}/> 함께하는 사람들 <span>{room.members.length} / {room.maxMembers}명</span></div>
 <div className="members">{room.members.map((m,i)=><div className="member" key={m.nickname}><span className={"avatar human-"+i}>{m.nickname.slice(0,1)}</span><div><strong>{m.nickname}{m.nickname===room.nickname&&<small>나</small>}</strong><span className="member-state">{m.online?"접속 중":"자리 비움"}</span></div><span className={"presence "+(m.online?"online":"")}/></div>)}
 {room.members.length<room.maxMembers&&<div className="member waiting"><span className="avatar"><Plus size={19}/></span><span>친구를 기다리는 중</span></div>}
 <div className="member"><span className="avatar ai-avatar"><Sparkles size={19}/></span><div><strong>제미나이 <small>AI</small></strong><span className="member-state">{room.aiPaused?"오늘은 쉬는 중":"대화에 함께해요"}</span></div></div></div>
 <button className="invite-button" onClick={()=>void copy(location.origin+room.path)}><Copy size={17}/> 초대 링크 복사</button><div className="sidebar-bottom"><div className="free-card"><ShieldCheck size={20}/><div><strong>자연스럽게 함께하는 AI</strong><p>오늘 {room.aiCount} / 30회<br/>Google 무료 한도는 별도예요.</p></div></div><button className="leave-button" onClick={()=>void leave()}><LogOut size={16}/> 채팅방 나가기</button></div></aside>
 <section className="chat-panel" aria-label="실시간 채팅"><div className="chat-heading"><div><span className="section-label">LET’S TALK</span><h2>지금, 우리 이야기</h2></div><span className={"connection "+(!connected?"offline":"")}>{connected?"실시간 연결":"다시 연결 중"}</span></div>
 <div className="message-scroll"><div className="room-start"><span><LockKeyhole size={13}/> 비밀번호로 입장한 우리만의 방</span></div>
 {room.messages.length===0&&<div className="empty-chat"><div className="empty-symbol"><MessageCircle size={33}/><Sparkles size={21}/></div><h3>첫 이야기를 꺼내 볼까요?</h3><p>가벼운 안부도, 진지한 고민도 좋아요.<br/>제미나이도 자연스럽게 대화에 함께해요.</p><div className="prompt-chips">{["우리 주말에 뭐 할까?","오늘 하루 어땠어?"].map(t=><button key={t} onClick={()=>{setDraft(t);composer.current?.focus();}}>{t}</button>)}</div></div>}
 {displayed.map(m=><article key={m.client_id||m.id} className={"message "+(m.mine?"mine":"")+" "+(m.role==="ai"?"ai-message":"")}><span className={"message-avatar avatar "+(m.role==="ai"?"ai-avatar":"")}>{m.role==="ai"?<Sparkles size={17}/>:m.nickname.slice(0,1)}</span><div className="message-body"><div className="message-meta"><strong>{m.nickname}</strong>{m.role==="ai"&&<span className="ai-tag">AI</span>}<time dateTime={new Date(m.created_at).toISOString()}>{new Date(m.created_at).toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit"})}</time></div><div className="bubble">{m.text}</div>{m.status&&<div className={"delivery-status "+m.status} role="status">{m.status==="sending"?"전송 중…":<><span>{m.error||"전송하지 못했어요."}</span><button type="button" onClick={()=>void deliver(m as Pending)}>다시 보내기</button></>}</div>}</div></article>)}
 {((room.aiBusy||room.aiPending)&&!room.aiPaused&&!room.aiNotice)&&<div className="thinking" role="status"><Sparkles size={16}/> 제미나이가 대화를 이어가고 있어요<span>···</span></div>}<div ref={bottom}/></div>
 <div className="composer-area">{room.aiNotice&&<div className="ai-notice" role="status"><Sparkles size={15}/>{room.aiNotice}</div>}{error&&<div className="error-banner" role="alert">{error}<button aria-label="알림 닫기" onClick={()=>setError("")}>×</button></div>}
 <div className="composer-toolbar"><span className="auto-participation"><Sparkles size={15}/> 제미나이가 자연스럽게 함께해요</span><span>친구들과 편하게 이야기하세요</span></div>
 <form onSubmit={send} className="composer"><textarea ref={composer} aria-label="메시지" placeholder="지금 떠오르는 이야기를 적어 보세요" value={draft} maxLength={2000} rows={2} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();void send(e);}}}/><button className="send-button" disabled={!draft.trim()} type="submit" aria-label="메시지 보내기"><Send size={19}/><span>보내기</span></button></form><p className="composer-hint"><span>Enter로 보내기 · Shift + Enter로 줄바꿈</span><span>{draft.length} / 2,000</span></p></div></section></main>:
 <main className="welcome-layout"><section className="welcome-story"><span className="eyebrow"><span/> A LITTLE SPACE TO TALK TOGETHER</span><h1>우리의 이야기,<br/>그리고 <span>새로운 생각.</span></h1><p>친구들과 편하게 이야기하면,<br/>제미나이도 자연스럽게 대화에 함께해요.</p><div className="conversation-art" aria-hidden="true"><div className="art-bubble art-one"><span className="tiny-avatar">나</span>우리 주말에 뭐 할까?</div><div className="art-bubble art-two">같이 새로운 거 해 보자!<span className="tiny-avatar friend">친구</span></div><div className="art-bubble art-three"><Sparkles size={20}/><div>좋아! 같이 아이디어를 찾아볼까?<small>제미나이 · 대화에 함께해요</small></div></div><div className="art-caption">서로 다른 곳에서도, 같은 이야기 속으로.</div></div><div className="story-footer"><LockKeyhole size={15}/> 비밀번호 입장<span>·</span><Users size={16}/> 2~6명 + AI</div></section>
 <section className="entry-card">{owner?<><span className="card-icon"><Sparkles size={25}/></span><span className="section-label">FOR THE HOST</span><h2>우리의 대화방 만들기</h2><p className="card-description">처음 한 번만 설정하면 돼요.<br/>친구는 링크와 방 비밀번호만 있으면 입장해요.</p>
 {link?<div className="created"><div className="success-mark"><Check size={25}/></div><h3>대화방이 준비됐어요</h3><p>친구에게 초대 링크와<br/>방 비밀번호를 따로 알려 주세요.</p><label htmlFor="invite-result">초대 링크</label><input id="invite-result" readOnly value={link} onFocus={e=>e.target.select()}/><button className="primary" onClick={()=>void copy(link)}><Copy size={17}/> 링크 복사</button><a className="secondary-link" href={link}>채팅방 입장하기</a></div>:
 <form onSubmit={setup} className="entry-form"><label>방 이름<input required maxLength={40} value={title} onChange={e=>setTitle(e.target.value)} autoComplete="off"/></label><label>참여 인원 (AI 제외)<select value={maxMembers} onChange={e=>setMaxMembers(Number(e.target.value))}>{[2,3,4,5,6].map(n=><option value={n} key={n}>{n}명</option>)}</select><small>정한 인원에 제미나이가 함께 참여해요.</small></label><label>방 비밀번호<input required type="password" minLength={8} maxLength={128} placeholder="8자 이상, 친구와 함께 사용할 비밀번호" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/></label><label>Gemini API 키<input required type="password" placeholder="Google AI Studio에서 발급한 키" value={key} onChange={e=>setKey(e.target.value)} autoComplete="off" spellCheck={false}/><small>키는 암호화해 서버에 보관해요. 친구에게 표시되지 않아요.</small></label><label className="checkbox-label"><input type="checkbox" checked={free} onChange={e=>setFree(e.target.checked)} required/><span>이 키의 Google 프로젝트에 결제가 연결되지 않은 무료 등급임을 확인했어요.</span></label>{error&&<p className="form-error" role="alert">{error}</p>}<button type="submit" className="primary" disabled={busy}>{busy?"대화방 만드는 중…":"대화방 만들기"}</button><p className="small-note">무료 등급의 입력·답변은 Google 제품 개선에 사용될 수 있어요. 결제 상태는 이 페이지에서 확인할 수 없어요.</p></form>}</>:
 adminStatus?<><span className="card-icon"><LockKeyhole size={25}/></span><span className="section-label">FOR THE HOST</span><h2>관리자 로그인</h2><p className="card-description">이 사이트를 만든 ChatGPT 계정으로 로그인해요.<br/>다음부터는 이 주소로 바로 들어올 수 있어요.</p>{adminStatus==="denied"?<><p className="form-error" role="alert">현재 로그인한 계정은 이 사이트의 관리자가 아니에요.</p><a className="primary admin-login" href={adminSignOutPath} target="_top">다른 계정으로 로그인</a></>:<a className="primary admin-login" href={adminSignInPath} target="_top"><LockKeyhole size={17}/> ChatGPT로 관리자 로그인</a>}<p className="small-note admin-login-note">이 페이지를 즐겨찾기해 두세요. 긴 설정 링크나 별도 관리자 비밀번호가 필요 없어요.</p></>:roomId?<><span className="card-icon"><LockKeyhole size={24}/></span><span className="section-label">COME ON IN</span><h2>이야기하러 왔어요</h2><p className="card-description">친구가 알려준 비밀번호로 입장하세요.<br/>같은 닉네임으로 재입장하면 이전 기기에서 나와요.</p><form onSubmit={join} className="entry-form"><label>내 닉네임<input required maxLength={16} placeholder="친구가 부르는 내 이름" value={nickname} onChange={e=>setNickname(e.target.value)} autoComplete="nickname"/></label><label>방 비밀번호<input required type="password" maxLength={128} placeholder="친구에게 받은 비밀번호" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label>{error&&<p className="form-error" role="alert">{error}</p>}<button className="primary" disabled={busy} type="submit">{busy?"입장하는 중…":"대화에 함께하기"}</button></form><div className="privacy-note"><ShieldCheck size={19}/><p>자동 대화 참여를 위해 최근 메시지 30개가 Google에 전달돼요. 무료 등급의 대화는 제품 개선에 사용될 수 있어요.</p></div></>:
 <><span className="card-icon"><MessageCircle size={27}/></span><span className="section-label">YOU’RE INVITED</span><h2>작은 대화의 시작</h2><p className="card-description">친구에게 받은 초대 링크로 들어와 주세요.<br/>링크와 방 비밀번호가 있으면 함께할 수 있어요.</p><a className="primary admin-home" href="/admin"><LockKeyhole size={18}/> 관리자 페이지 열기</a><p className="small-note">로그인 계정이나 API 키를 친구와 공유할 필요가 없어요.</p></>}</section></main>}
 {!room&&<footer className="page-footer"><span>우리들의 대화</span><span>가까운 대화, 조금 더 넓은 생각.</span></footer>}</div>;
}