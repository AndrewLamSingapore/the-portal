// Retired remote embedding transport. Existing persisted vectors are not
// read, relabeled or deleted. The owning graph ranker retains lexical retrieval.
export const nodeText=node=>[node.label,node.title,node.name,node.summary,node.description,node.type].filter(Boolean).join(' ');
export async function openAiEmbed(){throw new Error('External embeddings retired');}
export async function semanticScores(){
  return {scores:new Map(),status:{mode:'lexical_fallback',degraded:true,reason:'External embeddings retired; local lexical ranking is active',model:null}};
}
export function cosine(left,right){if(!left?.length||left.length!==right?.length)return 0;let dot=0,a=0,b=0;for(let index=0;index<left.length;index+=1){dot+=left[index]*right[index];a+=left[index]**2;b+=right[index]**2}return a&&b?dot/Math.sqrt(a*b):0;}
