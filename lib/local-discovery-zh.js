import { normalizeSeed, buildBriefing } from './discovery-studio.js';

// Bounded, transparent Chinese heuristics, not semantic understanding.
// Explicit punctuation-delimited fragments only; no invented retrieved concepts.
export function chineseIntent(seed) {
  if (/^(我|我们)?(质疑|反驳|怀疑|挑战)/u.test(seed)) return 'CHALLENGE';
  if (/^(我|我们)?(观察到|发现|记录到|测量到|注意到|看到)/u.test(seed)) return 'OBSERVATION';
  if (/^(假设|设想|想象|设计|构想|如果)/u.test(seed)) return 'IMAGINATION';
  if (/^(如何|为什么|为何|什么|怎样|怎么|能否|是否|哪些|哪个|谁|何时)/u.test(seed) || /[？?]$/u.test(seed)) return 'QUESTION';
  return 'IDEA';
}

export function chineseFragments(seed) {
  return [...new Set(seed.split(/[\s，。！？、；：,.!?;:]+/u)
    .map(x => x.trim()).filter(x => x.length >= 2).map(x => Array.from(x).slice(0,24).join('')))].slice(0,3);
}

export function chineseLocalBriefing(input) {
  const query=normalizeSeed(input);
  const base=buildBriefing({query,semanticStatus:{mode:'local_no_retrieval',degraded:true,reason:'本地模式未进行网络或档案检索。'}});
  const intent=chineseIntent(query), fragments=chineseFragments(query);
  const subject='「'+Array.from(query).slice(0,72).join('')+(Array.from(query).length>72?'…':'')+'」';
  const guidance={
    QUESTION:'明确问题、已有判断以及能够支持或反驳判断的证据。',
    OBSERVATION:'记录观察条件、重复性及可能的测量偏差。',
    CHALLENGE:'写出受到质疑的主张以及足以改变判断的证据。',
    IMAGINATION:'明确设想的条件和可检验的假设。',
    IDEA:'将想法改写为原则上可以被证伪的主张。'
  };
  const templates=[
    {statement:subject+'：是否存在尚未检查的影响因素？',assumptions:['存在可分离的影响因素','其他条件可以尽量保持一致'],prediction:'控制其他因素后，改变该因素会使预先定义的指标发生可重复变化。',falsifier:'在足够精确的重复比较中，改变该因素并未产生预先定义的变化。',kill:'重复检验排除预先设定的有意义效应。',method:'先定义指标与对照条件，再比较单一因素变化前后的结果。'},
    {statement:subject+'：是否有共同原因能解释相关现象？',assumptions:['相关现象存在共同原因','可以获得独立观察'],prediction:'共同原因还应预测一个未用于构建假设的观察结果。',falsifier:'独立观察与共同原因所预测的方向或关系不一致。',kill:'受控比较无法支持假设中的共同原因。',method:'列出竞争解释，设计独立观察以区分共同原因与偶然相关。'},
    {statement:subject+'：在排除显而易见的解释后，其他条件是否仍能产生该现象？',assumptions:['替代条件可被明确描述','有可比较的反事实条件'],prediction:'排除原解释后，替代条件仍能产生预先定义的现象。',falsifier:'排除原解释后，现象不再出现。',kill:'假设无法在任何可观察条件下接受检验。',method:'明确反事实比较及其限制，先记录预期结果，再收集独立数据。'}
  ];
  const candidates=base.stages.hypothesize.candidates.map((c,i)=>({...c,statement:templates[i].statement,assumptions:templates[i].assumptions,predictions:[templates[i].prediction],falsifiers:[templates[i].falsifier],hard_kill_conditions:[templates[i].kill]}));
  base.seed={...base.seed,intent,concept_tokens:fragments};
  base.stages.encounter={intent,guidance:guidance[intent]};
  base.stages.connect.disclosure='纯本地模式：未检索档案、知识图谱或语义数据。下列片段仅来自输入，不是提取或验证的知识。';
  base.stages.explore.shared_concepts=fragments;
  base.stages.hypothesize={...base.stages.hypothesize,candidates,disclosure:'可编辑的确定性模板，未经模型推理，不是科学发现。'};
  base.stages.challenge.notes=candidates.map(c=>({candidate_id:c.id,challenge:'什么证据最能区分 '+c.id+' 与最强竞争解释？',confounder:'第三个因素可能同时影响主张和表面支持。',uncertainty:'置信度为固定教学占位值，尚无证据支持。'}));
  base.stages.experiment={...base.stages.experiment,proposals:candidates.map((c,i)=>({candidate_id:c.id,status:'PROPOSED',method:templates[i].method,success_signal:c.predictions[0],failure_signal:c.falsifiers[0],performed:false,reproducibility:'仅为未执行方案。实际实验须记录方法、数据与结果。'})),disclosure:'全部实验尚未执行。'};
  base.stages.evolve={...base.stages.evolve,next_steps:['将模板改写成与原问题相关的具体假设。','分别记录支持和反对的证据。','新证据出现后修订假设。'],disclosure:'仅在主动导出时保存草稿。'};
  base.disclaimer='本工具帮助组织探究过程，不产生科学权威、历史事实或确定性结论。';
  return base;
}
