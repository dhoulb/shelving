import{u}from"./chunk-3fy6t842.js";import{r}from"./chunk-mr7bk32y.js";function l(n,e){if(u(e)){if(e instanceof n)return e;if("source"in e)return l(n,e.source)}}function Fo(n,e,i=Fo){let o=l(n,e);if(!o)throw new r(`Source "${n.name}" not found`,{received:e,expected:n,caller:i});return o}
export{l,Fo};
