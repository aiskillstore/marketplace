const showDrawer = (() => {
  const modes = {minerals:'Настроить породы',detonators:'С чего началось', money:'Счета и оплаты', synchronicity:'Люди и знакомства',
    knowledge:'Идеи и проекты', spam:'Рассылки и карантин', agent:'Поиск по архиву', archive:'Об архиве',
    years:'Выбрать год', neighbours:'Письма рядом', relations:'Связанные письма', findings:'Находки', help:'Как читать архив', task:'Задание для ИИ', period:'Письма периода', letter:'Письмо', finding:'Находка'};
  const categories = {detonator:'Начало цепочки', note_to_self:'Записка себе', night_owl_impulse:'Ночной импульс',
    forgotten_pet_project:'Забытый проект', shared_artifact_synchronicity:'Общий артефакт',
    travel_network_match:'Пересечение маршрутов', domain_bridge:'Связь организаций', reply_asymmetry:'Ритм ответов',
    broken_promise:'Открытое обещание', dropped_warm_thread:'Прерванный диалог', relationship_decay:'Угасание переписки',
    unpaid_booking:'Неоплаченная бронь', trial_timebomb:'Окончание пробного периода', silent_price_creep:'Изменение цены',
    zombie_subscription:'Неактивная подписка', unclaimed_refund_ec261:'Возможная компенсация за рейс',
    unpaid_invoice:'Счёт без ответа', active_warranty:'Действующая гарантия', prompt_injection_fossil:'Письмо в карантине',
    spam_cluster:'Массовая рассылка', shadow_account:'Забытый аккаунт'};
  const channels = ['archive','detonators','money','synchronicity','knowledge','spam'];
  const veinName=i=>i?names[i]:'Переписка';
  let history = [], current, internal = false, previousPrivate, pendingSearch;
  const hidden = () => !!(state.private || DATA.anonymous);
  const safeCategory = f => Object.hasOwn(categories,f?.category) ? categories[f.category] : 'Находка';
  const title = f => hidden() ? safeCategory(f) :
    f.category==='detonator'?(archive.letters?.[f.evidence?.[0]?.index]?.[1]||'Письма одной истории'):f.title || safeCategory(f);
  const valid = id => Number.isInteger(id) && id >= 0 && id < count;
  const num = value => Number.isFinite(value) ? value.toLocaleString(studioLanguage()) : 'неизвестно';
  function add(parent,tag,value,cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value != null) el.textContent = value;
    parent.append(el);
    return el;
  }
  function button(parent,label,action,cls='dr-row',detail='') {
    const b=add(parent,'button',null,cls); b.type='button';
    add(b,'span',label);
    if(detail) add(b,'small',detail);
    b.addEventListener('click',action); return b;
  }
  function go(mode,arg,remember=true) {
    if(remember&&current){
      const desk=el('drawer');
      history.push([...current,desk.scrollTop,[...desk.querySelectorAll('button')].indexOf(document.activeElement)]);
    }
    internal=true;
    try { openDrawer(mode,arg); } finally { internal=false; }
  }
  function date(row) {
    const d=new Date(row.date);
    if(DATA.anonymous && row.date && Number.isFinite(d.getTime())) return d.toLocaleDateString(studioLanguage(),{timeZone:'UTC',dateStyle:'long'});
    return row.date && Number.isFinite(d.getTime()) ? d.toLocaleString(studioLanguage(),{timeZone:'UTC',dateStyle:'long',timeStyle:'short'})+' UTC' : 'Дата неизвестна';
  }
  function letterButton(p,id,detail) {
    if(!valid(id)) return;
    const r=letter(id);
    const b=button(p,hidden() ? 'Письмо № '+(id+1) : r.subject || 'Без темы',()=>{
        if(state.drawer?.mode==='agent'&&Number.isFinite(times[id])){followLink(id);el('search').value=''}
        else {focusLetter(id);go('letter',id)}
      },
      'dr-row',detail || [date(r),!hidden() && r.sender].filter(Boolean).join(' · '));
    if(state.drawer?.mode==='agent'){
      b.prepend(mineral(r.primary));
      const terms=el('search').value.toLowerCase().replaceAll('ё','е').split(/\s+/).filter(Boolean);
      const normal=s=>s.toLowerCase().replaceAll('ё','е');
      let seen=false;
      for(const field of b.querySelectorAll('span,small')){
        const text=field.textContent;
        const lower=normal(text);
        const term=terms.find(t=>lower.includes(t));
        if(term){
          const at=lower.indexOf(term);
          field.textContent=text.slice(0,at);
          add(field,'mark',text.slice(at,at+term.length));
          field.append(text.slice(at+term.length));seen=true;
        }
      }
      if(!seen&&terms.length&&!hidden()){
        const match=[r.snippet,...Array.from(relationIndex.get(id)?.values()||[],v=>v.topic),veinName(r.primary),r.date]
          .find(str=>str&&terms.some(t=>normal(str).includes(t)));
        if(match)add(b,'small',match,'dr-fragment');
      }
      const light=()=>{if(state.drawer?.mode==='agent'){state.previewId=id;redraw()}};
      b.onpointerenter=b.onfocus=light;
      b.onpointerleave=b.onblur=()=>{if(state.previewId===id){state.previewId=null;redraw()}};
      const n=relationIndex.get(id)?.size;
      if(n&&!hidden())add(b,'small','Связанные письма · '+n,'dr-source');
    }else letterMarks(b,r);
  }
  function letterMarks(p,r){
    const tags=add(p,'small',null,'dr-marks');
    const main=add(tags,'span',veinName(r.primary)||veinName(0),'dr-mineral');
    main.style.setProperty('--mineral',r.flags&2?'#ff8e9b':inks[r.primary]||inks[0]);
    main.prepend(mineral(r.primary));
    for(let c=1;c<names.length;c++)if(c!==r.primary&&matches(r.id,c))add(tags,'span',veinName(c)).prepend(mineral(c));
    if(r.flags&8)add(tags,'span','Ночь');
    if(r.flags&1)add(tags,'span','Срочно');
    if(r.flags&16)add(tags,'span','Важное');
    if(r.flags&2)add(tags,'span','Карантин');
  }
  function mailList(p,ids,detail,size=200){
    const keys=[...new Set(ids.filter(valid))];
    const eligible=keys.filter(id=>Number.isFinite(times[id])),chosen=new Set();
    const order=new Map(eligible.map((id,i)=>[id,i]));
    let anchor=null,all,clear,apply;
    function redrawChecks(){
      if(apply){
        apply.firstChild.textContent='Выдвинуть ('+num(chosen.size)+')';
        apply.disabled=!chosen.size;clear.disabled=!chosen.size;all.disabled=chosen.size===eligible.length;
      }
      for(const input of p.querySelectorAll('input[data-mail]'))input.checked=chosen.has(Number(input.dataset.mail));
    }
    if(eligible.length){
      const group=add(p,'div',null,'dr-selection');group.setAttribute('role','group');group.setAttribute('aria-label','Выбор писем для извлечения');
      all=button(group,'Выбрать все',()=>{eligible.forEach(id=>chosen.add(id));redrawChecks();},'dr-action');
      clear=button(group,'Снять',()=>{chosen.clear();anchor=null;redrawChecks();},'dr-action');
      apply=button(group,'Выдвинуть (0)',()=>{selectMail(eligible.filter(id=>chosen.has(id)));closeDrawer();},'dr-action dr-extract');
      redrawChecks();
    }
    pageList(p,keys,(list,id)=>{
      const row=add(list,'div',null,'dr-checkrow');
      if(order.has(id)){
        const input=add(row,'input');input.type='checkbox';input.dataset.mail=id;input.checked=chosen.has(id);
        input.setAttribute('aria-label','Выбрать письмо № '+(id+1));
        input.onclick=e=>{
          const pos=order.get(id), start=e.shiftKey&&anchor!==null?anchor:pos;
          for(let i=Math.min(pos,start);i<=Math.max(pos,start);i++){
            if(input.checked)chosen.add(eligible[i]);else chosen.delete(eligible[i]);
          }
          anchor=pos;redrawChecks();
        };
      }
      letterButton(row,id,detail?.get(id));
    },size);
  }
  function pageList(p,items,render,size=200) {
    const list=add(p,'div'),nav=add(p,'nav',null,'dr-pages'); let page=0;
    function paint() {
      list.replaceChildren(); nav.replaceChildren();
      items.slice(page*size,(page+1)*size).forEach(item=>render(list,item));
      if(!items.length) add(list,'p','Здесь пока нет записей.');
      if(items.length<=size) return;
      const prev=button(nav,'Назад',()=>{page--;paint();list.scrollIntoView({block:'start'});nav.lastElementChild.focus({preventScroll:true});},'dr-action');
      prev.disabled=page===0;
      add(nav,'small',(page+1)+' / '+Math.ceil(items.length/size));
      const next=button(nav,'Далее',()=>{page++;paint();list.scrollIntoView({block:'start'});nav.firstElementChild.focus({preventScroll:true});},'dr-action');
      next.disabled=(page+1)*size>=items.length;
    }
    paint();
  }
  function renderArchive(p) {
    const c=DATA.stratigraphy.coverage || {};
    add(p,'p',c.complete ? 'Импорт выбранного источника завершён.' : 'Охват источника ограничен или не подтверждён.');
    if(!hidden()) add(p,'p',c.source==='gmail-snapshot'?'Gmail':[c.source,c.scope].filter(Boolean).join(' · '));
    const dl=add(p,'dl');
    for(const [key,label] of Object.entries({discovered:'Обнаружено',indexed_unique:'Уникальных писем',duplicates:'Дубликаты',failed:'Ошибки импорта',undated:'Без даты'})){
      add(dl,'dt',label); add(dl,'dd',num(c[key]));
    }
    if(c.source==='gmail-snapshot'&&!hidden()){
      for(const [key,label] of Object.entries({sent:'Отправленные',drafts:'Черновики',spam:'Спам',snippets:'Только фрагмент Gmail',clipped:'Длинные письма с сокращениями',empty_body:'Без доступного текста'})){
        if(c[key]){add(dl,'dt',label);add(dl,'dd',num(c[key]))}
      }
      add(p,'p','Вложения не открывались. Черновики, спам и корзина исключены из находок.','dr-meta');
    }
    if(c.limited) add(p,'p','При импорте действовало ограничение выборки.');
    if(c.undated) button(p,'Письма без даты',()=>{
      const ids=[]; for(let i=0;i<count;i++) if(!letter(i).date) ids.push(i);
      go('period',{label:'Дата неизвестна',ids});
    });
    button(p,'Как читать архив',()=>go('help'));
    button(p,'Находки',()=>go('findings'));

    if(!DATA.anonymous&&!DATA.showcase){
      add(p,'p','«Скрыть личное» меняет только экран. В отдельной копии сохраняются дни, категории и связи между письмами.');
      button(p,'Сохранить обезличенную копию',saveAnonymous,'dr-action');
    }
  }
  function chart(p,mode) {
    if(hidden()) return;
    if(mode==='knowledge'){
      const data=DATA.knowledge_streams;
      if(!data?.years?.length || !data.streams?.length) return;
      add(p,'h3','Интересы по годам');
      const scroll=add(p,'div',null,'dr-scroll'), table=add(scroll,'table');
      const head=add(table,'tr'); add(head,'th','Тема'); data.years.forEach(y=>add(head,'th',y));
      for(const stream of data.streams){
        const row=add(table,'tr'); add(row,'th',stream.label);
        const peak=Math.max(1,...stream.values_by_year);
        stream.values_by_year.forEach(v=>{const td=add(row,'td',num(v)); td.style.backgroundColor='rgba(143,112,242,'+(Math.max(0,Math.min(1,v/peak))*.4)+')';});
      }
    } else if(mode==='synchronicity'){
      const g=DATA.resonance_graph;
      if(!g?.edges?.length || !g.nodes) return;
      add(p,'h3','Пересечения');
      const names=new Map(g.nodes.map(n=>[n.id,n.label]));
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 300 138');svg.setAttribute('aria-hidden','true');p.append(svg);
      const pos=new Map(g.nodes.map((n,i)=>[n.id,[150+107*Math.cos(i*2*Math.PI/g.nodes.length),69+48*Math.sin(i*2*Math.PI/g.nodes.length)]]));
      function mark(tag,attributes){
        const elem=document.createElementNS(svg.namespaceURI,tag);
        Object.entries(attributes).forEach(([key,val])=>elem.setAttribute(key,val));
        svg.append(elem);return elem;
      }
      for(const e of g.edges){
        const a=pos.get(e.from),b=pos.get(e.to);
        if(a&&b) mark('path',{d:'M '+a.join(' ')+' Q 150 69 '+b.join(' '),fill:'none',stroke:'#7cd8fc','stroke-dasharray':'3 4'});
      }
      g.nodes.forEach((n,i)=>{
        const [cx,cy]=pos.get(n.id);
        mark('circle',{cx,cy,r:10,fill:'#193a52',stroke:'#7cd8fc'});
        mark('text',{x:cx,y:cy+4,'text-anchor':'middle',fill:'#e2f7ff','font-size':11}).textContent=i+1;
      });
      add(p,'p',g.nodes.map((n,i)=>(i+1)+'. '+n.label).join(' · '),'dr-meta');
      for(const e of g.edges){
        const f=DATA.findings.find(v=>v.id===e.finding_id);
        if(f) button(p,[names.get(e.from),names.get(e.to)].join(' ↔ '),()=>go('finding',f),'dr-row',safeCategory(f));
      }
    }
  }
  function guide(p){
    add(p,'h3','Один слой — одно письмо');
    add(p,'p','Новые письма выше, старые ниже. Ромб отмечает выбранное письмо. Под датой видно его место среди писем за период. Нажмите на слой ещё раз или потяните вправо, чтобы прочитать письмо. Выступ зависит от числа слов до 600. Два соседних письма с каждой стороны сглаживают резкие перепады.');
    add(p,'p','Если найдено связанное письмо, разрез отклоняется вверх к более поздней дате или вниз к более ранней. Чем больше промежуток, тем заметнее изгиб. Сплошная линия показывает прямой ответ, проверенную агентом связь или пару из демо. Пунктир отмечает возможное сходство по словам или смыслу. Дата за пределами масштаба доступна в описании.');
    if(!hidden())button(p,'Настроить породы',()=>go('minerals',{}),'dr-action');
    add(p,'h3','Цвет и характер');
    for(let i=0;i<names.length;i++){
      const label=add(p,'p',veinName(i),'dr-mineral');
      label.prepend(mineral(i));label.style.setProperty('--mineral',inks[i]);
    }
    add(p,'p','Розовый отмечает карантин. Нажмите на цвет над разрезом для фильтрации. Повторное нажатие открывает находки этой категории.');
    add(p,'h3','Выбор группы');
    add(p,'p','Проведите вдоль разреза для выбора диапазона. Нажмите на дату для всей группы или на количество писем для точного выбора. Режим «Выделить» добавляет отдельные письма.');
    add(p,'p','Нажмите номер между стрелками для выбора соседнего письма. Диапазон лет вверху открывает весь календарь.');
    add(p,'p','Нажмите на дату, чтобы листать периоды колёсиком или стрелками ↑ ↓. Нажмите на жилу, чтобы листать письма. Shift расширяет выбор, Ctrl или ⌘ добавляет письма. Ctrl / ⌘ K открывает поиск. Esc возвращает на шаг назад.');
  }
  function findings(p){
    if(!hidden()){
      const pairs=discoveries();
      if(pairs.length){
        add(p,'h3','Связи');
        for(const entry of pairs){
          const {a,b,topic,method}=entry;
          button(p,topic||letter(a).subject||'Переписка',()=>{
            closeDrawer();state.followed={from:b,to:a};focusLetter(a);
          },'dr-discovery',linkDate(a)+' → '+linkDate(b)+' · '+reason({id:b,method,direct:entry.direct},a));
        }
      }
    }
    add(p,'h3','По категориям');
    const countFor=k=>DATA.findings.filter(f=>f.vein===k).length;
    for(const i of [2,1,3,4,5]){
      const k=channels[i],n=countFor(k);
      const entry=button(p,veinName(i),()=>go(k),'dr-channel',fmt(n));
      entry.prepend(mineral(i));entry.style.setProperty('--mineral',inks[i]);entry.disabled=!n;
    }
    const first=DATA.findings.find(f=>f.category==='unpaid_invoice')||DATA.findings[0];
    if(first){
      add(p,'h3','Стоит проверить');
      button(p,title(first),()=>go('finding',first),'dr-row',safeCategory(first));
    }else add(p,'p','По этому архиву находок пока нет. В поиске можно выбрать письма вручную.');
    button(p,'Поиск по письмам',()=>go('agent',''),'dr-action');
  }
  function command(option){
    const db=DATA.database;
    const valid=db&&/^(?:[a-zA-Z]:\/|\/)?[\p{L}\p{N}_.][\p{L}\p{N}_. /-]*$/u.test(db);
    const path=valid?(db.includes(' ')?'"'+db+'"':db):'PATH_TO_INDEX.sqlite';
    return 'python scripts/query_archive.py --db '+path+' '+option;
  }
  function task(p,ids){
    if(hidden()){add(p,'p','Задания доступны в исходном отчёте, когда личные данные видны.');return}
    const chosen=[...new Set(ids.filter(valid))];
    const total=chosen.length;
    add(p,'p',fmt(total)+' '+noun(total)+' · Локальный индекс','dr-meta');
    if(!total||total>64){
      add(p,'p','Для одного задания выберите от 1 до 64 писем. Можно разбить подборку на части.');
      if(total)button(p,'Уточнить выбор',()=>go('period',{label:'Выбранные письма',ids:chosen}),'dr-action');
      return;
    }
    const cmd=command('--selection '+chosen.map(i=>letter(i).key).join(','));
    const plans=[
      ['Сверить счета','Найди суммы, валюты и сроки. Отдели выставленные счета от подтверждений оплаты. Укажи, что нужно сверить с бухгалтерией.'],
      ['Найти обещания','Выпиши обещания, ответственных и сроки. Что осталось открытым по этой выборке?'],
      ['Составить ответ','Восстанови договорённости и подготовь короткий черновик ответа. Покажи вопросы, которые нужно уточнить.'],
      ['Связать письма','Сопоставь события и темы в выборке. Для каждой пары дай общую тему, даты, основания и ключи писем. Раздели прямые ответы и предположения.']
    ];
    const options=add(p,'div',null,'dr-options');
    const prompt=add(p,'textarea',null,'dr-prompt');prompt.readOnly=true;prompt.setAttribute('aria-label','Текст задания для ИИ');
    const copyBar=add(p,'div',null,'dr-copy');
    const copy=(label,value)=>button(copyBar,label,async e=>{
      const b=e.currentTarget;
      try{await navigator.clipboard.writeText(value());b.textContent='Скопировано'}
      catch{
        prompt.focus();const start=prompt.value.indexOf(value());
        prompt.setSelectionRange(start,start+value().length);b.textContent='Выделено для копирования';
      }
    },'dr-action');
    const send=copy('Копировать задание',()=>prompt.value);
    send.classList.add('dr-primary');
    const cli=copy('Копировать команду',()=>cmd);
    function choose(i){
      [...options.children].forEach((node,j)=>node.setAttribute('aria-pressed',i===j));
      send.textContent='Копировать задание';cli.textContent='Копировать команду';
      prompt.value=studioTaskPrompt(plans[i][1],cmd);
    }
    plans.forEach(([label],i)=>button(options,label,()=>choose(i),'dr-choice'));
    choose(chosen.some(i=>matches(i,2))?0:chosen.length>1?3:1);
    if(!DATA.database)add(p,'p','Замените PATH_TO_INDEX.sqlite на путь к индексу этого отчёта.','dr-meta');
    add(p,'p','В буфер попадут инструкция, путь к индексу и ключи. Сам отчёт ничего не отправляет. После запуска команды агент получит выдержки из выбранных писем.','dr-meta');
  }
  function finding(p,f) {
    if(!f) return;
    if(!hidden()){
      if(f.amount_display) add(p,'strong',studioAmount(f.amount_display),'dr-number');
      if(f.summary&&f.category!=='detonator') add(p,'p',f.summary);
      if(f.category==='unpaid_invoice')add(p,'p','Нет ответа в этой ветке. Проверьте поступление денег по выписке.','dr-meta');
      const chain=(DATA.causal_chains||[]).find(c=>c.finding_id===f.id);
      if(chain?.steps?.length){
        add(p,'h3','Возможная цепочка событий');
        add(p,'p','Письма собраны по косвенным признакам. Проверьте, относятся ли они к одному событию.','dr-meta');
        chain.steps.forEach(s=>{
          if(valid(s.index)) letterButton(p,s.index);
        });
      }
    }
    const ids=[...new Set((f.evidence||[]).map(e=>e.index).filter(valid))];
    if(ids.length){
      if(ids.every(i=>Number.isFinite(times[i])))button(p,ids.length===1?'Извлечь письмо':'Извлечь письма',()=>{selectMail(ids);closeDrawer()},'dr-action dr-primary');
      if(!hidden()&&!DATA.showcase)button(p,'Задание для ИИ',()=>go('task',ids),'dr-action');
    }
    add(p,'h3','Письма-основания');
    (f.evidence||[]).forEach(e=>{
      if(!hidden() && e.verbatim_quote) add(p,'blockquote',e.verbatim_quote);
      letterButton(p,e.index);
    });
    if(!hidden() && f.agent_prompt && f.category!=='detonator'){add(p,'h3','Вопрос для агента');add(p,'p',f.agent_prompt);}
  }
  function exactLetter(p,id) {
    if(!valid(id)) return;
    const r=letter(id);
    add(p,'p',date(r),'dr-meta');letterMarks(p,r);
    if(r.flags&64)add(p,'p','Черновик','dr-meta');
    if(!hidden()){
      const review=reviewFor(id);
      if(r.sender)add(p,'p',r.sender,'dr-sender').dataset.original='';
      if(review){
        add(p,'h3',review.title).dataset.original='';
        add(p,'small',studioT('Кратко'),'mr-caption');
        add(p,'p',review.summary,'dr-summary').dataset.original='';
        add(p,'blockquote',review.quote,'dr-proof').dataset.original='';
        if(review.translatedQuote)add(p,'p',review.translatedQuote,'dr-translation').dataset.original='';
        if(review.action){add(p,'h3','Следующий шаг');add(p,'p',review.action).dataset.original=''}
        if(review.links?.length)button(p,'Почему письма связаны',()=>go('relations',id),'dr-action');
      }
      MailReader.mount(p,r,command('--msg '+r.key),review);
      if(r.link){
        try {const u=new URL(r.link); if(u.protocol==='https:' && u.hostname==='mail.google.com'){
          const a=add(p,'a','Открыть в Gmail','dr-action'); a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';
        }} catch { add(p,'p','Ссылка на оригинал недоступна.'); }
      }
    }
    if(!hidden()&&!DATA.showcase)button(p,'Задание для ИИ',()=>go('task',[id]),'dr-action dr-primary');
    const fs=(DATA.findings||[]).filter(f=>f.evidence?.some(e=>e.index===id));
    if(fs.length){add(p,'h3','Связанные находки');fs.forEach(f=>button(p,title(f),()=>go('finding',f)));}
    if(related(id).length)button(p,'Все связи · '+related(id).length,()=>go('relations',id),'dr-action');
    const edges=(DATA.stratigraphy.edges||[]).filter(e=>e[0]===id || e[1]===id);
    if(edges.length){
      add(p,'h3','Связи переписки');
      const links=new Map(edges.map(e=>[e[0]===id?e[1]:e[0],e[2]?'Ответ в переписке':'Предполагаемая связь']));
      mailList(p,[...links.keys()],links);
    }
  }
  function agent(p,initial) {
    const input=el('search');
    input.maxLength=512;input.value=initial||'';
    let onlyLinks=false,yearOnly=false,scanId=0,first=null,submit=false;
    const nav=add(p,'div',null,'dr-options dr-quick');
    const year=state.year;
    const tied=button(nav,'Со связями',()=>{onlyLinks=!onlyLinks;search()},'dr-choice');
    tied.hidden=hidden();
    const period=button(nav,'За '+year+' год',()=>{yearOnly=!yearOnly;search()},'dr-choice');
    period.hidden=!year;
    const results=add(p,'div',null,'dr-found');
    const clean=x=>String(x||'').toLocaleLowerCase('ru-RU').replaceAll('ё','е').replace(/\s+/g,' ').trim();
    function search(){
      if(state.drawer?.mode!=='agent'||!results.isConnected)return;
      const version=++scanId;
      results.replaceChildren();first=null;state.previewId=null;state.searchHits=null;redraw();
      period.setAttribute('aria-pressed',yearOnly);tied.setAttribute('aria-pressed',onlyLinks);
      const q=clean(input.value),words=q.split(' '); current[1]=input.value;
      document.getElementById('drawer').scrollTop=0;
      const contains=text=>{const all=clean(text);return words.every(word=>all.includes(word))};
      if(!q&&!onlyLinks&&!yearOnly){
        submit=false;add(results,'h3','Попробуйте начать с этих писем');
        const suggestions=hidden()?[]:[...(archive.topics?.find(pair=>pair[3]==='agent')?.slice(0,2)||[]),...Array.from(relationIndex.keys()).slice(0,2)];
        const examples=[state.id,...suggestions,...DATA.findings.map(f=>f.evidence[0]?.index)];
        for(const id of [...new Set(examples.filter(valid))].slice(0,3))letterButton(results,id);
        add(results,'p','Введите слова из темы, имя, год или фразу из отрывка. Enter откроет первое совпадение.','dr-meta');
        return;
      }
      const msg=add(results,'section');msg.setAttribute('aria-live','polite');add(msg,'p','Ищу письма…','dr-meta');
      const strong=[],inside=[],rest=[];let i=0;
      function scan(){
        if(!results.isConnected||version!==scanId||state.drawer?.mode!=='agent'||clean(input.value)!==q)return;
        const end=Math.min(count,i+1800);
        for(;i<end;i++){
          if(onlyLinks&&!relationIndex.has(i))continue;
          const r=letter(i);
          if(yearOnly&&r.date.slice(0,4)!==String(year))continue;
          const topic=hidden()?'':[...(relationIndex.get(i)?.values()||[])].map(rel=>rel.topic).join(' ');
          const fields=hidden()?['Письмо № '+(i+1),r.date,veinName(r.primary)]:[r.subject,r.sender,archive.senders?.[i],r.snippet,r.date,topic,reviewFor(i)?.summary,reviewFor(i)?.title,...Minerals.idsFor(i).map(k=>names[Minerals.groups().findIndex(g=>g.id===k)+1]),veinName(r.primary)];
          if(!contains(fields.join(' ')))continue;
          if(!hidden()&&q&&contains(r.subject)){
            const tokens=clean(r.subject).split(/[^\p{L}\p{N}]+/u);
            (words.every(w=>tokens.some(token=>token.startsWith(w)))?strong:inside).push(i);
          }else rest.push(i);
        }
        if(i<count){pendingSearch=setTimeout(scan,0);return}
        const ids=strong.concat(inside,rest);
        first=ids.find(j=>Number.isFinite(times[j]))??ids[0]??null;
        if(submit&&first!=null){openFirst();return}
        submit=false;
        state.searchHits=ids;redraw();
        msg.replaceChildren();
        if(!ids.length){
          add(msg,'h3','Совпадений нет');
          add(msg,'p','Уберите ограничение по году или введите меньше слов.','dr-meta');
        }else{
          add(msg,'h3',fmt(ids.length)+' '+noun(ids.length));
          mailList(msg,ids,null,40);
        }
        if(q&&!onlyLinks&&!yearOnly){
          const fs=DATA.findings.filter(f=>contains([title(f),safeCategory(f),hidden()?'':f.summary].join(' ')));
          if(fs.length){
            const other=add(results,'details');msg.after(other);
            add(other,'summary','Находки · '+num(fs.length));
            other.ontoggle=()=>{
              if(other.open&&other.childElementCount===1)
                pageList(other,fs,(list,f)=>button(list,title(f),()=>go('finding',f)),25);
            };
          }
        }
      }
      pendingSearch=setTimeout(scan,0);
      if(!hidden()&&q&&!DATA.showcase){
        const deep=add(results,'div',null,'dr-fts');
        add(deep,'h3','Поиск по полному тексту');
        add(deep,'p','Команда для локального агента с доступом к SQLite.');
        const encoded=btoa(Array.from(new TextEncoder().encode(input.value.trim()),b=>String.fromCharCode(b)).join(''));
        const cmd=command('--fts-b64 '+encoded);
        if(!DATA.database)add(results,'p','Замените PATH_TO_INDEX.sqlite на путь к индексу этого отчёта.','dr-meta');
        const code=add(deep,'textarea');code.readOnly=true;code.value=cmd;code.setAttribute('aria-label','Команда поиска FTS5');
        const b=button(deep,'Копировать команду',async()=>{
          try {await navigator.clipboard.writeText(cmd);b.textContent='Скопировано';}
          catch {code.focus();code.select();b.textContent='Команда выделена';}
        },'dr-action');
      }
    }
    function openFirst(){
      if(Number.isFinite(times[first])){followLink(first);input.value=''}
      else go('letter',first);
    }
    input.oninput=()=>{
      submit=false;first=null;scanId++;clearTimeout(pendingSearch);
      results.replaceChildren();state.previewId=null;state.searchHits=null;redraw();
      add(results,'p','Ищу письма…','dr-meta');
      pendingSearch=setTimeout(search,40);
    };
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){
        e.preventDefault();
        if(first!=null)openFirst();
        else if(input.value.trim()){submit=true;clearTimeout(pendingSearch);search()}
      }
      if(e.key==='ArrowDown'){e.preventDefault();p.querySelector('.dr-row')?.focus()}
    };
    search();
  }
  function showDrawer(mode,arg){
    clearTimeout(pendingSearch);
    if(!internal || previousPrivate!==hidden()) history=[];
    if(previousPrivate!==hidden() && hidden() && mode==='agent') arg='';
    previousPrivate=hidden();current=[mode,arg];
    const p=document.getElementById('drawer');p.replaceChildren();
    const nav=add(p,'div',null,'dr-tools');
    if(history.length) button(nav,'Назад',()=>{
      const [mode,arg,top,index]=history.pop();
      go(mode,arg,false);
      p.scrollTop=top;
      p.querySelectorAll('button')[index]?.focus({preventScroll:true});
    },'dr-action');
    else if(mode==='agent')add(nav,'span','Поиск по архиву','dr-meta');
    else if(mode!=='archive') button(nav,'Архив',()=>go('archive'),'dr-action');
    const close=button(nav,'Закрыть',closeDrawer,'dr-close');
    const label=mode==='letter' && valid(arg) ? (hidden()?'Письмо № '+(arg+1):letter(arg).subject||'Без темы') :
      mode==='finding'?title(arg): mode==='period'&&!hidden() ? arg?.label||modes.period : modes[mode];
    const body=add(p,'div',null,'dr-body'); const h=add(body,'h2',label);h.id='drawer-title';h.tabIndex=-1;
    p.setAttribute('aria-labelledby',h.id);
    if(mode==='archive') renderArchive(body);
    else if(mode==='minerals'&&!hidden())body.append(Minerals.renderEditor(arg?.id));
    else if(mode==='years'){
      for(const y of [...years].reverse()){
        if(!y.total)continue;
        const shown=state.filter?y.ids.filter(id=>matches(id)).length:y.total;
        const b=button(body,String(y.value),()=>{
          closeDrawer();
          state.level=0;layers=years;
          selectLayer(y);
        },'dr-row',fmt(shown)+' '+noun(shown));
        b.disabled=!shown;
        b.dataset.year=y.value;
        if(y.value===state.year)b.setAttribute('aria-current','date');
      }
    }
    else if(mode==='neighbours'){
      const ids=state.chosen.ids.filter(i=>matches(i));
      const at=ids.indexOf(arg);
      const from=Math.max(0,Math.min(at-4,ids.length-9));
      for(const [j,id] of ids.slice(from,from+9).entries()){
        const r=letter(id);
        const b=button(body,hidden()?'Письмо № '+(id+1):r.subject||'Без темы',()=>{
          closeDrawer();focusLetter(id);
        },'dr-row',fmt(from+j+1)+' · '+date(r)+(hidden()||!r.sender?'':' · '+r.sender));
        b.dataset.neighbour=id;
        if(id===arg)b.setAttribute('aria-current','true');
      }
      button(body,'Письма за весь период',openPeriod,'dr-action');
    }
    else if(mode==='period') mailList(body,arg?.ids||[]);
    else if(mode==='agent') agent(body,arg);
    else if(mode==='findings') findings(body);
    else if(mode==='task') task(body,arg);
    else if(mode==='help') guide(body);
    else if(mode==='relations'){
      const list=related(arg);
      if(hidden())add(body,'p','Личные данные скрыты.');
      else{
        add(body,'p',linkDate(arg)+' · '+(letter(arg).subject||'Без темы'),'dr-meta');
        const source=reviewFor(arg)?.quote||letter(arg).snippet;
        if(source)add(body,'blockquote',source).dataset.original='';
        const translation=reviewFor(arg)?.translatedQuote;
        if(translation)add(body,'p',translation,'dr-translation').dataset.original='';
        button(body,'Открыть письмо',()=>go('letter',arg),'dr-action');
        const priority=id=>DATA.showcase&&relationProof(arg,id)?1:0;
        for(const rel of [...list].sort((a,b)=>priority(b.id)-priority(a.id)||times[a.id]-times[b.id])){
          const r=letter(rel.id);
          const proof=relationProof(arg,rel.id);
          const topic=rel.topic===proof?.reason?'':rel.topic;
          const link=button(body,r.subject||'Без темы',()=>followLink(rel.id),'dr-row',
            [studioT(reason(rel,arg)),linkDate(rel.id),topic].filter(Boolean).join(' · '));
          if(proof?.reason)add(link,'small',proof.reason,'dr-reason').dataset.original='';
          const quote=proof?.quote||r.snippet;
          if(quote)add(link,'small',quote,'dr-compare').dataset.original='';
          const translated=reviewFor(rel.id)?.translatedQuote;
          if(translated&&quote===reviewFor(rel.id).quote)add(link,'small',translated,'dr-translation').dataset.original='';
          letterMarks(link,r);
        }
        if(list.length)button(body,'Извлечь вместе',()=>{selectMail([arg,...list.map(r=>r.id)],arg);closeDrawer()},'dr-action dr-primary');
      }
    }
    else if(mode==='finding') finding(body,arg);
    else if(mode==='letter') exactLetter(body,arg);
    else {
      chart(body,mode);
      const fs=(DATA.findings||[]).filter(f=>f.vein===mode).sort((a,b)=>Number(b.category==='unpaid_invoice')-Number(a.category==='unpaid_invoice'));
      add(body,'h3','Находки · '+num(fs.length));pageList(body,fs,(list,f)=>button(list,title(f),()=>go('finding',f),'dr-row',hidden()?'':safeCategory(f)),40);
    }
    if(label?.length>80&&mode==='letter')h.style.fontSize='clamp(19px,1.65vw,24px)';
    const selected=mode==='neighbours'&&body.querySelector('[aria-current]');
    p.scrollTop=selected?selected.offsetTop-(p.clientHeight+nav.offsetHeight-selected.offsetHeight)/2:0;
    (mode==='agent'?el('search'):close).focus({preventScroll:true});
  }
  showDrawer.safeCategoryId = s => Object.hasOwn(categories,s) ? s : '';
  return showDrawer;
})();
