const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PUBLIC_DIR = path.join(__dirname, "public");

// Statik dosyaları çalışma dizinine değil, server.js konumuna göre sun.
app.use(express.static(PUBLIC_DIR));
app.get("/", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});
app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "101-okey-online" });
});

const rooms = new Map();
const COLORS = ["red","blue","black","yellow"];
const makeDeck = () => {
  const d=[]; let id=0;
  for(let copy=0;copy<2;copy++) for(const c of COLORS) for(let n=1;n<=13;n++) d.push({id:id++,c,n});
  d.push({id:id++,c:"joker",n:0},{id:id++,c:"joker",n:0});
  for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]];}
  return d;
};
const code = () => crypto.randomBytes(3).toString("hex").toUpperCase();
function publicState(r, socketId) {
  return {
    code:r.code, started:r.started, host:r.host, turn:r.turn,
    phase:r.phase, indicator:r.indicator, okey:r.okey,
    discard:r.discard, stockCount:r.stock.length,
    players:r.players.map((p,i)=>({seat:i,name:p.name,bot:p.bot,connected:p.bot || !!io.sockets.sockets.get(p.socketId),count:p.hand.length})),
    mySeat:r.players.findIndex(p=>p.socketId===socketId),
    myHand:(r.players.find(p=>p.socketId===socketId)||{}).hand || [],
    message:r.message
  };
}
function emitRoom(r) {
  for(const p of r.players) if(!p.bot && p.socketId) io.to(p.socketId).emit("state", publicState(r,p.socketId));
}
function roomFor(socket, roomCode) {
  const r=rooms.get(String(roomCode||"").toUpperCase());
  if(!r) { socket.emit("notice","Oda bulunamadı."); return null; }
  return r;
}
function addPlayer(r, socket, name) {
  if(r.started || r.players.length>=4) return false;
  if(r.players.some(p=>p.socketId===socket.id)) return true;
  r.players.push({socketId:socket.id,name:String(name||"Oyuncu").slice(0,18),bot:false,hand:[]});
  socket.join(r.code); socket.data.room=r.code;
  return true;
}
function startGame(r) {
  if(r.started) return;
  while(r.players.length<4) r.players.push({socketId:null,name:"Bot "+(r.players.length),bot:true,hand:[]});
  const deck=makeDeck();
  r.indicator=deck.pop();
  r.okey={c:r.indicator.c,n:r.indicator.n===13?1:r.indicator.n+1};
  r.players.forEach((p,i)=>{p.hand=[];for(let j=0;j<(i===0?22:21);j++)p.hand.push(deck.pop());});
  r.stock=deck; r.discard=[deck.pop()]; r.turn=0; r.phase="draw"; r.started=true;
  r.message="Oyun başladı. Sıra "+r.players[0].name+" oyuncusunda.";
  emitRoom(r); runBots(r);
}
function runBots(r) {
  if(!r || !r.started) return;
  const step=()=>{
    if(!r.started || !r.players[r.turn]?.bot) return;
    const p=r.players[r.turn];
    if(r.phase==="draw"){
      if(r.stock.length) p.hand.push(r.stock.pop());
      else if(r.discard.length) p.hand.push(r.discard.pop());
      r.phase="discard";
    }
    if(r.phase==="discard" && p.hand.length){
      // Basic bot strategy: discard the highest isolated-looking tile.
      let idx=0, score=-999;
      for(let i=0;i<p.hand.length;i++){
        const t=p.hand[i];
        const support=p.hand.filter((x,j)=>j!==i && ((x.n===t.n&&x.c!==t.c)||(x.c===t.c&&Math.abs(x.n-t.n)===1))).length;
        const s=(t.c==="joker"?-100:t.n)-support*15;
        if(s>score){score=s;idx=i;}
      }
      r.discard.push(p.hand.splice(idx,1)[0]);
      r.turn=(r.turn+1)%4; r.phase="draw";
      r.message="Bot hamlesini yaptı.";
    }
    emitRoom(r);
    if(r.players[r.turn]?.bot) setTimeout(step,650);
  };
  if(r.players[r.turn]?.bot) setTimeout(step,650);
}

io.on("connection", socket=>{
  socket.on("createRoom", ({name})=>{
    let c=code(); while(rooms.has(c)) c=code();
    const r={code:c,host:socket.id,players:[],started:false,stock:[],discard:[],indicator:null,okey:null,turn:0,phase:"draw",message:"Oda kuruldu. Arkadaşlarını davet et."};
    rooms.set(c,r); addPlayer(r,socket,name); emitRoom(r);
  });
  socket.on("joinRoom", ({code:c,name})=>{
    const r=roomFor(socket,c); if(!r)return;
    if(!addPlayer(r,socket,name)){socket.emit("notice","Oda dolu veya oyun başlamış.");return;}
    r.message=(name||"Oyuncu")+" odaya katıldı."; emitRoom(r);
  });
  socket.on("startGame", ({code:c})=>{
    const r=roomFor(socket,c); if(!r)return;
    if(r.host!==socket.id){socket.emit("notice","Oyunu yalnızca oda sahibi başlatabilir.");return;}
    if(r.players.length<1){socket.emit("notice","Önce odaya katılın.");return;}
    startGame(r);
  });
  socket.on("draw", ({code:c,fromDiscard})=>{
    const r=roomFor(socket,c); if(!r||!r.started)return;
    const seat=r.players.findIndex(p=>p.socketId===socket.id);
    if(seat!==r.turn || r.phase!=="draw"){socket.emit("notice","Şu anda taş çekemezsiniz.");return;}
    const p=r.players[seat];
    if(fromDiscard){if(!r.discard.length){socket.emit("notice","Atıkta taş yok.");return;}p.hand.push(r.discard.pop());}
    else {if(!r.stock.length){socket.emit("notice","Kapalı deste bitti.");return;}p.hand.push(r.stock.pop());}
    r.phase="discard";r.message=p.name+" taş çekti.";emitRoom(r);
  });
  socket.on("discard", ({code:c,tileId})=>{
    const r=roomFor(socket,c); if(!r||!r.started)return;
    const seat=r.players.findIndex(p=>p.socketId===socket.id);
    if(seat!==r.turn || r.phase!=="discard"){socket.emit("notice","Şu anda taş atamazsınız.");return;}
    const p=r.players[seat], idx=p.hand.findIndex(t=>t.id===tileId);
    if(idx<0){socket.emit("notice","Seçilen taş elinizde bulunamadı.");return;}
    r.discard.push(p.hand.splice(idx,1)[0]);
    r.turn=(r.turn+1)%4;r.phase="draw";r.message="Sıra "+r.players[r.turn].name+" oyuncusunda.";
    emitRoom(r);runBots(r);
  });
  socket.on("disconnect",()=>{
    const c=socket.data.room, r=rooms.get(c); if(!r)return;
    const p=r.players.find(x=>x.socketId===socket.id);
    if(p){p.socketId=null;p.name=p.name+" (bağlantı koptu)";r.message="Bir oyuncunun bağlantısı kesildi.";emitRoom(r);}
    if(r.players.every(x=>x.bot||!x.socketId)) rooms.delete(c);
  });
});
const PORT=process.env.PORT||3000;
server.listen(PORT,()=>console.log("101 Okey Online listening on "+PORT));
