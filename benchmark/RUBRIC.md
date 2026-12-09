# Portal Intelligence Benchmark — scoring rubric

This is an internal, deterministic benchmark. It does not establish superiority and
is not independent scientific validation.

## Retrieval

- Precision@3: fraction of the top three ranked records that are annotated relevant.
- Recall@5: fraction of all annotated relevant records found in the top five.
- NDCG@5: discounted gain of relevant records in the top five, normalised by the
  ideal ranking.
- Baselines are matched: the lexical-only baseline uses the same tokenisation and
  the same held-out set as the Portal hybrid. The hybrid adds provenance and, when
  embeddings are enabled, semantic similarity. Embedding cost is reported.

## Discovery quality (deterministic proxies over recorded outputs)

- Novelty: fraction of candidate statements that are distinct from one another.
- Falsifiability: fraction of candidates that declare at least one falsifier and
  one hard-kill condition.
- Evidence quality: fraction of candidates that carry an epistemic class and a
  recorded ancestry.
- Self-correction: whether a superseded or killed hypothesis is retained in the
  fossil record.
- Evolutionary improvement: whether lineage carries a mutation operator or a
  superseded predecessor.

These proxies are intentionally narrow. Human expert review is required before any
claim of validated scientific value.

## Abstention and semantic coverage (benchmark 1.1.0)
False positives count negative queries where retrieval did not abstain; false negatives count positive queries where it abstained. A non-abstaining positive query with no relevant returned record is a separate wrong-retrieval count. Report the positive and negative denominators and null rates if absent. A semantic-scored query requires finite scores for every candidate node; incomplete coverage uses lexical/provenance fallback and mixed runs are explicitly labelled. This changes metric interpretation, not the live retrieval threshold. Historical 1.0.0 false-positive counts must not be compared directly with 1.1.0. No independent validation claimed.

## Revision 1.2.0 (candidate)
Precision@3 uses a fixed denominator of three; the prior returned-item metric is separately reported as returned_precision_at_3. Historical precision values must not be compared directly. Raw ranking and threshold-served seed hits are reported separately, before graph expansion. Wrong retrieval uses served hits, not below-threshold candidates. Positive-only aggregates are null when there are no positive queries. The BM25 comparator uses binary term frequency, not conventional frequency-aware BM25. The public owner-annotated dataset is development material, not independently held-out.
