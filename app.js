const app = document.querySelector('#app');
let data, token, stage, lastReport;
let active=false, busy=false, pendingStage=null;
function locationIndicator(page) { const names = {home:'首页', setup:'模拟演习', learn:'知识中心', history:'训练记录'}; document.querySelector('#breadcrumb').textContent = '反诈训练工作台 / ' + names[page]; document.querySelectorAll('.nav').forEach(button => {button.classList.toggle('active', button.dataset.nav === page);if(button.dataset.nav===page)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}); }
const historyKey = 'anxin-history';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path, payload) {
  const response = await fetch('/api/' + path, payload ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)} : {signal:AbortSignal.timeout(15000)});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '请求失败');
  return result;
}
function show(html) { app.innerHTML = `<section>${html}</section>`; app.focus({preventScroll:true}); window.scrollTo({top:0,behavior:'instant'}); }
function btn(label, action, cls='primary') { return `<button class="${cls}" data-action="${action}" type="button">${label}</button>`; }
function home() {
  locationIndicator('home');
  show(`<div class="h5-home">
    <div class="h5-hero home-cover">
      <div class="home-cover-copy"><div class="home-pill"><span>✦</span> 安全教育 · 模拟演练</div><h1>多一份警觉<br><span>多一份安心</span></h1><p>从一次安全的模拟开始，<br>练习识别骗局，守护自己和家人。</p><div class="home-actions">${btn('开始反诈演练 <span aria-hidden="true">→</span>','setup','primary home-primary')}${btn('查看我的记录','history','home-secondary')}</div><div class="home-trust"><span>✓ 安全模拟</span><span>✓ 随时退出</span><span>✓ 演练复盘</span></div></div>
      <div class="home-illustration" aria-hidden="true"></div>
    </div>
    <div class="h5-intro"><div><span>01</span><b>选择场景</b><small>三类常见骗局</small></div><div><span>02</span><b>模拟应对</b><small>练习独立判断</small></div><div><span>03</span><b>回顾提升</b><small>认识危险信号</small></div></div>
    <div class="section-title"><h2>选择练习场景</h2><span>每轮约 2 分钟</span></div>
    <div class="scene-grid">${data.scenarios.map(s=>`<article class="card scene-card"><span class="scene-icon ${esc(s.theme)}">${esc(s.icon)}</span><h3>${esc(s.title)}</h3><p class="description">${esc(s.subtitle)}</p><span class="tag">${esc(s.channel)}</span>${btn('进入场景　→','scene:'+s.id,'text-action')}</article>`).join('')}</div>
  </div>`);
}
function setup(scenario) {
  locationIndicator('setup');
  const saved=readHistory();
  show(`<div class="experience-shell setup-screen"><div class="screen-top"><span class="screen-badge">✦ 安全演练</span><span class="screen-step">准备开始</span></div><div class="screen-heading"><p>开启一次安全的练习</p><h1>选择你的演练</h1><span>不同场景，相同的守护。每一轮只需几分钟。</span></div><form id="setup" class="glass-panel setup-form"><label for="audience">选择用户模式 <small>为你提供合适的阅读体验</small></label><select id="audience" name="audience"><option value="elder">长辈模式</option><option value="student">学生模式</option></select><label for="scenario">选择演练场景 <small>从常见的诈骗情境中学习</small></label><select id="scenario" name="scenario">${data.scenarios.map(item=>`<option value="${esc(item.id)}">${esc(item.title)} · ${esc(item.subtitle)}</option>`).join('')}</select><label for="difficulty">选择演练难度 <small>本轮开始前设置</small></label><select id="difficulty" name="difficulty"><option value="easy">简单 · 提供风险提示</option><option value="normal">普通 · 独立判断</option><option value="hard">困难 · 选项顺序变化</option></select><p class="setup-tip">${saved.length?'上次建议难度：'+esc(({easy:'简单',normal:'普通',hard:'困难'})[saved[0].nextDifficulty]):'首次使用，建议从简单难度开始。'}</p><button class="primary h5-primary" type="submit">开始演练 <span>→</span></button></form><p class="screen-footnote">模拟演练 · 不涉及真实资金或个人敏感信息</p></div>`);
  app.querySelector('[name=audience]').value=document.documentElement.classList.contains('elder')?'elder':'student';
  if(saved.length) app.querySelector('[name=difficulty]').value=saved[0].nextDifficulty;
  if(scenario) app.querySelector('[name=scenario]').value=scenario;
}
function drill() {
  locationIndicator('setup');
  const percentage = Math.round(((stage.index-1) / stage.total) * 100);
  show(`<div class="exercise-page">
    <div class="exercise-topline"><span class="simulation-label"><span aria-hidden="true">●</span> 模拟演练中</span><button class="exercise-exit" data-action="exit" type="button">结束演练</button></div>
    <div class="exercise-heading"><div><p class="exercise-kicker">${esc(stage.channel)}　/　${esc(stage.name)}</p><h1>遇到这种情况，你会怎么做？</h1><p>阅读下面的情境，选择最符合你想法的一项。</p></div><div class="exercise-count"><strong>${stage.index}</strong><span> / ${stage.total}</span><small>当前进度</small></div></div>
    <div class="exercise-progress" role="progressbar" aria-label="演练进度" aria-valuenow="${stage.index-1}" aria-valuemin="0" aria-valuemax="${stage.total}"><span style="width:${percentage}%"></span></div>
    <article class="situation-card"><div class="situation-icon" aria-hidden="true">!</div><div><div class="situation-label">请注意以下情境</div><h2>${esc(stage.text)}</h2>${stage.hint ? `<p class="situation-hint">提示：${esc(stage.hint)}</p>` : ''}</div></article>
    <div class="answer-heading"><div><h2>请选择你的做法</h2><p>选择后先查看反馈，再继续下一步</p></div><span>单选</span></div>
    <div class="answer-list">${stage.choices.map((choice,i)=>`<button class="answer-choice" data-action="choice:${esc(choice.id)}" type="button"><span class="answer-letter" aria-hidden="true">${String.fromCharCode(65+i)}</span><span class="answer-text">${esc(choice.label)}</span><span class="answer-arrow" aria-hidden="true">→</span></button>`).join('')}</div>
    <details class="custom-answer"><summary>自己输入想法 <span aria-hidden="true">＋</span></summary><form id="reply"><label for="reply-text">请描述你的做法，勿输入真实个人信息</label><div class="reply-row"><input id="reply-text" name="text" maxlength="160" placeholder="例如：我会先核实" required><button class="primary">发送</button></div></form></details>
    <p class="exercise-safety">这是一场模拟演练。你可以随时结束，无需提供真实信息。</p>
  </div>`);
}
function report(r, save=true) {
  active=false; pendingStage=null; sessionRemove();
  locationIndicator('setup'); lastReport=r;
  if(save) {
    const old=readHistory();
    if(!old.some(x=>x.id===r.id)) old.unshift(r);
    saveHistory(old.slice(0,100));
  }
  show(`<div class="experience-shell report-screen"><div class="screen-top"><span class="screen-badge">✓ 模拟已结束</span><span class="screen-step">${esc(r.scenarioTitle)}</span></div><div class="screen-heading"><p>每次练习，都是一次成长</p><h1>你的演练复盘</h1><span>逐步回顾，认识每一个危险信号。</span></div><div class="glass-panel result-overview"><div class="result-score"><strong>${r.score===null?'—':esc(r.score)}</strong><span>${r.score===null?'未评分':r.reason==='completed'?'分':'阶段参考分'}</span></div><div><h2>${r.reason==='completed'?'本次演练已完成':'演练已结束'}</h2><p>已完成 ${r.answered} / ${r.total} 步</p>${r.reason==='comfort'?'<p>请先休息，需要时联系信任的家人或朋友。</p>':''}</div></div><div class="screen-section-title"><h2>危险信号回顾</h2><span>逐步复盘</span></div><div class="review-list">${r.records.map((x,i)=>`<article class="glass-panel review-card"><div class="review-card-head"><span class="review-number">${String(i+1).padStart(2,'0')}</span><h3>${esc(x.signal)}</h3><span class="review-state">${esc(x.label)}</span></div><p>${esc(x.message)}</p><p><b>你的选择</b> ${esc(x.choice)}</p><p class="review-advice"><b>防范建议</b> ${esc(x.advice)}</p></article>`).join('')||'<div class="glass-panel review-card">本次没有已完成的步骤。</div>'}</div><div class="screen-section-title"><h2>为你推荐</h2><span>继续学习</span></div>${r.recommendations.map(c=>`<article class="glass-panel recommendation"><h3>${esc(c.title)}</h3><p>${esc(c.summary)}</p></article>`).join('')}<p class="chart-note">分数仅反映本次模拟选择。中途结束的分数为已答阶段参考分，不计入完整训练统计。</p><div class="result-actions">${btn('导出本次复盘','export-report','secondary')}${btn('再练一次　→','setup','primary h5-primary')}${btn('查看我的成绩趋势','history','h5-secondary')}${btn('查看防骗知识','learn','h5-secondary')}</div></div>`);
}
function learn(){
  locationIndicator('learn');
  show(`<div class="experience-shell"><div class="screen-top"><span class="screen-badge">防骗知识</span><span>8 个风险主题</span></div><div class="screen-heading"><p>学习与巩固</p><h1>反诈知识中心</h1><span>先暂停，再通过独立的正规渠道核实。</span></div><label class="search-label" for="knowledge-search">搜索风险信号或应对方法</label><input type="search" id="knowledge-search" placeholder="试试搜索：退款、身份、资金" autocomplete="off"><p id="search-count" class="chart-note" role="status"></p><div class="knowledge-list" id="knowledge-results"></div></div>`);
  filterKnowledge('');
}
function filterKnowledge(query){
  const cards=data.cards.filter(c=>[c.title,c.signal,c.summary,...c.steps].join(' ').includes(query.trim()));
  document.querySelector('#search-count').textContent=`找到 ${cards.length} 个主题`;
  document.querySelector('#knowledge-results').innerHTML=cards.map(c=>`<article class="glass-panel knowledge-item"><span class="knowledge-tag">${esc(c.signal)}</span><h2>${esc(c.title)}</h2><p>${esc(c.summary)}</p><ol>${c.steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">资料来源：${esc(c.source)} ↗</a></article>`).join('')||'<div class="history-empty"><h2>没有匹配的知识</h2><p>换一个关键词，或清空搜索查看全部主题。</p></div>';
}
function history(){
  locationIndicator('history');
  const records=readHistory();
  const scored=records.filter(item=>Number.isFinite(item.score)&&item.score>=0&&item.score<=100&&item.reason==='completed');
  const chronological=[...scored].sort((a,b)=>(a.finishedAt||0)-(b.finishedAt||0));
  const average=scored.length?Math.round(scored.reduce((sum,item)=>sum+item.score,0)/scored.length):null;
  const latest=chronological.length?chronological[chronological.length-1]:null;
  const legacy=scored.filter(item=>!item.reason).length;
  const groups=data.scenarios.map(scene=>{
    const items=scored.filter(item=>item.scenarioTitle===scene.title);
    return {title:scene.title,count:items.length,average:items.length?Math.round(items.reduce((sum,item)=>sum+item.score,0)/items.length):null};
  });
  const bars=chronological.map((item,index)=>{
    const date=new Date(item.finishedAt);
    const label=Number.isFinite(date.getTime())?`${date.getMonth()+1}/${date.getDate()}`:'未知日期';
    const detail=`第${index+1}次 ${item.scenarioTitle||'演练'}，${label}，${item.score}分${item.reason?'':'，历史记录'}`;
    return `<div class="trend-item" title="${esc(detail)}" aria-label="${esc(detail)}"><span class="trend-score">${esc(item.score)}</span><div class="trend-track"><span class="trend-bar" style="height:${item.score}%;min-height:${item.score===0?'2':'0'}px"></span></div><span class="trend-date">${esc(label)}</span></div>`;
  }).join('');
  show(`<div class="experience-shell history-screen"><div class="screen-top"><span class="screen-badge">◷ 我的学习记录</span></div><div class="screen-heading"><p>每一次练习，都有迹可循</p><h1>我的训练情况</h1><span>根据当前浏览器保存的演练记录生成</span></div>${scored.length?`<div class="metrics-grid"><div class="metric-card"><span>计分记录</span><strong>${scored.length}<small> 次</small></strong></div><div class="metric-card"><span>平均得分</span><strong>${average}<small> 分</small></strong></div><div class="metric-card"><span>最近一次</span><strong>${latest.score}<small> 分</small></strong></div></div><div class="glass-panel trend-panel"><div class="chart-heading"><div><h2>每次演练得分</h2><p>按时间从早到晚排列 · 满分 100 分</p></div><span class="chart-unit">分数</span></div><div class="trend-chart"><div class="chart-axis"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div><div class="trend-scroll"><div class="trend-plot">${bars}</div></div></div><p class="chart-note">${legacy?'其中 '+legacy+' 条旧记录无法确认是否完成，未纳入统计；':''}只统计明确完整结束的演练；中途结束与旧版状态不明记录不计入统计。${chronological.length>9?'左右滑动可查看全部记录。':''}</p></div><div class="glass-panel scenario-panel"><div class="chart-heading"><div><h2>各场景表现</h2><p>比较各类演练的平均得分</p></div></div>${groups.map(g=>`<div class="scenario-result"><div class="scenario-label"><span>${esc(g.title)} <small>${g.count} 次</small></span><strong>${g.average===null?'暂无记录':g.average+' 分'}</strong></div><div class="scenario-track"><span style="width:${g.average===null?0:g.average}%"></span></div></div>`).join('')}</div>`:'<div class="glass-panel history-empty"><div>✦</div><h2>还没有可统计的成绩</h2><p>完成一次演练后，这里会展示你的得分变化。</p></div>'}<div class="history-list-heading"><h2>历史记录</h2>${records.length?btn('导出记录','export-history','secondary'):''}<span>共 ${records.length} 条</span></div>${records.length?records.map((item,i)=>`<article class="glass-panel history-item"><div><h2>${esc(item.scenarioTitle||'演练记录')}</h2><p>${Number.isFinite(new Date(item.finishedAt).getTime())?esc(new Date(item.finishedAt).toLocaleString('zh-CN')):'时间未知'}${item.reason==='exit'||item.reason==='comfort'?' · 中途结束':!item.reason?' · 旧记录':''}</p></div><div class="history-score"><strong>${Number.isFinite(item.score)?esc(item.score)+(item.reason==='completed'?' 分':' 阶段参考分'):'未评分'}</strong>${Array.isArray(item.records)?btn('查看复盘','review:'+i,'text-action'):''}</div></article>`).join(''):'<p class="no-history">暂无记录，开始一次演练吧。</p>'}<div class="result-actions">${btn('开始演练　→','setup','primary h5-primary')}</div></div>`)
}
// Storage errors must not interrupt the current exercise.
let memoryHistory=[], storageUnavailable=false;
function readHistory(){
  if(storageUnavailable)return memoryHistory;
  try { const raw=JSON.parse(localStorage.getItem(historyKey)||'[]'); return Array.isArray(raw)?raw.filter(x=>x&&typeof x==='object').slice(0,100):memoryHistory; }
  catch { return memoryHistory; }
}
function saveHistory(items){ memoryHistory=items; try{localStorage.setItem(historyKey,JSON.stringify(items));}catch{storageUnavailable=true;notify('浏览器无法保存记录，请导出本次复盘。');} }
function sessionRemove(){ try{sessionStorage.removeItem('anxin-session');}catch{} }
let toastTimer;
function notify(message){const el=document.querySelector('#toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,6500);}
function setElder(enabled){document.documentElement.classList.toggle('elder',enabled);document.querySelector('#mode-toggle').setAttribute('aria-pressed',String(enabled));try{localStorage.setItem('anxin-elder',String(enabled));}catch{}}
function download(name,text){const url=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function reportText(r){return ['安心练 · 演练复盘',r.scenarioTitle,new Date(r.finishedAt).toLocaleString('zh-CN'),`完成 ${r.answered}/${r.total} 步；${r.reason==='completed'?'完整得分':'阶段参考分'}：${r.score??'未评分'}`, ...(r.records||[]).map((x,i)=>`\n${i+1}. ${x.signal} · ${x.label}\n情境：${x.message}\n选择：${x.choice}\n建议：${x.advice}`),'\n仅用于安全教育，不代表现实防骗能力。'].join('\n');}
function askExit(){return new Promise(resolve=>{const dialog=document.querySelector('#confirm-dialog');dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue==='exit'),{once:true});dialog.showModal();});}
function setBusy(value){busy=value;app.setAttribute('aria-busy',String(value));document.querySelectorAll('#app button,#app input,#app select,[data-nav]').forEach(x=>x.disabled=value);}
async function respond(payload){
  const result=await api('respond',{token,index:stage.index,...payload});
  if(result.mode)document.querySelector('#mode-status').textContent=result.mode;
  if(result.notice){notify(result.notice);return;}
  if(result.report){report(result.report);return;}
  pendingStage=result.stage;
  const r=result.record;
  show(`<div class="exercise-page"><span class="screen-badge">第 ${stage.index} 步反馈</span><div class="screen-heading"><p>先理解，再继续</p><h1>${esc(r.label)}</h1></div><article class="glass-panel feedback-card"><span class="knowledge-tag">${esc(r.signal)}</span><h2>${esc(r.feedback)}</h2><p><b>你的选择：</b>${esc(r.choice)}</p><p>${esc(r.advice)}</p></article><div class="result-actions">${btn('继续下一步 →','next')}${btn('结束演练','exit','secondary')}</div></div>`);
}
async function route(action){
  if(action==='home')home(); else if(action==='setup')setup(); else if(action.startsWith('scene:'))setup(action.split(':')[1]); else if(action==='learn')learn(); else if(action==='history')history();
}
document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-action],[data-nav]'); if(!button||busy)return;
  const action=button.dataset.action||button.dataset.nav;
  try{
    const navigation=['home','setup','learn','history'].includes(action)||action.startsWith('scene:');
    if(active&&(navigation||action==='exit')){
      if(!await askExit())return;
      setBusy(true);const r=await api('finish',{token});report(r.report);if(navigation)await route(action);
    } else if(navigation)await route(action);
    else if(action==='next'){stage=pendingStage;pendingStage=null;drill();}
    else if(action.startsWith('choice:')){setBusy(true);await respond({action:action.split(':')[1]});}
    else if(action.startsWith('review:')){const r=readHistory()[Number(action.split(':')[1])];if(r?.records)report(r,false);}
    else if(action==='export-report')download('安心练_复盘.txt',reportText(lastReport));
    else if(action==='export-history')download('安心练_训练记录.json',JSON.stringify(readHistory(),null,2));
    else if(action==='retry')await initialize();
  }catch(err){notify(err.name==='TimeoutError'?'请求超时。请刷新页面恢复演练，再继续操作。':err.message+'，请重试。');}finally{setBusy(false);}
});
document.addEventListener('submit',async e=>{
  if(!['setup','reply'].includes(e.target.id))return;e.preventDefault();if(busy)return;
  const f=new FormData(e.target);setBusy(true);
  try{if(e.target.id==='setup'){
    const r=await api('start',Object.fromEntries(f));token=r.token;stage=r.stage;active=true;
    try{sessionStorage.setItem('anxin-session',token);}catch{}
    setElder(f.get('audience')==='elder');drill();
  }else await respond({text:f.get('text')});}catch(err){notify(err.name==='TimeoutError'?'请求超时。请刷新页面恢复演练，再继续操作。':err.message+'，请重试。');}finally{setBusy(false);}
});
document.addEventListener('input',e=>{if(e.target.id==='knowledge-search')filterKnowledge(e.target.value);});
document.querySelector('#mode-toggle').addEventListener('click',()=>setElder(!document.documentElement.classList.contains('elder')));
window.addEventListener('beforeunload',e=>{if(active){e.preventDefault();e.returnValue='';}});
async function initialize(){
  if(location.protocol==='file:'){show('<div class="glass-panel history-empty"><h1>请先启动安心练</h1><p>完整解压后，双击“启动网页.bat”，再访问启动窗口显示的地址。</p></div>');return;}
  show('<div class="history-empty" role="status">正在准备你的训练工作台…</div>');
  try{
    const [d,s]=await Promise.all([api('knowledge'),api('status')]);data=d;document.querySelector('#mode-status').textContent=s.mode;
    try{setElder(localStorage.getItem('anxin-elder')==='true');token=sessionStorage.getItem('anxin-session');}catch{}
    if(token){try{const r=await api('resume',{token});if(r.report)report(r.report);else{stage=r.stage;active=true;drill();notify('已恢复当前演练。');}return;}catch{sessionRemove();}}
    home();
  }catch(e){show(`<div class="glass-panel history-empty"><h1>暂时无法连接服务</h1><p>请确认启动窗口仍在运行，再重试。</p>${btn('重新连接','retry')}</div>`);}
}
initialize();
