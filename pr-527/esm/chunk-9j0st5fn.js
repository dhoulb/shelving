import{u}from"./chunk-q9jph3fj.js";import{t}from"./chunk-qs63ddk9.js";function l(e,r){if(u(r)){if(r instanceof e)return r;if("source"in r)return l(e,r.source)}}function Qn(e,r,o=Qn){let n=l(e,r);if(!n)throw new t(`Source "${e.name}" not found`,{received:r,expected:e,caller:o});return n}
export{l,Qn};
