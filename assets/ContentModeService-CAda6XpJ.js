import{n as w,m as y,i as b}from"./RichContentService-DM_MRMNi.js";const h=t=>w(t)==="Markdown",C=t=>h(t)?"markdown":"rich",F=(t,e)=>{if(t==="markdown")return"Markdown";const n=w(e);return n&&n!=="Markdown"?n:"Html"},H=(t=[])=>t.length>0&&t.every(e=>h(e.textFormat))?"Markdown":"Html",M=t=>t.replace(/([\\`*_[\]])/g,"\\$1"),T=t=>t.split(`
`).map(e=>e.replace(/^(\s*)([#>+-]|\d+[.)])(\s|$)/,(n,r,o,m)=>{const a=/^\d/.test(o)?o.replace(/([.)])$/,"\\$1"):`\\${o}`;return`${r}${a}${m}`})).join(`
`),x=(t,e)=>t.split(`
`).map(n=>n.length>0?e+n:n).join(`
`),L=t=>t&&/^(https?:|mailto:)/i.test(t.trim())?t.trim():null,j=t=>{const e=Math.max(0,...(t.match(/`+/g)??[]).map(o=>o.length)),n="`".repeat(e+1),r=t.startsWith("`")||t.endsWith("`")?" ":"";return`${n}${r}${t}${r}${n}`},k=t=>{if(t.nodeType===Node.TEXT_NODE)return M(t.textContent??"");if(t.nodeType!==Node.ELEMENT_NODE)return"";const e=t,n=()=>Array.from(e.childNodes).map(k).join("");switch(e.tagName.toLowerCase()){case"br":return`
`;case"strong":case"b":{const r=n();return r.trim()?`**${r}**`:r}case"em":case"i":{const r=n();return r.trim()?`*${r}*`:r}case"s":case"del":case"strike":{const r=n();return r.trim()?`~~${r}~~`:r}case"code":return j(e.textContent??"");case"a":{const r=L(e.getAttribute("href")),o=n();return r&&o.trim()?`[${o}](${r})`:o}default:return n()}},i=t=>{var m;if(t.nodeType===Node.TEXT_NODE){const a=t.textContent??"";return a.trim()?T(M(a))+`

`:""}if(t.nodeType!==Node.ELEMENT_NODE)return"";const e=t,n=e.tagName.toLowerCase(),r=()=>Array.from(e.childNodes).map(i).join(""),o=()=>T(Array.from(e.childNodes).map(k).join("")).trim();switch(n){case"p":{const a=o();return a?`${a}

`:`
`}case"h1":case"h2":case"h3":case"h4":case"h5":case"h6":return`${"#".repeat(Number(n[1]))} ${o()}

`;case"pre":{const a=e.querySelector("code"),d=((m=/(?:^|\s)language-([\w#+.-]+)/.exec((a==null?void 0:a.className)??""))==null?void 0:m[1])??"",p=(a??e).textContent??"",g=Math.max(0,...(p.match(/`{3,}/g)??[]).map(u=>u.length)),s="`".repeat(Math.max(3,g+1));return`${s}${d}
${p.replace(/\n$/,"")}
${s}

`}case"ul":case"ol":{const a=n==="ol",d=Number(e.getAttribute("start"))||1;return Array.from(e.children).filter(s=>s.tagName.toLowerCase()==="li").map((s,u)=>{const $=a?`${d+u}. `:"- ",E=Array.from(s.childNodes).map(l=>{var f;const c=(f=l.tagName)==null?void 0:f.toLowerCase();return c==="ul"||c==="ol"||c==="pre"?i(l):c==="p"?i(l).trimEnd()+`
`:i(l).trimEnd()+(c?`
`:"")}).join("").trim();return $+x(E," ".repeat($.length)).trimStart()}).join(`
`)+`

`}case"blockquote":return x(r().trim(),"> ").replace(/^(\s*)$/gm,">")+`

`;case"hr":return`---

`;case"br":return`
`;default:return r()}},A=t=>{const e=(t??"").replace(/\r\n?/g,`
`);if(!e.trim())return"";if(!b(e)&&!/<\/?[a-z][^>]*>/i.test(e))return e;const n=new DOMParser().parseFromString(e,"text/html");return Array.from(n.body.childNodes).map(i).join("").replace(/\n{3,}/g,`

`).trim()},_=(t,e)=>h(e)?(t??"").trim():(t??"").replace(/<[^>]+>/g,""),D=t=>(t??"").replace(/<[^>]*>/g,"").trim().length>0,N=(t,e)=>{const n=t??"";return n.trim()?e==="markdown"?A(n):y(n):""},S=(t,e)=>{C(t.textFormat)!==e&&(t.questionText=N(t.questionText,e),t.explainText=N(t.explainText,e),t.questionHTML=t.questionText,t.textFormat=F(e,t.textFormat))};export{N as c,H as d,D as h,h as i,C as m,_ as p,S as s};
