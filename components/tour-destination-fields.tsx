"use client";

import { useState } from "react";
import { countries, tourDestinations, type Criteria } from "@/lib/tours";

type Destination = Pick<Criteria, "country" | "destination">;

export function TourDestinationFields({ initial, onChange }: { initial: Destination; onChange?: (value: Destination) => void }) {
  const [values, setValues] = useState(initial);
  const { country, destination } = onChange ? initial : values;
  const options = tourDestinations(country);
  const update = onChange ?? setValues;

  return <>
    <label>Страна<select name="country" value={country} onChange={(event) => update({ country: event.target.value as Criteria["country"], destination: "" })}>
      {countries.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Город назначения<select name="destination" value={destination} onChange={(event) => update({ country, destination: event.target.value })}>
      <option value="">{options.length ? "Любой город или курорт" : "Все направления страны"}</option>
      {options.map((city) => <option key={city}>{city}</option>)}
    </select></label>
  </>;
}
