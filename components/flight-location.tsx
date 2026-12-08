"use client";

import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";

type LocationGroup = { label: string; items: string[] };

const normalize = (value: string) => value.trim().toLowerCase().replaceAll("ё", "е");

export function FlightLocation({ name, label, initialValue, groups }: {
  name: string; label: string; initialValue: string; groups: LocationGroup[];
}) {
  const id = useId();
  const listId = `${id}-options`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [active, setActive] = useState<string>();

  const visibleGroups = filtering ? groups.map((group) => (
    { ...group, items: group.items.filter((item) => normalize(item).includes(normalize(value))) }
  )).filter((group) => group.items.length > 0) : groups;
  const items = visibleGroups.flatMap((group) => group.items);
  const optionId = (item: string) => `${listId}-${items.indexOf(item)}`;

  function close() {
    setOpen(false);
    setFiltering(false);
    setActive(undefined);
  }

  function select(item: string) {
    setValue(item);
    close();
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && open && active) {
      event.preventDefault();
      select(active);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!items.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const index = active === undefined ? (direction === 1 ? 0 : items.length - 1) : Math.max(0, Math.min(items.indexOf(active) + direction, items.length - 1));
      setOpen(true);
      setActive(items[index]);
      if (open) document.getElementById(optionId(items[index]))?.scrollIntoView({ block: "nearest" });
    }
  }

  return <div className="flight-location" data-location={name} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }}>
    <label htmlFor={id}>{label}</label>
    <div className="flight-location-input">
      <input id={id} ref={inputRef} name={name} value={value} required maxLength={70} autoComplete="off"
        placeholder={name === "to" ? "Город или страна" : "Город"} role="combobox"
        aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && active ? optionId(active) : undefined}
        onClick={() => setOpen(true)} onKeyDown={onKeyDown}
        onChange={(event) => { setValue(event.target.value); setFiltering(true); setActive(undefined); setOpen(true); }} />
      <button type="button" className="flight-location-trigger" aria-label={`${label} — показать список`}
        aria-expanded={open} aria-controls={listId}
        onClick={() => { if (open) close(); else { setFiltering(false); setOpen(true); inputRef.current?.focus(); } }}>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && <div className="flight-location-popup">
        <div role="listbox" aria-label={`Подсказки «${label}»`} id={listId} className="flight-location-list">
          {visibleGroups.map((group, index) => <div role="group" aria-labelledby={`${listId}-group-${index}`} key={group.label}>
            <div className="flight-location-group" id={`${listId}-group-${index}`}>{group.label}</div>
            {group.items.map((item) => <div key={item} role="option" id={optionId(item)}
              aria-selected={active === item} className="flight-location-item"
              onMouseDown={(event) => event.preventDefault()} onClick={() => select(item)}>{item}</div>)}
          </div>)}
        </div>
        {!items.length && <p className="flight-location-empty" role="status">Совпадений в списке нет. Можно искать по введённому названию.</p>}
      </div>}
    </div>
  </div>;
}
