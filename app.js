(() => {
  'use strict';
  const data = window.YASNY_DATA;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const grid = $('#grid');
  if (!data) {
    grid.textContent = 'Справочник не загрузился. Перезагрузите страницу или откройте официальный сайт ВТМБ.';
    return;
  }
  const byId = new Map(data.facilities.map(f => [f.id, f]));
  const kindLabel = {г:'г.', п:'п.', с:'с.', д:'д.'};
  const tabNames = ['people','places','contacts'];
  const qs = new URLSearchParams(location.search);
  const state = {place: byId.has(qs.get('место')) ? qs.get('место') : 'all', query: '',
    tab: tabNames.includes(qs.get('раздел')) ? qs.get('раздел') : 'people', onlyDoctors: false, preset: false, limit: 9};
  const place = $('#place'), input = $('#query'), modal = $('#modal');
  const archive = $('#archive');
  const ICON = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const esc = (x) => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;',"'":'&#39;'})[c]);
  const local = (f) => `${kindLabel[f.kind] ?? ''} ${f.place}`.trim();
  const norm = (v) => String(v ?? '').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  const plural = (n, variants) => variants[(n % 100 >= 11 && n % 100 <= 14) ? 2 : n % 10 === 1 ? 0 : (n % 10 >= 2 && n % 10 <= 4) ? 1 : 2];
  const fTitle = (f) => f.shortType === 'ФАП' ? `ФАП · ${local(f)}` : f.type;
  const hName = (n) => n.split(/\s+/).slice(0,2).map(s=>s[0]).join('');
  const phone = (n) => String(n ?? '').replace(/[^0-9+]/g,'');
  const timeStr = (d) => String(d).split('-').reverse().join('.');
  const dateSemantic = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});
  const dateShort = timeStr(data.checked);
  const source = (u, label='Источник ВТМБ') => `<a class="outline" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ICON('book')}${esc(label)}</a>`;
  const btn = (label, action, id='', icon='', tonal=false) => `<button type="button" class="outline${tonal?' tonal':''}" data-action="${esc(action)}" data-id="${esc(id)}">${icon ? ICON(icon) : ''}${esc(label)}</button>`;
  const tel = (n, label='Позвонить') => `<a class="outline tonal" href="tel:${phone(n)}">${ICON('phone')}${esc(label)}</a>`;
  const maps = (f) => `<a class="outline" href="https://yandex.ru/maps/?text=${encodeURIComponent('Оренбургская область, '+f.address)}" target="_blank" rel="noopener noreferrer">${ICON('map')}На карте</a>`;
  const note = (text) => `<p class="hint">${esc(text)}</p>`;
  const row = (icon, html) => `<div class="detail-row">${ICON(icon)}<p>${html}</p></div>`;
  let returnFocus;

  for (const [kind,label] of [['г','Города'],['п','Посёлки'],['с','Сёла'],['д','Деревни']]) {
    const list = data.facilities.filter(f=>f.kind===kind).sort((a,b)=>a.place.localeCompare(b.place,'ru'));
    if (!list.length) continue;
    const group = document.createElement('optgroup'); group.label=label;
    for (const f of list) group.append(new Option(local(f),f.id));
    place.append(group);
  }
  $('#snapshot-date').textContent = `от ${dateShort}`;

  function tokens() {
    const words = norm(state.query).split(' ').filter(Boolean).map(s=>(s==='лор'?'оториноларинголог':s==='узи'?'ультразвуков':s));
    return words;
  }
  function selections() {
    const words=tokens();
    const matches=(value)=>{const hay=norm(value);return words.every(w=>hay.includes(w));};
    const places=data.facilities.filter(f=>(state.place==='all'||f.id===state.place) && matches([local(f), fTitle(f), f.address, f.phone, f.shortType, f.lead].join(' ')));
    const people=data.people.map(p=>({p,sites:p.sites.filter(a=>(state.place==='all'||a.id===state.place)&&(!state.onlyDoctors||a.doctorHere))}))
      .filter(({p,sites})=>sites.length && matches([p.name,p.role,...sites.flatMap(a=>{const f=byId.get(a.id);return [local(f),fTitle(f),f.address,a.assignment];})].join(' ')));
    const qGeneral=matches(['приёмная ВТМБ','больница телефон запись','контакт',data.general.address,data.general.phone,data.general.email].join(' '));
    const contacts=places.map(f=>({f}));
    if(state.place==='all' && qGeneral)contacts.unshift({general:true});
    return {people,places,contacts};
  }
  function personCard({p,sites}) {
    const here=sites[0], f=byId.get(here.id);
    const role=here.assignment==='Руководитель подразделения' ? here.assignment : p.role;
    const dept=here.assignment==='Администрация ВТМБ'?here.assignment:fTitle(f);
    const multi=sites.length>1 ? `<p class="card-note">В справочнике: ${sites.length} ${plural(sites.length,['место работы','места работы','мест работы'])}</p>` : '';
    return `<article class="card"><div class="card-head"><span class="tile${here.doctorHere?'':' alt'}" aria-hidden="true">${esc(hName(p.name))}</span><div class="card-title"><p class="card-meta">${esc(local(f))}</p><h3>${esc(p.name)}</h3><p class="role">${esc(role)}</p></div></div><p class="data-line">${ICON('building')}<span>${esc(dept)}</span></p>${multi}<div class="card-actions">${btn('Подробнее','person',p.id)}${f.phone?tel(f.phone,'Телефон подразделения'):''}</div></article>`;
  }
  function facilityCard(f,isContact=false) {
    const tag = f.shortType==='ФАП' ? ' alt' : f.shortType==='ВА' ? ' gold' : '';
    return `<article class="card"><div class="card-head"><span class="tile${tag}">${ICON(isContact?'phone':'building')}</span><div class="card-title"><p class="card-meta">${esc(local(f))}</p><h3>${esc(fTitle(f))}</h3></div></div><p class="data-line">${ICON('pin')}<span>${esc(f.address)}</span></p>${isContact?`<p class="card-note">${f.phone?esc(f.phone):'Прямой номер в выгрузке не указан'}</p>`:''}<div class="card-actions">${f.phone&&isContact?tel(f.phone):''}${btn('Подробнее','facility',f.id)}${!isContact?maps(f):''}</div></article>`;
  }
  function generalCard() {
    const {email,address,phone:n}=data.general;
    return `<article class="card"><div class="card-head"><span class="tile gold">${ICON('phone')}</span><div class="card-title"><p class="card-meta">Общие контакты · Ясный</p><h3>Приёмная ВТМБ</h3></div></div><p class="data-line">${ICON('pin')}<span>${esc(address)}</span></p><p class="data-line">${ICON('mail')}<a href="mailto:${esc(email)}">${esc(email)}</a></p><div class="card-actions">${tel(n,n)}${source(data.sources.contacts,'Контакты ВТМБ')}</div></article>`;
  }
  function empty() {
    const loc=byId.get(state.place);
    if(state.tab==='people'&&loc&&!state.query.trim()) {
      const noDocs=state.onlyDoctors;
      return `<div class="empty"><span class="tile">${ICON('info')}</span><h3>${noDocs?'Врачи не указаны в выгрузке':'Сотрудники не указаны в выгрузке'}</h3><p>Это не значит, что ${noDocs?'врачи':'сотрудники'} здесь не работают. Адрес и опубликованные контакты есть в карточке подразделения.</p><div class="card-actions">${btn('Посмотреть подразделение','tab','places','building',true)}${noDocs?btn('Показать всех сотрудников','clear-doctors'):''}</div></div>`;
    }
    return `<div class="empty"><span class="tile">${ICON('search')}</span><h3>Ничего не нашлось</h3><p>Попробуйте другую формулировку или снимите фильтры.</p>${btn('Сбросить фильтры','reset','','',true)}</div>`;
  }
  function setUrl() {
    try {const u=new URL(location.href);if(state.place==='all')u.searchParams.delete('место');else u.searchParams.set('место',state.place);
      if(state.tab==='people')u.searchParams.delete('раздел');else u.searchParams.set('раздел',state.tab);
      if(u.href!==location.href)history.replaceState(null,'',u.href);
    } catch { /* local files may block the History API */ }
  }
  function render() {
    const groups=selections(), rows=groups[state.tab], n=rows.length;
    const loc=byId.get(state.place);
    const words={people:['сотрудник','сотрудника','сотрудников'],places:['подразделение','подразделения','подразделений'],contacts:['контакт','контакта','контактов']};
    $('#status').textContent=`${loc?local(loc):'Все населённые пункты'} · ${n} ${plural(n,words[state.tab])}`;
    place.value=state.place;
    $('#clear-query').hidden=!input.value;
    $('#doctor-filter').hidden=state.tab!=='people';
    $('#specialties').hidden=state.tab!=='people';
    $('#doctors').checked=state.onlyDoctors;
    $('#result-panel').setAttribute('aria-labelledby','tab-'+state.tab);
    $$('[data-place]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.place===state.place)));
    $$('[data-specialty]').forEach(x=>x.setAttribute('aria-pressed',String(norm(x.dataset.specialty)===norm(state.query))));
    $$('[data-tab]').forEach(el=>{const active=el.dataset.tab===state.tab;el.setAttribute('aria-selected',String(active));el.tabIndex=active?0:-1;el.querySelector('small').textContent=groups[el.dataset.tab].length;});
    $$('[data-nav]').forEach(el=>{if(el.dataset.nav===state.tab)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
    grid.innerHTML=!n?empty():rows.slice(0,state.limit).map(state.tab==='people'?personCard:state.tab==='places'?x=>facilityCard(x):x=>x.general?generalCard():facilityCard(x.f,true)).join('');
    $('#pager').hidden=n<=state.limit;
    $('#more').textContent=`Показать ещё (${Math.min(9,Math.max(0,n-state.limit))})`;
    setUrl();
  }
  function jump() {
    $('#catalog-title').focus({preventScroll:true});
    $('#catalog').scrollIntoView({block:'start'});
  }
  function switchTab(tab, scroll=false) {if(!tabNames.includes(tab))return; if(tab!=='people'&&state.preset){input.value='';state.query='';state.preset=false;}state.tab=tab;state.limit=9;render();if(scroll)jump();}
  function placeTo(id, scroll=false) {state.place=byId.has(id)?id:'all';state.limit=9;render();if(scroll)jump();}
  function open(html) {
    if (modal.open) modal.close();
    returnFocus=document.activeElement;
    $('#modal-body').innerHTML=html;
    modal.showModal();
    $('#close').focus();
  }
  function openPerson(id) {
    const p=data.people.find(x=>x.id===id);
    if(!p)return;
    const selected=p.sites.find(a=>a.id===state.place) || p.sites[0];
    const facility=byId.get(selected.id);
    const extra=p.sites.map(a=>{const f=byId.get(a.id);return row('pin',`<strong>${esc(local(f))}</strong> · ${esc(a.assignment || fTitle(f))}<br>${esc(f.address)}`);}).join('');
    const correctRole=selected.assignment==='Руководитель подразделения'?selected.assignment:p.role;
    open(`<p class="kicker">СОТРУДНИК</p><h2 id="modal-title">${esc(p.name)}</h2><p>${esc(correctRole)}</p><h3>Указанные подразделения</h3>${extra}${p.hours.length&&selected===p.sites[0]?`<h3>Часы работы по справочнику</h3>${row('clock',p.hours.map(esc).join('<br>'))}${note('Часы работы сотрудника не равны времени приёма или свободным талонам.')}`:''}<div class="card-actions">${p.phone&&selected===p.sites[0]?tel(p.phone,p.phone):facility.phone?tel(facility.phone,'Телефон подразделения'):''}${source(p.source)}</div>`);
  }
  function openFacility(id) {
    const f=byId.get(id);if(!f)return;
    const n=data.people.filter(p=>p.sites.some(a=>a.id===id)).length;
    open(`<p class="kicker">${esc(local(f).toLocaleUpperCase('ru'))}</p><h2 id="modal-title">${esc(fTitle(f))}</h2><h3>Адрес</h3>${row('pin',esc(f.address))}${f.hours.length?`<h3>Режим работы подразделения</h3>${row('clock',f.hours.map(esc).join('<br>'))}`:''}${f.phone?`<h3>Телефон</h3>${row('phone',`<a href="tel:${phone(f.phone)}">${esc(f.phone)}</a>`)}`:note('Прямой телефон для этого подразделения в выгрузке не указан.')}${f.lead?`<h3>Руководитель подразделения</h3><p>${esc(f.lead)}</p>`:''}<div class="card-actions">${f.phone?tel(f.phone):''}${maps(f)}${source(f.source)}</div><div class="card-actions">${n?btn(`Сотрудники (${n})`,'go-people',f.id,'users',true):''}</div>`);
  }
  function openBook() {open(`<p class="kicker">ОФИЦИАЛЬНАЯ ЗАПИСЬ</p><h2 id="modal-title">Как записаться на приём</h2><p>Перейдите на региональный портал, чтобы посмотреть доступных специалистов и свободные талоны. «Ясный рядом» не оформляет запись и не получает данные пациентов.</p><div class="card-actions">${source(data.sources.booking,'Портал пациента')}${source(data.sources.bookingRules,'Правила записи ВТМБ')}</div>`);}

  input.addEventListener('input',()=>{state.query=input.value;state.preset=false;state.limit=9;render();});
  $('#clear-query').addEventListener('click',()=>{input.value='';state.query='';state.preset=false;state.limit=9;render();input.focus();});
  place.addEventListener('change',()=>placeTo(place.value));
  $('#doctors').addEventListener('change',e=>{state.onlyDoctors=e.target.checked;state.limit=9;render();});
  $('#finder').addEventListener('submit',e=>{e.preventDefault();const x=selections();if(!x[state.tab].length){const next=tabNames.find(t=>x[t].length);if(next)state.tab=next;}render();jump();});
  $('#more').addEventListener('click',()=>{const was=state.limit;state.limit+=9;render();const item=grid.querySelectorAll('.card')[was];if(item){item.tabIndex=-1;item.focus({preventScroll:true});item.scrollIntoView({block:'nearest'});}});
  $$('[data-place]').forEach(b=>b.addEventListener('click',()=>placeTo(b.dataset.place,true)));
  $$('[data-specialty]').forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.specialty;state.query=norm(v)===norm(state.query)?'':v;state.preset=Boolean(state.query);input.value=state.query;state.limit=9;render();}));
  $$('[data-tab]').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
  $('.tabs').addEventListener('keydown',e=>{const i=tabNames.indexOf(state.tab);const j={ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2}[e.key];if(j!==undefined){e.preventDefault();switchTab(tabNames[j]);$(`[data-tab="${tabNames[j]}"]`).focus();}});
  $$('[data-nav]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();switchTab(a.dataset.nav,true);}));
  $$('[data-book]').forEach(b=>b.addEventListener('click',openBook));
  $('#close').addEventListener('click',()=>modal.close());
  modal.addEventListener('click',e=>{if(e.target===modal)modal.close();});
  modal.addEventListener('close',()=>{const el=returnFocus; if(el?.isConnected)el.focus({preventScroll:true});});
  archive.addEventListener('click',()=>open(`<p class="kicker">АРХИВ ВТМБ</p><h2 id="modal-title">Выезды мобильного комплекса</h2><p>Это прошлые выезды из выгрузки. Она не содержит новых дат; точное время и список специалистов в источнике не указаны.</p><ul class="archive-list">${data.events.map(x=>`<li><time datetime="${esc(x.date)}">${timeStr(x.date)}</time><span>${esc(x.locality)}${x.facility?' · '+esc(x.facility):''}</span></li>`).join('')}</ul><div class="card-actions">${source(data.sources.visit,'Объявление ВТМБ')}</div>${note(`Выгрузка от ${dateSemantic(data.checked)}.`)}`));
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-action]');if(!b)return;
    const {action,id}=b.dataset;
    if(action==='person')openPerson(id);
    else if(action==='facility')openFacility(id);
    else if(action==='tab')switchTab(id);
    else if(action==='reset'){input.value='';state.query='';state.preset=false;state.onlyDoctors=false;placeTo('all');}
    else if(action==='clear-doctors'){state.onlyDoctors=false;render();}
    else if(action==='go-people'){returnFocus=null;modal.close();input.value='';state.query='';state.preset=false;state.onlyDoctors=false;state.place=id;switchTab('people',true);}
  });
  render();
})();
