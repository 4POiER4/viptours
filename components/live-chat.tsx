"use client";
import { browserId } from "@/lib/browser-id";

import {useEffect,useState,type FormEvent} from "react";
import type {Answer} from "@/lib/dialog";

type Message={body:string;state:string;id:string};
async function chat(payload:object){
  const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  const data=await r.json() as Answer & {error?:string;messages:Message[]};
  if(!r.ok)throw new Error(data.error||"Не удалось отправить сообщение.");
  return data;
}

export function LiveChat({live,active,connect,back,remember,history,topic}:{live:boolean;active:boolean;connect:()=>void;back:()=>void;remember:(line:string,selected?:boolean)=>void;history:()=>string;topic:string}){
  const [token]=useState(()=>{
    try{
      const key=sessionStorage.getItem("vip-live")||browserId();
      sessionStorage.setItem("vip-live",key);
      return key;
    } catch{return browserId();}
  });
  const [messages,setMessages]=useState<Message[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [answer,setAnswer]=useState<Answer>();
  useEffect(()=>{
    if(!live||!active||busy)return;
    let cancelled=false;
    const poll=()=>chat({action:"history",token}).then(data=>{if(!cancelled)setMessages(data.messages);}).catch(()=>{if(!cancelled)setError("Проверьте соединение.");});
    void poll();
    const timer=setInterval(()=>{if(!document.hidden)void poll();},6000);
    return ()=>{cancelled=true;clearInterval(timer);};
  },[token,live,active,busy]);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget,fields=new FormData(form),body=String(fields.get("body")).trim();
    setBusy(true);setError("");
    try{
      if(live){
        const result=await chat({action:"send",body,token,id:browserId(),context:messages.length?"":history(),consent:fields.has("consent")});
        setMessages(result.messages);
      }else{
        const result=await chat({action:"ask",body,topic});
        remember(body);
        if(result.manager)connect();else setAnswer(result);
      }
      (form.elements.namedItem("body") as HTMLInputElement).value="";
    }catch(err){setError(err instanceof Error?err.message:"Проверьте соединение.");}
    finally{setBusy(false);}
  }
  return <div className="live-chat">
    {live?<><p>Чат с менеджером. Ответ появится здесь. Для проверки используйте вымышленные данные.</p>
      <div aria-live="polite">{messages.slice(-8).map(m=><div key={m.id} className="chat-greeting dialog-log">
        <strong>{m.state==="reply"?"Менеджер":m.state==="end"?"Система":"Вы"}</strong> · {m.body}</div>)}</div></>:
      answer&&<div className="chat-greeting" aria-live="polite">{answer.text}
        {answer.links.map((item,i)=><a key={i} className="text-link" href={item.path} onClick={()=>remember(item.label,true)}>{item.label}</a>)}</div>}
    <form className="chat-form" key={String(live)} onSubmit={submit}>
      <label>{live?"Вопрос менеджеру":"Вопрос о поездке"}<input name="body" placeholder={live?"Напишите сообщение":"Например, отели Анталья"} required maxLength={900}/></label>
      {live&&<label className="chat-consent"><input type="checkbox" name="consent" required/> Согласен передать менеджеру текст и историю подбора</label>}
      <button className="button button-primary" disabled={busy}>{live?"Отправить":"Спросить"}</button>
      {error&&<p role="alert">{error}</p>}
    </form>
    <button className="button button-outline" onClick={live?back:connect}>{live?"Вернуться к подбору":"Обратиться к сотруднику"}</button>
  </div>;
}
