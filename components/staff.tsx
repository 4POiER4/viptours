"use client";
import {staffRoles} from "@/lib/staff-roles";
import { useState } from "react";
import { postStage } from "./checkout-tools";

export function StaffForm({join=false}:{join?:boolean}) {
  const [secret,setSecret]=useState("");
  const [path,setPath]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  return <form className="panel stage-form" onSubmit={async e=>{
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);setError("");setPath("");
    try {
      const result=await postStage("/api/admin/staff",join ? {...fields,action:"accept",secret,token:location.hash.slice(1)}:{...fields,action:"invite"});
      if(join)location.replace("/admin/login");
      else setPath(location.origin+result.path);
    } catch (e) {setError(e instanceof Error?e.message:"Не удалось сохранить данные.");}
    finally {setBusy(false);}
  }}>
    {join ? <>
      <h2>Защитите вход</h2><p>Создайте ключ и добавьте его вручную в приложение-аутентификатор. Никому не передавайте ключ или пароль.</p>
      {secret ? <code>{secret}</code> : <button className="button button-outline" type="button" onClick={()=>setSecret(Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[b%32]).join(""))}>Создать ключ</button>}
      <label>Код из приложения<input name="code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
      <label>Личный пароль от 12 символов<input name="password" autoComplete="new-password" type="password" minLength={12} maxLength={128} required /></label>
    </> : <>
      <h2>Пригласить сотрудника</h2>
      <label>Рабочий email<input name="email" type="email" required /></label>
      <label>Права<select name="role">{Object.entries(staffRoles).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
      <small>Передайте ссылку лично сотруднику. Она действует сутки и открывается один раз. Для входа потребуется приложение-аутентификатор.</small>
    </>}
    {error && <p role="alert" className="form-error">{error}</p>}
    {path && <><label>Персональная ссылка<input readOnly value={path} onFocus={e=>e.currentTarget.select()} /></label><a href="/admin/staff" className="text-link">Обновить список</a></>}
    <button className="button button-primary" disabled={busy || (join && !secret)}>{join?"Завершить регистрацию":"Создать приглашение"}</button>
  </form>;
}

export function StaffRolePicker({id,role}:{id:string;role:string}){
 const [error,setError]=useState("");
 return <form className="order-actions" onSubmit={async e=>{
   e.preventDefault();
   const selected=new FormData(e.currentTarget).get("role");
   if(selected===role)return;
   try{await postStage("/api/admin/staff",{action:"manage",id,active:true,role:selected});location.reload();}
   catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить права.");}
 }}>
   <select name="role" aria-label="Роль" defaultValue={role}>{Object.entries(staffRoles).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select>
   <button className="button button-outline">Сменить роль</button>{error&&<p role="alert">{error}</p>}
 </form>
}
