import {compareHypotheses} from './lib/competing-hypotheses.js';
const t=h=>new Date(Date.UTC(2026,11,2,h)).toISOString();
const candidate=(id,expectedOutcome)=>({hypothesis:{id,generation:1,statement:'Fictional signal mechanism '+id,state:'LIVING',lockedAt:t(0),assumptions:[],falsifiers:['A separately declared decisive test']},predictions:[{testId:'signal',expectedOutcome},{testId:'control',expectedOutcome:'steady'}]});
const observation=(id,testId,outcome)=>({id,testId,outcome,rawReference:'fixture-'+id,summary:'Fictional observation',reviewerReference:'fictional reviewer',independentReviewAsserted:true,basis:'OBSERVATION',availableAt:t(1),reviewedAt:t(2)});
const host=document.getElementById('comparisonDemo');
if(host){
 const select=host.querySelector('select'),run=host.querySelector('button'),output=host.querySelector('[role=status]'),results=host.querySelector('ul');
 function render(){
  const mode=select.value;
  const observations=[observation('control','control','steady')];
  if(mode!=='missing')observations.unshift(observation('signal','signal',mode==='fall'?'fall':'rise'));
  const comparison=compareHypotheses({mode:'synthetic_fixture',protocolReference:'public fictional demonstration',lockedAt:t(0),reviewAt:t(3),candidates:[candidate('HYP-A','rise'),candidate('HYP-B','fall')],observations});
  results.replaceChildren();
  if(comparison.kind!=='comparison'){output.textContent='Comparison unavailable.';return;}
  output.textContent=(comparison.status==='incomplete_matched_plan'?'Incomplete matched plan':comparison.status==='no_discriminating_observation'?'No discriminating observation':'Completed matched comparison')+' · '+comparison.qualifiedTests+'/'+comparison.plannedTests+' qualified tests. '+comparison.contrasts.length+' discriminating observation(s).';
  const diagnostic=comparison.planDiagnostics;
  output.textContent+=' '+diagnostic.observedContrastPairs+'/'+diagnostic.totalPairs+' hypothesis pairs contrasted by qualified observations.';
  const next=diagnostic.nextTest;
  const planning=document.createElement('li');planning.className='obs-run comparison-planning';
  planning.textContent=next?'Next missing test: '+next.testId+' (could distinguish '+next.unresolvedPairsSplit+' unresolved pair(s) by declared predictions).':'No missing test can distinguish additional unresolved pairs in this plan.';
  for(const report of comparison.reports){const item=document.createElement('li');item.className='obs-run comparison-hypothesis';item.textContent=report.hypothesisId+': '+report.matches+' matches, '+report.mismatches+' mismatches';results.append(item);}
  results.append(planning);
 }
 run.addEventListener('click',render);select.addEventListener('change',render);render();
}
