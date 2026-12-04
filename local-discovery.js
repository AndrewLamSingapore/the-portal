import { normalizeSeed, buildBriefing } from './lib/discovery-studio.js';
import { buildLocalArtifact } from './lib/local-artifact.js';

export function localDiscovery(entry) {
  return buildBriefing({
    query: normalizeSeed(entry),
    semanticStatus: { mode: 'local_no_retrieval', degraded: true, reason: 'No network or archive retrieval in this mode.' }
  });
}

if (typeof document !== 'undefined') {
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
      const b = localDiscovery(form.elements.seed.value);
      status.textContent = 'Local calculation completed. Model calls: ' + b.safety.model_calls + '. Archive matches: ' + b.grounding.matched_nodes + '.';
      append(results, 'h2', '1 · Encounter');
      append(results, 'p', b.stages.encounter.intent + ' — ' + b.stages.encounter.guidance);
      append(results, 'h2', '2 · Connect / 3 · Explore');
      append(results, 'p', b.stages.connect.disclosure);
      append(results, 'p', 'Entry-derived terms: ' + (b.stages.explore.shared_concepts.join(', ') || 'None identified'));
      append(results, 'h2', '4 · Hypothesize / 5 · Challenge / 6 · Experiment');
      b.stages.hypothesize.candidates.forEach((candidate, i) => {
        const section = document.createElement('article');
        results.append(section);
        append(section, 'h3', candidate.id + ' · ' + candidate.epistemic_class);
        append(section, 'p', candidate.statement);
        append(section, 'p', 'Prediction: ' + candidate.predictions[0]);
        append(section, 'p', 'Falsifier: ' + candidate.falsifiers[0]);
        append(section, 'p', 'Challenge: ' + b.stages.challenge.notes[i].challenge);
        append(section, 'p', 'Proposed experiment: ' + b.stages.experiment.proposals[i].method);
      });
      append(results, 'h2', '7 · Evolve');
      b.stages.evolve.next_steps.forEach(step => append(results, 'p', step));
      append(results, 'p', b.disclaimer);
      draft = buildLocalArtifact(form.elements.seed.value);
      exportButton.disabled = false;
    } catch (error) { status.textContent = error.message; }
  });
}
