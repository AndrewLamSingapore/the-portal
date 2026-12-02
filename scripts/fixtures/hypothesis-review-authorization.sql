-- Disposable integration fixture only. No hosted migration.
create table portal_review_candidate.review_sources (
 review_id text primary key, source_revision text not null, input jsonb not null
);
create table portal_review_candidate.reviewers (
 review_id text not null references portal_review_candidate.review_sources, actor_id uuid not null,
 active boolean not null, primary key(review_id,actor_id)
);
create table portal_review_candidate.authorized_receipts (
 review_id text not null references portal_review_candidate.review_sources,
 request_id uuid not null, actor_id uuid not null, expected_revision integer not null, receipt jsonb not null,
 primary key(review_id,request_id)
);
create function portal_review_candidate.load_authorized(p_actor uuid,p_review text,p_request uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,portal_review_candidate as $$
declare s review_sources%rowtype; r authorized_receipts%rowtype; n integer;
begin
 select * into s from review_sources where review_id=p_review;
 if not found or not exists(select 1 from reviewers where review_id=p_review and actor_id=p_actor and active) then return null; end if;
 select coalesce((select revision from streams where hypothesis_id=s.input#>>'{hypothesis,id}' and generation=(s.input#>>'{hypothesis,generation}')::integer),0) into n;
 select * into r from authorized_receipts where review_id=p_review and request_id=p_request;
 return jsonb_build_object('actorId',p_actor,'reviewId',p_review,'allowed',true,'sourceRevision',s.source_revision,'currentRevision',n,'input',s.input,
 'replay',case when r.request_id is not null then jsonb_build_object('actorId',r.actor_id,'reviewId',p_review,'requestId',r.request_id,'expectedRevision',r.expected_revision,'receipt',r.receipt) else null end);
end $$;
create function portal_review_candidate.commit_authorized(p_actor uuid,p_review text,p_request uuid,p_expected integer,p_source text,p_input jsonb,p_result jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,portal_review_candidate as $$
declare s review_sources%rowtype; r authorized_receipts%rowtype; receipt jsonb; permitted boolean;
begin
 select * into s from review_sources where review_id=p_review for update;
 if not found then return '{"kind":"denied"}'; end if;
 select active into permitted from reviewers where review_id=p_review and actor_id=p_actor for update;
 if permitted is distinct from true then return '{"kind":"denied"}'; end if;
 select * into r from authorized_receipts where review_id=p_review and request_id=p_request;
 if found then
   if r.actor_id<>p_actor or r.expected_revision<>p_expected then return '{"kind":"conflict"}'; end if;
   return jsonb_build_object('kind','committed','receipt',r.receipt);
 end if;
 if s.source_revision is distinct from p_source or s.input is distinct from p_input then return '{"kind":"conflict"}'; end if;
 begin
   receipt:=portal_review_candidate.append_review(s.input#>>'{hypothesis,id}',(s.input#>>'{hypothesis,generation}')::integer,p_expected,p_request,s.input,p_result);
 exception when raise_exception then
   if sqlerrm in ('stale_review_revision','hypothesis_revision_conflict','nonascending_review_time','conflicting_review_replay') then return '{"kind":"conflict"}'; end if;
   raise;
 end;
 insert into authorized_receipts values(p_review,p_request,p_actor,p_expected,receipt);
 return jsonb_build_object('kind','committed','receipt',receipt);
end $$;
revoke all on all tables in schema portal_review_candidate from public;
revoke all on all functions in schema portal_review_candidate from public;
