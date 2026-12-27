import { countries, provinces } from "../lib/place-filter";

export function PlaceFilter({type,value,onChange}:{type:string;value:string;onChange:(key:string)=>void}) {
  const domestic = type === "domestic";
  return <label className="field place-filter">
    <span>{domestic ? "จังหวัด" : "ประเทศ"}</span>
    <select value={value} onChange={event=>onChange(event.target.value)}>
      <option value="">{domestic ? "ทุกจังหวัด" : "ทุกประเทศ"}</option>
      {(domestic ? provinces : countries).filter(p=>type !== "international" || p.id !== "TH")
        .map(p=><option key={p.id} value={p.id}>{p.nameTh}</option>)}
    </select>
  </label>;
}
