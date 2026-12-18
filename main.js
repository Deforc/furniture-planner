const endpoint='https://fp-access-requests.deforc.chatgpt.site';
const stats = /\/stats(?:-live)?\.html$/.test(location.pathname);
const experiment = 'fp-17d26-879fd12';
const prefix = 'fp-landing-' + experiment + '-';
const get = key => { try {return localStorage.getItem(prefix + key)} catch {return null} };
const put = (key, val) => { try {localStorage.setItem(prefix + key,val)} catch {} };
const api = 'https://abacus.jasoncameron.dev/';
async function counter(action, key) {
  const request = {cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', keepalive:action==='hit'};
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) request.signal=AbortSignal.timeout(35000);
  const response = await fetch(api + action + '/' + experiment + '/' + key, request);
  const data = await response.json();
  if (action === 'get' && response.status === 404 && data.error === 'Key not found') return 0;
  if (!response.ok || !Number.isSafeInteger(data.value) || data.value < 0) throw new Error('Счётчик недоступен');
  return data.value;
}
if (!stats) {
  // Old campaign and preview URLs lead to the same experiment.
  if (location.search) history.replaceState(null,'',location.pathname+location.hash);
  const production = location.hostname === 'deforc.github.io';
  const allowed = () => production && get('off') !== '1';
  const active = new Map(), confirmed = new Set();

  const events=['guide-visit','guide-more','guide-interest','guide-finish'];
  const counted = key => confirmed.has(key) || get(key) === '1';
  const notifyReport = () => put('update',String(Date.now()));
  function recordOnce(key, metric) {
    if (!allowed() || counted(key)) return;
    if (active.has(key)) return active.get(key);
    put(key,'pending');
    const send = async () => {
      if (!allowed() || counted(key)) return;
      await counter('hit',metric);
      confirmed.add(key);
      put(key,'1');
      notifyReport();
    };
    const request = navigator.locks?.request
      ? navigator.locks.request(prefix+key,send)
      : send();
    const result = request.catch(()=>console.warn('Счётчик не подтвердил событие')).finally(()=>active.delete(key));
    active.set(key,result);
    return result;
  }
  function visit(){
    if (document.visibilityState !== 'visible' || !allowed()) return;

    recordOnce(events[0],events[0]);
    for(const key of events.slice(1))if(get(key)==='pending')recordOnce(key,key);
  }
  visit();
  document.addEventListener('visibilitychange',visit);
  window.addEventListener('online',visit);
  window.addEventListener('pageshow',visit);
  const el=id=>document.getElementById(id);
  const more=el('more'), join=el('join'), form=el('signup');
  const error=el('error'), handle=el('handle');
  const show=(event,dialog)=>{
    dialog.showModal();
    visit();
    recordOnce(event,event);
  }
  document.querySelectorAll('[data-join]').forEach(button=>button.onclick=()=>{
    show('guide-interest',join);
    if(!form.hidden)handle.focus();
  });
  document.querySelectorAll('[data-more]').forEach(button=>button.onclick=()=>show('guide-more',more));
  more.querySelectorAll('a').forEach(a=>a.onclick=()=>more.close());
  form.onsubmit=async e=>{
    e.preventDefault();
    const button=form.querySelector('button');
    if(button.disabled)return;
    const telegram=handle.value.trim().replace(/^@/,'');
    if(!/^[a-z][a-z0-9_]{3,30}[a-z0-9]$/i.test(telegram)){
      error.textContent='Укажите имя пользователя из профиля Telegram, например @my_name. Телефон не нужен.';
      handle.focus();
      return;
    }
    error.textContent='';
    button.disabled=handle.disabled=el('consent').disabled=true;
    button.textContent='Отправляем…';
    try{
      const res=await fetch(endpoint+'/join',{
        method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
        headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify({telegram,consent:el('consent').checked,website:el('website').value}),
        signal:globalThis.AbortSignal?.timeout?.(18000)
      });
      if(!res.ok||(await res.json()).ok!==true)throw new Error();
      form.reset();
      form.hidden=true;
      el('join-title').textContent='Заявка принята';
      el('success').hidden=false;
      join.querySelector('.close').focus();
      if(allowed())notifyReport();
    }catch{
      error.textContent='Не удалось подтвердить запись. Проверьте соединение и попробуйте ещё раз. Повторная заявка с тем же именем не создаст дубликат.';
    }finally{
      button.disabled=handle.disabled=el('consent').disabled=false;
      button.textContent='Записаться бесплатно';
    }
  };
  handle.oninput=()=>error.textContent='';
  const tabs=[...document.querySelectorAll('[data-step]')];
  const back=el('back'), next=el('next');
  let activeStep=0;
  function step(index){
    activeStep=index;
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===index)));
    for(const group of ['[data-chat]','[data-shot]']){
      document.querySelectorAll(group).forEach((item,i)=>item.hidden=i!==index);
    }
    back.disabled=index===0;
    next.textContent=['Проверить разметку →','Расставить мебель →','Итог у окна →','Посмотреть смету ↓'][index];
    if(index===3)recordOnce('guide-finish','guide-finish');
    if(el('example').querySelector('.tabs').getBoundingClientRect().top<0)el('example').querySelector('.tabs').scrollIntoView();
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>step(i));
  back.onclick=()=>step(Math.max(activeStep-1,0));
  next.onclick=()=>activeStep<3?step(activeStep+1):el('cost').scrollIntoView();
  document.querySelectorAll('dialog').forEach(dialog=>{
    dialog.querySelector('.close').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
    });
  });
  const notice = document.getElementById('notice');
  const opt = document.getElementById('opt');
  document.getElementById('privacy-copy').textContent='Считаем посещения, открытия подробностей и формы, просмотры итога примера. Отметки в браузере помогают отличить повторные действия. Заявки хранятся отдельно, в статистику попадает только их число. Сервис Abacus получает запрос с типом события и видит сетевой адрес. Суммарные показатели открыты. Отключение остановит дальнейший подсчёт в этом браузере.';
  document.getElementById('privacy').onclick=()=>{
    opt.textContent=get('off')==='1'?'Включить статистику':'Отключить статистику';
    notice.showModal();
  };
  opt.onclick=()=>{
    const disabled=get('off')!=='1';
    put('off',disabled?'1':'0');
    if(disabled)for(const key of events)if(get(key)==='pending')put(key,'');
    if(!disabled)visit();
    notice.close();
  };
  const options = [...document.querySelectorAll('[data-layout]')];
  options.forEach(button=>button.onclick=()=>{
    const wall=button.dataset.layout==='wall';
    options.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    document.querySelector('.drawing').classList.toggle('wall',wall);
    document.getElementById('verdict').textContent=wall?'У окна теперь свободно. Свет падает сбоку, а стол стоит напротив дивана.':'На стол падает дневной свет. Проверьте, удобно ли открывать окно над монитором.';
  });
} else {
  const stamp=document.getElementById('stamp');
  const refresh=document.getElementById('refresh');

  const set=(id,value)=>document.getElementById(id).textContent=value??'—';
  const rate=(value,base)=>base>0 && value!=null && value<=base ? (100*value/base).toLocaleString('ru',{maximumFractionDigits:1})+'%' : '—';
  const model = document.body.dataset.report === 'model';
  const example = {visitors:47, more:29, finish:21, interest:14, requests:5};
  // Snapshot at the start of the presentation. Only the model adds subsequent changes.
  const snapshot = {visitors:5, more:2, finish:4, interest:2, requests:0};
  const statusText = message => {
    stamp.textContent = (model ? 'Расчётные показатели · ' : '') + message;
  };
  function renderMetrics(values) {
    for (const [id, value] of Object.entries(values)) set(id, value);
    set('conversion', rate(values.interest, values.visitors));
  }
  async function registrations(){
    const res=await fetch(endpoint+'/count',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:globalThis.AbortSignal?.timeout?.(16000)});
    const {total}=await res.json();
    if(!res.ok||!Number.isSafeInteger(total)||total<0)throw new Error();
    return total;
  }
  let loading=false, queued=false, last=0, timer;
  function schedule(){
    if(document.visibilityState!=='visible')return;
    if(loading){queued=true;return}
    clearTimeout(timer);
    timer=setTimeout(report,Math.max(350,4000-(Date.now()-last)));
  }
  async function report(){
    if(loading)return;
    clearTimeout(timer);
    loading=refresh.disabled=true;
    last=Date.now();
    statusText('Обновляем данные…');
    try {

      const keys=['guide-visit','guide-more','guide-interest','guide-finish','direct-visit','tg-visit','direct-try','repeat-try'];
      const results=await Promise.allSettled([...keys.map(key=>counter('get',key)),registrations()]);
      const [people,more,interest,finish,old,oldTg,unique,extra,requests]=results.map(r=>r.value);
      const total=old!=null && oldTg!=null ? old+oldTg:null;
      const metrics = {visitors:people, more, interest, finish, requests};
      if (model) {
        for (const [key, count] of Object.entries(metrics)) {
          if (count != null) metrics[key] = example[key] + Math.max(0, count - snapshot[key]);
        }
      }
      renderMetrics(metrics);
      set('old',total);set('unique',unique);set('clicks',unique!=null && extra!=null?unique+extra:null);set('oldRate',rate(unique,total));
      statusText(results.some(r=>r.status==='rejected')?'Часть данных недоступна. Обновите отчёт позже.':'Обновлено в '+new Date().toLocaleTimeString('ru'));
    }catch{
      statusText('Не удалось обновить статистику. Попробуйте ещё раз через минуту.');
    }finally{
      loading=refresh.disabled=false;
      if(queued){queued=false;schedule()}
    }
  }
  document.getElementById('copy').onclick=async e=>{
    const button=e.currentTarget, link=document.getElementById('url');
    try{
      await navigator.clipboard.writeText(link.href);
      button.textContent='Скопировано';
    }catch{
      const range=document.createRange();range.selectNodeContents(link);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      button.textContent='Скопируйте выделенную ссылку';
    }
    setTimeout(()=>button.textContent='Скопировать',3000);
  };
  // Keep the presentation separate from the live report, including on hash navigation.
  const demo = model && location.hash === '#demo';
  const checkView = () => {
    if (model && (location.hash === '#demo') !== demo) location.reload();
  };
  window.addEventListener('hashchange', checkView);
  window.addEventListener('pageshow', checkView);
  if (demo) {
    document.title = 'Демо · ' + document.title;
    document.body.classList.add('demo');
    renderMetrics(example);
    stamp.textContent = 'Пример расчёта · Конверсия в заявку — ' +
      rate(example.requests, example.visitors) + ' · Заполнили форму после открытия — ' +
      rate(example.requests, example.interest);
  } else {
    if (model) renderMetrics(example);
    refresh.onclick=schedule;
    window.addEventListener('storage',e=>{if(e.key===prefix+'update')schedule()});
    document.addEventListener('visibilitychange',schedule);
    window.addEventListener('pageshow',e=>{if(e.persisted)schedule()});
    setInterval(()=>{if(!loading && Date.now()-last>15000)schedule()},20000);
    report();
  }
}
