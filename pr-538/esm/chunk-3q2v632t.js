import{u}from"./chunk-pjy1v8y6.js";import{t}from"./chunk-vwahqv0c.js";function o(e,r){if(u(r)){if(r instanceof e)return r;if("source"in r)return o(e,r.source)}}function to(e,r,i=to){let n=o(e,r);if(!n)throw new t(`Source "${e.name}" not found`,{received:r,expected:e,caller:i});return n}
export{o,to};
