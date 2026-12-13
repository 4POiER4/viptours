"use client";

import {useState,type FormEvent} from "react";
import {postStage} from "./checkout-tools";

export function MessageControls({id,comment=false,retry=false}:{id:string;comment?:boolean;retry?:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const action=(event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    setBusy(true);setError("");
    try{
      await postStage("/api/admin/messages",{action,id,body:String(new FormData(event.currentTarget).get("body")??"")});
      location.reload();
    }catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить ответ.");setBusy(false);}
  }
  return <form className="stage-fields" onSubmit={submit}>
    {retry?<button disabled={busy} value="retry" className="button button-outline">Повторить отправку</button>:<>
      {comment?<p>Ответьте на комментарий в Instagram.</p>:<label>Ответ сотрудника<textarea name="body" maxLength={900} /></label>}
      <div className="order-actions">
        {!comment&&<button disabled={busy} className="button button-primary" value="reply">Ответить</button>}
        <button disabled={busy} className="button button-outline" value="take">Взять в работу</button>
        <button disabled={busy} className="button button-outline" value="close">Завершить</button>
      </div>
    </>}
    {error&&<p role="alert">{error}</p>}
  </form>;
}
