// The browser loads the installed MIT-licensed PptxGenJS bundle only on export.
import {presentationSlides} from './projector.mjs';
import {slideText} from './lesson-resources.mjs';

let loading;
function loadLibrary(){
 if(!loading)loading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='/src/pptxgen.bundle.mjs';
  script.onload=()=>window.PptxGenJS?resolve(window.PptxGenJS):script.onerror();
  script.onerror=()=>{
   loading=null;
   script.remove();
   reject(Error('PowerPoint export unavailable. Check the server installation or use HTML.'));
  };
  document.head.append(script);
 });
 return loading;
}

export function makeDeck(Presentation,contract,scope){
 const slides=presentationSlides(contract,scope);
 if(!slides.length)throw Error('Approve a lesson package before exporting.');
 if(slides.length>200)throw Error('This lesson exceeds 200 slides. Shorten the resources or use HTML.');
 const deck=new Presentation();
 deck.layout='LAYOUT_WIDE';
 deck.author='ClassroomOS';
 deck.title='Lesson · '+contract.date;
 const accent='5145CD',ink='1D2136';
 slides.forEach((item,i)=>{
  const page=deck.addSlide();
  const text=(value,x,y,w,h,fontSize,options={})=>page.addText(
   String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,''),
   {x,y,w,h,fontFace:'Aptos',margin:0,fontSize,color:ink,fit:'shrink',...options});
  text(item.label.toUpperCase(),.76,.46,11.8,.35,15,{color:accent,bold:true});
  text(item.title,.76,.95,11.8,1,33,{bold:true});
  page.addShape(deck.ShapeType.rect,{x:.76,y:2.08,w:1.12,h:.06,line:{transparency:100},fill:{color:accent}});
  if(item.cards){
   item.cards.forEach(([name,detail],n)=>{
    const x=.76+n*4.02;
    page.addShape(deck.ShapeType.roundRect,{x,y:2.65,w:3.74,h:2.4,fill:{color:'F2F1FF'},line:{color:'DAD7FA'}});
    text(name,x+.15,3,3.44,.48,18,{align:'center',bold:true,color:accent});
    text(detail,x+.15,3.65,3.44,.96,21,{align:'center'});
   });
   text(item.body,.76,5.45,11.8,.9,22,{bold:true});
  }else{
   const body=slideText(item);
   const code=/\n {2,}/.test(body);
   text(body,.76,2.48,11.8,3.98,code?19:body.length>180?22:26,
    {valign:'top',fontFace:code?'Consolas':'Aptos',paraSpaceAfter:5});
  }
  text('ClassroomOS   /   '+contract.date,.76,6.86,9,.3,13,{color:'60687B'});
  text((i+1)+' / '+slides.length,10.5,6.86,2,.3,13,{align:'right',color:accent});
 });
 return deck;
}

export async function downloadPowerPoint(contract,scope){
 const deck=makeDeck(await loadLibrary(),contract,scope);
 await deck.writeFile({fileName:'lesson-'+contract.date+'.pptx',compression:true});
}
