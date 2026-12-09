-- Research-only disposable PostgreSQL contract. No hosted migration or public route.
-- Actor IDs are supplied ONLY by a trusted server adapter after authentication.
-- All fixture administration must acquire the scope row before changing its
-- authorization/receipt registry. Direct table access is reserved to the fixture owner.
create schema portal_memory_fixture;
revoke all on schema portal_memory_fixture from public;
create table portal_memory_fixture.scopes (
 scope_id text primary key, generation integer not null check(generation>=0),
 source_revision text not null, revision integer not null default 0 check(revision between 0 and 1000)
);
create table portal_memory_fixture.actors (
 scope_id text not null references portal_memory_fixture.scopes, actor_id uuid not null,
 active boolean not null, primary key(scope_id,actor_id)
);
create table portal_memory_fixture.reviewed_records (
 scope_id text not null references portal_memory_fixture.scopes, receipt_id text not null,
 generation integer not null check(generation>=0), source_revision text not null,
 test_id text not null, raw_ref text not null, reviewer_ref text not null,
 available_at timestamptz not null, reviewed_at timestamptz not null check(reviewed_at>=available_at),
 active boolean not null, primary key(scope_id,receipt_id)
);
create table portal_memory_fixture.events (
 scope_id text not null references portal_memory_fixture.scopes,
 sequence integer not null check(sequence>0), request_id uuid not null, actor_id uuid not null,
 expected_revision integer not null check(expected_revision=sequence-1),
 receipt_id text not null, record jsonb not null, admitted_at timestamptz not null,
 primary key(scope_id,sequence), unique(scope_id,request_id), unique(scope_id,receipt_id),
 foreign key(scope_id,receipt_id) references portal_memory_fixture.reviewed_records
);
create function portal_memory_fixture.record_payload(r portal_memory_fixture.reviewed_records)
returns jsonb language sql stable set search_path=pg_catalog,portal_memory_fixture as $$
 select jsonb_build_object('id',r.receipt_id,'scope',r.scope_id,'revision',r.generation,
 'sourceRevision',r.source_revision,'testId',r.test_id,'rawRef',r.raw_ref,
 'reviewerRef',r.reviewer_ref,'availableAt',r.available_at,'reviewedAt',r.reviewed_at,
 'kind','documented_test_failure')
$$;
create function portal_memory_fixture.admit(p_actor uuid,p_scope text,p_request uuid,p_expected integer,p_receipt text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,portal_memory_fixture as $$
declare s scopes%rowtype; r reviewed_records%rowtype; e events%rowtype;
 permitted boolean; payload jsonb; at_time timestamptz;
begin
 if p_actor is null or p_request is null or p_expected is null or p_expected<0 or
    p_scope is null or length(p_scope) not between 1 and 128 or
    p_receipt is null or length(p_receipt) not between 1 and 128 then
  return '{"kind":"unavailable","reason":"invalid_request"}';
 end if;
 select * into s from scopes where scope_id=p_scope for update;
 if not found then return '{"kind":"denied"}'; end if;
 select active into permitted from actors where scope_id=p_scope and actor_id=p_actor for update;
 if permitted is distinct from true then return '{"kind":"denied"}'; end if;
 select * into r from reviewed_records where scope_id=p_scope and receipt_id=p_receipt for update;
 at_time:=clock_timestamp();
 if not found or r.active is distinct from true or r.generation<>s.generation or
    r.source_revision<>s.source_revision or r.reviewed_at>at_time then
  return '{"kind":"unavailable","reason":"receipt_not_qualified"}';
 end if;
 payload:=record_payload(r);
 select * into e from events where scope_id=p_scope and request_id=p_request;
 if found then
  if e.actor_id<>p_actor or e.expected_revision<>p_expected or e.receipt_id<>p_receipt or e.record<>payload then
   return '{"kind":"conflict"}';
  end if;
  return jsonb_build_object('kind','replay','sequence',e.sequence,'receiptId',e.receipt_id);
 end if;
 if s.revision<>p_expected or s.revision>=1000 or
    exists(select 1 from events where scope_id=p_scope and receipt_id=p_receipt) then
  return '{"kind":"conflict"}';
 end if;
 if exists(select 1 from events where scope_id=p_scope and sequence=s.revision and admitted_at>at_time) then
  return '{"kind":"unavailable","reason":"clock_rollback"}';
 end if;
 insert into events(scope_id,sequence,request_id,actor_id,expected_revision,receipt_id,record,admitted_at)
 values(p_scope,s.revision+1,p_request,p_actor,p_expected,p_receipt,payload,at_time);
 update scopes set revision=s.revision+1 where scope_id=p_scope;
 return jsonb_build_object('kind','committed','sequence',s.revision+1,'receiptId',p_receipt);
end $$;
create function portal_memory_fixture.read_memory(p_actor uuid,p_scope text,p_generation integer,p_source text,p_cutoff timestamptz)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,portal_memory_fixture as $$
declare s scopes%rowtype; permitted boolean; at_time timestamptz; result jsonb;
begin
 if p_actor is null or p_scope is null or length(p_scope) not between 1 and 128 or
    p_generation is null or p_generation<0 or p_source is null or p_cutoff is null then return '{"kind":"unavailable"}'; end if;
 select * into s from scopes where scope_id=p_scope for share;
 if not found then return '{"kind":"denied"}'; end if;
 select active into permitted from actors where scope_id=p_scope and actor_id=p_actor for share;
 if permitted is distinct from true then return '{"kind":"denied"}'; end if;
 at_time:=clock_timestamp();
 if p_cutoff>at_time or exists(select 1 from events where scope_id=p_scope and sequence=s.revision and admitted_at>at_time) then
  return '{"kind":"unavailable"}';
 end if;
 if s.generation<>p_generation or s.source_revision<>p_source then return '{"kind":"synthetic_memory","records":[]}'; end if;
 -- Scope lock serializes fixture administration. Lock eligible receipt rows
 -- as well so direct concurrent revocation cannot change a selected row mid-read.
 with qualified as materialized (
  select e.sequence,e.record from events e join reviewed_records r
   on r.scope_id=e.scope_id and r.receipt_id=e.receipt_id
   where e.scope_id=p_scope and e.admitted_at<p_cutoff and r.reviewed_at<p_cutoff
   and r.active and r.generation=p_generation and r.source_revision=p_source
   and e.record=record_payload(r)
   order by e.sequence for share of r
 )
 select coalesce(jsonb_agg(record order by sequence),'[]'::jsonb) into result from qualified;
 return jsonb_build_object('kind','synthetic_memory','records',result);
end $$;
revoke all on all tables in schema portal_memory_fixture from public;
revoke all on all functions in schema portal_memory_fixture from public;
