import{t}from"./chunk-vwahqv0c.js";var n=/[^0-9a-f]/g;function Kp(){return crypto.randomUUID().replace(n,"")}function vn(e){if(typeof e!=="string"||!e)return;let r=e.toLowerCase().replace(n,"");if(r.length!==32)return;return`${r.slice(0,8)}${r.slice(8,12)}${r.slice(12,16)}${r.slice(16,20)}${r.slice(20)}`}function Qp(e){let r=vn(e);if(!r)throw new t("Invalid UUID");return r}
export{Kp,vn,Qp};
