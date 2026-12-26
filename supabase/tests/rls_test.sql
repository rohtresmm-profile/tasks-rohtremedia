-- Rohtrello · access-rule tests (phase 2, admin panel, phases 3 and 4, sharing, phase 7 API)
--
-- Run it in the Supabase SQL editor AFTER both migrations are applied.
-- It creates throwaway users and boards, checks what each role can do, and
-- ENDS BY RAISING AN EXCEPTION that carries the results. The exception rolls
-- everything back, so nothing is left behind.
-- Success looks like:  ERROR: RLS TEST RESULTS: N passed, 0 failed (...)
-- (Pattern from rohtre-vault/supabase/tests/rls_test.sql.)

do $test$
declare
  u_owner   uuid := gen_random_uuid();
  u_manager uuid := gen_random_uuid();
  u_editor  uuid := gen_random_uuid();
  u_client  uuid := gen_random_uuid();
  u_other   uuid := gen_random_uuid();   -- editor on board B only
  b_a uuid; b_b uuid; l_a uuid; l_b uuid; c_a uuid; l_done uuid; l_ready uuid; c_new public.cards; c_new2 public.cards; missing text[]; v_code text; lab_a uuid; lab_b uuid; c_copy public.cards; v_num int; cl_a uuid; f_drop uuid; f_opt uuid; f_txt uuid; cm_a uuid;
  n int; ok boolean; w_t uuid; v_hook uuid;
  names text[] := '{}'; oks boolean[] := '{}';
  report text := ''; passed int := 0; failed int := 0; i int;
begin
  -- ------------------------------------------------------------ invite-only logins
  begin
    insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zz-stranger@test.local', now(), now());
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a login for an email not on the allowlist is refused'); oks := array_append(oks, ok);

  -- ------------------------------------------------------------ fixtures (as postgres)
  insert into public.login_allowlist (email) values
    ('zz-owner@test.local'), ('zz-manager@test.local'), ('zz-editor@test.local'),
    ('zz-client@test.local'), ('zz-other@test.local');
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
         email, jsonb_build_object('name', nm), now(), now()
  from (values (u_owner,   'zz-owner@test.local',   'Zz Owner'),
               (u_manager, 'zz-manager@test.local', 'Zz Manager'),
               (u_editor,  'zz-editor@test.local',  'Zz Editor'),
               (u_client,  'zz-client@test.local',  'Zz Client'),
               (u_other,   'zz-other@test.local',   'Zz Other')) as v (id, email, nm);

  select count(*) into n from public.profiles where id in (u_owner, u_manager, u_editor, u_client, u_other) and name like 'Zz %';
  names := array_append(names, format('new logins get a profile with their name (got %s, want 5)', n)); oks := array_append(oks, n = 5);

  update public.profiles set is_owner = true where id = u_owner;

  -- no built-in workspaces since 2026-12-19: the test boards get their own (rolled back with the rest)
  insert into public.workspaces (name, kind, created_by) values ('Zz Workspace', 'team', u_owner) returning id into w_t;
  insert into public.boards (name, code, workspace_id) values ('Zz Board A', 'ZZA', w_t) returning id into b_a;
  insert into public.boards (name, code, workspace_id) values ('Zz Board B', 'ZZB', w_t) returning id into b_b;
  insert into public.lists (board_id, name, position) values (b_a, 'To do', 1) returning id into l_a;
  insert into public.lists (board_id, name, position) values (b_b, 'To do', 1) returning id into l_b;
  insert into public.board_members values
    (b_a, u_manager, 'manager', now()), (b_a, u_editor, 'editor', now()),
    (b_a, u_client, 'client', now()),   (b_b, u_other, 'editor', now());
  insert into public.cards (board_id, list_id, number, position, title_a) values (b_a, l_a, 1, 1, 'Zz card') returning id into c_a;

  -- ------------------------------------------------------------ anon
  execute 'set local role anon';
  begin perform 1 from public.boards limit 1; ok := false;
  exception when insufficient_privilege then ok := true; end;
  execute 'reset role';
  names := array_append(names, 'anon cannot read boards'); oks := array_append(oks, ok);

  -- ------------------------------------------------------------ owner
  perform set_config('request.jwt.claims', json_build_object('sub', u_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.boards where id in (b_a, b_b);
  names := array_append(names, format('owner sees every board (got %s, want 2)', n)); oks := array_append(oks, n = 2);
  begin insert into public.board_members values (b_b, u_manager, 'manager', now()); ok := true;
  exception when insufficient_privilege then ok := false; end;
  names := array_append(names, 'owner can add a manager'); oks := array_append(oks, ok);
  delete from public.board_members where board_id = b_b and user_id = u_manager;
  execute 'reset role';

  -- ------------------------------------------------------------ manager (board A)
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.boards where id in (b_a, b_b);
  names := array_append(names, format('manager sees only their board (got %s, want 1)', n)); oks := array_append(oks, n = 1);
  begin insert into public.lists (board_id, name, position) values (b_a, 'Zz Editing', 2); ok := true;
  exception when insufficient_privilege then ok := false; end;
  names := array_append(names, 'manager can add a list on their board'); oks := array_append(oks, ok);
  begin insert into public.board_members values (b_a, u_other, 'editor', now()); ok := true;
  exception when insufficient_privilege then ok := false; end;
  names := array_append(names, 'manager can add an editor to their board'); oks := array_append(oks, ok);
  delete from public.board_members where board_id = b_a and user_id = u_other;
  get diagnostics n = row_count;
  names := array_append(names, 'manager can remove an editor from their board'); oks := array_append(oks, n = 1);
  begin insert into public.board_members values (b_a, u_owner, 'manager', now()); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'manager cannot add another manager'); oks := array_append(oks, ok);
  -- the old row passes USING (editor), the new row fails WITH CHECK (manager): Postgres raises an error
  begin
    update public.board_members set role = 'manager' where board_id = b_a and user_id = u_editor;
    get diagnostics n = row_count; ok := (n = 0);
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'manager cannot promote an editor to manager'); oks := array_append(oks, ok);
  begin insert into public.boards (name, code, workspace_id) values ('Zz new', 'ZZN', w_t); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'manager cannot create a board'); oks := array_append(oks, ok);
  delete from public.boards where id = b_a;
  get diagnostics n = row_count;
  names := array_append(names, 'manager cannot delete a board'); oks := array_append(oks, n = 0);
  execute 'reset role';

  -- ------------------------------------------------------------ editor (board A)
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.cards where id = c_a;
  names := array_append(names, 'editor sees cards on their board'); oks := array_append(oks, n = 1);
  begin insert into public.cards (board_id, list_id, number, position) values (b_a, l_a, 2, 2); ok := true;
  exception when insufficient_privilege then ok := false; end;
  names := array_append(names, 'editor can create a card on their board'); oks := array_append(oks, ok);
  begin insert into public.cards (board_id, list_id, number, position) values (b_b, l_b, 1, 1); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'editor cannot create a card on another board'); oks := array_append(oks, ok);
  begin insert into public.lists (board_id, name, position) values (b_a, 'Zz nope', 9); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'editor cannot add a list'); oks := array_append(oks, ok);
  begin insert into public.board_members values (b_a, u_other, 'client', now()); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'editor cannot add members'); oks := array_append(oks, ok);
  begin update public.profiles set is_owner = true where id = u_editor; ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can make themselves owner'); oks := array_append(oks, ok);
  update public.profiles set name = 'Zz Editor Renamed' where id = u_editor;
  get diagnostics n = row_count;
  names := array_append(names, 'a user can change their own name'); oks := array_append(oks, n = 1);
  update public.profiles set name = 'hacked' where id = u_manager;
  get diagnostics n = row_count;
  names := array_append(names, 'a user cannot change someone else''s name'); oks := array_append(oks, n = 0);
  select count(*) into n from public.profiles where id = u_other;
  names := array_append(names, 'editor cannot see people from other boards'); oks := array_append(oks, n = 0);
  select count(*) into n from public.profiles where id = u_manager;
  names := array_append(names, 'editor can see people on the same board'); oks := array_append(oks, n = 1);
  begin insert into public.activity (board_id, card_id, actor_id, action) values (b_a, c_a, u_manager, 'zz.fake'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'activity cannot be written in someone else''s name'); oks := array_append(oks, ok);
  insert into public.activity (board_id, card_id, actor_id, action) values (b_a, c_a, u_editor, 'zz.test');
  begin update public.activity set action = 'zz.changed' where board_id = b_a; ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'activity cannot be changed'); oks := array_append(oks, ok);
  execute 'reset role';

  -- ------------------------------------------------------------ client (board A)
  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.cards where id = c_a;
  names := array_append(names, 'client can read cards on their board'); oks := array_append(oks, n = 1);
  begin insert into public.cards (board_id, list_id, number, position) values (b_a, l_a, 3, 3); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'client cannot create cards'); oks := array_append(oks, ok);
  update public.cards set title_a = 'Zz client edit' where id = c_a;
  get diagnostics n = row_count;
  names := array_append(names, 'client cannot edit cards'); oks := array_append(oks, n = 0);
  execute 'reset role';

  -- ------------------------------------------------------------ other editor (board B only)
  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.cards where board_id = b_a;
  names := array_append(names, 'a board B member sees nothing on board A'); oks := array_append(oks, n = 0);
  select count(*) into n from public.activity where board_id = b_a;
  names := array_append(names, 'a board B member sees no board A activity'); oks := array_append(oks, n = 0);
  execute 'reset role';

  -- ------------------------------------------------------------ phase 3: numbering and moves
  insert into public.lists (board_id, name, kind, position) values (b_a, 'Published', 'done', 9) returning id into l_done;
  update public.boards set next_card_number = 100 where id = b_a;   -- low numbers are used above

  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  c_new := public.create_card(l_a, 'Zz numbered');
  c_new2 := public.create_card(l_a, 'Zz numbered two');
  names := array_append(names, format('cards get the next numbers (got %s and %s, want 100 and 101)', c_new.number, c_new2.number));
  oks := array_append(oks, c_new.number = 100 and c_new2.number = 101);
  begin perform public.create_card(l_done, 'Zz into done'); ok := false;
  exception when invalid_parameter_value then ok := true; end;
  names := array_append(names, 'new cards cannot start in the Done list'); oks := array_append(oks, ok);
  begin perform public.create_card(l_b, 'Zz other board'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'editor cannot add cards on a board they are not on'); oks := array_append(oks, ok);
  begin perform public.move_card(c_new.id, l_done, 1); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'editor cannot move a card into the Done list'); oks := array_append(oks, ok);
  perform public.move_card(c_new.id, l_a, 0.5);
  select count(*) into n from public.activity where card_id = c_new.id and action = 'card.create';
  names := array_append(names, 'creating a card writes an activity row'); oks := array_append(oks, n = 1);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.move_card(c_new.id, l_done, 1);
  select count(*) into n from public.cards where id = c_new.id and list_id = l_done;
  names := array_append(names, 'manager can move a card into the Done list'); oks := array_append(oks, n = 1);
  select count(*) into n from public.activity where card_id = c_new.id and action = 'card.move';
  names := array_append(names, 'moving a card to another list writes an activity row'); oks := array_append(oks, n = 1);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.create_card(l_a, 'Zz client card'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'client cannot add cards'); oks := array_append(oks, ok);
  begin perform public.move_card(c_a, l_a, 7); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'client cannot move cards'); oks := array_append(oks, ok);
  execute 'reset role';

  -- ------------------------------------------------------------ phase 4: links and the Ready gate
  insert into public.lists (board_id, name, kind, position) values (b_a, 'Ready to publish', 'ready', 8) returning id into l_ready;
  begin update public.cards set final_render_url = 'https://f.io/abc' where id = c_a; ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'a too-short Frame.io link is refused'); oks := array_append(oks, ok);
  begin update public.cards set final_render_url = 'https://vimeo.com/123456' where id = c_a; ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'a non-Frame.io render link is refused'); oks := array_append(oks, ok);
  update public.cards set final_render_url = 'https://f.io/rAblpNlu' where id = c_a;
  update public.cards set final_render_url = 'https://next.frame.io/share/a3e7ef3a-48ec-45fa-a76f-809d9b5f868e' where id = c_a;
  names := array_append(names, 'both real Frame.io link forms are accepted'); oks := array_append(oks, true);
  begin update public.cards set published_url = 'https://youtube.com/@channel' where id = c_a; ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'a published link must be a YouTube video'); oks := array_append(oks, ok);
  begin update public.cards set title_chosen = 'c', title_c = null where id = c_a; ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'the chosen title must be filled in'); oks := array_append(oks, ok);

  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.move_card(c_a, l_ready, 1); ok := false;
  exception when raise_exception then ok := sqlerrm like 'Not ready to publish yet.%'; end;
  names := array_append(names, 'an incomplete card cannot enter the Ready list'); oks := array_append(oks, ok);
  missing := public.card_missing(c_a);
  names := array_append(names, format('card_missing lists what is missing (%s)', array_to_string(missing, ', ')));
  oks := array_append(oks, missing = array['chosen title', 'chosen thumbnail', 'description', 'copyright screenshot']);
  execute 'reset role';

  update public.cards set description = 'Zz description', thumbnail_chosen = 'a', title_chosen = 'a' where id = c_a;
  insert into public.attachments (card_id, slot, storage_key, mime, bytes) values
    (c_a, 'thumb_a', format('boards/%s/cards/%s/thumb_a/zztest.png', b_a, c_a), 'image/png', 100),
    (c_a, 'copyright', format('boards/%s/cards/%s/copyright/zztest.png', b_a, c_a), 'image/png', 100);
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.move_card(c_a, l_ready, 1);
  select count(*) into n from public.cards where id = c_a and list_id = l_ready;
  names := array_append(names, 'a complete card can enter the Ready list'); oks := array_append(oks, n = 1);
  begin update public.cards set description = null where id = c_a; ok := false;
  exception when raise_exception then ok := true; end;
  names := array_append(names, 'a card in Ready cannot lose a required section'); oks := array_append(oks, ok);
  execute 'reset role';

  -- ------------------------------------------------------------ sharing: invite links
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.board_links (board_id, token, role, created_by) values (b_a, 'ZzTestToken0123456789abcdefGHIJK', 'editor', u_manager);
  begin update public.board_links set role = 'manager' where board_id = b_a; ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'an invite link can never give the manager role'); oks := array_append(oks, ok);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.board_links where board_id = b_a;
  names := array_append(names, 'a client cannot see the invite link'); oks := array_append(oks, n = 0);
  begin perform 1 from public.board_invites limit 1; ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'pending board invites are server only'); oks := array_append(oks, ok);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.board_link_info('ZzTestToken0123456789abcdefGHIJK') where board_code = 'ZZA' and not already_member;
  names := array_append(names, 'the join page can read what a link points to'); oks := array_append(oks, n = 1);
  v_code := public.join_board_by_link('ZzTestToken0123456789abcdefGHIJK');
  select count(*) into n from public.board_members where board_id = b_a and user_id = u_other and role = 'editor';
  names := array_append(names, format('joining by link adds the person with the link role (board %s)', v_code)); oks := array_append(oks, n = 1 and v_code = 'ZZA');
  begin perform public.join_board_by_link('ZzWrongToken0123456789abcdefGHIJ'); ok := false;
  exception when no_data_found then ok := true; end;
  names := array_append(names, 'a wrong link token is refused'); oks := array_append(oks, ok);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.join_board_by_link('ZzTestToken0123456789abcdefGHIJK');
  select count(*) into n from public.board_members where board_id = b_a and user_id = u_manager and role = 'manager';
  names := array_append(names, 'joining by link never lowers an existing role'); oks := array_append(oks, n = 1);
  execute 'reset role';

  -- ------------------------------------------------------------ 4.5A: stars and recent visits are private
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.board_stars (user_id, board_id) values (u_editor, b_a);
  insert into public.board_visits (user_id, board_id) values (u_editor, b_a);
  begin insert into public.board_stars (user_id, board_id) values (u_editor, b_b); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can star a board they cannot open'); oks := array_append(oks, ok);
  begin insert into public.board_stars (user_id, board_id) values (u_manager, b_a); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can star a board for someone else'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.board_stars where user_id = u_editor;
  select n + count(*) into n from public.board_visits where user_id = u_editor;
  names := array_append(names, 'stars and recent visits are private to each person'); oks := array_append(oks, n = 0);
  execute 'reset role';

  -- ------------------------------------------------------------ 4.7A: labels palette, colourblind mode
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.board_labels (board_id, name, color) values (b_a, 'Zz dark', 'blue_dark');
  insert into public.board_labels (board_id, name, color) values (b_a, 'Zz plain', 'none');
  select count(*) into n from public.board_labels where board_id = b_a and name like 'Zz %';
  names := array_append(names, 'an editor can use the 30-colour palette and titled labels without colour'); oks := array_append(oks, n = 2);
  begin insert into public.board_labels (board_id, name, color) values (b_a, '', 'none'); ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'a label needs a title or a colour'); oks := array_append(oks, ok);
  update public.profiles set label_patterns = true where id = u_editor;
  update public.profiles set label_patterns = true where id = u_client;   -- someone else's row: no effect
  execute 'reset role';
  select count(*) into n from public.profiles where (id = u_editor and label_patterns) or (id = u_client and not label_patterns);
  names := array_append(names, 'each person changes only their own colourblind setting'); oks := array_append(oks, n = 2);
  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into public.board_labels (board_id, name, color) values (b_a, 'Zz client', 'green'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a client cannot create labels'); oks := array_append(oks, ok);
  execute 'reset role';

  -- ------------------------------------------------------------ 4.6: links, scripts, checklists
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.card_links (card_id, kind, title, url) values (c_new2.id, 'short', 'Zz short', 'https://f.io/rAblpNlu');
  insert into public.card_links (card_id, kind, title, url) values (c_new2.id, 'video', 'Zz yt', 'https://www.youtube.com/watch?v=abcdefghijk');
  begin insert into public.card_links (card_id, kind, title, url) values (c_new2.id, 'link', 'Zz', 'javascript:alert(1)'); ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'attachment links must be web addresses'); oks := array_append(oks, ok);
  insert into public.script_versions (card_id, body, source) values (c_new2.id, 'Zz script text', 'paste');
  insert into public.checklists (card_id, title) values (c_new2.id, 'Zz list') returning id into cl_a;
  insert into public.checklist_items (checklist_id, text, assignee_id) values (cl_a, 'Zz item', u_client);
  select count(*) into n from public.checklist_items where checklist_id = cl_a;
  names := array_append(names, 'an editor can add a checklist item assigned to a board member'); oks := array_append(oks, n = 1);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.script_versions where card_id = c_new2.id;
  names := array_append(names, 'a client can read scripts on their board'); oks := array_append(oks, n = 1);
  begin insert into public.checklist_items (checklist_id, text) values (cl_a, 'Zz client item'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a client cannot add checklist items'); oks := array_append(oks, ok);
  begin insert into public.card_links (card_id, kind, url) values (c_new2.id, 'video', 'https://f.io/rAblpNlu'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a client cannot add video links'); oks := array_append(oks, ok);
  execute 'reset role';

  -- ------------------------------------------------------------ 4.7B: custom fields
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into public.custom_fields (board_id, name, type) values (b_a, 'Zz editor field', 'text'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'an editor cannot define custom fields'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.custom_fields (board_id, name, type, show_on_front) values (b_a, 'Zz Priority', 'dropdown', true) returning id into f_drop;
  insert into public.custom_field_options (field_id, name, color) values (f_drop, 'Zz High', 'orange_dark') returning id into f_opt;
  insert into public.custom_fields (board_id, name, type) values (b_a, 'Zz Notes', 'text') returning id into f_txt;
  select count(*) into n from public.custom_fields where board_id = b_a and name like 'Zz %';
  names := array_append(names, 'a manager can add fields and dropdown options'); oks := array_append(oks, n = 2);
  begin insert into public.custom_field_options (field_id, name) values (f_txt, 'Zz nope'); ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'only dropdown fields have options'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.card_field_values (card_id, field_id, option_id) values (c_new2.id, f_drop, f_opt);
  select count(*) into n from public.activity where card_id = c_new2.id and action = 'card.field' and data->>'to' = 'Zz High';
  names := array_append(names, 'an editor sets a field value and it is logged with the new value'); oks := array_append(oks, n = 1);
  begin insert into public.card_field_values (card_id, field_id, value_number) values (c_new2.id, f_txt, 3); ok := false;
  exception when check_violation then ok := true; end;
  names := array_append(names, 'a value must fit the field type'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.card_field_values where card_id = c_new2.id;
  names := array_append(names, 'a client can read field values'); oks := array_append(oks, n = 1);
  begin insert into public.card_field_values (card_id, field_id, value_text) values (c_new2.id, f_txt, 'Zz client'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a client cannot set field values'); oks := array_append(oks, ok);
  execute 'reset role';

  -- ------------------------------------------------------------ 4.7C: comments and card activity
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.comments (card_id, author_id, body) values (c_new2.id, u_editor, 'Zz comment') returning id into cm_a;
  select count(*) into n from public.activity where card_id = c_new2.id and action = 'card.comment' and not (data ? 'body');
  names := array_append(names, 'an editor can comment; activity notes it without the text'); oks := array_append(oks, n = 1);
  update public.cards set description = 'Zz description' where id = c_new2.id;
  select count(*) into n from public.activity where card_id = c_new2.id and action = 'card.description';
  names := array_append(names, 'editing the description is logged by the database'); oks := array_append(oks, n = 1);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.comments where card_id = c_new2.id;
  names := array_append(names, 'a client can read comments'); oks := array_append(oks, n = 1);
  begin insert into public.comments (card_id, author_id, body) values (c_new2.id, u_client, 'Zz client comment'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a client cannot comment'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.comments set body = 'Zz changed by manager' where id = cm_a;
  execute 'reset role';
  select count(*) into n from public.comments where id = cm_a and body = 'Zz comment';
  names := array_append(names, 'only the author can edit a comment'); oks := array_append(oks, n = 1);
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  delete from public.comments where id = cm_a;
  execute 'reset role';
  select count(*) into n from public.comments where id = cm_a;
  names := array_append(names, 'a manager can delete any comment on the board'); oks := array_append(oks, n = 0);

  -- ------------------------------------------------------------ 4.5B/C/D: labels, members, copy, move, inbox
  insert into public.board_labels (board_id, name, color) values (b_b, 'Zz other board', 'blue') returning id into lab_b;
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.board_labels (board_id, name, color) values (b_a, 'Zz label', 'green') returning id into lab_a;
  insert into public.card_labels (card_id, label_id) values (c_new2.id, lab_a);
  begin insert into public.card_labels (card_id, label_id) values (c_new2.id, lab_b); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a label of another board cannot go on a card'); oks := array_append(oks, ok);
  insert into public.card_members (card_id, user_id) values (c_new2.id, u_client);
  select count(*) into n from public.card_members where card_id = c_new2.id;
  names := array_append(names, 'an editor can put a board member on a card'); oks := array_append(oks, n = 1);
  c_copy := public.copy_card(c_new2.id, l_a, 'Zz copy');
  select count(*) into n from public.card_labels where card_id = c_copy.id;
  names := array_append(names, format('a copy gets a new number and keeps labels on the same board (number %s)', c_copy.number));
  oks := array_append(oks, c_copy.number = 102 and n = 1 and c_copy.title_a = 'Zz copy');
  insert into public.inbox_items (title) values ('Zz private note');
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.inbox_items;
  names := array_append(names, 'an inbox is private to its owner'); oks := array_append(oks, n = 0);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.copy_card(c_new2.id, l_a, null); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a client cannot copy cards'); oks := array_append(oks, ok);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_num := public.move_card_to_board(c_copy.id, l_b, 1);
  execute 'reset role';
  select count(*) into n from public.cards where id = c_copy.id and board_id = b_b and number = v_num;
  names := array_append(names, format('moving a card to another board gives it that board''s next number (%s)', v_num));
  oks := array_append(oks, n = 1 and v_num = 1);
  select count(*) into n from public.card_labels where card_id = c_copy.id;
  names := array_append(names, 'a card moved to another board drops the old board''s labels'); oks := array_append(oks, n = 0);

  -- ------------------------------------------------------------ admin panel
  insert into public.admin_audit (actor_id, action, target_label) values (u_owner, 'user.suspend', 'zz');
  -- an editor cannot read the audit log
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.admin_audit;
  names := array_append(names, 'a non-admin sees no audit log'); oks := array_append(oks, n = 0);
  begin insert into public.admin_audit (action) values ('user.fake'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can write the audit log through the API'); oks := array_append(oks, ok);
  execute 'reset role';
  -- the admin can read it
  perform set_config('request.jwt.claims', json_build_object('sub', u_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.admin_audit where target_label = 'zz';
  names := array_append(names, 'an admin can read the audit log'); oks := array_append(oks, n = 1);
  execute 'reset role';
  -- Phase 7: API keys, webhooks and their functions are server-only (secret key)
  insert into public.api_keys (name, prefix, key_hash, owner_id) values ('zz', 'rtk_zz', 'zz-hash', u_owner);
  insert into public.webhooks (name, url, secret, events, active) values ('zz', 'https://example.com/hook', 'whsec_zz', array['card.created'], false);
  perform set_config('request.jwt.claims', json_build_object('sub', u_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin select count(*) into n from public.api_keys; ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'even an admin cannot read API keys through the API'); oks := array_append(oks, ok);
  begin select count(*) into n from public.webhooks; ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can read webhook secrets through the API'); oks := array_append(oks, ok);
  begin select count(*) into n from public.webhook_deliveries; ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can read the webhook delivery log through the API'); oks := array_append(oks, ok);
  begin perform public.api_card(u_owner, 'patch', c_a, '{}'::jsonb); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'signed-in people cannot call the API write function'); oks := array_append(oks, ok);
  begin perform public.webhook_test(gen_random_uuid()); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'signed-in people cannot send webhook tests'); oks := array_append(oks, ok);
  execute 'reset role';
  execute 'set local role anon';
  begin perform public.api_hit(gen_random_uuid(), 1); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'visitors cannot touch API rate counters'); oks := array_append(oks, ok);
  execute 'reset role';
  -- ------------------------------------------------------------ Power-Ups (2026-12-23)
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.set_powerup(b_a, 'calendar', true); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'an editor cannot switch Power-Ups on'); oks := array_append(oks, ok);
  begin perform public.powerup_discord_add(b_a, 'x', 'https://discord.com/api/webhooks/1/abc', array['card.created'], ''); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'an editor cannot add Discord webhooks'); oks := array_append(oks, ok);
  begin perform public.set_card_repeat(c_a, 'day', '{}', null, 9, null); ok := false; exception when invalid_parameter_value then ok := true; end;
  names := array_append(names, 'a card cannot repeat while the Card repeater is off'); oks := array_append(oks, ok);
  begin insert into public.youtube_stats (card_id, video_id, views) values (c_a, 'abcdefghijk', 1); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can write YouTube stats through the API'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.set_powerup(b_a, 'calendar', true);
  perform public.set_powerup(b_a, 'repeater', true);
  select count(*) into n from public.board_powerups where board_id = b_a and enabled;
  names := array_append(names, format('a board manager switches Power-Ups on (got %s, want 2)', n)); oks := array_append(oks, n = 2);
  begin perform public.powerup_discord_add(b_a, 'x', 'https://example.com/hook', array['card.created'], ''); ok := false; exception when invalid_parameter_value then ok := true; end;
  names := array_append(names, 'Discord only takes a Discord webhook link'); oks := array_append(oks, ok);
  perform public.powerup_discord_add(b_a, 'one', 'https://discord.com/api/webhooks/1/aaa', array['card.created'], '');
  perform public.powerup_discord_add(b_a, 'two', 'https://discord.com/api/webhooks/2/bbb', array['card.moved'], '');
  execute 'reset role';
  select count(*) into n from public.webhooks where powerup_board = b_a and format = 'discord' and active;
  names := array_append(names, format('a board can have several Discord webhooks (got %s, want 2)', n)); oks := array_append(oks, n = 2);
  select id into v_hook from public.webhooks where powerup_board = b_a and name = 'one';
  execute 'set local role authenticated';
  perform public.powerup_discord_remove_hook(v_hook);
  execute 'reset role';
  select count(*) into n from public.webhooks where powerup_board = b_a;
  execute 'set local role authenticated';
  names := array_append(names, format('deleting one Discord webhook keeps the others (got %s, want 1)', n)); oks := array_append(oks, n = 1);
  begin select count(secret) into n from public.board_powerups; ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can read the calendar link secret through the API'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.set_card_repeat(c_a, 'week', array[1, 4], null, 9, 2);
  select count(*) into n from public.card_repeats where card_id = c_a and weekdays = array[1, 4];
  names := array_append(names, format('an editor makes a card repeat (got %s, want 1)', n)); oks := array_append(oks, n = 1);
  select count(*) into n from public.board_powerups where board_id = b_a;
  names := array_append(names, format('board members see the board''s Power-Ups (got %s, want 3)', n)); oks := array_append(oks, n = 3);
  execute 'reset role';
  delete from public.board_members where board_id = b_a and user_id = u_other; -- joined by link above
  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select (select count(*) from public.board_powerups where board_id = b_a) + (select count(*) from public.card_repeats where board_id = b_a) into n;
  names := array_append(names, format('outsiders see no Power-Ups or repeats (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  begin perform public.powerup_details(b_a); ok := false; exception when no_data_found then ok := true; end;
  names := array_append(names, 'outsiders cannot get the calendar link'); oks := array_append(oks, ok);
  execute 'reset role';
  select count(*) into n from private.run_repeats() r where r >= 0;
  names := array_append(names, 'the Card repeater job runs'); oks := array_append(oks, n = 1);

  -- ------------------------------------------------------------ Integrations (2026-12-24)
  perform set_config('request.jwt.claims', json_build_object('sub', u_manager, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.integration_list(); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a board manager cannot see integrations'); oks := array_append(oks, ok);
  begin perform public.integration_save('openai', 'sk-test-0123456789abcdef', '{}'::jsonb); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a board manager cannot change API keys'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.integration_save('openai', 'sk-test-0123456789abcdef', '{"model":"gpt-test"}'::jsonb);
  select count(*) into n from public.integration_list() l where l.provider = 'openai' and l.has_key and l.hint = 'cdef';
  names := array_append(names, format('an admin saves a key and sees only its last 4 characters (got %s, want 1)', n)); oks := array_append(oks, n = 1);
  begin perform public.integration_secrets(); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'even an admin cannot read API keys back'); oks := array_append(oks, ok);
  begin select count(*) into n from public.integrations; ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'the integrations table is server only'); oks := array_append(oks, ok);
  execute 'reset role';
  select count(*) into n from public.integration_secrets() x where x.provider = 'openai' and x.secret = 'sk-test-0123456789abcdef';
  names := array_append(names, format('the server reads the key from the vault (got %s, want 1)', n)); oks := array_append(oks, n = 1);

  -- ------------------------------------------------------------ crew profiles (2026-12-26)
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.profile_details (user_id, job, skills) values (u_editor, 'Video editor', array['edit', 'motion']);
  insert into public.profile_contacts (user_id, phone) values (u_editor, '+91 98765 43210');
  begin insert into public.profile_details (user_id, job) values (u_client, 'Forged'); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'nobody can write a profile for someone else'); oks := array_append(oks, ok);
  begin update public.profile_details set skills = array['hacking'] where user_id = u_editor; ok := false; exception when check_violation then ok := true; end;
  names := array_append(names, 'unknown skills are refused'); oks := array_append(oks, ok);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.profile_details where user_id = u_editor;
  names := array_append(names, format('a teammate sees the profile (got %s, want 1)', n)); oks := array_append(oks, n = 1);
  select count(*) into n from public.profile_contacts where user_id = u_editor;
  names := array_append(names, format('a teammate does not see a phone that is not shared (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  update public.profile_details set job = 'Forged' where user_id = u_editor; get diagnostics n = row_count;
  names := array_append(names, format('a teammate cannot change the profile of someone else (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.profile_details where user_id = u_editor;
  names := array_append(names, format('someone from another board does not see the profile (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.profile_contacts where user_id = u_editor;
  names := array_append(names, format('an admin sees the phone (got %s, want 1)', n)); oks := array_append(oks, n = 1);
  execute 'reset role';
  update public.profile_contacts set shared = true where user_id = u_editor;
  perform set_config('request.jwt.claims', json_build_object('sub', u_client, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.profile_contacts where user_id = u_editor;
  names := array_append(names, format('a teammate sees a shared phone (got %s, want 1)', n)); oks := array_append(oks, n = 1);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.profile_contacts where user_id = u_editor;
  names := array_append(names, format('a shared phone stays hidden from other boards (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  execute 'reset role';

  -- a suspended editor loses access at once
  update public.profiles set suspended_at = now() where id = u_editor;
  perform set_config('request.jwt.claims', json_build_object('sub', u_editor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.cards where board_id = b_a;
  names := array_append(names, format('a suspended editor sees no cards (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  select count(*) into n from public.profile_details;
  names := array_append(names, format('a suspended person sees no profiles (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  execute 'reset role';
  -- a suspended admin loses admin rights
  update public.profiles set suspended_at = now() where id = u_owner;
  perform set_config('request.jwt.claims', json_build_object('sub', u_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.boards where id in (b_a, b_b);
  names := array_append(names, format('a suspended admin sees no boards (got %s, want 0)', n)); oks := array_append(oks, n = 0);
  execute 'reset role';

  -- ------------------------------------------------------------ background dubbing: only the server may use it
  execute 'set local role authenticated';
  begin perform public.dub_worker_ok(repeat('0', 64)); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a signed-in person cannot check the dub worker secret'); oks := array_append(oks, ok);
  begin perform public.dub_worker_register('https://evil.example'); ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a signed-in person cannot change where the dub worker calls'); oks := array_append(oks, ok);
  begin select count(*) into n from private.dub_worker; ok := false; exception when insufficient_privilege then ok := true; end;
  names := array_append(names, 'a signed-in person cannot read the dub worker secret'); oks := array_append(oks, ok);
  execute 'reset role';
  names := array_append(names, 'the dub worker accepts its own secret and nothing else');
  oks := array_append(oks, (select public.dub_worker_ok(w.secret) and not public.dub_worker_ok(repeat('0', 64)) and not public.dub_worker_ok('') from private.dub_worker w));
  begin perform public.dub_worker_register('http://localhost:3000'); ok := false; exception when check_violation then ok := true; end;
  names := array_append(names, 'the dub worker only accepts an https address'); oks := array_append(oks, ok);

  -- ------------------------------------------------------------ report
  for i in 1 .. cardinality(names) loop
    if oks[i] then passed := passed + 1; report := report || E'\n  PASS  ' || names[i];
    else            failed := failed + 1; report := report || E'\n  FAIL  ' || names[i];
    end if;
  end loop;
  raise exception 'RLS TEST RESULTS: % passed, % failed (all test data rolled back)%', passed, failed, report;
end
$test$;
