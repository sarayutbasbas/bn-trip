import { TRIP_COUNTRIES } from "./countries";
import { TRIP_DESTINATION_OPTIONS } from "./travel-badges";

export const provinces = TRIP_DESTINATION_OPTIONS.filter(d => d.countryCode === "TH")
  .sort((a,b) => a.nameTh.localeCompare(b.nameTh,"th"));
export const countries = TRIP_COUNTRIES.map(c => ({...c,id:c.code}))
  .sort((a,b) => a.nameTh.localeCompare(b.nameTh,"th"));

export function placeChoice(type:string, key:string) {
  return (type === "domestic" ? provinces : countries).find(d => d.id === key && !(type === "international" && key === "TH"));
}

type Destination = {country_code?:string|null;destination?:string|null;trip_destinations?:readonly {id?:string;countryCode?:string;nameTh?:string;nameEn?:string}[]|null};
export function matchesPlace(trip:Destination,type:string,key:string) {
  if (!key) return true;
  const option = placeChoice(type,key);
  if (!option) return true;
  const places = trip.trip_destinations || [];
  if(type !== "domestic") return trip.country_code === key || places.some(d => d.countryCode === key);
  return places.some(d => d.id === key || d.nameTh === option.nameTh || d.nameEn === option.nameEn) ||
    [option.nameTh,option.nameEn].includes(trip.destination?.split(",")[0].trim() || "");
}

export function appendPlaceFilter(where:string[],values:(string|number|string[]|number[])[],params:URLSearchParams) {
  const type=params.get("type") || "all";
  const key=params.get("place") || "";
  const option = placeChoice(type,key);
  if(!option) return;
  const code = "$" + values.push(key);
  const places = "jsonb_array_elements(COALESCE(t.trip_destinations,'[]'::jsonb)) d";
  if(type === "domestic") {
    const names = "$" + values.push([option.nameTh,option.nameEn]) + "::text[]";
    where.push(`(trim(split_part(t.destination,',',1))=ANY(${names}) OR EXISTS (SELECT 1 FROM ${places} WHERE d->>'id'=${code} OR d->>'nameTh'=ANY(${names}) OR d->>'nameEn'=ANY(${names})))`);
  } else {
    where.push(`(t.country_code=${code} OR EXISTS (SELECT 1 FROM ${places} WHERE d->>'countryCode'=${code}))`);
  }
}
