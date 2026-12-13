import {SymbolIcon,type SymbolName} from './symbol-icon';
const disciplines:{name:SymbolName,label:string}[]=[{name:'theatre',label:'Seni pertunjukan'},{name:'literature',label:'Sastra'},{name:'art',label:'Seni rupa'},{name:'music',label:'Musik'}];
export function ArtDisciplines() {
  return <ul className="art-disciplines" aria-label="Bidang seni Teater Gabung">{disciplines.map(d=><li key={d.name}><SymbolIcon name={d.name}/><span>{d.label}</span></li>)}</ul>;
}
