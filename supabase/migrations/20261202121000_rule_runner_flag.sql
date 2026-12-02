-- The rule runners (timer, Run now) update a rule's counters directly; the
-- save check must not treat that as a person editing the rule (it reset the
-- run count). Runners set a transaction-local flag that the check skips on.
create or replace function private.rule_runner_on() returns void language sql set search_path = '' as $$
  select set_config('rohtrello.rule_runner', 'on', true);
$$;
revoke all on function private.rule_runner_on() from public;

do $$
declare v text;
begin
  select pg_get_functiondef('private.check_rule()'::regprocedure) into v;
  v := replace(v, 'if pg_trigger_depth() > 1 then return new; end if;',
                  'if pg_trigger_depth() > 1 or current_setting(''rohtrello.rule_runner'', true) = ''on'' then return new; end if;');
  execute v;
  select pg_get_functiondef('private.run_timed_rules()'::regprocedure) into v;
  v := replace(v, E'begin\n  -- scheduled', E'begin\n  perform private.rule_runner_on();\n  -- scheduled');
  execute v;
  select pg_get_functiondef('public.run_rule_now(uuid)'::regprocedure) into v;
  v := replace(v, E'begin\n  select * into r from public.automation_rules where id = p_rule;', E'begin\n  perform private.rule_runner_on();\n  select * into r from public.automation_rules where id = p_rule;');
  execute v;
end;
$$;
