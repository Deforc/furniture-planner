const params = new URLSearchParams(location.search);
const stats = location.pathname.endsWith('/stats.html');
const experiment = 'fp-17d26-879fd12';
const groups = {direct:'Без метки', tg:'Чаты жильцов', vk:'Сообщества ремонта', blog:'Авторы', other:'Другие источники'};
const test = params.has('preview') || location.hostname !== 'deforc.github.io';
const prefix = 'fp-landing-' + experiment + '-';
const get = key => { try {return localStorage.getItem(prefix + key)} catch {return null} };
const put = (key, val) => { try {localStorage.setItem(prefix + key,val)} catch {} };
const source = params.get('utm_source')?.toLowerCase();
const channel = get('source') || (!source ? 'direct' : Object.hasOwn(groups,source) ? source : 'other');
const api = 'https://abacus.jasoncameron.dev/';
async function counter(action, group, event) {
  const response = await fetch(api + action + '/' + experiment + '/' + group + '-' + event, {cache:'no-store', credentials:'omit',referrerPolicy:'no-referrer',keepalive:action==='hit',signal:AbortSignal.timeout(35000)});
  const data = await response.json();
  if (action === 'get' && response.status === 404 && data.error === 'Key not found') return 0;
  if (!response.ok || !Number.isSafeInteger(data.value) || data.value < 0) throw new Error('Счётчик недоступен');
  return data.value;
}
if (!stats) {
  const once = new Set();
  function track(event) {
    if (test || get('off') === '1' || once.has(event) || get(event) || navigator.webdriver) return;
    once.add(event);
    put('source', channel);
    put(event,'1');
    counter('hit',channel,event).catch(()=>console.warn('Счётчик не подтвердил событие'));
  }
  function visit(){if(document.visibilityState === 'visible') track('visit')}
  visit();
  document.addEventListener('visibilitychange',visit);
  const soon = document.getElementById('soon');
  document.querySelectorAll('[data-try]').forEach(button => button.addEventListener('click',()=>{
    soon.showModal();
    track('visit');
    track('try');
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
  document.getElementById('privacy-copy').textContent='Мы считаем первые посещения и нажатия «Попробовать» по источникам. Для этого браузер хранит отметки на устройстве. Сервис Abacus получает запрос с типом события и категорией источника и видит сетевой адрес. Суммарные показатели открыты. Отключение остановит дальнейший подсчёт в этом браузере.';
  document.getElementById('privacy').onclick=()=>{
    opt.textContent=get('off')==='1'?'Включить статистику':'Отключить статистику';
    notice.showModal();
  };
  opt.onclick=()=>{put('off',get('off')==='1'?'0':'1');notice.close();};
  const options = [...document.querySelectorAll('[data-layout]')];
  options.forEach(button=>button.onclick=()=>{
    const wall=button.dataset.layout==='wall';
    options.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    document.querySelector('.drawing').classList.toggle('wall',wall);
    document.getElementById('verdict').textContent=wall?'У окна теперь свободно. Свет падает сбоку, а стол стоит напротив дивана.':'На стол падает дневной свет. Проверьте, удобно ли открывать окно над монитором.';
  });
} else {
  const body=document.querySelector('tbody');
  const stamp=document.getElementById('stamp');
  const refresh=document.getElementById('refresh');
  function row(title,n,c) {
    const tr=body.insertRow();
    const conversion=n>0 && c!=null ? (100*c/n).toLocaleString('ru',{maximumFractionDigits:1})+'%' : '—';
    for (const text of [title,n??'—',c??'—',conversion]) tr.insertCell().textContent=text;
  }
  async function report(){
    refresh.disabled=true;
    stamp.textContent='Получаем данные…';
    const data=await Promise.all(Object.keys(groups).map(async key=>{
      const values=await Promise.allSettled(['visit','try'].map(event=>counter('get',key,event)));
      for(const v of values) if(v.status==='rejected') console.warn('Ошибка получения статистики', v.reason?.message);
      return [groups[key],...values.map(v=>v.status==='fulfilled'?v.value:null)];
    }));
    body.replaceChildren();
    for(const entry of data)row(...entry);
    const ok=data.every(entry=>!entry.includes(null));
    if(ok)row('Всего',data.reduce((s,x)=>s+x[1],0),data.reduce((s,x)=>s+x[2],0));
    stamp.textContent=ok?'Обновлено в '+new Date().toLocaleTimeString('ru'):'Часть данных недоступна. Повторите запрос позже.';
    setTimeout(()=>refresh.disabled=false,10000);
  }
  refresh.onclick=report;
  report();
}
