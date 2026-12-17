import{u}from"./chunk-6da4y5m2.js";import{r}from"./chunk-mr7bk32y.js";function l(n,e){if(u(e)){if(e instanceof n)return e;if("source"in e)return l(n,e.source)}}function Vo(n,e,i=Vo){let o=l(n,e);if(!o)throw new r(`Source "${n.name}" not found`,{received:e,expected:n,caller:i});return o}
export{l,Vo};
