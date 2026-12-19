import{u}from"./chunk-gs9nn6jy.js";import{t}from"./chunk-qs63ddk9.js";function l(e,r){if(u(r)){if(r instanceof e)return r;if("source"in r)return l(e,r.source)}}function Kn(e,r,o=Kn){let n=l(e,r);if(!n)throw new t(`Source "${e.name}" not found`,{received:r,expected:e,caller:o});return n}
export{l,Kn};
