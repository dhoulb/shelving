import{u}from"./chunk-33wtewbh.js";import{r}from"./chunk-cfmx4tq6.js";function l(n,e){if(u(e)){if(e instanceof n)return e;if("source"in e)return l(n,e.source)}}function Fn(n,e,i=Fn){let o=l(n,e);if(!o)throw new r(`Source "${n.name}" not found`,{received:e,expected:n,caller:i});return o}
export{l,Fn};
