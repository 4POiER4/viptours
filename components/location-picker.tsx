"use client";

import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { locationMatches, locationSearchKey } from "@/lib/locations";

type LocationGroup = { label: string; items: string[]; matchCountry?: boolean };

export function LocationPicker({ name, label, initialValue = "", groups, placeholder, required = false, maxLength = 100 }: {
  name: string; label: string; initialValue?: string; groups: LocationGroup[]; placeholder: string;
  required?: boolean; maxLength?: number;
}) {
  const id = useId();
  const listId = `${id}-options`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [active, setActive] = useState(-1);

  const query = filtering ? locationSearchKey(value) : "";
  let index = 0;
  const visibleGroups = groups.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => !query || locationMatches(item, query, group.matchCountry))
      .map((item) => ({ item, index: index++ })),
  })).filter((group) => group.items.length > 0);
  const items = visibleGroups.flatMap((group) => group.items);
  const optionId = (position: number) => `${listId}-${position}`;

  function close() {
    setOpen(false);
    setFiltering(false);
    setActive(-1);
  }

  function select(item: string) {
    setValue(item);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && open && items[active]) {
      event.preventDefault();
      select(items[active].item);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!items.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const position = active < 0 && direction < 0 ? items.length - 1 : Math.max(0, Math.min(active + direction, items.length - 1));
      setOpen(true);
      setActive(position);
      requestAnimationFrame(() => document.getElementById(optionId(position))?.scrollIntoView({ block: "nearest" }));
    }
  }

  return <div className="location-picker" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }}>
    <label htmlFor={id}>{label}</label>
    <div className="location-picker-input">
      <input id={id} ref={inputRef} name={name} value={value} required={required} maxLength={maxLength} autoComplete="off"
        placeholder={placeholder} role="combobox"
        aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && items[active] ? optionId(active) : undefined}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={onKeyDown}
        onChange={(event) => { setValue(event.target.value); setFiltering(true); setActive(-1); setOpen(true); }} />
      <button type="button" className="location-picker-trigger" aria-label={`${label} — ${open ? "скрыть список" : "показать список"}`}
        aria-expanded={open} aria-controls={open ? listId : undefined}
        onClick={() => { if (open) close(); else { setFiltering(false); setOpen(true); inputRef.current?.focus(); } }}>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && <div className="location-picker-popup">
        <div role="listbox" aria-label={`Подсказки «${label}»`} id={listId} className="location-picker-list">
          {visibleGroups.map((group, index) => <div role="group" aria-labelledby={`${listId}-group-${index}`} key={group.label}>
            <div className="location-picker-group" id={`${listId}-group-${index}`}>{group.label}</div>
            {group.items.map(({ item, index: position }) => <div key={item} role="option" id={optionId(position)}
              aria-selected={active === position} className="location-picker-item"
              onMouseDown={(event) => event.preventDefault()} onClick={() => select(item)}>{item}</div>)}
          </div>)}
        </div>
        {!items.length && <p className="location-picker-empty" role="status">Совпадений в списке нет. Можно использовать введённое название.</p>}
      </div>}
    </div>
  </div>;
}
