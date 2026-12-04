import{u}from"./chunk-234f2acv.js";import{r}from"./chunk-jgyg79tg.js";function l(n,e){if(u(e)){if(e instanceof n)return e;if("source"in e)return l(n,e.source)}}function Vo(n,e,i=Vo){let o=l(n,e);if(!o)throw new r(`Source "${n.name}" not found`,{received:e,expected:n,caller:i});return o}
export{l,Vo};
