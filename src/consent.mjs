import {linkRequest,description} from './assistant-link.mjs';
const $=id=>document.getElementById(id);
const query=Object.fromEntries(new URLSearchParams(location.search));
const name=new Map([['classroomos-claude','Claude'],['classroomos-chatgpt','ChatGPT']]).get(query.client_id);
const tell=text=>{$('consent-status').textContent=text;};
try{
 if(!name)throw Error('Unknown assistant. Return to Session Studio.');
 const link=await linkRequest();
 if(!link.active||link.connected)throw Error('Share a new brief in Session Studio before connecting.');
 tell('Connect '+name+' until '+new Date(link.expires).toLocaleTimeString()+'? This grants access only. Return to Session Studio to check for a draft before signing out.');
 if(link.settings.mode==='planning'){
  document.querySelector('.course').textContent='Section planning';
  tell('Connect '+name+' until '+new Date(link.expires).toLocaleTimeString()+'?');
  $('lesson-label').nextElementSibling.textContent='Allow this assistant to read the selected DSA section letter, recent and upcoming dates, syllabus, topic coverage and teaching settings'+(link.settings.preferences?', including teaching profile notes':' excluding profile notes')+'. It may save one private draft for the date above. No student data, lesson content, overwrites or publishing.';
 }
 $('lesson-label').textContent=description(link.settings);
 $('permission').hidden=false;
 $('allow').addEventListener('click',async()=>{
  $('allow').disabled=true;
  try{
   const result=await linkRequest({...query,linkId:link.linkId},'/api/assistant/authorize');
   location.replace(result.redirect);
  }catch{tell('Connection failed. Start again from your assistant.');}
 });
}catch{tell('Sign in as faculty in this browser, share a section plan on Today or a lesson brief in Session Studio and restart the connection.');}
