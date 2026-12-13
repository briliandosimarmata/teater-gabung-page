import {faMasksTheater,faBookOpen,faPalette,faMusic,faTrophy,faAward,faUser,faLocationDot,faUsers} from '@fortawesome/free-solid-svg-icons';

const symbols={theatre:faMasksTheater,literature:faBookOpen,art:faPalette,music:faMusic,trophy:faTrophy,award:faAward,user:faUser,location:faLocationDot,community:faUsers};
export type SymbolName=keyof typeof symbols;
/** Filled editorial symbols from Font Awesome Free; Lucide remains the UI control set. */
export function SymbolIcon({name,className=''}:{name:SymbolName,className?:string}) {
  const [width,height,,,paths]=symbols[name].icon;
  return <svg className={'symbol-icon '+className} data-symbol={name} viewBox={`0 0 ${width} ${height}`} fill="currentColor" aria-hidden="true" focusable="false">
    {(Array.isArray(paths)?paths:[paths]).map((path,i)=><path key={i} d={path}/>)}
  </svg>;
}
