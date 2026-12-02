-- REVIEW CANDIDATE ONLY. Not part of the live migration chain.
-- Run as the owner of a dedicated, isolated test database.
create schema portal_review_candidate;
revoke all on schema portal_review_candidate from public;
create table portal_review_candidate.streams (
 hypothesis_id text not null, generation integer not null check(generation>=0),
 revision integer not null default 0 check(revision>=0),
 hypothesis jsonb not null, last_review_at timestamptz,
 primary key(hypothesis_id,generation)
);
create table portal_review_candidate.receipts (
 hypothesis_id text not null, generation integer not null, revision integer not null check(revision>0),
 request_id uuid not null, expected_revision integer not null,
 request jsonb not null, result jsonb not null,
 primary key(hypothesis_id,generation,revision),
 unique(hypothesis_id,generation,request_id),
 foreign key(hypothesis_id,generation) references portal_review_candidate.streams(hypothesis_id,generation)
);
create function portal_review_candidate.append_review(p_id text,p_generation integer,p_expected integer,p_request_id uuid,p_request jsonb,p_result jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,portal_review_candidate as $$
declare s portal_review_candidate.streams%rowtype; r portal_review_candidate.receipts%rowtype; ts timestamptz; reply jsonb;
begin
 if p_id is null or length(p_id) not between 1 and 128 or p_generation is null or p_generation<0 or p_expected is null or p_expected<0 or p_request_id is null
 or jsonb_typeof(p_request) is distinct from 'object' or jsonb_typeof(p_result) is distinct from 'object'
 or p_request->>'mode' is distinct from 'synthetic_fixture'
 or p_result->>'kind' is distinct from 'review' or p_result->>'mode' is distinct from 'synthetic_fixture'
 or p_result->>'revision' is distinct from 'evidence-review-v0.1.0'
 or p_request#>>'{hypothesis,id}' is distinct from p_id
 or p_request#>>'{hypothesis,generation}' is distinct from p_generation::text
 or p_result->>'hypothesisId' is distinct from p_id or p_result->>'generation' is distinct from p_generation::text
 or p_request->>'reviewAt' is distinct from p_result->>'reviewAt' or p_result->>'reviewAt' is null
 or p_result->>'originalState' is distinct from p_request#>>'{hypothesis,state}'
 or p_result->>'protocolReference' is distinct from p_request->>'protocolReference'
 or length(p_request::text)>262144 or length(p_result::text)>262144 then
   raise exception 'invalid_review_receipt';
 end if;
 ts := (p_result->>'reviewAt')::timestamptz;
 insert into portal_review_candidate.streams(hypothesis_id,generation,hypothesis)
 values(p_id,p_generation,p_request->'hypothesis') on conflict do nothing;
 select * into s from portal_review_candidate.streams where hypothesis_id=p_id and generation=p_generation for update;
 select * into r from portal_review_candidate.receipts where hypothesis_id=p_id and generation=p_generation and request_id=p_request_id;
 if found then
   if r.request is distinct from p_request or r.expected_revision<>p_expected or r.result->'review' is distinct from p_result then raise exception 'conflicting_review_replay'; end if;
   return r.result;
 end if;
 if s.hypothesis is distinct from p_request->'hypothesis' then raise exception 'hypothesis_revision_conflict'; end if;
 if s.revision<>p_expected then raise exception 'stale_review_revision'; end if;
 if s.last_review_at is not null and ts<=s.last_review_at then raise exception 'nonascending_review_time'; end if;
 reply := jsonb_build_object('revision',s.revision+1,'request_id',p_request_id,'review',p_result);
 insert into portal_review_candidate.receipts values(p_id,p_generation,s.revision+1,p_request_id,p_expected,p_request,reply);
 update portal_review_candidate.streams set revision=s.revision+1,last_review_at=ts where hypothesis_id=p_id and generation=p_generation;
 return reply;
end $$;
revoke all on all tables in schema portal_review_candidate from public;
revoke all on all functions in schema portal_review_candidate from public;
