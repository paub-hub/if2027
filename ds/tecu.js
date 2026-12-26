/* t-ecu 2027 · lógica compartida de los formularios de ejercicios.
   Script clásico: define funciones globales que usan battle.html y classic.html.
   Necesita jspdf.umd.min.js cargado antes (window.jspdf). */

const $ = s => document.querySelector(s);

/* ----- Iconos (SVG en línea, viewBox 24, trazo) ----- */
const LINK_SVG = '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
const TRASH_SVG = '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
const CLOCK_SVG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>';

/* ----- Tiempos m:ss ----- */
const fmt = s => isFinite(s) ? Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0') : '';
// Acepta 1:30, 1.30 y 1,30 (el teclado numérico del móvil no siempre tiene «:»)
const parseT = v => { const m=/^(\d{1,2})[:.,]([0-5]\d)$/.exec((v||'').trim()); return m ? +m[1]*60 + +m[2] : null; };
// Al salir del campo lo deja como m:ss; también entiende solo cifras: 130 → 1:30, 45 → 0:45.
// (Las cifras solas no se interpretan mientras se escribe, para no marcar errores a medias.)
function normT(inp){ let v=inp.value.trim(); if(/^\d{1,4}$/.test(v)) v=(v.length>2?v.slice(0,-2):'0')+':'+v.slice(-2).padStart(2,'0');
  const t=parseT(v); if(t!=null && inp.value!==fmt(t)){ inp.value=fmt(t); inp.dispatchEvent(new Event('input',{bubbles:true})); } }

/* ----- Campos ----- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Fecha de hoy en hora local (valueAsDate usa UTC: en Ecuador, desde las 19:00 saldría mañana)
const todayISO = () => { const d=new Date(); return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
// «a, b y c»
const listY = a => a.length>1 ? a.slice(0,-1).join(', ')+' y '+a[a.length-1] : (a[0]||'');
const syncSel = () => document.querySelectorAll('select').forEach(x=>x.classList.toggle('empty',!x.value));
// Ordena los campos con error por su posición en la página
const byPosition = m => m.sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
// «Ver campo»: lleva al primer campo con error
function goFirst(m){ if(!m.length) return; m[0].scrollIntoView({behavior:'smooth',block:'center'}); if(m[0].tagName!=='DIV') setTimeout(()=>m[0].focus({preventScroll:true}),400); }
// Nombre de archivo sin tildes ni espacios
const safeName = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w]+/g,'-').replace(/^-|-$/g,'');

/* ----- Guardado local (localStorage) ----- */
const STATUS_TXT = '* Lo que escribas se guarda solo en este navegador';
function autosaver(key, collect){
  let t;
  return () => { syncSel(); clearTimeout(t); t=setTimeout(()=>{ try{ localStorage.setItem(key, JSON.stringify(collect())); }catch(e){} $('#status').textContent=STATUS_TXT+' · guardado a las '+new Date().toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'}); },300); };
}
function loadSaved(key){ try{ return JSON.parse(localStorage.getItem(key)); }catch(e){ return null; } }
function resetStatus(){ $('#status').textContent=STATUS_TXT+'.'; }
// Vacía el formulario. El botón #reset está dentro del form y tapa form.reset(): se llama al método del prototipo.
const resetForm = f => HTMLFormElement.prototype.reset.call(f);

/* ----- Archivos grandes (IndexedDB) ----- */
const IDB = { db:null,
  open(){ return this.db ? Promise.resolve(this.db) : new Promise((res,rej)=>{ const r=indexedDB.open('tecu-ejercicios',1); r.onupgradeneeded=()=>r.result.createObjectStore('files'); r.onsuccess=()=>res(this.db=r.result); r.onerror=()=>rej(r.error); }); },
  async op(mode, fn){ const db=await this.open(); return new Promise((res,rej)=>{ const tx=db.transaction('files',mode), q=fn(tx.objectStore('files')); tx.oncomplete=()=>res(q&&q.result); tx.onerror=()=>rej(tx.error); }); },
  put(k,v){ return this.op('readwrite',s=>s.put(v,k)); }, get(k){ return this.op('readonly',s=>s.get(k)); }, del(k){ return this.op('readwrite',s=>s.delete(k)); }
};

/* ----- Checks: pastillas de comprobación ----- */
function setChecks(ul, items){ ul.innerHTML = items.map(([st,txt],i)=>`<li class="${st}"><span class="ic">${st==='ok'?'✓':st==='bad'?'!':st==='warn'?'!':i+1}</span>${txt}</li>`).join(''); }

/* ----- TrickRow: combos ----- */
// Botón eslabón para una fila de truco; onToggle se llama tras cambiar el enlace
function addLink(row, linked, onToggle){
  const lk=document.createElement('button'); lk.type='button'; lk.className='link'; lk.innerHTML=LINK_SVG; row.querySelector('.i').after(lk);
  row.classList.toggle('linked', !!linked); lk.onclick=()=>{ row.classList.toggle('linked'); onToggle(); };
}
// Números, estado de combo y etiquetas accesibles de una lista de filas
function markCombos(rows){
  rows.forEach((c,i)=>{ const last=i===rows.length-1, linked=c.classList.contains('linked')&&!last;
    c.querySelector('.i').textContent=i+1;
    c.classList.toggle('in-combo', linked || (i>0 && rows[i-1].classList.contains('linked')));
    const b=c.querySelector('.link'), lab=(linked?'Quitar combo ':'Enlazar en combo ')+'el '+(i+1)+' con el '+(i+2); b.title=lab; b.setAttribute('aria-label',lab); b.setAttribute('aria-pressed',linked);
    const h=c.querySelector('.i'); if(h.hasAttribute('role')) h.setAttribute('aria-label','Truco '+(i+1)+' de '+rows.length+'. Arrastra o usa las flechas arriba y abajo para moverlo'); });
}
// Coloca el eslabón y la línea entre el número de un truco y el del siguiente.
// Si la fila tiene divisor (tablet/móvil), el eslabón se centra sobre él; si no, a mitad de camino.
function placeJoints(rows){
  rows.forEach((c,i)=>{ const n=rows[i+1]; if(!n) return; const a=c.querySelector('.i').getBoundingClientRect(), b=n.querySelector('.i').getBoundingClientRect();
    const j=Math.max(8,b.top-a.bottom), cr=c.getBoundingClientRect(), lk=c.querySelector('.link'), bw=parseFloat(getComputedStyle(c).borderBottomWidth)||0;
    c.querySelector('.i').style.setProperty('--j',j+'px'); lk.style.setProperty('--j',j+'px');
    lk.style.left=(a.left+a.width/2-cr.left)+'px'; lk.style.top=(bw>0? cr.height-bw/2 : a.bottom-cr.top+j/2)+'px'; lk.style.marginTop='-12px'; });
}

/* ----- Sortable: cambiar el orden arrastrando el número (o con ↑/↓ en el teclado) -----
   Combos al mover: el truco sale de su combo (si era el último, el combo acaba en el anterior;
   si estaba en medio, los de los lados siguen unidos). Si cae entre dos trucos enlazados, entra en ese combo. */
function sortable(list, done){
  const live=document.createElement('span'); live.className='sr-only'; live.setAttribute('aria-live','polite'); list.after(live);
  const arm=()=>[...list.children].forEach(r=>{ const h=r.querySelector('.i'); if(h && !h.hasAttribute('role')){ h.setAttribute('role','button'); h.tabIndex=0; h.title='Arrastra para mover'; } });
  new MutationObserver(arm).observe(list,{childList:true}); arm();
  const EASE='cubic-bezier(.2,.8,.2,1)', T=220;
  const rel=el=>el.offsetParent===list ? el.offsetTop : el.offsetTop-list.offsetTop;
  const buzz=ms=>{ try{ navigator.vibrate?.(ms); }catch(_){} };
  const settle=(row,prev0,linked0)=>{
    if(row.previousElementSibling!==prev0){
      row.classList.remove('linked');
      if(prev0 && prev0.classList.contains('linked') && !linked0) prev0.classList.remove('linked');
      list.lastElementChild.classList.remove('linked');
      const p=row.previousElementSibling; if(p && p.classList.contains('linked') && row.nextElementSibling) row.classList.add('linked');
      row.classList.add('dropped'); setTimeout(()=>row.classList.remove('dropped'),700);
    }
    done();
    const n=[...list.children].indexOf(row)+1; live.textContent='Truco en la posición '+n+' de '+list.children.length+'.';
  };
  /* Arrastre: el DOM no cambia hasta soltar; los demás trucos se deslizan para dejar hueco */
  let g=null;
  const paint=()=>{ const {row,others,i0,H,gap,to}=g, step=H+gap;
    others.forEach((r,m)=>{ const k=m<i0?m:m+1, dy = (k>i0 && m<to) ? -step : (k<i0 && m>=to) ? step : 0;
      r.style.transform=dy?`translateY(${dy}px)`:''; r.querySelector('.i').textContent = m<to ? m+1 : m+2; });
    row.querySelector('.i').textContent=to+1; };
  const move=()=>{ const {row,others,off0,pr0,H}=g, pr=g.y-list.getBoundingClientRect().top, top=off0+(pr-pr0);
    row.style.transform=`translateY(${top-off0}px)`;
    const c=top+H/2, to=others.filter(r=>g.mid.get(r)<c).length;
    if(to!==g.to){ g.to=to; paint(); buzz(4); } };
  const scroll=()=>{ if(!g?.on) return; const e=80, v=g.y<e ? -Math.min(14,(e-g.y)/5) : g.y>innerHeight-e ? Math.min(14,(g.y-innerHeight+e)/5) : 0; if(v){ scrollBy(0,v); move(); } requestAnimationFrame(scroll); };
  // Resumen que se ve mientras se arrastra: nombre y, debajo, el resto de datos («Giros · N3 · 80 cm»)
  const summary=row=>{ const v=[...row.querySelectorAll('input,select')].map(x=>x.tagName==='SELECT' ? (x.value ? x.selectedOptions[0].textContent.trim() : '') : x.value.trim());
    const s=document.createElement('span'); s.className='drag-sum'; s.innerHTML='<b></b><small></small>';
    s.firstChild.textContent=v[0]||'Sin nombre'; s.lastChild.textContent=v.slice(1).filter(Boolean).join(' · ')||'Sin datos'; return s; };
  // FLIP: anima de la posición visible antes de change() a la nueva
  const flipAll=(rows,change)=>{ const t=new Map(rows.map(r=>[r,r.getBoundingClientRect().top])); change();
    rows.forEach(r=>{ const d=t.get(r)-r.getBoundingClientRect().top; r.style.transition='none'; r.style.transform=d?`translateY(${d}px)`:''; });
    list.offsetWidth; rows.forEach(r=>{ r.style.transition=`transform ${T}ms ${EASE}`; r.style.transform=''; }); };
  const lift=()=>{ const {row,others,h}=g; g.on=true;
    list.classList.add('sorting'); document.documentElement.classList.add('is-sorting');
    flipAll(others,()=>{ row.append(summary(row)); row.classList.add('dragging','compact'); });   // la fila se compacta y las de debajo suben
    g.H=row.offsetHeight; g.off0=rel(row); g.pr0=g.off0+h.offsetTop+h.offsetHeight/2;           // el número queda bajo el puntero
    const all=[...list.children]; g.gap=all.length>1 ? rel(all[1])-rel(all[0])-all[0].offsetHeight : 0;
    g.mid=new Map(others.map(r=>[r,rel(r)+r.offsetHeight/2]));
    buzz(10); move(); scroll(); };
  const finish=cancel=>{ const {row,others,i0,off0,H,on,prev0,linked0}=g; let to=cancel?i0:g.to; g=null; if(!on) return;
    document.documentElement.classList.remove('is-sorting');
    if(cancel){ others.forEach(r=>r.style.transform=''); paint0(row,others,i0); }
    // 1) la tarjeta compacta vuela a su hueco
    const dest = to===i0 ? off0 : to<i0 ? rel(others[to]) : rel(others[to-1])+others[to-1].offsetHeight-H;
    row.style.transition=`transform ${T}ms ${EASE}`; row.style.transform=`translateY(${dest-off0}px)`; row.classList.remove('dragging');
    // 2) se reordena el DOM, la fila vuelve a tener sus campos y todo se recoloca con FLIP
    setTimeout(()=>{ const rows=[row,...others];
      flipAll(rows,()=>{ rows.forEach(r=>{ r.style.transition='none'; r.style.transform=''; });
        if(to!==i0) list.insertBefore(row, to<i0 ? others[to] : others[to-1].nextElementSibling);
        row.querySelector('.drag-sum')?.remove(); row.classList.remove('compact'); row.classList.add('unpack'); });
      setTimeout(()=>{ rows.forEach(r=>{ r.style.transition=''; r.style.transform=''; }); row.classList.remove('unpack');
        list.classList.remove('sorting'); settle(row,prev0,linked0); }, T);
    }, T);
  };
  const paint0=(row,others,i0)=>{ others.forEach((r,m)=>r.querySelector('.i').textContent=m<i0?m+1:m+2); row.querySelector('.i').textContent=i0+1; };
  list.addEventListener('pointerdown',e=>{ const h=e.target.closest('.i'); if(g || !h || h.parentElement.parentElement!==list || e.button>0 || list.children.length<2) return;
    const row=h.parentElement; e.preventDefault(); try{ h.setPointerCapture(e.pointerId); }catch(_){} h.focus({preventScroll:true});
    const all=[...list.children];
    g={row,h,others:all.filter(r=>r!==row),i0:all.indexOf(row),to:all.indexOf(row),prev0:row.previousElementSibling,linked0:row.classList.contains('linked'),
       y:e.clientY,y0:e.clientY,off0:rel(row),pr0:e.clientY-list.getBoundingClientRect().top,on:false}; });
  list.addEventListener('pointermove',e=>{ if(!g) return; g.y=e.clientY; if(!g.on){ if(Math.abs(g.y-g.y0)<5) return; lift(); } move(); });
  list.addEventListener('pointerup',()=>g&&finish(false)); list.addEventListener('pointercancel',()=>g&&finish(true));
  addEventListener('keydown',e=>{ if(g?.on && e.key==='Escape'){ e.preventDefault(); finish(true); } });
  /* Teclado: ↑/↓ mueven una posición, con la misma animación */
  list.addEventListener('keydown',e=>{ const h=e.target.closest('.i'); if(g || !h || (e.key!=='ArrowUp' && e.key!=='ArrowDown')) return; e.preventDefault();
    const row=h.parentElement, up=e.key==='ArrowUp', nb=up?row.previousElementSibling:row.nextElementSibling; if(!nb) return;
    const prev0=row.previousElementSibling, linked0=row.classList.contains('linked'), a=row.getBoundingClientRect().top, b=nb.getBoundingClientRect().top;
    list.insertBefore(row, up?nb:nb.nextElementSibling);
    [[row,a],[nb,b]].forEach(([r,t])=>{ r.style.transition='none'; r.style.transform=`translateY(${t-r.getBoundingClientRect().top}px)`; r.offsetWidth; r.style.transition=`transform ${T}ms ${EASE}`; r.style.transform=''; });
    setTimeout(()=>[row,nb].forEach(r=>r.style.transition=''),T); h.focus({preventScroll:true}); settle(row,prev0,linked0); });
}

/* ----- Result: mensaje de envío/descarga ----- */
function result(kind, txt, act){
  const el=$('#result'); el.hidden=false; el.className='result r-'+kind;
  $('#resIco').textContent={ok:'✓', err:'!', soon:'i', wait:''}[kind]; $('#resTxt').textContent=txt;
  const b=$('#resAct'); b.hidden=!act; if(act){ b.textContent=act.label; b.onclick=act.run; }
}
function hideResult(){ $('#result').hidden=true; }

/* ----- Entrega: compartir en móvil, descargar en ordenador ----- */
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
function download(blob, name){
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url; a.download=name; a.rel='noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// items = [[blob, nombre, tipo], …]: en móvil un solo menú de compartir; si no, descargas seguidas.
// done('shared' | 'downloaded') se llama cuando se ha compartido o descargado (no si se cancela el menú).
function deliverFiles(items, title, done=()=>{}){
  let files=null; try{ files=items.map(([b,n,t])=>new File([b],n,{type:t})); }catch(e){}
  const downloadAll=()=>{ items.forEach(([b,n],i)=>i? setTimeout(()=>download(b,n),i*700) : download(b,n)); done('downloaded'); };
  if(isMobile && files && navigator.canShare && navigator.canShare({files})) navigator.share({files, title}).then(()=>done('shared'), err=>{ if(err && err.name!=='AbortError') downloadAll(); });
  else downloadAll();
  $('#need').hidden=true;
}

/* ----- PDF: base común (jsPDF, A4, texto real) -----
   Devuelve K con doc, medidas, colores, el cursor K.y y las piezas: bg, ensure, lines, lh, card, field, heading, comboLegend. */
function pdfKit(d, jsPDF){
  const doc=new jsPDF({unit:'mm', format:'a4'}); doc.setLineHeightFactor(1.35);
  const K={doc, W:210, H:297, M:14, IN:8, y:0,
    AMBER:[255,184,0], INK:[33,33,33], MUTED:[107,107,107], WHITE:[255,255,255], GREY:[189,189,189]};
  K.CW=K.W-2*K.M;
  const {W,H,M,CW,IN,AMBER,INK,MUTED,WHITE}=K;
  K.bg=()=>{
    doc.setFillColor(...AMBER); doc.rect(0,0,W,H,'F');
    doc.setFillColor(255,226,153);   // asterisco
    const cx=W-18, cy=18, R=46, r=5;
    for(let k=0;k<4;k++){ const a=k*Math.PI/4, ca=Math.cos(a), sa=Math.sin(a);
      const p=[[-r,-R],[r,-R],[r*0.6,R],[-r*0.6,R]].map(([x,yy])=>[cx+x*ca-yy*sa, cy+x*sa+yy*ca]);
      doc.lines(p.slice(1).map((q,i)=>[q[0]-p[i][0],q[1]-p[i][1]]), p[0][0], p[0][1], [1,1], 'F', true); }
    doc.setFont('helvetica','bold'); doc.setFontSize(8); doc.setTextColor(...INK);
    doc.text('//INLINE FREESTYLE', M, 9); const w1=doc.getTextWidth('//INLINE FREESTYLE ');
    doc.setFont('helvetica','normal'); doc.text('· Curso de Entrenador 2027', M+w1, 9);
    doc.text(d.nombre, W-M, H-7, {align:'right'}); doc.text('Página '+doc.getNumberOfPages(), M, H-7);
    K.y=18;
  };
  K.ensure=h=>{ if(K.y+h>H-14){ doc.addPage(); K.bg(); } };
  K.lines=(txt,size,w,style='normal')=>{ doc.setFont('helvetica',style); doc.setFontSize(size); return doc.splitTextToSize(String(txt||'—'), w); };
  K.lh=size=>size*0.3528*1.35;
  // Tarjeta blanca con interior discontinuo; devuelve su y superior
  K.card=(title,num,h)=>{
    K.ensure(h+6); const y=K.y;
    doc.setFillColor(...WHITE); doc.roundedRect(M,y,CW,h,4,4,'F');
    doc.setDrawColor(...INK); doc.setLineWidth(0.4); doc.setLineDashPattern([2,1.4],0); doc.roundedRect(M+2.5,y+2.5,CW-5,h-5,2,2,'S'); doc.setLineDashPattern([],0);
    doc.setFont('helvetica','bold'); doc.setFontSize(18); doc.setTextColor(...INK); doc.text(num, M+IN, y+IN+5);
    doc.setFontSize(10); doc.text(title.toUpperCase(), M+IN+14, y+IN+4);
    doc.setFillColor(...AMBER); doc.rect(M+IN+14, y+IN+5.5, 8, 1.2, 'F');
    K.y+=IN+12; return y;
  };
  K.field=(label,value,x,w)=>{
    doc.setFont('helvetica','bold'); doc.setFontSize(7); doc.setTextColor(...MUTED); doc.text(label.toUpperCase(), x, K.y);
    const l=K.lines(value,10,w); doc.setTextColor(...INK); doc.text(l, x, K.y+4.5); return 4.5+l.length*K.lh(10);
  };
  // Eyebrow + «EJERCICIO:» + título resaltado
  K.heading=(eyebrow,title)=>{
    doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(...INK);
    doc.setFillColor(...INK); doc.rect(M,K.y-2.6,1.6,1.6,'F'); doc.rect(M+1.6,K.y-1,1.6,1.6,'F'); doc.text(eyebrow, M+6, K.y);
    K.y+=10; doc.setFont('helvetica','bold'); doc.setFontSize(26); doc.text('EJERCICIO:', M, K.y);
    K.y+=3; const tt=title.toUpperCase(), tw=doc.getTextWidth(tt);
    doc.setFillColor(...INK); doc.rect(M-1.5, K.y, tw+3, 11,'F'); doc.setTextColor(...AMBER); doc.text(tt, M, K.y+8.6); K.y+=20;
  };
  // Leyenda «■ = trucos en combo» a la derecha
  K.comboLegend=()=>{ const lx=W-M-IN-38; doc.setFillColor(...INK); doc.roundedRect(lx, K.y-3.4, 4.4,4.4,0.8,0.8,'F');
    doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...INK); doc.text('= trucos en combo', lx+6, K.y); };
  return K;
}
