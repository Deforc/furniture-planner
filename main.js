const stats = location.pathname.endsWith('/stats.html');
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
  const firstClick = 'click-confirmed-v2';
  // Keep old visit markers. The old "try" marker was written before server acknowledgement.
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
    recordOnce('visit','direct-visit');
    if(get(firstClick)==='pending') recordOnce(firstClick,'direct-try');
  }
  function click(){
    if(!allowed()) return;
    recordOnce('visit','direct-visit');
    if(counted(firstClick) || active.has(firstClick)){
      counter('hit','repeat-try').then(notifyReport).catch(()=>console.warn('Счётчик не подтвердил повтор'));
    } else recordOnce(firstClick,'direct-try');
  }
  visit();
  document.addEventListener('visibilitychange',visit);
  window.addEventListener('online',visit);
  window.addEventListener('pageshow',visit);
  const soon = document.getElementById('soon');
  document.querySelectorAll('[data-try]').forEach(button => button.addEventListener('click',()=>{
    soon.showModal();
    click();
  }));
  document.querySelectorAll('dialog').forEach(dialog=>{
    dialog.querySelector('.close').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
    });
  });
  soon.querySelector('a').onclick=()=>soon.close();
  const notice = document.getElementById('notice');
  const opt = document.getElementById('opt');
  document.getElementById('privacy-copy').textContent='Мы считаем посетителей и нажатия «Попробовать». Отметки в браузере помогают отличить первое нажатие от повторных. Сервис Abacus получает запрос с типом события и видит сетевой адрес. Суммарные показатели открыты. Отключение остановит дальнейший подсчёт в этом браузере.';
  document.getElementById('privacy').onclick=()=>{
    opt.textContent=get('off')==='1'?'Включить статистику':'Отключить статистику';
    notice.showModal();
  };
  opt.onclick=()=>{
    const disabled=get('off')!=='1';
    put('off',disabled?'1':'0');
    if(disabled && get(firstClick)==='pending') put(firstClick,'');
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
  const fields=['visitors','clicked','clicks','conversion'].map(id=>document.getElementById(id));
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
    stamp.textContent='Обновляем данные…';
    try {
      // The first launch already had visits on two counters. Only direct-visit receives new visits.
      const [current, historical, unique, extra]=await Promise.all(
        ['direct-visit','tg-visit','direct-try','repeat-try'].map(key=>counter('get',key))
      );
      const total=current+historical;
      const rate=total>0 && unique<=total ? (100*unique/total).toLocaleString('ru',{maximumFractionDigits:1})+'%' : '—';
      [total,unique,unique+extra,rate].forEach((value,i)=>fields[i].textContent=value);
      stamp.textContent='Обновлено в '+new Date().toLocaleTimeString('ru');
    }catch{
      stamp.textContent='Не удалось обновить статистику. Попробуйте ещё раз через минуту.';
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
  refresh.onclick=schedule;
  window.addEventListener('storage',e=>{if(e.key===prefix+'update')schedule()});
  document.addEventListener('visibilitychange',schedule);
  window.addEventListener('pageshow',e=>{if(e.persisted)schedule()});
  setInterval(()=>{if(!loading && Date.now()-last>15000)schedule()},20000);
  report();
}
