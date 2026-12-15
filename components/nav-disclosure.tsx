"use client";

import { useEffect, useRef } from "react";

type NavLink = readonly [label: string, href: string];

export function NavDisclosure({ links, mobile = false }: { links: readonly NavLink[]; mobile?: boolean }) {
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const current = panel.current;
      if (current?.open && event.target instanceof Node && !current.contains(event.target)) current.open = false;
    }
    function closeWithEscape(event: KeyboardEvent) {
      const current = panel.current;
      if (event.key !== "Escape" || !current?.open || current.getClientRects().length === 0) return;
      current.open = false;
      current.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeWithEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeWithEscape);
    };
  }, []);

  return <details ref={panel} className={mobile ? "nav-disclosure mobile-menu" : "nav-disclosure secondary-menu"}>
    <summary>{mobile ? "Меню" : "Ещё"}</summary>
    <div className="nav-popover" role={mobile ? "navigation" : "group"} aria-label={mobile ? "Основное меню" : "Дополнительные разделы"}>
      {links.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
    </div>
  </details>;
}
