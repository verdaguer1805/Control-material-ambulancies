import {
  dailyReminderScope, dailyReminderKey, readDailyReminderState,
  isDailyReminderAcknowledged, acknowledgeDailyReminder,
} from '../public/checklists/checklist-daily-reminder.js';

// Optional, local-only UI. No fetch, polling, permission changes or navigation.
// A failure here must never become a failure of consumption/checklist workflows.
export function installChecklistDailyReminder({getConfiguration,storage,win=window,doc=document}) {
  let dialog=null,dialogKey='',timer=null,observer=null,disposed=false,failed=false,pageActive=true;
  const acknowledged=new Set();
  const visible=element=>Boolean(element?.isConnected && element.getClientRects().length &&
    win.getComputedStyle(element).visibility!=='hidden' && win.getComputedStyle(element).display!=='none');
  function close() {
    observer?.disconnect();observer=null;
    const previous=dialog;dialog=null;dialogKey='';
    if(previous){try{previous.close();}catch{}previous.remove();}
  }
  function obstructed() {
    // Operability is critical even when its form has closed or its status is
    // outside the viewport: sending / offline pending communication wins.
    if(doc.querySelector('[data-unit-operability-active="true"]'))return true;
    const controls=doc.querySelectorAll('dialog[open],[aria-modal="true"],.modal-backdrop,.audit-backdrop,[data-checklist-active="true"]');
    if([...controls].some(el=>el!==dialog && !dialog?.contains(el) && visible(el)))return true;
    // Do not interrupt someone typing a consumption quantity or incident.
    return !dialog?.contains(doc.activeElement) && Boolean(doc.activeElement?.matches('input:not([type="checkbox"]):not([type="radio"]),textarea,select,[contenteditable="true"]'));
  }
  function check() {
    if(disposed||failed)return;
    try {
      const config=getConfiguration();
      const scope=pageActive && config?.authorized && !config.blocked && doc.visibilityState==='visible'
        ?dailyReminderScope(config,new Date()):null;
      const key=scope&&dailyReminderKey(scope);
      if(!key || acknowledged.has(key) || isDailyReminderAcknowledged(storage,scope) ||
        readDailyReminderState(storage,scope)!=='unconfirmed' || obstructed()) {close();return;}
      if(dialog?.isConnected && dialogKey===key)return;
      close();
      const previousFocus=doc.activeElement;
      const node=doc.createElement('dialog');dialog=node;dialogKey=key;
      node.dataset.checklistDailyReminder='';node.setAttribute('aria-label','Recordatorio de checklist');
      node.setAttribute('aria-describedby','daily-checklist-reminder-text');
      node.style.cssText='position:fixed;inset:0;margin:auto;width:min(440px,calc(100% - 32px));max-height:85dvh;overflow:auto;padding:24px;border:3px solid #bc9500;border-radius:18px;background:#ffdc45;color:#16323a;text-align:center;box-sizing:border-box;font-family:Arial,sans-serif;box-shadow:0 12px 48px #0007';
      const text=doc.createElement('p');text.id='daily-checklist-reminder-text';
      text.style.cssText='margin:0 0 24px;font-size:21px;line-height:1.5';
      const emphasis=doc.createElement('strong');emphasis.textContent='ENVIAR';
      text.append('Recuerda completar y ',emphasis,' el checklist de esta guardia.');
      const button=doc.createElement('button');button.type='button';button.textContent='Aceptar';
      button.style.cssText='display:block;width:100%;min-height:48px;padding:12px;border:0;border-radius:12px;background:#0b5f73;color:white;font-size:18px;font-weight:800';
      const accept=()=>{
        // In-memory fallback still dismisses if the browser cannot persist.
        acknowledged.add(key);
        try{acknowledgeDailyReminder(storage,scope);}catch{}
        close();
        if(previousFocus?.isConnected && doc.visibilityState==='visible')try{previousFocus.focus({preventScroll:true});}catch{}
      };
      button.onclick=accept;
      node.addEventListener('cancel',event=>{event.preventDefault();accept();});
      node.addEventListener('close',()=>{if(dialog===node){acknowledged.add(key);close();}});
      node.append(text,button);doc.body.append(node);
      if(typeof node.showModal!=='function'){close();failed=true;return;}
      node.showModal();button.focus({preventScroll:true});
      // Only watch while this optional prompt is open. Important dialogs win.
      if(win.MutationObserver){observer=new win.MutationObserver(schedule);observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','aria-hidden','data-checklist-active','data-unit-operability-active']});}
    }catch{close();failed=true;}
  }
  function schedule() {
    if(disposed||failed||timer!==null)return;
    timer=win.setTimeout(()=>{timer=null;check();},0);
  }
  const pageHide=()=>{pageActive=false;win.clearTimeout(timer);timer=null;close();};
  const pageShow=()=>{pageActive=true;schedule();};
  const windowEvents=['focus','storage','cma:checklist-pending-changed'];
  const documentEvents=['visibilitychange','click','focusout'];
  windowEvents.forEach(event=>win.addEventListener(event,schedule));
  documentEvents.forEach(event=>doc.addEventListener(event,schedule));
  win.addEventListener('pagehide',pageHide);win.addEventListener('pageshow',pageShow);
  schedule();
  return {check:schedule,destroy(){disposed=true;win.clearTimeout(timer);close();windowEvents.forEach(event=>win.removeEventListener(event,schedule));documentEvents.forEach(event=>doc.removeEventListener(event,schedule));win.removeEventListener('pagehide',pageHide);win.removeEventListener('pageshow',pageShow);}};
}
