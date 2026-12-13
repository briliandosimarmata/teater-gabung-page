'use client';
import {workFilters,type WorkFilter} from '@/lib/presentation';
export function WorkFilters({value,onChange}:{value:WorkFilter,onChange:(value:WorkFilter)=>void}) {
  return <div className="filters" role="group" aria-label="Kategori karya">{workFilters.map(f=><button className="filter" key={f.id} aria-pressed={value===f.id} onClick={()=>onChange(f.id)}>{f.label}</button>)}</div>;
}
