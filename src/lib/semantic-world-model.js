const TOKEN_RE = /[a-z0-9][a-z0-9_-]{2,}/g;
export const MIN_RELEVANCE_SCORE = 0.12;
export const SEMANTIC_FLOOR = 0.3;

export const ENTITY_TYPES = new Set(['person','project','objective','decision','experiment','evidence','claim','source','observation','hypothesis','asset','repository','capability','failure','lesson']);
export const EDGE_TYPES = new Set(['supports','contradicts','depends_on','derived_from','tested_by','owned_by','supersedes','failed_because','related_to','generated','validated_by']);

const tokens = (value='') => new Set(String(value).toLowerCase().match(TOKEN_RE) || []);
const jaccard = (a,b) => { let i=0; for(const x of a) if(b.has(x)) i++; const unionSize=a.size+b.size-i; return unionSize ? i/unionSize : 0; };

export function normalizeNode(node) {
  if (!node?.id) throw new Error('semantic node requires id');
  const type=String(node.type||'').toLowerCase();
  if(!ENTITY_TYPES.has(type)) throw new Error(`unsupported semantic node type: ${type}`);
  return {...node,type,provenance:Array.isArray(node.provenance)?node.provenance:[],evidence_level:node.evidence_level||'E0'};
}

export function normalizeEdge(edge) {
  if(!edge?.source || !edge?.target) throw new Error('semantic edge requires source and target');
  const type=String(edge.type||'').toLowerCase();
  if(!EDGE_TYPES.has(type)) throw new Error(`unsupported semantic edge type: ${type}`);
  return {...edge,type,provenance:Array.isArray(edge.provenance)?edge.provenance:[],evidence_level:edge.evidence_level||'E0'};
}

export function hybridSearch(query,nodes,{limit=12,semanticScorer}={}) {
  const q=tokens(query); const ranked=[];
  for(const raw of nodes||[]) {
    const node=normalizeNode(raw);
    const text=[node.label,node.title,node.name,node.summary,node.description,node.type].filter(Boolean).join(' ');
    const lexical=jaccard(q,tokens(text));
    const suppliedSemantic=typeof semanticScorer==='function' ? Number(semanticScorer(query,node)||0) : 0;
    const semanticRaw=Number.isFinite(suppliedSemantic) ? Math.max(0,Math.min(1,suppliedSemantic)) : 0;
    // Weak embedding similarity is not evidence of relevance. Ignore it so
    // unrelated records cannot pass a relevance threshold on noise alone.
    const semantic=semanticRaw >= SEMANTIC_FLOOR ? semanticRaw : 0;
    // A source trail improves the ranking of relevant matches. It cannot make
    // an unrelated node match a query on its own.
    if(lexical<=0 && semantic<=0) continue;
    const provenance=Math.min(node.provenance.length/3,1);
    const score=(lexical*.55)+(semantic*.35)+(provenance*.10);
    if(score>0) ranked.push({node,score,lexical,semantic,provenance});
  }
  return ranked.sort((a,b)=>b.score-a.score).slice(0,Math.max(1,Math.min(limit,50)));
}

export function aboveRelevanceThreshold(ranked, threshold = MIN_RELEVANCE_SCORE) {
  return (ranked || []).filter(item => item.score >= threshold);
}

export function contradictions(nodes,edges) {
  const byId=new Map((nodes||[]).map(n=>[n.id,normalizeNode(n)]));
  return (edges||[]).map(normalizeEdge).filter(e=>e.type==='contradicts').map(edge=>({edge,source:byId.get(edge.source)||null,target:byId.get(edge.target)||null}));
}

export function semanticSearch(query,nodes,limit=12) {
  return hybridSearch(query,nodes,{limit}).map(({node,score,lexical,semantic,provenance})=>({...node,semantic_score:score,grounding_score:Math.round(score*100),score_components:{lexical,semantic,provenance}}));
}

export function buildWorldModel({nodes=[],edges=[]}={}) {
  const normalizedNodes=nodes.map(normalizeNode);const normalizedEdges=edges.map(normalizeEdge);
  return {nodes:normalizedNodes,edges:normalizedEdges,contradictions:contradictions(normalizedNodes,normalizedEdges)};
}

export function expandGraphNeighborhood(ranked,graph,{limit=24}={}) {
  const seedIds=new Set(ranked.map(item=>item.node.id));const related=new Set(seedIds);
  for(const edge of graph.edges||[]){const from=edge.from??edge.source;const to=edge.to??edge.target;if(seedIds.has(from))related.add(to);if(seedIds.has(to))related.add(from);}
  const rank=new Map(ranked.map((item,index)=>[item.node.id,{...item,index}]));
  return (graph.nodes||[]).filter(node=>related.has(node.id)).sort((left,right)=>(rank.get(left.id)?.index??999)-(rank.get(right.id)?.index??999)).slice(0,Math.max(1,Math.min(Number(limit)||24,60))).map(node=>({node,match:rank.has(node.id),score:rank.get(node.id)?.score??0}));
}

// Shared relevance boundary for graph and guided discovery. Neighbors are
// context only and never become qualified search seeds merely by association.
export function qualifiedGraphSearch(query,nodes,graph,{limit=12,neighborLimit=24,semanticScorer}={}) {
  const raw=hybridSearch(query,nodes,{limit,semanticScorer});
  const ranked=aboveRelevanceThreshold(raw);
  const expanded=expandGraphNeighborhood(ranked,graph,{limit:neighborLimit});
  return {rawCount:raw.length,ranked,expanded,abstained:ranked.length===0};
}
