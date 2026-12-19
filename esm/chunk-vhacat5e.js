import{u}from"./chunk-1zrcx3fw.js";import{r}from"./chunk-cfmx4tq6.js";function l(n,e){if(u(e)){if(e instanceof n)return e;if("source"in e)return l(n,e.source)}}function Vn(n,e,i=Vn){let o=l(n,e);if(!o)throw new r(`Source "${n.name}" not found`,{received:e,expected:n,caller:i});return o}
export{l,Vn};
