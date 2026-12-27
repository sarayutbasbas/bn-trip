"use client";
import { AnimalAvatar } from "./ui/animal-avatar";
import { MoneyInput } from "./ui/money-input";
import "./trip-flights.css";
import { NativePicker } from "./ui/native-picker";
import { AddButton, AppButton, CompactDeleteButton } from "@/src/components/ui/buttons";
import { AttachmentPreviewOverlay, type AttachmentMediaPreview } from "./attachment-preview-overlay";
import { DecisionDialog } from "@/src/components/decision-dialog";

import {useEditorDraft,useReopenDraft} from "./editor-draft";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, CalendarDays, Check, CheckCircle2, Clock, FileText, MapPin, Plane, Plus, RefreshCw, ShieldCheck, Upload } from "lucide-react";
import { prepareDocumentFile } from "@/src/lib/client-image-compression";
import { uploadPrivateDocument } from "@/src/lib/client-blob-upload";
import { FlightPassengerInfoList } from "@/src/components/flight-passenger-info";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { FormErrorDialog } from "@/src/components/form-error-dialog";
import { TripSectionHeading } from "@/src/components/trip-section-heading";
import { TripSectionEmpty } from "@/src/components/trip-section-empty";
import { TripSectionSkeleton } from "@/src/components/trip-section-skeleton";
import { AirlineLogo } from "@/src/components/airline-logo";
import { flightDurationLabel } from "@/src/lib/flight-display";
import { scrollPageToTopAfterOverlay } from "@/src/lib/client-scroll";
import { flightResourceKey, insuranceResourceKey, invalidateClientResource, loadClientResource, peekClientResource, workspaceResourceKey } from "@/src/lib/client-resource-cache";

type Member={id:string;display_name:string|null;email:string|null;avatar_url:string|null;role:"owner"|"collaborator"};
type Passenger={user_id:string;seat_number:string|null;meal_preference:string|null;carry_on_baggage:string|null;checked_baggage:string|null;display_name:string|null;avatar_url:string|null};
type FlightDocument={id:string;title:string;original_filename:string;mime_type:string};
type InsurancePolicy={id:string;user_id:string;insured_name:string;provider_name:string;policy_number:string;document_id:string|null;document_title:string|null;original_filename:string|null;mime_type:string|null};
type InsuranceForm={key:string;id?:string;insuredName:string;providerName:string;policyNumber:string;documentId:string|null};
type TravelInsurance={trip_id:string;policies:InsurancePolicy[];declined_user_ids:string[]};
type FlightReferenceData={airports:Array<{code:string;name:string}>;airlines:Array<{code:string;name:string}>};
type ManualFlightFields={departureAirportCode:string;departureAirportName:string;arrivalAirportCode:string;arrivalAirportName:string;airlineName:string};
function BoardingClock({departure}:{departure:string}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const update=()=>{if(!document.hidden)setNow(Date.now())};
    const interval=setInterval(update,60000);
    document.addEventListener("visibilitychange",update);
    return ()=>{clearInterval(interval);document.removeEventListener("visibilitychange",update)};
  },[]);
  const minutes=Math.ceil((Date.parse(departure)-now)/60000);
  if(!Number.isFinite(minutes)||minutes<=0||minutes>1440)return null;
  const left=minutes-30;
  return <div className="ux-boarding">{left>0?"ขึ้นเครื่องในอีกประมาณ "+(left>=60?Math.floor(left/60)+" ชม. ":"")+left%60+" นาที · ประเมินก่อนออก 30 นาที":"อีก "+minutes+" นาทีเครื่องออก · ตรวจสอบประตูทันที"}<small>ยืนยันเวลาขึ้นเครื่องกับสายการบิน</small></div>
}
type Segment={id:string;journey_type:"outbound"|"return"|"internal";segment_order:number;airline_code:string;airline_name:string;flight_number:string;departure_airport_code:string;departure_airport_name:string;arrival_airport_code:string;arrival_airport_name:string;scheduled_departure_at:string;scheduled_arrival_at:string;entered_departure_local_text:string|null;entered_arrival_local_text:string|null;latest_departure_at:string|null;latest_arrival_at:string|null;departure_terminal:string|null;departure_gate:string|null;arrival_terminal:string|null;arrival_gate:string|null;status:string;booking_reference:string|null;cabin_class:string|null;baggage_note:string|null;ticket_price:string|null;ticket_currency:string|null;ticket_exchange_rate:string|null;ticket_rate_date:string|null;last_synced_at:string|null;provider:string|null;passengers:Passenger[];documents:FlightDocument[]};
type Payload={segments:Segment[];insurance:TravelInsurance|null;referenceData:FlightReferenceData;syncConfigured:boolean;documentUploadMode:"client"|"server"};
type InsurancePayload={insurance:TravelInsurance|null;documentUploadMode:"client"|"server"};
const BANGKOK_AIRPORT={code:"BKK",name:"Suvarnabhumi"};
const EMPTY_MANUAL_FLIGHT:ManualFlightFields={departureAirportCode:"BKK",departureAirportName:"Suvarnabhumi",arrivalAirportCode:"",arrivalAirportName:"",airlineName:""};
const EMPTY_FLIGHT_PAYLOAD:Payload={segments:[],insurance:null,referenceData:{airports:[BANGKOK_AIRPORT],airlines:[]},syncConfigured:false,documentUploadMode:"server"};

async function json<T>(url:string,options?:RequestInit){const response=await fetch(url,options);const body=await response.json();if(!response.ok)throw new Error(body.error||"ทำรายการไม่สำเร็จ");return body as T}
function getFlightPayload(tripId:string,force=false){
  return loadClientResource(flightResourceKey(tripId),async()=>({...EMPTY_FLIGHT_PAYLOAD,...await json<Omit<Payload,"insurance">>(`/api/trips/${tripId}/flights`,{cache:"no-store"})}),force);
}
function getInsurancePayload(tripId:string,force=false){
  return loadClientResource(insuranceResourceKey(tripId),async()=>({...EMPTY_FLIGHT_PAYLOAD,...await json<InsurancePayload>(`/api/trips/${tripId}/insurance`,{cache:"no-store"})}),force);
}
const labels={outbound:"ขาไป",return:"ขากลับ",internal:"เที่ยวบินภายในทริป"} as const;
const ticketCurrencies=[{value:"THB",label:"บาท (THB)"},{value:"CNY",label:"หยวน (CNY)"},{value:"JPY",label:"เยน (JPY)"},{value:"USD",label:"ดอลลาร์ (USD)"},{value:"EUR",label:"ยูโร (EUR)"},{value:"GBP",label:"ปอนด์ (GBP)"},{value:"KRW",label:"วอน (KRW)"},{value:"SGD",label:"SGD"},{value:"HKD",label:"HKD"},{value:"TWD",label:"TWD"},{value:"AUD",label:"AUD"}] as const;
function inputDate(value?:string|null){if(!value)return "";const date=new Date(value);const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);return local.toISOString().slice(0,16)}
// Trip departure/return columns are PostgreSQL `timestamp` values: they are wall-clock
// times chosen by the user, not UTC instants. The API serializes them with a trailing Z,
// so converting through Date would add the device offset again (22:30 became 05:30 on
// an iPhone in Bangkok). Preserve the stored date and time verbatim for form defaults.
function tripWallClock(value?:string|null){if(!value)return "";return value.replace(" ","T").slice(0,16)}
function datePart(value:string){return value.slice(0,10)}function timePart(value:string){return value.slice(11,16)}function plusHours(value:string,hours=4){return inputDate(new Date(new Date(value).getTime()+hours*3600000).toISOString())}
function displayDay(value:string,latest?:string|null){return new Date(latest||value).toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"2-digit"})}
function displayTime(value:string,latest?:string|null){return new Date(latest||value).toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"})}
function localDay(value:string|null,fallback:string,latest?:string|null){if(!value)return displayDay(fallback,latest);return new Date(`${value.slice(0,10)}T00:00:00`).toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"2-digit"})}
function localTime(value:string|null,fallback:string,latest?:string|null){return value?.slice(11,16)||displayTime(fallback,latest)}
function airportName(value:string){return value.replace(/\s+(?:International(?:\s+Airport)?|Intl\.?|Int['’]l\.?)$/i,"").trim()||value}
function flightHasEnded(item:Segment,now:number){return new Date(item.latest_arrival_at||item.scheduled_arrival_at).getTime()<now}
function layoverBetween(previous:Segment,next:Segment){
  if(previous.arrival_airport_code.trim().toUpperCase()!==next.departure_airport_code.trim().toUpperCase())return null;
  let arrival:string;
  let departure:string;
  if(previous.latest_arrival_at&&next.latest_departure_at){arrival=previous.latest_arrival_at;departure=next.latest_departure_at}
  else if(previous.entered_arrival_local_text&&next.entered_departure_local_text){arrival=previous.entered_arrival_local_text;departure=next.entered_departure_local_text}
  else{arrival=previous.scheduled_arrival_at;departure=next.scheduled_departure_at}
  const minutes=Math.round((new Date(departure).getTime()-new Date(arrival).getTime())/60000);
  if(!Number.isFinite(minutes)||minutes<=0||minutes>72*60)return null;
  const days=Math.floor(minutes/1440);
  const hours=Math.floor((minutes%1440)/60);
  const remainingMinutes=minutes%60;
  const duration=[days?`${days} วัน`:"",hours?`${hours} ชม.`:"",remainingMinutes?`${remainingMinutes} นาที`:""].filter(Boolean).join(" ");
  return {airportCode:next.departure_airport_code,airportName:airportName(next.departure_airport_name||next.departure_airport_code),duration};
}

function FlightDateTimeInput({name,type,value,onChange,label}:{name:string;type:"date"|"time";value:string;onChange:(value:string)=>void;label:string}){return <NativePicker aria-label={label} name={name} type={type} value={value} required onChange={event=>onChange(event.target.value)}/>;}

function FlightReferenceInput({id,name,label,value,options,display,placeholder,required=false,maxLength,onValueChange,onSelect}:{id:string;name:string;label:string;value:string;options:Array<{code:string;name:string}>;display:"code"|"name";placeholder:string;required?:boolean;maxLength?:number;onValueChange:(value:string)=>void;onSelect:(option:{code:string;name:string})=>void}){
  const [open,setOpen]=useState(false);
  const query=value.trim().toLocaleLowerCase();
  const suggestions=options
    .filter(option=>Boolean(query)&&(option.code.toLocaleLowerCase().includes(query)||option.name.toLocaleLowerCase().includes(query)))
    .sort((left,right)=>{const leftValue=(display==="code"?left.code:left.name).toLocaleLowerCase();const rightValue=(display==="code"?right.code:right.name).toLocaleLowerCase();return Number(rightValue.startsWith(query))-Number(leftValue.startsWith(query))||leftValue.localeCompare(rightValue)})
    .slice(0,6);
  const showSuggestions=open&&suggestions.length>0;
  return <div className="field flight-reference-field">
    <label htmlFor={id}>{label}</label>
    <input id={id} name={name} required={required} maxLength={maxLength} value={value} onChange={event=>{onValueChange(event.target.value);setOpen(true)}} onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)} placeholder={placeholder} autoCapitalize={display==="code"?"characters":undefined} autoComplete="off" spellCheck={false} role="combobox" aria-autocomplete="list" aria-expanded={showSuggestions} aria-controls={`${id}-suggestions`}/>
    {showSuggestions&&<div id={`${id}-suggestions`} className="trip-location-suggestions flight-reference-suggestions" role="listbox" aria-label={`ข้อมูลแนะนำสำหรับ${label}`}>{suggestions.map(option=><button key={`${option.code}:${option.name}`} type="button" role="option" aria-selected="false" onPointerDown={event=>event.preventDefault()} onClick={()=>{onSelect(option);setOpen(false)}}>{display==="code"?<MapPin size={15}/>:<Plane size={15}/>}<span><strong>{display==="code"?option.code:option.name}</strong><small>{display==="code"?option.name:option.code}</small></span></button>)}</div>}
  </div>
}

export function TripFlights({tripId,members,tripOutboundAt,tripReturnAt,mode="flights",showTravelInsurance=true,canDelete,notify,onChanged,onOpenDocuments,refreshToken=0}:{tripId:string;members:Member[];tripOutboundAt:string|null;tripReturnAt:string|null;mode?:"flights"|"insurance";showTravelInsurance?:boolean;canDelete:boolean;notify?:(message:string)=>void;onChanged?:()=>void|Promise<void>;onOpenDocuments?:()=>void;refreshToken?:number}){
  const activeResourceKey=mode==="insurance"?insuranceResourceKey(tripId):flightResourceKey(tripId);
  const cachedPayload=peekClientResource<Payload>(activeResourceKey);
  const [preview,setPreview] = useState<AttachmentMediaPreview | null>(null);
  const previewDocument = (id:string, title:string|null, filename:string|null, mimeType:string|null) =>
    setPreview({url:`/api/trips/${tripId}/documents/${id}/file`,title:title || filename || "เอกสาร",filename:filename || undefined,mimeType:mimeType || ""});
  const [data,setData]=useState<Payload>(()=>cachedPayload||EMPTY_FLIGHT_PAYLOAD);
  const [now]=useState(()=>Date.now());const outboundDefault=tripWallClock(tripOutboundAt)||inputDate(new Date(now).toISOString());const returnDefault=tripWallClock(tripReturnAt)||plusHours(outboundDefault,24);const [loading,setLoading]=useState(!cachedPayload);const [error,setError]=useState("");const [editing,setEditing]=useState<Segment|"new"|null>(null);const [insuranceEditing,setInsuranceEditing]=useState<Member|null>(null);const [insuranceForms,setInsuranceForms]=useState<InsuranceForm[]>([]);const [insuranceDeclined,setInsuranceDeclined]=useState(false);const [insuranceDeleteConfirm,setInsuranceDeleteConfirm]=useState(false);const [saving,setSaving]=useState(false);const [insuranceDocumentUploading,setInsuranceDocumentUploading]=useState<string|null>(null);const [journeyType,setJourneyType]=useState<Segment["journey_type"]>("outbound");const [departureValue,setDepartureValue]=useState(outboundDefault);const [arrivalValue,setArrivalValue]=useState(plusHours(outboundDefault));const [manualEntry,setManualEntry]=useState(false);const [manualFlight,setManualFlight]=useState<ManualFlightFields>(EMPTY_MANUAL_FLIGHT);const [flightIdent,setFlightIdent]=useState("");const [selectedPassengerIds,setSelectedPassengerIds]=useState<string[]>(()=>members.map(member=>member.id));const [insuranceDocumentNames,setInsuranceDocumentNames]=useState<Record<string,string>>({});const [ticketCurrency,setTicketCurrency]=useState("THB");const [ticketExchangeRate,setTicketExchangeRate]=useState(1);const [ticketRateDate,setTicketRateDate]=useState(datePart(outboundDefault));const [ticketRateLoading,setTicketRateLoading]=useState(false);const [deleteTarget,setDeleteTarget]=useState<Segment|null>(null);const [flightDocumentName,setFlightDocumentName]=useState("");const fileRef=useRef<HTMLInputElement>(null);const insuranceFileRefs=useRef<Record<string,HTMLInputElement|null>>({});
  const fetchActivePayload=(force=false)=>mode==="insurance"?getInsurancePayload(tripId,force):getFlightPayload(tripId,force);
  const loadError=mode==="insurance"?"โหลดข้อมูลประกันไม่สำเร็จ":"โหลดเที่ยวบินไม่สำเร็จ";
  async function load(showLoading=false){if(showLoading)setLoading(true);try{const result=await fetchActivePayload(true);setData(result);setError("")}catch(reason){setError(reason instanceof Error?reason.message:loadError)}finally{setLoading(false)}}
  useEffect(()=>{let active=true;const frame=requestAnimationFrame(()=>{const resourceKey=mode==="insurance"?insuranceResourceKey(tripId):flightResourceKey(tripId);const cached=peekClientResource<Payload>(resourceKey);if(cached){setData(cached);setError("");setLoading(false);return}setLoading(true);const request=mode==="insurance"?getInsurancePayload(tripId):getFlightPayload(tripId);void request.then(result=>{if(active){setData(result);setError("");setLoading(false)}}).catch(reason=>{if(active){setError(reason instanceof Error?reason.message:mode==="insurance"?"โหลดข้อมูลประกันไม่สำเร็จ":"โหลดเที่ยวบินไม่สำเร็จ");setLoading(false)}})});return()=>{active=false;cancelAnimationFrame(frame)}
    // Flight and insurance views intentionally have independent resources.
  },[mode,tripId]);
  useEffect(()=>{if(refreshToken<=0)return;let active=true;const frame=requestAnimationFrame(()=>{const request=mode==="insurance"?getInsurancePayload(tripId,true):getFlightPayload(tripId,true);void request.then(result=>{if(active){setData(result);setError("")}}).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:mode==="insurance"?"โหลดข้อมูลประกันไม่สำเร็จ":"โหลดเที่ยวบินไม่สำเร็จ")}).finally(()=>{if(active)setLoading(false)})});return()=>{active=false;cancelAnimationFrame(frame)}
    // Pull-to-refresh is driven by an explicit monotonically increasing token.
  },[mode,refreshToken,tripId]);
  useEffect(()=>{if(!editing||ticketCurrency==="THB")return;const requestedDate=datePart(departureValue);const controller=new AbortController();void (async()=>{await Promise.resolve();setTicketRateLoading(true);try{const response=await fetch(`/api/exchange-rate?currency=${ticketCurrency}&date=${requestedDate}`,{signal:controller.signal});const body=await response.json();if(!response.ok)throw new Error(body.error);setTicketExchangeRate(Number(body.rate));setTicketRateDate(String(body.date||requestedDate))}catch(reason){if((reason as Error).name!=="AbortError")setError(reason instanceof Error?reason.message:"โหลดอัตราแลกเปลี่ยนไม่สำเร็จ")}finally{if(!controller.signal.aborted)setTicketRateLoading(false)}})();return()=>controller.abort()},[editing,ticketCurrency,departureValue]);
  const groups=useMemo(()=>({outbound:data.segments.filter(item=>item.journey_type==="outbound"),internal:data.segments.filter(item=>item.journey_type==="internal"),return:data.segments.filter(item=>item.journey_type==="return")}),[data.segments]);
  const flightReferences=data.referenceData||EMPTY_FLIGHT_PAYLOAD.referenceData;
  function manualDefaults(type:Segment["journey_type"]){const bangkok=flightReferences.airports.find(airport=>airport.code==="BKK")||BANGKOK_AIRPORT;return type==="outbound"?{...EMPTY_MANUAL_FLIGHT,departureAirportCode:bangkok.code,departureAirportName:bangkok.name}:type==="return"?{...EMPTY_MANUAL_FLIGHT,departureAirportCode:"",departureAirportName:"",arrivalAirportCode:bangkok.code,arrivalAirportName:bangkok.name}:{...EMPTY_MANUAL_FLIGHT,departureAirportCode:"",departureAirportName:""}}
  function updateManualAirport(side:"departure"|"arrival",field:"code"|"name",value:string){const codeKey:`${typeof side}AirportCode`=`${side}AirportCode`;const nameKey:`${typeof side}AirportName`=`${side}AirportName`;const normalizedValue=field==="code"?value.toUpperCase():value;const match=field==="code"?flightReferences.airports.find(airport=>airport.code===value.trim().toUpperCase()):flightReferences.airports.find(airport=>airport.name.toLocaleLowerCase()===value.trim().toLocaleLowerCase());setManualFlight(current=>match?{...current,[codeKey]:match.code,[nameKey]:match.name}:{...current,[field==="code"?codeKey:nameKey]:normalizedValue})}
  function selectManualAirport(side:"departure"|"arrival",airport:{code:string;name:string}){setManualFlight(current=>({...current,[`${side}AirportCode`]:airport.code,[`${side}AirportName`]:airport.name}))}
  function updateManualAirline(value:string){const match=flightReferences.airlines.find(airline=>airline.name.toLocaleLowerCase()===value.trim().toLocaleLowerCase()||airline.code===value.trim().toUpperCase());setManualFlight(current=>({...current,airlineName:match?.name||value}));if(match)setFlightIdent(current=>`${match.code}${current.replace(/^(?:[A-Z]{3}|[A-Z0-9]{2})(?=\d)/i,"")}`)}
  function openNew(){setJourneyType("outbound");setDepartureValue(outboundDefault);setArrivalValue(plusHours(outboundDefault));setManualEntry(false);setManualFlight(manualDefaults("outbound"));setFlightIdent("");setSelectedPassengerIds(members.map(member=>member.id));setTicketCurrency("THB");setTicketExchangeRate(1);setTicketRateDate(datePart(outboundDefault));setEditing("new")}
  function openEdit(item:Segment){const enteredDeparture=item.entered_departure_local_text||inputDate(item.scheduled_departure_at);const enteredArrival=item.entered_arrival_local_text||inputDate(item.scheduled_arrival_at);setJourneyType(item.journey_type);setDepartureValue(enteredDeparture);setArrivalValue(enteredArrival);setManualEntry(item.provider==="manual");setManualFlight({departureAirportCode:item.departure_airport_code,departureAirportName:item.departure_airport_name,arrivalAirportCode:item.arrival_airport_code,arrivalAirportName:item.arrival_airport_name,airlineName:item.airline_name});setFlightIdent(`${item.airline_code}${item.flight_number}`);setSelectedPassengerIds(item.passengers.map(passenger=>passenger.user_id));setTicketCurrency(item.ticket_currency||"THB");setTicketExchangeRate(Number(item.ticket_exchange_rate||1));setTicketRateDate(item.ticket_rate_date||datePart(enteredDeparture));setFlightDocumentName("");setEditing(item)}
  const draftFlightId=editing==="new"?"new":editing?.id;
  useReopenDraft("flight",draftFlightId,id=>{
    if(mode!=="flights"||loading)return false;
    const segment=data.segments.find(s=>s.id===id);
    if(id==="new")openNew();else if(segment)openEdit(segment);else return false;
    return true;
  });
  useReopenDraft("insurance",insuranceEditing?.id,id=>{
    const member=members.find(m=>m.id===id);
    if(mode!=="insurance"||!member||loading)return false;
    openInsurance(member);return true;
  });
  useEditorDraft("flight",draftFlightId,"form.standardized-flight-sheet",{journeyType,departureValue,arrivalValue,manualEntry,manualFlight,flightIdent,selectedPassengerIds,ticketCurrency,ticketExchangeRate,ticketRateDate},saved=>{setJourneyType(saved.journeyType);setDepartureValue(saved.departureValue);setArrivalValue(saved.arrivalValue);setManualEntry(saved.manualEntry);setManualFlight(saved.manualFlight);setFlightIdent(saved.flightIdent);setSelectedPassengerIds(saved.selectedPassengerIds);setTicketCurrency(saved.ticketCurrency);setTicketExchangeRate(saved.ticketExchangeRate);setTicketRateDate(saved.ticketRateDate);});
  useEditorDraft("insurance",insuranceEditing?.id,"form.insurance-sheet",{insuranceDeclined,insuranceForms},saved=>{setInsuranceDeclined(saved.insuranceDeclined);setInsuranceForms(saved.insuranceForms);});
  function changeJourney(type:Segment["journey_type"]){setJourneyType(type);if(editing==="new"){const departure=type==="return"?returnDefault:outboundDefault;setDepartureValue(departure);setArrivalValue(plusHours(departure));setManualFlight(manualDefaults(type))}}
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!editing)return;
    if(!selectedPassengerIds.length){setError("กรุณาเลือกผู้โดยสารอย่างน้อย 1 คน");return}
    const form=new FormData(event.currentTarget);
    const hasFlightDocument=Boolean(fileRef.current?.files?.[0]);
    const ticketPrice=Number(String(form.get("ticketPrice")||"0").replace(/,/g,""));
    if(ticketPrice>0&&(ticketRateLoading||ticketExchangeRate<=0)){setError("กรุณารออัตราแลกเปลี่ยน");return}
    const isNew=editing==="new";
    const endpoint=isNew?`/api/trips/${tripId}/flights`:`/api/trips/${tripId}/flights/${editing.id}`;
    setSaving(true);setError("");
    const passengerRows=members.filter(member=>selectedPassengerIds.includes(member.id)).map(member=>({userId:member.id,seatNumber:String(form.get(`seat:${member.id}`)||""),mealPreference:String(form.get(`meal:${member.id}`)||""),carryOnBaggage:String(form.get(`carryOn:${member.id}`)||""),checkedBaggage:String(form.get(`checked:${member.id}`)||"")}));
    const departureLocal=`${form.get("departureDate")}T${form.get("departureTime")}`;
    const arrivalLocal=`${form.get("arrivalDate")}T${form.get("arrivalTime")}`;
    const body={journeyType:String(form.get("journeyType")),segmentOrder:Number(form.get("segmentOrder")),flightIdent:String(form.get("flightIdent")),scheduledDepartureAt:new Date(departureLocal).toISOString(),scheduledArrivalAt:new Date(arrivalLocal).toISOString(),enteredDepartureLocal:departureLocal,enteredArrivalLocal:arrivalLocal,ticketPrice,ticketCurrency,ticketExchangeRate:ticketCurrency==="THB"?1:ticketExchangeRate,ticketRateDate:ticketCurrency==="THB"?datePart(departureValue):ticketRateDate,bookingReference:String(form.get("bookingReference")),cabinClass:String(form.get("cabinClass")),passengers:passengerRows,manualAirlineName:String(form.get("manualAirlineName")||""),manualDepartureAirportCode:String(form.get("manualDepartureAirportCode")||""),manualDepartureAirportName:String(form.get("manualDepartureAirportName")||""),manualArrivalAirportCode:String(form.get("manualArrivalAirportCode")||""),manualArrivalAirportName:String(form.get("manualArrivalAirportName")||"")};
    try{await json(endpoint,{method:isNew?"POST":"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)});if(edit&&hasFlightDocument)await uploadFile(edit,form);setEditing(null);await Promise.all([load(false),onChanged?.()]);window.dispatchEvent(new CustomEvent("trip-completion-changed",{detail:{tripId}}));notify?.(ticketPrice>0?(isNew?"เพิ่มเที่ยวบิน แผน และค่าใช้จ่ายแล้ว":"อัปเดตเที่ยวบิน เอกสาร แผน และค่าใช้จ่ายแล้ว"):(isNew?"เพิ่มเที่ยวบินและแผนแล้ว":hasFlightDocument?"อัปเดตเที่ยวบินและแนบเอกสารแล้ว":"อัปเดตเที่ยวบินและแผนแล้ว"))}catch(reason){setError(reason instanceof Error?reason.message:"บันทึกไม่สำเร็จ")}finally{setSaving(false)}
  }
  async function remove(item:Segment){setSaving(true);try{await json(`/api/trips/${tripId}/flights/${item.id}`,{method:"DELETE"});setDeleteTarget(null);setEditing(null);await Promise.all([load(),onChanged?.()]);window.dispatchEvent(new CustomEvent("trip-completion-changed",{detail:{tripId}}));notify?.("ลบเที่ยวบิน แผน และค่าใช้จ่ายแล้ว")}catch(reason){setError(reason instanceof Error?reason.message:"ลบไม่สำเร็จ")}finally{setSaving(false)}}
  async function sync(item:Segment){try{await json(`/api/trips/${tripId}/flights/${item.id}/sync`,{method:"POST"});await load();notify?.("อัปเดตสถานะเที่ยวบินแล้ว")}catch(reason){setError(reason instanceof Error?reason.message:"ซิงก์ไม่สำเร็จ")}}
  async function uploadFile(item:Segment,form:FormData){const source=fileRef.current?.files?.[0];const title=String(form.get("documentTitle")||"").trim();if(!source||!title)throw new Error("กรุณากรอกชื่อเอกสารก่อนเลือกไฟล์");const file=await prepareDocumentFile(source);if(data.documentUploadMode==="client"){const extension=file.name.split(".").pop()?.replace(/[^a-z0-9]/gi,"")||"bin";const pathname=`documents/${tripId}/doc-${crypto.randomUUID()}.${extension}`;const blob=await uploadPrivateDocument({tripId,pathname,file});await json(`/api/trips/${tripId}/documents`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({title,originalFilename:file.name,mimeType:file.type,size:file.size,blobUrl:blob.url,pathname:blob.pathname,flightSegmentId:item.id})})}else{const payload=new FormData();payload.set("title",title);payload.set("file",file);payload.set("flightSegmentId",item.id);const response=await fetch(`/api/trips/${tripId}/documents`,{method:"POST",body:payload});const body=await response.json();if(!response.ok)throw new Error(body.error)}invalidateClientResource(workspaceResourceKey(tripId,"documents"));if(fileRef.current)fileRef.current.value="";setFlightDocumentName("")}
  function openInsurance(member:Member){const policies=(data.insurance?.policies||[]).filter(policy=>policy.user_id===member.id);setError("");setInsuranceDeclined(Boolean(data.insurance?.declined_user_ids?.includes(member.id)));setInsuranceDocumentNames({});setInsuranceForms(policies.length?policies.map(policy=>({key:policy.id,id:policy.id,insuredName:policy.insured_name,providerName:policy.provider_name,policyNumber:policy.policy_number,documentId:policy.document_id})):[{key:crypto.randomUUID(),insuredName:member.display_name||member.email||"",providerName:"",policyNumber:"",documentId:null}]);setInsuranceEditing(member)}
  function insurancePayload(forms=insuranceForms){if(!insuranceEditing)throw new Error("ไม่พบผู้เอาประกัน");return {userId:insuranceEditing.id,noInsurance:insuranceDeclined,policies:insuranceDeclined?[]:forms.map(form=>({...(form.id?{id:form.id}:{}),insuredName:form.insuredName.trim(),providerName:form.providerName.trim(),policyNumber:form.policyNumber.trim(),documentId:form.documentId}))}}
  async function persistInsurance(forms=insuranceForms){return json<{policies:InsurancePolicy[]}>(`/api/trips/${tripId}/insurance`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(insurancePayload(forms))})}
  async function uploadInsuranceFile(form: InsuranceForm) {
    const file = insuranceFileRefs.current[form.key]?.files?.[0];
    if (!file) {
      if (insuranceDocumentNames[form.key]) throw Error("กรุณาเลือกไฟล์ประกันอีกครั้ง");
      return form.documentId;
    }
    setInsuranceDocumentUploading(form.key);
    const prepared = await prepareDocumentFile(file);
    const title = `กรมธรรม์การเดินทาง : ${form.insuredName.trim()}`.slice(0,180);
    const id = form.documentId;
    const path = `/api/trips/${tripId}/documents${id ? "/" + id : ""}`;
    const method = id ? "PATCH" : "POST";
    if (data.documentUploadMode === "client") {
      const extension = prepared.name.split(".").pop()?.replace(/[^a-z0-9]/gi,"") || "bin";
      const pathname = `documents/${tripId}/doc-${crypto.randomUUID()}.${extension}`;
      const blob = await uploadPrivateDocument({tripId, pathname, file: prepared, replaceDocumentId: id || undefined});
      const uploaded = await json<{id:string}>(path, {
        method, headers: {"content-type":"application/json"},
        body: JSON.stringify({title, originalFilename: prepared.name, mimeType: prepared.type,
          size: prepared.size, blobUrl: blob.url, pathname: blob.pathname}),
      });
      return uploaded.id;
    }
    const payload = new FormData();
    payload.set("title", title);
    payload.set("file", prepared);
    const response = await fetch(path, {method, body: payload});
    const body = await response.json();
    if (!response.ok) throw Error(body.error || "อัปโหลดไม่สำเร็จ");
    return body.id as string;
  }
  async function saveInsurance(event:React.FormEvent<HTMLFormElement>){event.preventDefault();if(!insuranceDeclined&&insuranceForms.some(form=>!form.insuredName.trim()||!form.providerName.trim()||!form.policyNumber.trim())){setError("กรุณากรอกชื่อผู้เอาประกัน บริษัท และเลขที่กรมธรรม์ให้ครบ");return}setSaving(true);setError("");const createdDocumentIds:string[]=[];try{if(insuranceDeclined){await persistInsurance([])}else{
      const { insuranceSchema } = await import("@/src/lib/insurance-validation");
      const validation = insuranceSchema.safeParse(insurancePayload());
      if (!validation.success) throw Error(validation.error.issues[0].message);
      const savedForms: InsuranceForm[] = [];
      for (const form of insuranceForms) {
        const documentId = await uploadInsuranceFile(form);
        if (!form.documentId && documentId) createdDocumentIds.push(documentId);
        savedForms.push({...form, documentId});
      }
      await persistInsurance(savedForms);
      createdDocumentIds.length = 0;
      setInsuranceForms(savedForms);
    }invalidateClientResource(insuranceResourceKey(tripId),workspaceResourceKey(tripId,"documents"),workspaceResourceKey(tripId,"history"));setInsuranceEditing(null);scrollPageToTopAfterOverlay();await load();window.dispatchEvent(new CustomEvent("trip-completion-changed",{detail:{tripId}}));notify?.(insuranceDeclined?"บันทึกว่าไม่มีประกันเดินทางแล้ว":"บันทึกข้อมูลและเอกสารประกันแล้ว")}catch(reason){for(const documentId of createdDocumentIds)void fetch(`/api/trips/${tripId}/documents/${documentId}`,{method:"DELETE"});setError(reason instanceof Error?reason.message:"บันทึกประกันไม่สำเร็จ")}finally{setInsuranceDocumentUploading(null);setSaving(false)}}
  async function removeInsurance(){if(!insuranceEditing)return;setSaving(true);setError("");try{await json(`/api/trips/${tripId}/insurance?userId=${encodeURIComponent(insuranceEditing.id)}`,{method:"DELETE"});setInsuranceDeleteConfirm(false);setInsuranceEditing(null);invalidateClientResource(insuranceResourceKey(tripId),workspaceResourceKey(tripId,"documents"),workspaceResourceKey(tripId,"history"));await load();window.dispatchEvent(new CustomEvent("trip-completion-changed",{detail:{tripId}}));notify?.("ลบข้อมูลและเอกสารประกันของสมาชิกแล้ว")}catch(reason){setInsuranceDeleteConfirm(false);setError(reason instanceof Error?reason.message:"ลบข้อมูลประกันไม่สำเร็จ")}finally{setSaving(false)}}
  const edit=editing==="new"?null:editing;const defaultOrder=editing==="new"?groups[journeyType].length:edit?.segment_order||0;const historicalEntry=editing==="new"&&new Date(departureValue).getTime()<now-10*24*60*60*1000;const showManualEntry=manualEntry||historicalEntry||(typeof navigator!=="undefined"&&!navigator.onLine);const insurancePolicies=data.insurance?.policies||[];const declinedInsuranceIds=data.insurance?.declined_user_ids||[];const hasInsuranceData=insurancePolicies.length>0||declinedInsuranceIds.length>0;const completedInsuranceMembers=members.filter(member=>declinedInsuranceIds.includes(member.id)||insurancePolicies.some(policy=>policy.user_id===member.id)).length;const insuranceComplete=members.length>0&&completedInsuranceMembers===members.length;const firstIncompleteInsuranceMember=members.find(member=>!declinedInsuranceIds.includes(member.id)&&!insurancePolicies.some(policy=>policy.user_id===member.id))||members[0];
  const sectionHeading=<TripSectionHeading className="trip-panel-art"
    title={mode==="insurance"?"ประกันการเดินทาง":"เที่ยวบินของทริป"}
    subtitle={mode==="insurance"?"ดูสถานะกรมธรรม์ของผู้เดินทางทุกคนในที่เดียว":"ดึงสายการบิน สนามบิน และสถานะล่าสุดจากเลขเที่ยวบิน"}
    actions={mode==="flights"?<AddButton type="button" onClick={openNew} disabled={loading} aria-label="เพิ่มเที่ยวบิน" title="เพิ่มเที่ยวบิน"><span>เพิ่มเที่ยวบิน</span>{!data.segments.length?<i className="notification-dot" aria-label="ยังไม่ได้เพิ่มเที่ยวบิน"/>:null}</AddButton>:showTravelInsurance&&!hasInsuranceData&&firstIncompleteInsuranceMember?<AddButton type="button" onClick={()=>openInsurance(firstIncompleteInsuranceMember)} disabled={loading} aria-label="เพิ่มประกัน" title="เพิ่มประกัน"><span>เพิ่มประกัน</span><i className="notification-dot" aria-label="ยังไม่ได้เพิ่มประกัน"/></AddButton>:undefined}
  />;
  if(loading)return <section className={`flight-panel ${mode==="insurance"?"insurance-page":"flight-page"}`}>{sectionHeading}<TripSectionSkeleton variant={mode==="insurance"?"insurance":"flights"}/></section>;
  return <section className={`flight-panel ${mode==="insurance"?"insurance-page":"flight-page"}`}>
    {preview && <AttachmentPreviewOverlay preview={preview} onClose={()=>setPreview(null)}/>}
    {sectionHeading}
    {error&&!editing&&!insuranceEditing&&<div className="form-error">{error}</div>}
    {mode==="insurance"&&showTravelInsurance&&(!hasInsuranceData?<TripSectionEmpty icon={<ShieldCheck size={25}/>} title="ข้อมูลประกันยังว่างอยู่" description="เพิ่มข้อมูลกรมธรรม์ หรือระบุว่าไม่มีประกันให้ผู้เดินทางก่อน" action="เพิ่มข้อมูลประกัน" onClick={()=>firstIncompleteInsuranceMember&&openInsurance(firstIncompleteInsuranceMember)}/>:<section className={`insurance-roster ${insuranceComplete?"is-complete":"is-incomplete"}`}><div className="insurance-roster-head"><span className="travel-insurance-icon"><ShieldCheck size={22}/></span><div><strong>{insuranceComplete?"ข้อมูลประกันครบแล้ว":"ตรวจสอบความคุ้มครองก่อนเดินทาง"}</strong><small>{insuranceComplete?`ครบ ${members.length} คน · ${insurancePolicies.length} กรมธรรม์`:`กรอกแล้ว ${completedInsuranceMembers} จาก ${members.length} คน`}</small></div><b>{members.length?Math.round(completedInsuranceMembers/members.length*100):0}%</b></div><div className="insurance-person-list">{members.map(member=>{const policies=insurancePolicies.filter(policy=>policy.user_id===member.id);const declined=declinedInsuranceIds.includes(member.id);const complete=declined||policies.length>0;const accountName=member.display_name||member.email||"ผู้เดินทาง";return <button type="button" className={`insurance-person-card ${complete?"is-complete":"is-incomplete"} ${declined?"is-declined":""}`} key={member.id} onClick={()=>openInsurance(member)}>{member.avatar_url?<Image src={member.avatar_url} alt="" width={42} height={42} unoptimized/>:<span className="insurance-person-avatar"><AnimalAvatar id={member.id}/></span>}<span className="insurance-person-copy"><strong>{accountName}</strong>{declined?<><small>เลือกไม่ทำประกันเดินทาง</small><span className="insurance-state-label declined">รับทราบแล้ว</span></>:policies.length?<><small>{policies.length} กรมธรรม์ · ข้อมูลพร้อมเดินทาง</small><span className="insurance-policy-summary">{policies.map((policy,index)=><i key={policy.id}><b>{index+1}. {policy.provider_name}</b><em>{policy.policy_number}</em></i>)}</span></>:<><small>ยังไม่ได้กรอกข้อมูลประกัน</small><span className="insurance-state-label missing">เพิ่มข้อมูล</span></>}</span>{complete?<CheckCircle2 className="insurance-complete-icon" size={18}/>:<Plus size={17}/>} {!complete&&<i className="notification-dot" aria-label="ยังไม่ได้เลือกข้อมูลประกัน"/>}</button>})}</div></section>)}
    {mode==="insurance"&&!showTravelInsurance&&<div className="insurance-domestic-note"><ShieldCheck size={28}/><strong>ทริปนี้ยังไม่เปิดใช้ประกันเดินทาง</strong><span>เมนูประกันรองรับทริปต่างประเทศ</span></div>}
    {mode==="flights"&&(!data.segments.length?<TripSectionEmpty icon={<Plane size={25}/>} title="เที่ยวบินยังว่างอยู่" description="เพิ่มเที่ยวบินแรก แล้วระบบจะแยกขาไป ขากลับ และช่วงต่อเครื่องให้อัตโนมัติ" action="เพิ่มเที่ยวบิน" onClick={openNew}/>:
      (["outbound","internal","return"] as const).map(type=>{const items=groups[type];const connections=items.map((item,index)=>index<items.length-1?layoverBetween(item,items[index+1]):null);return items.length?<div className={`flight-group journey-${type} ${connections.some(Boolean)?"has-connections":""}`} key={type}><div className="flight-journey-heading"><span><Plane size={21} aria-hidden/></span><div><h3>{labels[type]}</h3><small>{localDay(items[0].entered_departure_local_text,items[0].scheduled_departure_at,items[0].latest_departure_at)} · {items.length} ช่วงบิน</small></div><b>{items.every(item=>flightHasEnded(item,now))?"เดินทางแล้ว":"ยืนยันแล้ว"}</b></div>{items.map((item,index)=><div className="flight-segment-entry" key={item.id}><article className={`flight-card flight-card-compact ${flightHasEnded(item,now)?"is-past-flight":""}`} role="button" tabIndex={0} aria-label={`แก้ไขเที่ยวบิน ${item.airline_code} ${item.flight_number}`} onClick={()=>openEdit(item)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openEdit(item)}}}>
        {flightHasEnded(item,now)&&<span className="flight-archive-watermark" aria-hidden="true"><b>ARCHIVED</b><b>FLIGHT LOG</b></span>}
        <div className="flight-card-top">
          <div className="flight-card-identity">
            <AirlineLogo code={item.airline_code} name={item.airline_name}/><div className="flight-number"><span>{item.airline_name||item.airline_code}</span><strong>{item.airline_code} {item.flight_number}</strong></div>
          </div>
          <div className={`flight-status status-${item.status.toLowerCase().replace(/\s/g,"-")}`}>{item.status||"scheduled"}</div>
          {!flightHasEnded(item,now)&&<AppButton onlineOnly variant="toolbar" type="button" className="flight-sync-top" onClick={event=>{event.stopPropagation();void sync(item)}} disabled={!data.syncConfigured} aria-label="รีเฟรชข้อมูลเที่ยวบิน"><RefreshCw size={16}/></AppButton>}
        </div>
        <div className="flight-route-compact">
          <div className="flight-airport-block">
            <span className="flight-route-label">ต้นทาง</span>
            <strong>{item.departure_airport_code}</strong>
            <em>{item.departure_airport_name?airportName(item.departure_airport_name):"รอข้อมูลสนามบิน"}</em>
            <b>{localTime(item.entered_departure_local_text,item.scheduled_departure_at,item.latest_departure_at)}</b>
          </div>
          <div className="flight-route-path"><small className="flight-route-date"><CalendarDays size={10}/><span>{localDay(item.entered_departure_local_text,item.scheduled_departure_at,item.latest_departure_at)}</span><i>→</i><span>{localDay(item.entered_arrival_local_text,item.scheduled_arrival_at,item.latest_arrival_at)}</span></small><div className="flight-route-track"><span/><Plane size={23}/><span/></div><small className="flight-duration-label">{flightDurationLabel({scheduledDepartureAt:item.scheduled_departure_at,scheduledArrivalAt:item.scheduled_arrival_at,enteredDepartureLocalText:item.entered_departure_local_text,enteredArrivalLocalText:item.entered_arrival_local_text,latestDepartureAt:item.latest_departure_at,latestArrivalAt:item.latest_arrival_at})}</small></div>
          <div className="flight-airport-block is-arrival">
            <span className="flight-route-label">ปลายทาง</span>
            <strong>{item.arrival_airport_code}</strong>
            <em>{item.arrival_airport_name?airportName(item.arrival_airport_name):"รอข้อมูลสนามบิน"}</em>
            <b>{localTime(item.entered_arrival_local_text,item.scheduled_arrival_at,item.latest_arrival_at)}</b>
          </div>
        </div>
        {!/cancel|landed|arrived|departed/i.test(item.status) && <BoardingClock departure={item.latest_departure_at||item.scheduled_departure_at}/>}
        <div className="flight-terminal-grid">
          <span>
            <span>Terminal <b>{item.departure_terminal||"รออัปเดต"}</b></span>
            <span>Gate <b>{item.departure_gate||"รออัปเดต"}</b></span>
          </span>
          <span>
            <span>Terminal <b>{item.arrival_terminal||"รออัปเดต"}</b></span>
            <span>Gate <b>{item.arrival_gate||"รออัปเดต"}</b></span>
          </span>
        </div>
        <FlightPassengerInfoList passengers={item.passengers}/>
      </article>{connections[index]&&<div className="flight-layover" aria-label={`เปลี่ยนเครื่องที่ ${connections[index]?.airportName} ${connections[index]?.duration}`}><span className="flight-layover-line"/><span className="flight-layover-icon"><Plane size={23}/></span><div><small>เปลี่ยนเครื่องที่ {connections[index]?.airportName} <b>{connections[index]?.airportCode}</b></small><strong>{connections[index]?.duration}</strong></div><span className="flight-layover-line"/></div>}</div>)}</div>:null}))}
    {editing&&<BottomSheet title={edit?"แก้ไขเที่ยวบิน":"เพิ่มเที่ยวบิน"} subtitle="กรอกเลขเที่ยวบิน แล้วระบบจะเติมข้อมูลที่ค้นหาได้ให้อัตโนมัติ" onClose={()=>setEditing(null)} onSubmit={save} busy={saving} backdropClassName="flight-modal-backdrop" className="cost-sheet flight-sheet standardized-flight-sheet" bodyClassName="flight-sheet-scroll" submitLabel={saving?"กำลังบันทึก…":"บันทึกเที่ยวบิน"} submitDisabled={saving} onDelete={edit&&canDelete?()=>setDeleteTarget(edit):undefined} deleteDisabled={saving} deleteLabel="ลบเที่ยวบิน"><div className="form-grid">
      <input name="segmentOrder" type="hidden" value={defaultOrder}/>
      <div className="form-row"><div className="field"><label>ประเภทการเดินทาง</label><select name="journeyType" value={journeyType} onChange={event=>changeJourney(event.target.value as Segment["journey_type"])}><option value="outbound">ขาไป</option><option value="return">ขากลับ</option><option value="internal">ภายในทริป / ต่อเครื่อง</option></select></div><div className="field"><label>เลขเที่ยวบิน</label><input name="flightIdent" required maxLength={16} value={flightIdent} onChange={event=>setFlightIdent(event.target.value.toUpperCase())} placeholder="เช่น TG670" autoCapitalize="characters" spellCheck={false}/></div></div>
      <p className="field-note">ค้นหาข้อมูลเฉพาะตอนสร้างรายการ และเมื่อกดรีเฟรช</p>
      <div className="form-row flight-datetime-row"><div className="field"><label>วันออกเดินทาง</label><FlightDateTimeInput name="departureDate" type="date" value={datePart(departureValue)} onChange={value=>setDepartureValue(`${value}T${timePart(departureValue)||"09:00"}`)} label="วันออกเดินทาง"/></div><div className="field"><label>เวลาออกเดินทาง</label><FlightDateTimeInput name="departureTime" type="time" value={timePart(departureValue)} onChange={value=>setDepartureValue(`${datePart(departureValue)}T${value}`)} label="เวลาออกเดินทาง"/></div></div>
      <div className="form-row flight-datetime-row"><div className="field"><label>วันถึงปลายทาง</label><FlightDateTimeInput name="arrivalDate" type="date" value={datePart(arrivalValue)} onChange={value=>setArrivalValue(`${value}T${timePart(arrivalValue)||"13:00"}`)} label="วันถึงปลายทาง"/></div><div className="field"><label>เวลาถึงปลายทาง</label><FlightDateTimeInput name="arrivalTime" type="time" value={timePart(arrivalValue)} onChange={value=>setArrivalValue(`${datePart(arrivalValue)}T${value}`)} label="เวลาถึงปลายทาง"/></div></div>
      <label className="flight-manual-toggle"><input type="checkbox" checked={showManualEntry} disabled={historicalEntry} onChange={event=>setManualEntry(event.target.checked)}/><span className="split-checkmark" aria-hidden="true"/><strong>กรอกข้อมูลเที่ยวบินด้วยตนเอง</strong></label>
      {showManualEntry&&<div className="flight-manual-history"><div><strong>{historicalEntry?"เที่ยวบินย้อนหลัง":"ข้อมูลเส้นทางแบบกรอกเอง"}</strong><small>{historicalEntry?"ค้นหาและเลือกจากสนามบินหรือสายการบินที่สมาชิกในทริปเคยใช้ แล้วระบุเส้นทางเพื่อบันทึกรายการ":"พิมพ์ข้อมูลใหม่ได้ทันที หรือเลือกจากข้อมูลที่สมาชิกในทริปเคยใช้"}</small></div><div className="form-row"><FlightReferenceInput id={`manual-departure-code-${tripId}`} name="manualDepartureAirportCode" label="รหัสสนามบินต้นทาง" required maxLength={8} value={manualFlight.departureAirportCode} options={flightReferences.airports} display="code" placeholder="ค้นหา เช่น BKK" onValueChange={value=>updateManualAirport("departure","code",value)} onSelect={airport=>selectManualAirport("departure",airport)}/><FlightReferenceInput id={`manual-arrival-code-${tripId}`} name="manualArrivalAirportCode" label="รหัสสนามบินปลายทาง" required maxLength={8} value={manualFlight.arrivalAirportCode} options={flightReferences.airports} display="code" placeholder="ค้นหา เช่น CTS" onValueChange={value=>updateManualAirport("arrival","code",value)} onSelect={airport=>selectManualAirport("arrival",airport)}/></div><div className="form-row"><FlightReferenceInput id={`manual-departure-name-${tripId}`} name="manualDepartureAirportName" label="ชื่อสนามบินต้นทาง" value={manualFlight.departureAirportName} options={flightReferences.airports} display="name" placeholder="ค้นหาหรือพิมพ์ชื่อสนามบิน" onValueChange={value=>updateManualAirport("departure","name",value)} onSelect={airport=>selectManualAirport("departure",airport)}/><FlightReferenceInput id={`manual-arrival-name-${tripId}`} name="manualArrivalAirportName" label="ชื่อสนามบินปลายทาง" value={manualFlight.arrivalAirportName} options={flightReferences.airports} display="name" placeholder="ค้นหาหรือพิมพ์ชื่อสนามบิน" onValueChange={value=>updateManualAirport("arrival","name",value)} onSelect={airport=>selectManualAirport("arrival",airport)}/></div><FlightReferenceInput id={`manual-airline-${tripId}`} name="manualAirlineName" label="ชื่อสายการบิน" value={manualFlight.airlineName} options={flightReferences.airlines} display="name" placeholder="ค้นหาหรือพิมพ์ชื่อสายการบิน" onValueChange={updateManualAirline} onSelect={airline=>updateManualAirline(airline.name)}/></div>}
      <div className="form-row flight-ticket-row"><div className="field"><label>ราคาตั๋วรวมทั้งหมด <small>ไม่บังคับ</small></label><MoneyInput placeholder="ไม่ระบุ" name="ticketPrice" defaultValue={edit?.ticket_price||""}/></div><div className="field"><label>สกุลเงิน</label><select value={ticketCurrency} onChange={event=>{const currency=event.target.value;setTicketCurrency(currency);if(currency==="THB"){setTicketExchangeRate(1);setTicketRateLoading(false)}}}>{ticketCurrencies.map(currency=><option value={currency.value} key={currency.value}>{currency.label}</option>)}</select></div></div>
      <p className="flight-rate-note">{ticketRateLoading?"กำลังโหลดอัตราแลกเปลี่ยน…":ticketCurrency==="THB"?"ถ้ากรอกราคา ระบบจะเพิ่มค่าใช้จ่ายและหารตามผู้โดยสารที่เลือก":`1 ${ticketCurrency} = ${ticketExchangeRate.toFixed(5)} THB · เรตวันที่ ${ticketRateDate}`}</p>
      <section className="flight-booking-details"><div className="flight-booking-heading"><strong>ข้อมูลการจอง</strong><small>ไม่บังคับ</small></div><div className="form-row"><div className="field"><label>Booking reference</label><input name="bookingReference" defaultValue={edit?.booking_reference||""}/></div><div className="field"><label>ชั้นโดยสาร</label><input name="cabinClass" defaultValue={edit?.cabin_class||"Economy"} placeholder="Economy"/></div></div></section>
      <div className="flight-passengers"><div className="flight-passenger-heading"><div><h3>ผู้โดยสารเที่ยวบินนี้</h3><small>เลือกคนที่เดินทางในเที่ยวบินนี้</small></div><button type="button" onClick={()=>setSelectedPassengerIds(selectedPassengerIds.length===members.length?[]:members.map(member=>member.id))}>{selectedPassengerIds.length===members.length?"ยกเลิกทั้งหมด":"เลือกทุกคน"}</button></div><div className="flight-passenger-picker">{members.map(member=>{const selected=selectedPassengerIds.includes(member.id);return <label className={selected?"selected":""} key={member.id}><input type="checkbox" checked={selected} onChange={event=>setSelectedPassengerIds(current=>event.target.checked?[...new Set([...current,member.id])]:current.filter(id=>id!==member.id))}/>{member.avatar_url?<Image src={member.avatar_url} alt="" width={36} height={36} unoptimized/>:<span className="flight-passenger-fallback"><AnimalAvatar id={member.id}/></span>}<span><strong>{member.display_name||member.email}</strong><small>{selected?"ร่วมเที่ยวบินนี้":"ไม่ได้เลือก"}</small></span><i>{selected&&<Check size={14}/>}</i></label>;})}</div>{members.filter(member=>selectedPassengerIds.includes(member.id)).map(member=>{const passenger=edit?.passengers.find(item=>item.user_id===member.id);return <div className="flight-passenger-editor" key={member.id}><div className="flight-passenger-editor-head"><span className="flight-passenger-name">{member.avatar_url?<Image src={member.avatar_url} alt="" width={30} height={30} unoptimized/>:<span><AnimalAvatar id={member.id}/></span>}<strong>{member.display_name||member.email}</strong></span></div><div className="flight-passenger-fields"><label><span>เลขที่นั่ง</span><input name={`seat:${member.id}`} defaultValue={passenger?.seat_number||""} placeholder="เช่น 37A"/></label><label><span>อาหาร</span><input name={`meal:${member.id}`} defaultValue={passenger?.meal_preference||""} placeholder="เช่น Halal"/></label><label><span>Carry-on</span><input name={`carryOn:${member.id}`} defaultValue={passenger?.carry_on_baggage||""} placeholder="เช่น 7 kg"/></label><label><span>โหลดใต้เครื่อง</span><input name={`checked:${member.id}`} defaultValue={passenger?.checked_baggage||""} placeholder="เช่น 1×23 kg"/></label></div></div>;})}</div>
      {edit&&<div className="flight-document-box"><div className="flight-document-heading"><div><h3>ไฟล์ตั๋ว / Boarding pass</h3><small>ไฟล์ใหม่จะอัปโหลดพร้อมข้อมูลเที่ยวบินเมื่อกดบันทึก</small></div>{edit.documents.length>0&&<button type="button" onClick={onOpenDocuments}>ดูทั้งหมด</button>}</div>{edit.documents.length>0&&<div className="flight-document-existing">{edit.documents.map(document=><button type="button" key={document.id} onClick={()=>previewDocument(document.id,document.title,document.original_filename,document.mime_type)}><FileText size={15}/><span>{document.title}</span></button>)}</div>}<div className="field"><label htmlFor="flight-document-title">ชื่อไฟล์</label><input id="flight-document-title" name="documentTitle" required={Boolean(flightDocumentName)} placeholder="เช่น Boarding pass ขาไป"/></div><label className={`document-file-picker flight-document-picker ${flightDocumentName?"selected":""}`}><input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={event=>setFlightDocumentName(event.target.files?.[0]?.name||"")}/><span className="document-file-picker-icon">{flightDocumentName?<Check size={22}/>:<Upload size={22}/>}</span><span><strong>{flightDocumentName||"เลือกรูปหรือไฟล์"}</strong><small>{flightDocumentName?"พร้อมอัปโหลดเมื่อกดบันทึก":"รองรับ JPG, PNG, WebP และ PDF"}</small></span></label></div>}
    </div></BottomSheet>}
    {insuranceEditing&&<BottomSheet
      className="cost-sheet flight-sheet insurance-sheet"
      title={<>ประกันของ {insuranceEditing.display_name || insuranceEditing.email}</>}
      subtitle="เลือกไม่มีประกัน หรือเพิ่มได้หลายกรมธรรม์"
      onClose={() => setInsuranceEditing(null)}
      closeLabel="ปิด"
      busy={saving}
      backdropClassName="flight-modal-backdrop"
      onSubmit={saveInsurance}
      submitLabel={
        saving
          ? insuranceDocumentUploading
            ? "กำลังอัปโหลดเอกสาร…"
            : "กำลังบันทึก…"
          : "บันทึกประกันเดินทาง"
      }
      submitDisabled={saving}
      onDelete={
        canDelete && (insuranceDeclined || insuranceForms.some((form) => Boolean(form.id)))
          ? () => setInsuranceDeleteConfirm(true)
          : undefined
      }
      deleteDisabled={saving}
      deleteLabel="ลบข้อมูลประกันของสมาชิกคนนี้"
    >
      {error && <div className="form-error">{error}</div>}
      <div className="flight-sheet-scroll">
        <label className={`insurance-declined-toggle ${insuranceDeclined ? "selected" : ""}`}>
          <input
            type="checkbox"
            checked={insuranceDeclined}
            onChange={(event) => setInsuranceDeclined(event.target.checked)}
          />
          <span className="split-checkmark" aria-hidden="true" />
          <span>
            <strong>ไม่มีประกันเดินทาง</strong>
            <small>ยอมรับความเสี่ยงและไม่ต้องกรอกข้อมูลกรมธรรม์</small>
          </span>
        </label>
        {!insuranceDeclined && (
          <div className="insurance-policy-list">
            {insuranceForms.map((form, index) => {
              const savedPolicy = data.insurance?.policies.find((policy) => policy.id === form.id);
              const selectedFilename = insuranceDocumentNames[form.key] || "";
              return (
                <section className="insurance-policy-card" key={form.key}>
                  <div className="insurance-policy-card-head">
                    <strong>ประกันฉบับที่ {index + 1}</strong>
                    {insuranceForms.length > 1 && (
                      <CompactDeleteButton
                        type="button"
                        onClick={() =>
                          setInsuranceForms((current) =>
                            current.filter((item) => item.key !== form.key),
                          )
                        }
                        aria-label="ลบประกันฉบับนี้"
                      />
                    )}
                  </div>
                  <div className="field">
                    <label>ชื่อผู้เอาประกัน</label>
                    <input
                      required
                      maxLength={180}
                      value={form.insuredName}
                      onChange={(event) =>
                        setInsuranceForms((current) =>
                          current.map((item) =>
                            item.key === form.key
                              ? { ...item, insuredName: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="ชื่อ-นามสกุลตามกรมธรรม์"
                    />
                  </div>
                  <div className="form-row insurance-policy-fields">
                    <div className="field">
                      <label>บริษัทประกัน</label>
                      <input
                        required
                        maxLength={160}
                        value={form.providerName}
                        onChange={(event) =>
                          setInsuranceForms((current) =>
                            current.map((item) =>
                              item.key === form.key
                                ? { ...item, providerName: event.target.value }
                                : item,
                            ),
                          )
                        }
                        placeholder="เช่น AIG ประกันภัย"
                      />
                    </div>
                    <div className="field">
                      <label>เลขที่กรมธรรม์</label>
                      <input
                        required
                        maxLength={120}
                        value={form.policyNumber}
                        onChange={(event) =>
                          setInsuranceForms((current) =>
                            current.map((item) =>
                              item.key === form.key
                                ? { ...item, policyNumber: event.target.value }
                                : item,
                            ),
                          )
                        }
                        placeholder="เลขอ้างอิงกรมธรรม์"
                      />
                    </div>
                  </div>
                  <div className="field insurance-policy-document">
                    <label>เอกสารกรมธรรม์</label>
                    {savedPolicy?.document_id && (
                      <button type="button"
                        className="insurance-document-link"
                        onClick={()=>previewDocument(savedPolicy.document_id!, savedPolicy.document_title,savedPolicy.original_filename,savedPolicy.mime_type)}
                      >
                        <FileText size={16} />
                        <span>
                          <strong>{savedPolicy.document_title}</strong>
                          <small>{savedPolicy.original_filename}</small>
                        </span>
                      </button>
                    )}
                    <label
                      className={`document-file-picker flight-document-picker ${selectedFilename ? "selected" : ""}`}
                    >
                      <input
                        ref={(element) => {
                          insuranceFileRefs.current[form.key] = element;
                        }}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        onChange={(event) =>
                          setInsuranceDocumentNames((current) => ({
                            ...current,
                            [form.key]: event.target.files?.[0]?.name || "",
                          }))
                        }
                      />
                      <span className="document-file-picker-icon">
                        {selectedFilename ? <Check size={22} /> : <Upload size={22} />}
                      </span>
                      <span>
                        <strong>{selectedFilename || "เลือกรูปหรือไฟล์"}</strong>
                        <small>
                          {selectedFilename
                            ? "พร้อมอัปโหลดเมื่อกดบันทึก"
                            : "รองรับ JPG, PNG, WebP และ PDF"}
                        </small>
                      </span>
                    </label>
                  </div>
                </section>
              );
            })}
            <AppButton
              variant="secondary"
              type="button"
              className="insurance-add-policy"
              onClick={() =>
                setInsuranceForms((current) => [
                  ...current,
                  {
                    key: crypto.randomUUID(),
                    insuredName: insuranceEditing.display_name || insuranceEditing.email || "",
                    providerName: "",
                    policyNumber: "",
                    documentId: null,
                  },
                ])
              }
            >
              <Plus size={17} /> เพิ่มประกันอีกฉบับ
            </AppButton>
          </div>
        )}
      </div>
    </BottomSheet>}
    {(editing||insuranceEditing)&&error&&<FormErrorDialog title={insuranceEditing?"บันทึกข้อมูลประกันไม่สำเร็จ":"บันทึกเที่ยวบินไม่สำเร็จ"} description={error} onClose={()=>setError("")}/>}
    {insuranceDeleteConfirm&&insuranceEditing&&<DecisionDialog
      heading={<>ลบประกันของ {insuranceEditing.display_name || insuranceEditing.email}?</>}
      description={
        <>
          ข้อมูลประกัน{" "}
          {data.insurance?.policies.filter((policy) => policy.user_id === insuranceEditing.id)
            .length || 0}{" "}
          ฉบับ และเอกสารที่ผูกไว้ของสมาชิกคนนี้จะถูกลบ โดยไม่กระทบข้อมูลประกันของคนอื่น
        </>
      }
      icon={<AlertTriangle size={22} />}
      titleId="insurance-delete-title"
      cancelLabel="ยกเลิก"
      onCancel={() => setInsuranceDeleteConfirm(false)}
      confirmLabel={saving ? "กำลังลบ…" : "ลบข้อมูลประกัน"}
      onConfirm={() => void removeInsurance()}
      disabled={saving}
    />}
    {deleteTarget&&<DecisionDialog
      heading="ยืนยันการลบ"
      description={
        <>
          ลบเที่ยวบิน {deleteTarget.airline_code} {deleteTarget.flight_number} ออกจากทริปนี้?
        </>
      }
      icon={<AlertTriangle size={22} />}
      titleId="flight-delete-title"
      cancelLabel="ยกเลิก"
      onCancel={() => setDeleteTarget(null)}
      confirmLabel={saving ? "กำลังลบ…" : "ลบ"}
      onConfirm={() => void remove(deleteTarget)}
      disabled={saving}
    />}
  </section>
}
