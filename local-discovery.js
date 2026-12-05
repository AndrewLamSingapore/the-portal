import { normalizeSeed, buildBriefing } from './lib/discovery-studio.js';
import { buildLocalArtifact } from './lib/local-artifact.js';
import { chineseLocalBriefing } from './lib/local-discovery-zh.js';

export function localDiscovery(entry, lang = 'en') {
  if (lang === 'zh-CN') return chineseLocalBriefing(entry);
  return buildBriefing({
    query: normalizeSeed(entry),
    semanticStatus: { mode: 'local_no_retrieval', degraded: true, reason: 'No network or archive retrieval in this mode.' }
  });
}

if (typeof document !== 'undefined') {
  const lang = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
  const t = (en, zh) => lang === 'zh-CN' ? zh : en;
  const form = document.querySelector('#local-form');
  const status = document.querySelector('#local-status');
  const results = document.querySelector('#local-results');
  const append = (parent, tag, value) => {
    const el = document.createElement(tag);
    el.textContent = value;
    parent.append(el);
    return el;
  };
  const exportButton = document.querySelector('#local-export');
  let draft = null;
  exportButton.addEventListener('click', () => {
    if (!draft) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'portal-local-concept.json';
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    results.replaceChildren();
    draft = null; exportButton.disabled = true;
    try {
      const b = localDiscovery(form.elements.seed.value, lang);
      status.textContent = t('Local calculation completed. Model calls: ', '本地计算完成。模型调用次数：') + b.safety.model_calls + t('. Archive matches: ', '。档案匹配数：') + b.grounding.matched_nodes + '。';
      append(results, 'h2', t("1 · Encounter", "1 · 明确问题"));
      append(results, 'p', (lang === 'zh-CN' ? ({QUESTION:'问题',OBSERVATION:'观察',CHALLENGE:'质疑',IMAGINATION:'设想',IDEA:'想法'}[b.stages.encounter.intent]) : b.stages.encounter.intent) + ' — ' + b.stages.encounter.guidance);
      append(results, 'h2', t("2 · Connect / 3 · Explore", "2 · 建立联系 / 3 · 探索"));
      append(results, 'p', b.stages.connect.disclosure);
      append(results, 'p', t("Entry-derived terms: ", "输入片段：") + (b.stages.explore.shared_concepts.join(', ') || t("None identified", "无")));
      append(results, 'h2', t("4 · Hypothesize / 5 · Challenge / 6 · Experiment", "4 · 假设 / 5 · 质疑 / 6 · 实验"));
      b.stages.hypothesize.candidates.forEach((candidate, i) => {
        const section = document.createElement('article');
        results.append(section);
        append(section, 'h3', candidate.id + ' · ' + (lang === 'zh-CN' ? (candidate.epistemic_class === 'SPECULATIVE' ? '推测性模板' : '构建性模板') : candidate.epistemic_class));
        append(section, 'p', candidate.statement);
        append(section, 'p', t("Prediction: ", "预测：") + candidate.predictions[0]);
        append(section, 'p', t("Falsifier: ", "证伪条件：") + candidate.falsifiers[0]);
        append(section, 'p', t("Challenge: ", "质疑：") + b.stages.challenge.notes[i].challenge);
        append(section, 'p', t("Proposed experiment: ", "拟议实验：") + b.stages.experiment.proposals[i].method);
      });
      append(results, 'h2', t("7 · Evolve", "7 · 修订"));
      b.stages.evolve.next_steps.forEach(step => append(results, 'p', step));
      append(results, 'p', b.disclaimer);
      draft = buildLocalArtifact(form.elements.seed.value, lang);
      exportButton.disabled = false;
    } catch (error) { status.textContent = lang === 'zh-CN' ? '无法生成草稿。请输入 2 至 400 个字符的有效问题。' : error.message; }
  });
}
