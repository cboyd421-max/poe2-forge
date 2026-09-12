'use strict';
const {cleanText}=require('../poe2forge-knowledge');
function extractOfficialPatch(html,parse,expectedTitle){
  if(typeof html!=='string'||html.length>5000000)throw new Error('Captured patch page exceeds the supported size.');
  const root=parse(html),documentTitle=root.querySelector('title')?.text.trim(),title=root.querySelector('h1')?.text.trim()||(documentTitle==='Early Access Patch Notes - '+expectedTitle+' - Forum - Path of Exile'?expectedTitle:null);
  if(!title||title!==expectedTitle)throw new Error('Official patch page title does not match the selected source.');
  const rows=root.querySelectorAll('.forumPostListTable > tr'),row=rows[0],news=row?.classList.contains('newsPost'),info=news?rows[1]:row,post=row?.querySelector('td > .content');
  const identified=news?info?.classList.contains('newsPostInfo')&&!!info.querySelector('.profile-link.staff'):row?.classList.contains('staff');
  if(!post||!identified||info?.querySelector('.roleLabel')?.text.trim()!=='Grinding Gear Games')throw new Error('The first forum post is not an identified GGG staff patch post.');
  for(const node of post.querySelectorAll('script,style,svg,iframe'))node.remove();
  // DOM text decodes entities; block separators preserve lists without copying replies or signatures.
  const blocks=new Set(['BR','P','DIV','LI','UL','OL','H2','H3','H4','TR']);
  const textOf=node=>node.nodeType===3?node.text:((blocks.has(node.tagName)?'\n':'')+(node.childNodes||[]).map(textOf).join('')+(blocks.has(node.tagName)?'\n':''));
  const text=cleanText(textOf(post));if(text.length<35||text.length>500000)throw new Error('The official patch post is empty or too large.');
  return {title,text,postId:info.querySelector('.post_anchor')?.getAttribute('id')||info.querySelector('.posted-by-link')?.getAttribute('href')?.replace(/^#/,'')||null,postedAt:info.querySelector('.post_date')?.text.trim()||null};
}
module.exports={extractOfficialPatch};
