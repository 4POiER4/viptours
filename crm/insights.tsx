"use client";
import { Assistant } from "./assistant";
export function Insights(props: {
  state: any;
  data: any;
  detail: (r: any) => void;
}) {
  return <Assistant {...props} />;
}
