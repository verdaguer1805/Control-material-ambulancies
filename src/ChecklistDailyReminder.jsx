import React,{useEffect,useRef} from 'react';
import {installChecklistDailyReminder} from './checklist-daily-reminder-controller.mjs';

export default function ChecklistDailyReminder({lot,zone,unit,service,checklist,shift,authorized,blocked=false,isBusy,role='unit',tick}) {
  const configuration=useRef(),controller=useRef();
  configuration.current={lot,zone,unit,service,checklist,shift,authorized,blocked,isBusy,role};
  useEffect(()=>{
    // Some browsers deny even accessing localStorage. Skip this optional notice.
    try{controller.current=installChecklistDailyReminder({getConfiguration:()=>({...configuration.current,blocked:configuration.current.blocked||Boolean(configuration.current.isBusy?.())}),storage:window.localStorage});}catch{}
    return()=>{controller.current?.destroy();controller.current=null;};
  },[]);
  useEffect(()=>{controller.current?.check();},[lot,zone,unit,service,checklist,shift,authorized,blocked,role,tick]);
  return null;
}
