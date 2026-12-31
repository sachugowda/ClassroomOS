/* Browser smoke test. Requires test-only Playwright and Chromium; no AI or real student data. */
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {mkdir,writeFile} = require('node:fs/promises');
const path = require('node:path');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'qa-artifacts');
const port=3199,base='http://127.0.0.1:'+port;
const report=[];
const dateAfter=offset=>{
  const d=new Date();d.setUTCDate(d.getUTCDate()+offset);
  return d.toISOString().slice(0,10);
};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function samplePDF(){
 const stream='BT /F1 12 Tf 40 740 Td (Module 1: Foundations) Tj 0 -20 Td (Arrays) Tj 0 -20 Td (Queues) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let pdf='%PDF-1.4\n',xref='xref\n0 6\n0000000000 65535 f \n';
 objects.forEach((obj,i)=>{xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 return Buffer.from(pdf+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF');
}
async function waitForServer(){
  for(let n=0;n<60;n++){
    try{if((await fetch(base)).ok)return;}catch{}
    await sleep(250);
  }
  throw new Error('Local ClassroomOS server failed to start.');
}
async function scenario(browser,name,viewport,teacher=null){
  const base='http://127.0.0.1:'+(teacher?3200:3199);
  let studentPassword;
  async function signIn(target,user,password){
    await target.goto(base+'/login');
    await target.locator('#name').fill(user);
    await target.locator('#password').fill(password);
    await target.getByRole('button',{name:'Sign in'}).click();
    await target.waitForURL(base+(user==='teacher'?'/':'/live'));
  }
  const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:name.endsWith('mobile'),hasTouch:name.endsWith('mobile'),timezoneId:'UTC'});
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=async(screen,target=page)=>{
    await target.locator('#screen,#live-screen,#students,#learners').waitFor({state:'visible'});
    const measured=await target.evaluate(()=>({
      viewport:document.documentElement.clientWidth,
      pageWidth:document.documentElement.scrollWidth,
      screenWidth:document.querySelector('#screen,#live-screen,#students,#learners').clientWidth,
      viewportHeight:document.documentElement.clientHeight,
      pageHeight:document.documentElement.scrollHeight
    }));
    await target.screenshot({path:path.join(out,name+'-'+screen+'.png'),fullPage:true});
    assert.ok(measured.pageWidth<=measured.viewport+2, name+' '+screen+' horizontal overflow: '+JSON.stringify(measured));
    if(name.endsWith('desktop')&&['projector','projector-practice','projector-complexity','projector-coding'].includes(screen))assert.ok(measured.pageHeight<=measured.viewportHeight+2, 'Desktop presentation requires scrolling: '+JSON.stringify(measured));
    report.push({device:name,screen,...measured,status:'pass'});
  };
  try{
    if(teacher){
      await page.goto(base+'/');
      await page.waitForURL(base+'/login');
      await page.locator('#login-form').waitFor();
      assert.equal(await page.locator('select, input[type=radio]').count(),0);
      await page.screenshot({path:path.join(out,name+'-shared-login.png'),fullPage:true});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.locator('#name').fill('teacher');
      await page.locator('#password').fill('invalid');
      await page.getByRole('button',{name:'Show password'}).click();
      assert.equal(await page.locator('#password').getAttribute('type'),'text');
      await page.getByRole('button',{name:'Sign in',exact:true}).click();
      await page.getByRole('alert').waitFor({state:'visible'});
      assert.equal(await page.locator('#password').getAttribute('type'),'password');
      assert.equal(await page.locator('#password:focus').count(),1);
      await page.locator('#password').fill(teacher.password);
      await page.locator('#password').press('Enter');
      await page.waitForURL(base+'/');
    }
    await page.goto(base);
    if(teacher){
      const advance=()=>page.getByRole('button',{name:'Continue',exact:true}).click();
      await page.getByRole('heading',{name:'Choose your course'}).waitFor();
      assert.equal(await page.locator('aside').isVisible(),false);
      assert.equal(await page.locator('[name=kind]:checked').count(),0);
      await check('first-login');
      await page.check('[value=custom]');
      const picker=page.locator('#syllabus-file'),outline=page.locator('#course-syllabus');
      await picker.setInputFiles({name:'course.pdf',mimeType:'application/pdf',buffer:samplePDF()});
      await page.locator('#import-status').filter({hasText:'Syllabus imported'}).waitFor();
      assert.match(await outline.inputValue(),/Foundations \| Queues \| 45/);
      await check('pdf-import');
      const {zipSync,strToU8}=require(path.join(root,'node_modules','fflate'));
      const word=zipSync({'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Unit II: Trees</w:t></w:r></w:p><w:p><w:r><w:t>Tree traversal (30 minutes)</w:t></w:r></w:p></w:body></w:document>')});
      page.once('dialog',dialog=>dialog.accept());
      await picker.setInputFiles({name:'course.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from(word)});
      await page.locator('#import-preview summary').filter({hasText:'Trees'}).waitFor();
      assert.match(await outline.inputValue(),/Tree traversal \| 30/);
      await page.route('**/api/faculty/syllabus',route=>route.fulfill({headers:{'X-Syllabus-Type':'text/html'},body:'<main><h3>Module 2: Algorithms</h3><p>Sorting, Searching</p><h3>References</h3><p>Other books</p></main>'}));
      await page.fill('#course-source','https://faculty.example/course');
      page.once('dialog',dialog=>dialog.accept());
      await page.click('#import-link');
      await page.locator('#import-preview summary').filter({hasText:'Algorithms'}).waitFor();
      assert.doesNotMatch(await outline.inputValue(),/Other books/);
      await page.check('#syllabus-verified');
      await page.locator('#import-preview [data-field=title]').first().fill('Insertion sort');
      assert.equal(await page.isChecked('#syllabus-verified'),false);
      assert.match(await outline.inputValue(),/Insertion sort/);
      await page.unroute('**/api/faculty/syllabus');
      page.once('dialog',dialog=>dialog.accept());
      await picker.setInputFiles({name:'empty.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(0)});
      await page.locator('#import-status').filter({hasText:'nonempty'}).waitFor();
      assert.match(await outline.inputValue(),/Insertion sort/);
      await page.fill('[name=code]','CS101');
      await page.fill('[name=title]','Algorithms');
      await page.check('#syllabus-verified');
      // Back must work even while the first draft is still in flight.
      let release;
      const gate=new Promise(resolve=>{release=resolve;});
      await page.route('**/api/workspace',async route=>{await gate;await route.continue();},{times:1});
      await advance();
      await page.getByRole('heading',{name:'Set up your sections'}).waitFor();
      await page.getByRole('button',{name:'Back',exact:true}).click();
      await page.locator('#import-preview summary').filter({hasText:'Algorithms'}).waitFor();
      assert.match(await outline.inputValue(),/Insertion sort/);
      release();
      await page.locator('#draft-status').filter({hasText:'Progress saved'}).waitFor();
      await page.reload();
      await page.locator('#welcome').waitFor();
      await page.check('[value=template]');
      await page.click('#template-preview > summary');
      await page.click('#template-preview [data-module="0"] > summary');
      await page.fill('#template-preview [data-module="0"] [data-topic="0"] [data-field=minutes]','40');
      await page.check('#template-preview [data-field=freeze]');
      await check('syllabus-preview');
      await advance();
      await page.fill('[name=term]','First semester');
      await page.fill('[name=size]','90');
      await page.getByText('Save for later').click();
      await page.getByText(/resume here later/).waitFor();
      await page.reload();
      await page.locator('[name=term]').waitFor();
      assert.equal(await page.inputValue('[name=term]'),'First semester');
      await advance();
      await page.locator('[name=start]').waitFor();
      await check('timetable');
      await advance();
      await page.fill('[name=notes]','Build a campus queue.');
      await advance();
      page.once('dialog',dialog=>dialog.accept());
      await page.getByRole('button',{name:'Finish setup'}).click();
      await page.getByText(/Setup saved/).waitFor();
      await page.reload();
      await page.getByRole('heading',{name:'Today'}).waitFor();
      await page.getByRole('button',{name:'Course setup',exact:true}).click();
      assert.equal(await page.inputValue('#profile-notes'),'Build a campus queue.');
      assert.equal(await page.inputValue('#group-size'),'90');
      await page.getByRole('button',{name:'Review and edit syllabus'}).click();
      await page.click('#outline-panel > summary');
      await page.click('[data-module="0"] > summary');
      const core=page.locator('[data-module="0"] [data-topic="0"] [data-field=minutes]');
      assert.equal(await core.inputValue(),'40');
      assert.equal(await core.isEditable(),false);
      await page.click('[data-module="0"] [data-edit=add-topic]');
      await page.fill('[data-module="0"] [data-topic="4"] [data-field=title]','Campus route challenge');
      await check('frozen-syllabus');
      await page.click('[data-edit=save]');
      await page.getByText(/Syllabus saved for all/).waitFor();
      await page.reload();
      await page.getByText('0 of 28 topics',{exact:true}).waitFor();
      await page.locator('nav [data-view=syllabus]').click();
      await page.getByText('Campus route challenge',{exact:false}).filter({visible:true}).waitFor();
      await page.getByRole('link',{name:'Roster'}).click();
      await page.locator('#name').fill('student_'+name);
      await page.getByRole('button',{name:'Create student login'}).click();
      await page.locator('#secret').waitFor({state:'visible'});
      studentPassword=(await page.locator('#secret').innerText()).split(' / ')[1];
      await page.locator('#dismiss').click();
      await page.locator('#students').getByText('student_'+name,{exact:true}).waitFor();
      await page.goto(base);
      await page.getByRole('button',{name:'Today',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Today'}).waitFor();
    await check('overview');
    await page.getByRole('button',{name:'Academic calendar',exact:true}).click();
    await page.locator('#term-start').fill(dateAfter(1));
    await page.locator('#term-end').fill(dateAfter(15));
    await page.getByRole('button',{name:'Generate dates for review'}).click();
    const generated=(await page.locator('#dates').inputValue()).trim().split(/\n/);
    assert.ok(generated.length>=4);
    await page.locator('#section-materials').fill('Synthetic DSA worksheet');
    await page.getByRole('button',{name:'Save calendar'}).click();
    await page.getByText('Calendar saved.',{exact:true}).waitFor();
    await check('calendar');
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    const date=await page.locator('#session-date').inputValue();
    for(const input of await page.locator('input[name=topic]:checked').all())await input.uncheck();
    await page.locator('input[name=topic][value=queues]').check();
    await page.getByRole('button',{name:'Prepare from selected topics'}).click();
    await page.locator('#objectives').fill('Explain FIFO using a synthetic classroom queue.');
    await page.getByRole('button',{name:'Save draft'}).click();
    assert.equal(await page.locator('#objectives').inputValue(),'Explain FIFO using a synthetic classroom queue.');
    await page.getByText(/Draft saved/).waitFor();
    await check('faculty-draft');
    const verifyTemplateEdit=async state=>{
      const badge=page.locator('#lesson-save-state');
      const objectives=page.locator('#objectives');
      const saved=await objectives.inputValue();
      assert.equal(await badge.innerText(),'Saved · '+state);
      await page.getByRole('button',{name:'Prepare from selected topics'}).click();
      assert.notEqual(await objectives.inputValue(),saved);
      assert.equal(await badge.innerText(),'Unsaved changes');
      await page.reload();
      await page.getByRole('button',{name:'Session studio',exact:true}).click();
      assert.equal(await objectives.inputValue(),saved);
      assert.equal(await badge.innerText(),'Saved · '+state);
    };
    await verifyTemplateEdit('draft');
    if(teacher){
      // A new browser profile has no localStorage or session cookies.
      const second=await browser.newContext({viewport,timezoneId:'UTC'});
      try{
        const other=await second.newPage();
        await signIn(other,'teacher',teacher.password);
        await other.getByRole('button',{name:'Session studio',exact:true}).click();
        assert.equal(await other.locator('#objectives').inputValue(),'Explain FIFO using a synthetic classroom queue.');
        await other.locator('#session-date').selectOption(generated[1]);
        await other.getByText('Reuse a saved lesson',{exact:true}).click();
        other.once('dialog',d=>d.accept());
        await other.getByRole('button',{name:'Copy into draft'}).click();
        await other.getByText(/Copied from Section A/).waitFor();
        assert.equal(await other.locator('#objectives').inputValue(),'Explain FIFO using a synthetic classroom queue.');
        const before=Number((await page.locator('.workspace-status').innerText()).split('Version ')[1]);
        await page.getByRole('button',{name:'Save draft'}).click();
        await page.getByText(new RegExp('Version '+(before+1)+'$')).waitFor();
        await other.getByRole('button',{name:'Save draft'}).click();
        await other.getByText(/Another tab or device/).waitFor();
      }finally{await second.close();}
    }
    await page.getByRole('button',{name:'Student preview'}).click();
    await page.getByText(/No approved session/).waitFor();
    assert.equal(await page.getByText('Explain FIFO using a synthetic classroom queue.',{exact:true}).count(),0);
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    assert.equal(await page.locator('#objectives').inputValue(),'Explain FIFO using a synthetic classroom queue.');
    await page.getByRole('button',{name:'Approve session'}).click();
    await page.getByText(/Session approved/).waitFor();
    await verifyTemplateEdit('approved');
    await page.getByRole('button',{name:'Student preview'}).click();
    await page.getByText('Explain FIFO using a synthetic classroom queue.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Queue',exact:true}).click();
    await page.getByText(/Correct! A queue serves/).waitFor();
    await check('student-approved');
    await page.getByRole('button',{name:'Academic calendar',exact:true}).click();
    await page.locator('button[data-action=cancel][data-date="'+date+'"]').click();
    await page.getByRole('button',{name:'Student preview'}).click();
    await page.getByText(/No approved session/).waitFor();
    assert.equal(await page.getByRole('button',{name:'Queue',exact:true}).count(),0);
    await check('student-cancelled');
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    for(const input of await page.locator('input[name=topic]:checked').all())await input.uncheck();
    await page.locator('input[name=topic][value=adt]').check();
    await page.locator('input[name=topic][value=arrays]').check();
    await page.getByRole('button',{name:'Build lesson package'}).click();
    await page.getByText(/Lesson package prepared/).waitFor();
    assert.equal(await page.locator('input[name=phase]').count(),5);
    assert.equal(await page.locator('input[name=phase]').evaluateAll(inputs=>inputs.reduce((n,i)=>n+Number(i.value),0)),60);
    await page.locator('#package-0-slides').fill('Public slide outline for ADT');
    await page.locator('#package-0-teachingNotes').fill('FACULTY_PRIVATE_GUIDE');
    await check('faculty-package');
    if(teacher){
      await page.locator('#assistant-panel > summary').click();
      assert.equal(await page.locator('#assistant-url').inputValue(),base+'/mcp');
      page.once('dialog',d=>d.accept());
      await page.getByRole('button',{name:'Share lesson brief'}).click();
      await page.locator('#assistant-status').filter({hasText:'Brief ready'}).waitFor();
      await check('assistant-brief');
      page.once('dialog',d=>d.accept());
      await page.getByRole('button',{name:'Stop sharing'}).click();
      await page.locator('#assistant-status').filter({hasText:'Sharing stopped'}).waitFor();
      assert.equal(await page.locator('#package-0-teachingNotes').inputValue(),'FACULTY_PRIVATE_GUIDE');
      await page.locator('#assistant-panel > summary').click();
    }else assert.equal(await page.locator('#assistant-panel').count(),0);
    await page.getByRole('button',{name:'Review draft slides'}).click();
    const review=page.getByRole('dialog',{name:'Draft slide review'});
    await review.getByText('Public slide outline for ADT').waitFor();
    assert.ok(!(await review.innerText()).includes('FACULTY_PRIVATE_GUIDE'));
    assert.ok(await review.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    await check('draft-review');
    await review.getByRole('button',{name:'Back to editing'}).click();
    assert.equal(await page.locator('#package-0-teachingNotes').inputValue(),'FACULTY_PRIVATE_GUIDE');
    assert.equal(await page.locator('[data-action=download-slides],[data-action=download-pptx]').count(),0);
    await page.getByText('Use your own AI assistant',{exact:true}).click();
    await page.getByRole('button',{name:'Prepare AI brief'}).click();
    assert.match(await page.locator('#ai-brief').inputValue(),/CSE-2004/);
    const imported={schemaVersion:1,items:[]};
    for(const [i,topicId] of ['adt','arrays'].entries()){
      const item={topicId};
      for(const field of ['objective','slides','example','activity','assignment','exitTicket','teachingNotes','expectedEvidence'])item[field]=await page.locator('#package-'+i+'-'+field).inputValue();
      imported.items.push(item);
    }
    await page.locator('#ai-response').fill('not JSON');
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Import lesson package'}).click();
    await page.getByText(/Invalid JSON/).waitFor();
    assert.equal(await page.locator('#package-0-slides').inputValue(),'Public slide outline for ADT');
    await page.locator('#ai-response').fill(JSON.stringify(imported));
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Import lesson package'}).click();
    await page.getByText('Faculty import',{exact:true}).waitFor();
    await page.locator('input[name=activity-tool][value=adt-stack]').check();
    await page.locator('input[name=activity-tool][value=array-insert]').check();
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByRole('button',{name:'Student preview'}).click();
    assert.equal(await page.getByText('Public slide outline for ADT',{exact:true}).count(),0);
    assert.equal(await page.locator('.activity-panel').count(),0);
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    assert.equal(await page.locator('#package-0-slides').inputValue(),'Public slide outline for ADT');
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Approve session'}).click();
    await page.getByRole('button',{name:'Student preview'}).click();
    await page.getByText('Public slide outline for ADT',{exact:true}).waitFor();
    assert.equal(await page.getByText('FACULTY_PRIVATE_GUIDE',{exact:true}).count(),0);
    await page.getByText('Independent check',{exact:true}).first().waitFor();
    await check('student-package');
    const stack=page.locator('.activity-panel').filter({has:page.getByRole('heading',{name:'Stack ADT: predict the trace'})});
    const array=page.locator('.activity-panel').filter({has:page.getByRole('heading',{name:'Array insertion: predict the shift'})});
    await stack.getByRole('button',{name:'B',exact:true}).click();
    await stack.getByText('Compare with the trace.',{exact:true}).waitFor();
    await stack.getByRole('button',{name:'Next step'}).click();
    await stack.getByRole('button',{name:'B',exact:true}).click();
    await stack.getByText('Prediction matches.',{exact:true}).waitFor();
    await array.getByRole('button',{name:'Index 3 → 4'}).click();
    await array.getByText('Prediction matches.',{exact:true}).waitFor();
    await array.getByRole('button',{name:'Next step'}).click();
    await array.getByRole('button',{name:'48',exact:true}).click();
    await array.getByRole('button',{name:'Next step'}).click();
    await array.getByRole('button',{name:'35',exact:true}).click();
    await array.getByRole('button',{name:'Next step'}).click();
    await array.getByRole('button',{name:'1',exact:true}).click();
    await array.getByRole('button',{name:'Finish trace'}).click();
    await array.getByText(/Final array/).waitFor();
    await check('student-practice');
    await array.getByRole('button',{name:'Reset'}).click();
    await array.getByRole('button',{name:'Index 3 → 4'}).waitFor();
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    await page.getByRole('button',{name:'Today',exact:true}).click();
    await page.getByRole('button',{name:'Open classroom',exact:true}).waitFor();
    await check('today-plan');
    await page.getByRole('button',{name:'Preview slides',exact:true}).click();
    await page.getByRole('button',{name:'Exit presentation'}).click();
    await page.locator('#package-0-slides').fill('UNSAVED_PRIVATE_WORKING_EDIT');
    const [pptx]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action=download-pptx]').click()]);
    const bytes=await require('node:fs/promises').readFile(await pptx.path());
    assert.match(pptx.suggestedFilename(),/\.pptx$/);
    assert.equal(bytes.subarray(0,2).toString(),'PK');
    const contents=await page.evaluate(async data=>{
      const archive=await window.JSZip.loadAsync(data,{base64:true});
      return (await Promise.all(archive.file(/\.xml$/).map(f=>f.async('string')))).join(' ');
    },bytes.toString('base64'));
    assert.match(contents,/Public slide outline for ADT/);
    assert.doesNotMatch(contents,/UNSAVED_PRIVATE_WORKING_EDIT|FACULTY_PRIVATE_GUIDE/);
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action=download-slides]').click()]);
    const file=await require('node:fs/promises').readFile(await download.path(),'utf8');
    assert.match(file,/Public slide outline for ADT/);
    assert.doesNotMatch(file,/UNSAVED_PRIVATE_WORKING_EDIT|FACULTY_PRIVATE_GUIDE/);
    await page.getByRole('button',{name:'Present approved lesson'}).click();
    await page.getByText('Slide 1 /',{exact:false}).waitFor();
    await page.getByRole('button',{name:'Next',exact:true}).click();
    await page.getByText('Public slide outline for ADT',{exact:true}).waitFor();
    assert.equal(await page.getByText('UNSAVED_PRIVATE_WORKING_EDIT',{exact:true}).count(),0);
    assert.equal(await page.getByText('FACULTY_PRIVATE_GUIDE',{exact:true}).count(),0);
    await check('projector');
    for(let i=0;i<12&&!(await page.locator('.activity-panel').count());i++)await page.getByRole('button',{name:'Next',exact:true}).click();
    await page.getByRole('heading',{name:'Stack ADT: predict the trace'}).waitFor();
    await page.locator('.activity-panel').getByRole('button',{name:'A',exact:true}).click();
    await page.getByText('Prediction matches.',{exact:true}).waitFor();
    await check('projector-practice');
    await page.getByRole('button',{name:'Exit presentation'}).click();
    assert.equal(await page.locator('#package-0-slides').inputValue(),'UNSAVED_PRIVATE_WORKING_EDIT');
    await page.getByRole('button',{name:'Student preview'}).click();
    await page.getByText('Public slide outline for ADT',{exact:true}).waitFor();
    await page.locator('.activity-panel').filter({has:page.getByRole('heading',{name:'Stack ADT: predict the trace'})}).getByRole('button',{name:'A',exact:true}).waitFor();
    assert.equal(await page.getByText('Prediction matches.',{exact:true}).count(),0);


    // A separate browser context is a distinct temporary learner, not a preview.
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Open live classroom demo'}).click();
    await page.waitForURL('**/live?role=faculty');
    const roomCode=await page.locator('.live-code').innerText();
    await check('live-faculty-waiting');
    if(teacher){
      const [editor]=await Promise.all([context.waitForEvent('page'),page.getByRole('link',{name:'Add an optional DSA topic'}).click()]);
      await editor.click('[data-module="0"] > summary');
      await editor.click('[data-module="0"] [data-edit=add-topic]');
      await editor.fill('[data-module="0"] [data-topic="5"] [data-field=title]','Debug a route planner');
      await editor.click('[data-edit=save]');
      await editor.getByText(/Syllabus saved for all/).waitFor();
      await editor.close();
      assert.equal(await page.locator('.live-code').innerText(),roomCode);
    }
    const learnerContext=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:name.endsWith('mobile'),hasTouch:name.endsWith('mobile')});
    try{
      const learner=await learnerContext.newPage();learner.on('pageerror',e=>errors.push(e.message));
      if(teacher)await signIn(learner,'student_'+name,studentPassword);else await learner.goto(base+'/live');await learner.locator('#join-code').fill(roomCode);
      await learner.getByRole('button',{name:'Join room'}).click();
      await learner.getByRole('heading',{name:'Waiting for faculty'}).waitFor();
      assert.equal(await learner.getByText('Public slide outline for ADT',{exact:true}).count(),0);
      await check('live-student-waiting',learner);
      await page.getByRole('button',{name:'Start class'}).click();
      await learner.getByText('Public slide outline for ADT',{exact:true}).waitFor();
      assert.equal(await learner.locator('.activity-panel').count(),0);
      assert.equal(await learner.getByText('FACULTY_PRIVATE_GUIDE',{exact:true}).count(),0);
      assert.equal(await learner.getByText('Independent check',{exact:true}).count(),0);
      await page.getByRole('button',{name:'Release next step'}).click();
      await learner.getByRole('heading',{name:'Stack ADT: predict the trace'}).waitFor();
      await learner.getByRole('button',{name:'A',exact:true}).click();
      await learner.getByText('Prediction matches.',{exact:true}).waitFor();
      await learner.getByRole('button',{name:'I need help'}).click();
      await page.locator('.live-roster').getByText('Needs help',{exact:true}).waitFor();
      const help=learner.getByRole('button',{name:'I need help'});
      await Promise.all([learner.waitForResponse(r=>r.url().endsWith('/api/live/progress')),help.click()]);
      await learner.locator('button[data-live=help]:enabled').waitFor();
      await check('live-faculty-help');
      await page.getByRole('button',{name:'Projector',exact:true}).click();
      await page.locator('#projection[open]').waitFor();
      await check('live-projector');
      assert.equal(await page.locator('#projection .live-roster').count(),0);
      await page.getByRole('button',{name:'Exit projector'}).click();
      await check('live-student-practice',learner);
      await page.getByRole('button',{name:'Pause',exact:true}).click();
      await learner.getByRole('heading',{name:'Class paused'}).waitFor();
      assert.equal(await learner.getByRole('button',{name:'I finished the task'}).count(),0);
      await page.getByRole('button',{name:'Resume'}).click();
      await learner.getByText('Prediction matches.',{exact:true}).waitFor();
      await learner.getByRole('button',{name:'I finished the task'}).click();
      await page.locator('.live-roster').getByText('Finished (reported)',{exact:true}).waitFor();
      await learner.reload();
      await learner.getByText(/Current report: Finished \(reported\)/).waitFor();
      await page.getByRole('button',{name:'Release next step'}).click();
      await learner.getByText('Concept notes',{exact:true}).waitFor();
      assert.equal(await learner.locator('.activity-panel').count(),0);
      await page.reload();
      await page.getByRole('button',{name:'Release next step'}).waitFor();
      await page.getByRole('button',{name:'Release next step'}).click();
      await learner.getByRole('heading',{name:'Array insertion: predict the shift'}).waitFor();
      const [projectionTab]=await Promise.all([
        page.waitForEvent('popup'),page.evaluate(()=>{window.open(location.href,'_blank');})
      ]);
      await projectionTab.getByRole('button',{name:'Projector',exact:true}).click();
      await projectionTab.locator('#projection[open]').waitFor();
      page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'End class'}).click();
      await projectionTab.locator('#projection[open] #projected-step').getByRole('heading',{name:'Ended',exact:true}).waitFor();
      assert.equal(await projectionTab.locator('#projection .live-roster').count(),0);
      await projectionTab.close();
      await learner.getByRole('heading',{name:'Class ended'}).waitFor();
      assert.equal(await learner.locator('.activity-panel').count(),0);
      learner.once('dialog',d=>d.accept());await learner.getByRole('button',{name:'Leave / join another room'}).click();
      await learner.getByRole('heading',{name:'Enter your room code'}).waitFor();
      if(teacher){
        await learner.locator('#logout').click();await learner.waitForURL(base+'/login');
        await page.getByRole('link',{name:'Roster'}).click();
        await page.locator('#reports').getByText(new RegExp('student_'+name)).waitFor();
        await check('roster',page);
        assert.ok(await page.locator('#refresh,#reports strong').evaluateAll(items=>items.every(el=>el.scrollWidth<=el.clientWidth+1&&getComputedStyle(el).whiteSpace==='nowrap')));
        await page.getByRole('link',{name:'Class recap'}).click();
        await page.locator('#learners').getByText('student_'+name,{exact:true}).waitFor();
        await page.locator('#counts button').filter({hasText:'Finished'}).click();
        await page.locator('#learners').getByText('Finished',{exact:true}).waitFor();
        await page.locator('#search').fill('unmatched');
        await page.getByText(/No matching students/).waitFor();
        await page.locator('#search').fill('');
        await check('class-recap',page);
        await page.locator('#group').selectOption('B');
        await page.getByText(/No saved reports for Section B/).waitFor();
        assert.equal(await page.locator('#results').isVisible(),false);
      }
    }finally{await learnerContext.close();}
    await page.goto(base);

    // New lesson: approve both labs, predict, debug, inspect counts, then project the same public tools.
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    await page.locator('#session-date').selectOption(generated[2]);
    for(const input of await page.locator('input[name=topic]:checked').all())await input.uncheck();
    await page.locator('input[name=topic][value=analysis]').check();
    await page.locator('input[name=topic][value=arrays]').check();
    await page.getByRole('button',{name:'Build lesson package'}).click();
    await page.getByText(/Lesson package prepared/).waitFor();
    await page.locator('input[name=activity-tool][value=array-sum-code]').check();
    await page.locator('input[name=activity-tool][value=complexity-growth]').check();
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByRole('button',{name:'Student preview'}).click();
    assert.equal(await page.locator('.coding-lab,.complexity-lab').count(),0);
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Approve session'}).click();
    await page.getByRole('button',{name:'Student preview'}).click();
    const code=page.locator('.coding-lab'),growth=page.locator('.complexity-lab');
    await code.getByRole('heading',{name:'Array coding lab: debug a sum'}).waitFor();
    assert.equal(await code.getByText('Four public checks').count(),0);
    await code.getByRole('button',{name:'Run public checks'}).click();
    await code.getByText(/Predict an integer output/).waitFor();
    await page.locator('#lab-prediction').fill('3');
    await code.getByRole('button',{name:'Run public checks'}).click();
    await code.getByText(/Predicted 3, actual 3/).waitFor();
    assert.ok(await code.getByText('Try again',{exact:true}).count()>0);
    await page.locator('#lab-source').fill('print(123)');
    assert.equal(await code.getByText('Four public checks').isVisible(),false);
    await code.getByRole('button',{name:'Run public checks'}).click();
    await code.getByText(/Use exactly four lines/).waitFor();
    const correct='total = 0\nfor value in values:\n    total += value\nprint(total)';
    await page.locator('#lab-source').fill(correct);
    await page.locator('#lab-prediction').fill('8');
    await code.getByRole('button',{name:'Run public checks'}).click();
    await code.getByText(/Predicted 8, actual 8/).waitFor();
    assert.equal(await code.getByText('Matches',{exact:true}).count(),4);
    await check('coding-lab');
    await growth.getByRole('button',{name:'Reveal operation counts'}).click();
    await growth.getByText(/Predict the growth of all four/).waitFor();
    await page.locator('#growth-size').selectOption('8');
    const predictions={constant:'Same',linear:'Twice',quadratic:'Twice',halving:'One more'};
    for(const [model,prediction] of Object.entries(predictions))await page.locator('#growth-'+model).selectOption(prediction);
    await growth.getByRole('button',{name:'Reveal operation counts'}).click();
    await growth.getByText('2n: 256',{exact:true}).waitFor();
    await growth.getByText('Expected Four times.',{exact:true}).waitFor();
    assert.equal(await growth.getByText('Prediction matches.',{exact:true}).count(),3);
    assert.equal(await page.locator('#lab-source').inputValue(),correct);
    await check('complexity-lab');
    await page.locator('#growth-size').selectOption('16');
    assert.equal(await growth.getByText('2n: 256',{exact:true}).isVisible(),false);
    await growth.getByRole('button',{name:'Reset'}).click();
    assert.equal(await page.locator('#growth-size').inputValue(),'8');
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    await page.getByRole('button',{name:'Present approved lesson'}).click();
    for(let i=0;i<30&&!(await page.locator('.complexity-lab').count());i++)await page.getByRole('button',{name:'Next',exact:true}).click();
    await page.locator('.complexity-lab').waitFor();
    for(const [model,prediction] of Object.entries({...predictions,quadratic:'Four times'}))await page.locator('#growth-'+model).selectOption(prediction);
    await page.getByRole('button',{name:'Reveal operation counts'}).click();
    await page.getByText('2n: 256',{exact:true}).waitFor();
    await check('projector-complexity');
    for(let i=0;i<30&&!(await page.locator('.coding-lab').count());i++)await page.getByRole('button',{name:'Next',exact:true}).click();
    await page.locator('.coding-lab').waitFor();
    assert.notEqual(await page.locator('#lab-source').inputValue(),correct);
    await page.locator('#lab-source').fill(correct);
    await page.locator('#lab-prediction').fill('8');
    await page.getByRole('button',{name:'Run public checks'}).click();
    await page.getByText(/Predicted 8, actual 8/).waitFor();
    await check('projector-coding');
    await page.getByRole('button',{name:'Exit presentation'}).click();
    await page.getByRole('button',{name:'Student preview'}).click();
    assert.notEqual(await page.locator('#lab-source').inputValue(),correct);
    assert.equal(await page.getByText('Four public checks').count(),0);

    await page.getByRole('button',{name:'Course setup',exact:true}).click();
    await check('course-setup');
    await page.locator('#course-code').fill('PHY-101');
    await page.locator('#course-title').fill('Introductory Physics');
    await page.locator('#syllabus-file').setInputFiles({name:'syllabus.txt',mimeType:'text/plain',buffer:Buffer.from('Motion | Velocity | 30\nMotion | Acceleration | 40')});
    await page.getByText(/Text imported/).waitFor();
    await page.locator('#syllabus-verified').check();
    await page.locator('#new-pedagogy').selectOption('inquiry');
    await page.locator('#new-notes').fill('Use short experiments.');
    await page.getByRole('button',{name:'Create course',exact:true}).click();
    await page.getByText(/Course created/).waitFor();
    assert.equal(await page.locator('#course-select').inputValue(),'phy-101');
    await page.getByRole('button',{name:'Academic calendar',exact:true}).click();
    assert.equal(await page.locator('#dates').inputValue(),'');
    await page.locator('#dates').fill(dateAfter(2));
    await page.getByRole('button',{name:'Save calendar',exact:true}).click();
    await page.getByRole('button',{name:'Session studio',exact:true}).click();
    assert.match(await page.locator('#activity').inputValue(),/hypothesis/);
    assert.match(await page.locator('#coding').inputValue(),/explanation/);
    assert.equal(await page.getByText('Abstract data types and data representation',{exact:true}).count(),0);
    await check('custom-course-draft');
    await page.getByRole('button',{name:'Course setup',exact:true}).click();
    await page.locator('#course-select').selectOption('cse-2004');
    await page.getByText('Course switched.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Academic calendar',exact:true}).click();
    assert.ok((await page.locator('#dates').inputValue()).includes(date));
    if(teacher){
      const relogin=async()=>{
        await page.locator('#logout').click();
        await page.waitForURL(base+'/login');
        await signIn(page,'teacher',teacher.password);
        await page.locator('.spotlight').waitFor();
        assert.equal(await page.locator('#section').inputValue(),'B');
        await page.getByRole('button',{name:'Session studio',exact:true}).click();
        assert.equal(await page.locator('#session-date').inputValue(),date);
      };
      await page.locator('#section').selectOption('B');
      await page.locator('#dates').fill(date);
      await page.getByRole('button',{name:'Save calendar'}).click();
      await page.getByText('Calendar saved.',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Session studio',exact:true}).click();
      for(const input of await page.locator('input[name=topic]:checked').all())await input.uncheck();
      await page.locator('input[name=topic][value=stacks]').check();
      await page.getByRole('button',{name:'Build lesson package'}).click();
      await page.locator('#package-0-slides').fill('Section B editor exercise');
      await page.locator('#assistant-panel > summary').click();
      page.once('dialog',d=>d.accept());
      await page.getByRole('button',{name:'Share lesson brief'}).click();
      await page.locator('#assistant-status').filter({hasText:'Brief ready'}).waitFor();
      await relogin();
      assert.equal(await page.locator('#package-0-slides').inputValue(),'Section B editor exercise');
      assert.equal(await page.locator('#lesson-save-state').innerText(),'Saved · draft');
      page.once('dialog',d=>d.accept());
      await page.getByRole('button',{name:'Approve session'}).click();
      await page.getByText(/Session approved/).waitFor();
      await relogin();
      assert.equal(await page.locator('#lesson-save-state').innerText(),'Saved · approved');
      assert.equal(await page.locator('#package-0-slides').inputValue(),'Section B editor exercise');
      await check('section-b-after-login');
      await page.getByRole('button',{name:'Course setup',exact:true}).click();
      await page.fill('#group-count','4');
      await page.fill('#group-labels','CSE 1, CSE 2, IT, Lab');
      await page.fill('#term-name','Spring');
      await page.fill('#group-size','90');
      await check('semester-setup');
      await page.getByRole('button',{name:'Save semester'}).click();
      await page.selectOption('#section','D');
      await page.getByRole('button',{name:'Course setup',exact:true}).click();
      const target=dateAfter(21);
      await page.fill('#first-date',target);
      await page.getByRole('button',{name:'Save semester'}).click();
      await page.getByText(/Plan with Claude or ChatGPT/).click();
      assert.equal(await page.inputValue('#plan-date'),target);
      page.once('dialog',d=>d.accept());
      await page.getByRole('button',{name:'Share section plan'}).click();
      await page.locator('#plan-status').filter({hasText:'Authorize'}).waitFor();
      await check('plan-with-assistant');
      // Local synthetic OAuth client. Never navigate to an external callback.
      const {createHash,randomBytes}=require('node:crypto');
      const verifier=randomBytes(32).toString('base64url');
      const client_id='classroomos-claude',redirect_uri='https://claude.ai/api/mcp/auth_callback';
      const request=page.context().request;
      const {linkId}=await (await request.get(base+'/api/assistant')).json();
      const consent={client_id,redirect_uri,response_type:'code',state:'test',code_challenge_method:'S256',
        code_challenge:createHash('sha256').update(verifier).digest('base64url')};
      const review=await context.newPage();
      await review.goto(base+'/authorize?'+new URLSearchParams(consent));
      await review.getByText(/one private draft/).waitFor({timeout:5000});
      await review.close();
      const {redirect}=await (await request.post(base+'/api/assistant/authorize',{headers:{origin:base},data:{linkId,...consent}})).json();
      const {access_token}=await (await request.post(base+'/oauth/token',{form:{client_id,redirect_uri,
        code_verifier:verifier,grant_type:'authorization_code',code:new URL(redirect).searchParams.get('code')}})).json();
      const {topics}=await import(root+'/src/curriculum.mjs');
      const {buildPackage}=await import(root+'/src/faculty-studio.mjs');
      const {items}=buildPackage(['stacks','adt'],topics,{domain:'programming',pedagogy:'hands-on'});
      const response=await request.post(base+'/mcp',{headers:{authorization:'Bearer '+access_token},
        data:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'save_lesson_draft',arguments:{date:target,schemaVersion:1,items}}}});
      assert.equal((await response.json()).result.isError,false);
      await page.getByRole('button',{name:'Check and open draft'}).click();
      await page.locator('#lesson-save-state').filter({hasText:'Saved · draft'}).waitFor();
      assert.equal(await page.inputValue('#package-0-slides'),items[0].slides);
      page.once('dialog',d=>d.accept());
      await page.getByRole('button',{name:'Approve session'}).click();
      await page.getByText(/Session approved/).waitFor();
      assert.equal(await page.locator('[data-action=launch-live]').count(),0);
      await page.reload();
      await page.locator('.spotlight').waitFor();
      assert.equal(await page.inputValue('#section'),'D');
      assert.equal(await page.locator('#section option:checked').innerText(),'D · Lab');
      await page.getByRole('button',{name:'Academic calendar',exact:true}).click();
      await page.selectOption('#change-from',target);
      await page.fill('#change-to',dateAfter(22));
      await page.click('[data-action=adjust-date]');
      await page.getByText(/Moved 20/).waitFor();
      await page.fill('#change-to',dateAfter(23));
      await page.click('[data-action=adjust-date]');
      await page.getByText(/Added 20/).waitFor();
      await page.click('[data-action=cancel][data-date="'+dateAfter(23)+'"]');
      await page.getByRole('button',{name:'Restore',exact:true}).waitFor();
      await page.reload();
      await page.getByRole('button',{name:'Session studio',exact:true}).click();
      assert.equal(await page.inputValue('#session-date'),dateAfter(22));
      assert.equal(await page.inputValue('#package-0-slides'),items[0].slides);

    }
    assert.deepEqual(errors,[],name+' page JS errors');
  }catch(err){
    report.push({device:name,status:'fail',message:err.message,errors});
    if(!teacher)await page.screenshot({path:path.join(out,name+'-failure.png'),fullPage:true}).catch(()=>{});
    throw err;
  }finally{await context.close();}
}
(async()=>{
  await mkdir(out,{recursive:true});
  if(process.env.GITHUB_ACTIONS==='true')require('node:child_process').execFileSync('npm',['run','build:css'],{cwd:root,stdio:'inherit'});
  await require('node:fs/promises').copyFile(path.join(root,'src/utilities.css'),path.join(out,'utilities.css'));
  const server=spawn(process.execPath,['scripts/serve.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'inherit'});
  let browser,pilot,dir;
  try{
    await waitForServer();
    assert.equal((await fetch(base+'/src/..%2fscripts%2flive-room.mjs')).status,404);
    browser=await chromium.launch({headless:true});
    const outcomes=await Promise.allSettled([
      scenario(browser,'desktop',{width:1440,height:900}),
      scenario(browser,'mobile',{width:390,height:844})
    ]);
    const failures=outcomes.filter(x=>x.status==='rejected');
    if(failures.length)throw new Error(failures.map(x=>x.reason.message).join('\n'));
    const fs=require('node:fs/promises');
    dir=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'classroomos-qa-'));

    const {accounts}=await import('./accounts.mjs');
    for(const [device,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
      const file=path.join(dir,device+'.sqlite');
      const db=accounts(file);
      const teacher=await db.create('teacher','faculty');db.close();
      pilot=spawn(process.execPath,['scripts/serve.mjs','--pilot'],{cwd:root,env:{...process.env,PORT:'3200',CLASSROOM_DB:file},stdio:['ignore','pipe','inherit']});
      await require('node:events').once(pilot.stdout,'data');
      await scenario(browser,'pilot_'+device,viewport,teacher);
      const stopped=require('node:events').once(pilot,'exit');
      pilot.kill();await stopped;pilot=null;
    }
    console.log('Desktop/mobile demo and pilot browser QA passed.');
  }catch(error){
    console.error(error);
    if(!report.some(x=>x.status==='fail'))report.push({status:'fail',message:error.message});
    process.exitCode=1;
  }finally{
    await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    if(browser)await browser.close();
    server.kill();pilot?.kill();
    if(dir)await require('node:fs/promises').rm(dir,{recursive:true,force:true});
  }
})();
