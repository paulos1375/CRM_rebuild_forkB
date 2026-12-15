"use client"

import {useEffect,useRef, type ReactNode} from "react"
import {X} from "lucide-react"
import {label,type Values} from "../../lib/model"

import {Button} from "./button"
export {Button} from "./button"

export function Badge({children,tone="",title}:{children:ReactNode;tone?:string;title?:string}) {
  return <span className={"badge "+tone} title={title}>{children}</span>
}
export function Empty({children,action}:{children:ReactNode;action?:ReactNode}) {
  return <div className="empty"><p>{children}</p>{action}</div>
}
export function Card({title,action,children,id}:{title:string;action?:ReactNode;children:ReactNode;id?:string}) {
  return <section className="card" id={id}><header className="card-head"><h2>{title}</h2>{action}</header><div className="card-body">{children}</div></section>
}
export function Popup({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current
    if (dialog && !dialog.open) dialog.showModal()
  },[])
  return <dialog ref={ref} className="dialog" aria-labelledby="modal-heading" onCancel={event=>{event.preventDefault();onClose()}}>
    <div className="dialog-head"><h2 id="modal-heading">{title}</h2><Button variant="ghost" aria-label="Close dialog" onClick={onClose}><X size={18}/></Button></div>
    {children}
  </dialog>
}

export type Choice={value:string; label:string; disabled?:boolean}
export type FieldSpec={
  key:string; label?:string; type?:"text"|"email"|"tel"|"date"|"number"|"textarea"|"select"|"check"|"multi";
  options?:Choice[]; required?:boolean; min?:number; max?:number; step?:number; hint?:string; placeholder?:string;
  suggestions?:string[]; show?:(values:Values)=>boolean;
}
export function options(items:readonly string[]):Choice[] { return items.map(value=>({value,label:label(value)})) }
export function Field({field,value,onChange}:{field:FieldSpec;value:unknown;onChange:(value:unknown)=>void}) {
  const id="field-"+field.key
  const title=field.label||label(field.key)
  const string=typeof value==="string" || typeof value==="number"?String(value):""
  const selected=Array.isArray(value)?value:[]
  const attrs={id,name:field.key,required:field.required,"aria-describedby":field.hint?id+"-hint":undefined}
  if (field.type==="check") return <label className="check-label"><input {...attrs} type="checkbox" checked={Boolean(value)} onChange={event=>onChange(event.target.checked)}/>{title}</label>
  if (field.type==="multi") return <fieldset className="field multi"><legend>{title}{field.required && <span className="req" aria-hidden="true"> *</span>}</legend>
    {field.options?.map(option=><label key={option.value} className="check-label">
      <input type="checkbox" name={field.key} checked={selected.includes(option.value)} disabled={option.disabled}
        onChange={event=>onChange(event.target.checked?[...selected,option.value]:selected.filter(item=>item!==option.value))}/>
      {option.label}
    </label>)}
    {field.hint && <small>{field.hint}</small>}
  </fieldset>
  return <label className="field" htmlFor={id}>
    <span>{title}{field.required && <span className="req" aria-hidden="true"> *</span>}</span>
    {field.type==="select"?<select {...attrs} value={string} onChange={event=>onChange(event.target.value)}>
      {!field.options?.some(option=>option.value==="") && <option value="">Select…</option>}
      {field.options?.map(option=><option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select>:field.type==="textarea"?<textarea {...attrs} value={string} placeholder={field.placeholder} rows={4} maxLength={5000} onChange={event=>onChange(event.target.value)}/>
      :<input {...attrs} value={string} type={field.type||"text"} min={field.min} max={field.max} step={field.step}
        list={field.suggestions?id+"-suggestions":undefined} maxLength={field.type==="text" || !field.type?500:undefined}
        autoComplete="off" spellCheck={field.type!=="email"} placeholder={field.placeholder} onChange={event=>onChange(event.target.value)}/>}
    {field.suggestions && <datalist id={id+"-suggestions"}>{field.suggestions.map(value=><option key={value} value={value}/>)}</datalist>}
    {field.hint && <small id={id+"-hint"}>{field.hint}</small>}
  </label>
}
