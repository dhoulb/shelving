import{u}from"./chunk-66zhcv12.js";import{t}from"./chunk-qs63ddk9.js";function o(e,r){if(u(r)){if(r instanceof e)return r;if("source"in r)return o(e,r.source)}}function ro(e,r,i=ro){let n=o(e,r);if(!n)throw new t(`Source "${e.name}" not found`,{received:r,expected:e,caller:i});return n}
export{o,ro};
