"use client";
import {useEffect,useRef} from "react";

export function Thanks() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    try {
      if (sessionStorage.getItem("vip-thanks") !== location.pathname) return;
      sessionStorage.removeItem("vip-thanks");
      dialog.current?.showModal();
    } catch { /* The confirmation remains on the page. */ }
  },[]);
  return <dialog ref={dialog} aria-labelledby="thanks-title" className="confirmation">
    <h2 id="thanks-title">Спасибо за заявку!</h2>
    <p>Наш менеджер свяжется с вами в ближайшее время.</p>
    <form method="dialog"><button className="button button-primary">Посмотреть заявку</button></form>
  </dialog>;
}
