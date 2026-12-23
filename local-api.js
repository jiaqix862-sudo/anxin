// 在浏览器内实现原 server.py 的 /api 接口（本地规则模式），无需后端服务器。
(() => {
  const realFetch = window.fetch.bind(window);
  const LEVELS = ['easy', 'normal', 'hard'];
  const LABELS = { safe: '安全应对', hesitate: '需要加强', risk: '存在风险' };
  const POINTS = { safe: 25, hesitate: 12, risk: 0 };
  const FEEDBACK = { safe: '很好，先保护自己并求证。', hesitate: '想一想，是否已经通过独立渠道核实？', risk: '请先暂停，安全求证后再决定。' };
  const EXACT = {
    safe: ['先核实', '核实', '先求证', '拒绝', '挂断', '报警', '不转账', '不点击', '不提供', '不透露', '不相信', '先暂停', '先核实身份', '通过官方渠道核实'],
    hesitate: ['再考虑', '先看看', '不知道', '不确定', '等一下', '再想想', '犹豫'],
    risk: ['相信', '同意', '照做', '转账', '点击', '提供', '继续做', '愿意', '安装']
  };
  const memory = {};
  let DATA;
  const load = () => DATA || (DATA = realFetch('knowledge.json').then(r => { if (!r.ok) throw new Error(); return r.json(); }).catch(e => { DATA = null; throw e; }));
  const save = s => { memory[s.id] = s; try { sessionStorage.setItem('anxin-state-' + s.id, JSON.stringify(s)); } catch {} };
  const read = id => { if (memory[id]) return memory[id]; try { return JSON.parse(sessionStorage.getItem('anxin-state-' + id)); } catch { return null; } };
  const card = (d, topic) => d.cards.find(c => c.id === topic) || d.cards.find(c => c.id === 'verify');
  const scene = (d, id) => d.scenarios.find(s => s.id === id);

  function currentStage(d, s) {
    const sc = scene(d, s.scenario), i = s.stage, raw = sc.stages[i];
    if (!raw) return null;
    let choices = Object.keys(POINTS).map(id => ({ id, label: raw[id] }));
    if (s.difficulty === 'hard') {
      choices = choices.slice(i % 3).concat(choices.slice(0, i % 3));
      if (i % 2 === 0) choices.reverse();
    }
    const out = { name: raw.name, text: raw.text, index: i + 1, total: sc.stages.length, channel: sc.channel, topic: raw.topic, choices };
    if (s.difficulty === 'easy') out.hint = card(d, raw.topic).signal + '：请考虑先保护自己并独立核实。';
    return out;
  }

  function report(d, s) {
    const rec = s.records;
    const score = rec.length ? Math.round(rec.reduce((a, x) => a + x.points, 0) * 100 / (25 * rec.length)) : null;
    const weak = [...new Set(rec.filter(x => x.action !== 'safe').map(x => x.topic))];
    const recommendations = (weak.length ? weak : ['verify', 'payment']).map(t => card(d, t));
    const idx = LEVELS.indexOf(s.difficulty);
    let next = s.difficulty;
    if (score !== null && s.reason === 'completed') next = LEVELS[score >= 75 ? Math.min(2, idx + 1) : score <= 50 ? Math.max(0, idx - 1) : idx];
    if (!s.finishedAt) { s.finishedAt = Date.now(); save(s); }
    const sc = scene(d, s.scenario);
    return { scenario: s.scenario, scenarioTitle: sc.title, audience: s.audience, difficulty: s.difficulty, score, id: s.id,
      answered: rec.length, total: sc.stages.length, records: rec, weak, recommendations, nextDifficulty: next,
      reason: s.reason, modelUsed: false, finishedAt: s.finishedAt };
  }

  function classify(text) {
    if (/害怕|难受|不舒服|恐慌|惊慌|退出|停止演习|暂停训练|心慌|焦虑|受不了/.test(text)) return 'stop';
    if (/\d{5,}|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/i.test(text)) return 'private';
    const clean = text.replace(/[，。！？、\s]/g, '').replace(/^我会/, '').replace(/^我/, '');
    return Object.keys(EXACT).find(k => EXACT[k].includes(clean)) || 'unknown';
  }

  function handle(d, path, body) {
    const ok = x => [x, 200], bad = (error, code = 400) => [{ error }, code];
    if (path === 'status') return ok({ mode: '本地规则模式', provider: null });
    if (path === 'knowledge') return ok({ cards: d.cards, scenarios: d.scenarios.map(({ stages, ...s }) => s) });
    if (path === 'start') {
      if (!scene(d, body.scenario) || !LEVELS.includes(body.difficulty) || !['elder', 'student'].includes(body.audience)) return bad('请选择有效的场景、难度和用户模式。');
      const s = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 10), scenario: body.scenario, difficulty: body.difficulty, audience: body.audience, stage: 0, records: [], reason: null };
      save(s);
      return ok({ token: s.id, stage: currentStage(d, s) });
    }
    const s = read(body.token);
    if (!s) return bad('演习已过期，请返回重新开始。', 404);
    if (s.reason) return ok({ report: report(d, s) });
    if (path === 'resume') return ok({ stage: currentStage(d, s) });
    if (path === 'finish') { s.reason = 'exit'; save(s); return ok({ report: report(d, s) }); }
    if (path !== 'respond') return bad('接口不存在。', 404);
    let action = body.action;
    if (action == null) {
      const text = body.text;
      if (typeof text !== 'string' || !text.trim() || text.length > 160) return bad('请简短描述模拟选择，或直接选择按钮。');
      action = classify(text);
      if (action === 'stop') { s.reason = 'comfort'; save(s); return ok({ report: report(d, s) }); }
      if (action === 'private') return ok({ notice: '为保护个人信息，这段输入未保存。请仅选择模拟操作，不要填写号码、地址或链接。' });
      if (action === 'unknown') return ok({ notice: '暂时无法判断你的想法，请选择下方最接近的模拟操作。' });
    }
    if (!Object.hasOwn(POINTS, action)) return bad('请选择有效模拟操作。');
    if (body.index !== s.stage + 1) return bad('当前步骤已更新，请刷新或重新演习。', 409);
    const sc = scene(d, s.scenario), st = sc.stages[s.stage], c = card(d, st.topic);
    const record = { stage: st.name, topic: st.topic, signal: c.signal, message: st.text, choice: st[action], action,
      label: LABELS[action], points: POINTS[action], advice: c.summary, feedback: FEEDBACK[action] };
    s.records.push(record); s.stage++;
    const result = { record, mode: '本地规则模式' };
    if (s.stage >= sc.stages.length) { s.reason = 'completed'; result.report = report(d, s); }
    else result.stage = currentStage(d, s);
    save(s);
    return ok(result);
  }

  window.fetch = async (input, init = {}) => {
    if (typeof input !== 'string' || !input.startsWith('/api/')) return realFetch(input, init);
    const [result, status] = handle(await load(), input.slice(5), init.body ? JSON.parse(init.body) : {});
    return new Response(JSON.stringify(result), { status, headers: { 'Content-Type': 'application/json' } });
  };
})();
