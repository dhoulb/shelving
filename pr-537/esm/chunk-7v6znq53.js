import{u}from"./chunk-way57ck0.js";import{t}from"./chunk-vwahqv0c.js";function o(e,r){if(u(r)){if(r instanceof e)return r;if("source"in r)return o(e,r.source)}}function eo(e,r,i=eo){let n=o(e,r);if(!n)throw new t(`Source "${e.name}" not found`,{received:r,expected:e,caller:i});return n}
export{o,eo};
