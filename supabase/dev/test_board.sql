-- Rohtrello · TEST BOARD (owner request, 2026-12-01). Development only, not a migration.
-- 1. Deletes every board in Rohtrello with everything on it (lists, cards,
--    labels, fields, comments, activity); stored-file keys are queued for R2.
--    People, logins, the allowlist and the admin audit log are kept.
-- 2. Creates TEST BOARD (code TEST) to compare Rohtrello with Trello: the
--    usual lists, labels, custom fields of every type, and 14 cards with
--    titles A/B/C, descriptions, scripts, due dates (upcoming, overdue,
--    complete), checklists with dates and assignees, members, Frame.io
--    renders, YouTube reference videos and attachments, comments, temporary
--    YouTube-thumbnail covers, and one archived card. Ready to publish stays
--    empty: its gate needs a copyright screenshot, which needs uploads (Phase 5).
-- Run:  npx supabase db query --remote -f supabase/dev/test_board.sql
-- Delete before going live: Admin panel > Boards > TEST BOARD > Delete.

do $tb$
declare
  v_me    uuid := (select id from public.profiles where is_owner and suspended_at is null order by created_at limit 1);
  v_tp    uuid := (select id from public.profiles where not is_owner and suspended_at is null order by created_at limit 1);
  v_old   uuid;
  v_board uuid;
  v_list  uuid;
  v_card  uuid;
  v_cl    uuid;
  v_field uuid;
  v_num   int := 0;
  r jsonb; x jsonb; c jsonb; i int; k int;
  v_cards jsonb := $j$[
  {"list":"Ideas","a":"Top 10 Hidden Details You Missed","b":"10 Secrets Nobody Noticed","labels":["Tier B"],"priority":"Medium","level":"Level 1",
   "desc":"List video. Find ten small details in the last three updates.\n\nKeep each clip under 40 seconds.",
   "refs":[["Pacing reference","https://www.youtube.com/watch?v=jNQXAC9IVRw"]],
   "comments":[["me","Good idea for next month. Collect clips first."]]},
  {"list":"Ideas","a":"Budget Gaming Setup Under 500","labels":["Tier C","Needs Review"],"priority":"Low","due":10,"context":"Setup tour with prices on screen."},
  {"list":"Ideas","a":"Reacting to My First Video"},

  {"list":"Scripting","a":"Speedrun Explained in 5 Minutes","b":"How Speedrunners Break the Game","c":"The Fastest Way to Finish","chosen":"b",
   "labels":["Tier A"],"priority":"High","level":"Level 2","editor":"tp","members":["tp"],"due":3,"length":5,
   "desc":"Explainer. Three tricks, one per chapter, with a timer on screen.\n\n00:00 Intro\n00:30 Trick 1\n02:00 Trick 2\n03:30 Trick 3\n04:40 Outro",
   "script":"INTRO\nWhat if you could finish the whole game in under an hour?\n\nTRICK 1\nThe wall clip in the first level.\n\nOUTRO\nWhich trick should we try next?",
   "checklists":[{"title":"Script steps","items":[["Outline the three tricks",true],["First draft",true],["Fact check the times",false,2,"tp"],["Final read-through",false]]}]},
  {"list":"Scripting","a":"Story Mode Recap: Part 1","labels":["Needs Review","Urgent"],"priority":"Highest","due":-2,"members":["me"],
   "desc":"Recap of chapters 1 to 4. Due date is in the past on purpose (shows Overdue).",
   "script":"PART 1\nThe story starts in a small village...",
   "comments":[["tp","Draft is in the Script section."],["me","Chapter 3 needs a shorter summary."]]},

  {"list":"Voice-over","a":"Weekly News Roundup #12","labels":["Tier B"],"priority":"High","due":1,"members":["me"],"editor":"me",
   "intro":"Standard news intro, 2 seconds.",
   "checklists":[{"title":"Voice-over","items":[["Record the VO",true],["Clean the audio",false,1,"me"],["Send to the editor",false]]}]},

  {"list":"Editing","a":"Building a Castle in 24 Hours","b":"24 Hour Castle Challenge","c":"I Built a Castle in One Day","chosen":"a","thumb":"a",
   "labels":["Tier A","Needs Review","Sponsored"],"priority":"High","level":"Level 3","editor":"tp","members":["me","tp"],"due":2,
   "length":18,"sponsor":true,"upload":6,
   "context":"Long build video with a timelapse in the middle.","thumbtext":"Castle on the left, big red 24H on the right.","intro":"Logo reveal, 3 seconds, brand colours.",
   "desc":"Main reference for the edit:\nhttps://www.youtube.com/watch?v=kJQP7kiw5Fk\n\n00:00 Intro\n00:20 Plan\n03:00 Timelapse\n14:00 Final tour\n17:30 Outro\n\n#build #challenge",
   "script":"INTRO\nToday I have 24 hours to build a full castle.\n\nTIMELAPSE\nMusic only.\n\nOUTRO\nRate the castle in the comments.",
   "render":"https://f.io/rAblpNlu",
   "refs":[["Timelapse style","https://www.youtube.com/watch?v=kJQP7kiw5Fk"],["Outro style","https://www.youtube.com/watch?v=9bZkp7q19f0"]],
   "atts":[["video","Raw gameplay upload","https://www.youtube.com/watch?v=9bZkp7q19f0"],["video","Frame.io review","https://f.io/rAblpNlu"],["link","Sponsor brief","https://www.example.com/brief"]],
   "checklists":[{"title":"Edit steps","items":[["Rough cut",true],["Timelapse section",true],["Colour grade",false,1,"tp"],["Sound mix",false,2,"me"],["Export the final render",false]]},
                 {"title":"Before publishing","items":[["Write the description",true],["Pick thumbnail A, B or C",false,4,"me"]]}],
   "comments":[["tp","Rough cut is on Frame.io."],["me","Looks good. Cut the plan section to 2 minutes."],["tp","Done, new version uploaded."]]},
  {"list":"Editing","a":"Boss Fight Compilation","labels":["Feedback Given"],"priority":"Medium","due":-1,"editor":"tp","thumb":"a",
   "render":"https://f.io/rAblpNlu",
   "atts":[["video","Clip source","https://www.youtube.com/watch?v=jNQXAC9IVRw"]],
   "comments":[["me","Feedback on the Frame.io link."]]},
  {"list":"Editing","a":"Old Intro Test","archived":true,"desc":"Archived on purpose: shows on the Archived page with its deletion date."},

  {"list":"Review","a":"Ranking Every Map","b":"Every Map Ranked From Worst to Best","chosen":"b","thumb":"b",
   "labels":["Needs Review","Feedback Given","Tier A"],"priority":"High","editor":"tp","members":["tp"],"due":1,"length":12,
   "render":"https://f.io/rAblpNlu",
   "refs":[["Tier list style","https://www.youtube.com/watch?v=kJQP7kiw5Fk"]],
   "comments":[["me","At 04:10 the music is too loud."],["tp","Fixed in v2."]]},
  {"list":"Review","a":"Shorts: Funniest Fail","labels":["Shorts"],"priority":"Lowest","due":1,"thumb":"a","length":1,
   "atts":[["short","Short draft","https://www.youtube.com/shorts/jNQXAC9IVRw"]]},

  {"list":"Review","a":"Beginner's Guide to Ranked","labels":["Output Added","Tier B"],"priority":"Medium","editor":"tp","thumb":"a","upload":2,"sponsor":false,
   "render":"https://f.io/rAblpNlu",
   "desc":"Everything is done except the copyright screenshot. The Ready to publish list only accepts a card with a chosen thumbnail, a description and a copyright screenshot, and screenshots need file uploads (Phase 5), so this card waits in Review.",
   "atts":[["video","Final upload (unlisted)","https://www.youtube.com/watch?v=9bZkp7q19f0"]],
   "checklists":[{"title":"Publish checklist","items":[["Title chosen",true],["Thumbnail chosen",true],["Description and tags",true],["End screen",true]]}]},

  {"list":"Published","a":"Season Finale Highlights","labels":["Output Added","Tier A"],"priority":"High","due":-3,"done":true,"thumb":"a",
   "render":"https://f.io/rAblpNlu","published":"https://www.youtube.com/watch?v=kJQP7kiw5Fk",
   "comments":[["me","Live. Great work."]]},
  {"list":"Published","a":"Channel Trailer 2026","labels":["Output Added"],"priority":"Medium","done":true,"thumb":"a",
   "published":"https://www.youtube.com/watch?v=9bZkp7q19f0"}
  ]$j$;
begin
  if v_me is null then raise exception 'No admin profile found.'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_me, 'role', 'authenticated')::text, true);

  -- 1. remove every board with everything on it
  for v_old in select id from public.boards loop
    insert into public.storage_deletions (key, reason)
      select a.storage_key, 'board deleted' from public.attachments a join public.cards cc on cc.id = a.card_id where cc.board_id = v_old
      on conflict (key) do nothing;
    delete from public.cards where board_id = v_old;
    delete from public.boards where id = v_old;
  end loop;

  -- 2. the board, its people, lists, labels and fields
  insert into public.boards (name, code, created_by, description)
  values ('TEST BOARD', 'TEST', v_me, 'Sample board to compare Rohtrello with Trello. Delete it before going live.')
  returning id into v_board;
  if v_tp is not null then insert into public.board_members (board_id, user_id, role) values (v_board, v_tp, 'editor'); end if;

  insert into public.lists (board_id, name, kind, position) values
    (v_board, 'Ideas', 'normal', 1024), (v_board, 'Scripting', 'normal', 2048), (v_board, 'Voice-over', 'normal', 3072),
    (v_board, 'Editing', 'normal', 4096), (v_board, 'Review', 'normal', 5120), (v_board, 'Ready to publish', 'ready', 6144),
    (v_board, 'Published', 'done', 7168);

  insert into public.board_labels (board_id, name, color, position) values
    (v_board, 'Needs Review', 'amber', 0), (v_board, 'Feedback Given', 'orange', 1), (v_board, 'Output Added', 'green', 2),
    (v_board, 'Tier A', 'blue_dark', 3), (v_board, 'Tier B', 'blue', 4), (v_board, 'Tier C', 'blue_light', 5),
    (v_board, 'Sponsored', 'violet', 6), (v_board, 'Shorts', 'pink', 7), (v_board, 'Urgent', 'red', 8);

  insert into public.custom_fields (board_id, name, type, position, show_on_front) values
    (v_board, 'Thumbnail Instructions', 'text', 0, false), (v_board, 'Priority', 'dropdown', 1, true),
    (v_board, 'Editor', 'member', 2, true), (v_board, 'Video Context', 'text', 3, false),
    (v_board, 'Intro Motion Graphics', 'text', 4, false), (v_board, 'Level', 'dropdown', 5, false),
    (v_board, 'Upload date', 'date', 6, true), (v_board, 'Sponsor approved', 'checkbox', 7, false),
    (v_board, 'Video length (min)', 'number', 8, false);
  select id into v_field from public.custom_fields where board_id = v_board and name = 'Priority';
  insert into public.custom_field_options (field_id, name, color, position) values
    (v_field, 'Highest', 'red', 0), (v_field, 'High', 'orange_dark', 1), (v_field, 'Medium', 'amber_dark', 2),
    (v_field, 'Low', 'teal', 3), (v_field, 'Lowest', 'blue', 4), (v_field, 'Not sure', 'slate_dark', 5);
  select id into v_field from public.custom_fields where board_id = v_board and name = 'Level';
  insert into public.custom_field_options (field_id, name, color, position) values
    (v_field, 'Level 1', 'teal_light', 0), (v_field, 'Level 2', 'teal', 1), (v_field, 'Level 3', 'teal_dark', 2);

  -- 3. the cards
  for r in select value from jsonb_array_elements(v_cards) loop
    v_num := v_num + 1;
    select id into v_list from public.lists where board_id = v_board and name = r->>'list';
    insert into public.cards (board_id, list_id, number, position, title_a, title_b, title_c, title_chosen, thumbnail_chosen,
                              description, script, final_render_url, published_url, due_at, completed_at, archived_at, created_by, created_at)
    values (v_board, v_list, v_num, v_num * 1024, r->>'a', r->>'b', r->>'c',
      coalesce(r->>'chosen', 'a')::public.option_abc, (r->>'thumb')::public.option_abc,
      coalesce(r->>'desc', ''), r->>'script', r->>'render', r->>'published',
      case when r ? 'due' then date_trunc('hour', now()) + make_interval(days => (r->>'due')::int, hours => 6) end,
      case when (r->>'done')::boolean then now() - interval '1 day' end,
      case when (r->>'archived')::boolean then now() - interval '2 days' end,
      v_me, now() - make_interval(days => 20 - v_num))
    returning id into v_card;

    insert into public.card_labels (card_id, label_id)
      select v_card, l.id from public.board_labels l
      where l.board_id = v_board and l.name in (select jsonb_array_elements_text(coalesce(r->'labels', '[]')));
    insert into public.card_members (card_id, user_id)
      select distinct v_card, case when m = 'me' then v_me else v_tp end
      from jsonb_array_elements_text(coalesce(r->'members', '[]')) m where (case when m = 'me' then v_me else v_tp end) is not null;

    -- custom field values
    insert into public.card_field_values (card_id, field_id, option_id)
      select v_card, f.id, o.id from public.custom_fields f join public.custom_field_options o on o.field_id = f.id
      where f.board_id = v_board and ((f.name = 'Priority' and o.name = r->>'priority') or (f.name = 'Level' and o.name = r->>'level'));
    if r ? 'editor' and (case when r->>'editor' = 'me' then v_me else v_tp end) is not null then
      insert into public.card_field_values (card_id, field_id, member_id)
        select v_card, id, case when r->>'editor' = 'me' then v_me else v_tp end from public.custom_fields where board_id = v_board and name = 'Editor';
    end if;
    insert into public.card_field_values (card_id, field_id, value_text)
      select v_card, f.id, t.v from public.custom_fields f
      join (values ('Video Context', r->>'context'), ('Thumbnail Instructions', r->>'thumbtext'), ('Intro Motion Graphics', r->>'intro')) t(n, v) on t.n = f.name
      where f.board_id = v_board and t.v is not null;
    if r ? 'upload' then
      insert into public.card_field_values (card_id, field_id, value_date)
        select v_card, id, date_trunc('day', now()) + make_interval(days => (r->>'upload')::int, hours => 12) from public.custom_fields where board_id = v_board and name = 'Upload date';
    end if;
    if r ? 'sponsor' then
      insert into public.card_field_values (card_id, field_id, value_bool)
        select v_card, id, (r->>'sponsor')::boolean from public.custom_fields where board_id = v_board and name = 'Sponsor approved';
    end if;
    if r ? 'length' then
      insert into public.card_field_values (card_id, field_id, value_number)
        select v_card, id, (r->>'length')::numeric from public.custom_fields where board_id = v_board and name = 'Video length (min)';
    end if;

    -- reference videos and attachments (links)
    i := 0;
    for x in select value from jsonb_array_elements(coalesce(r->'refs', '[]')) loop
      i := i + 1;
      insert into public.card_links (card_id, kind, title, url, position, created_by) values (v_card, 'reference', x->>0, x->>1, i, v_me);
    end loop;
    i := 0;
    for x in select value from jsonb_array_elements(coalesce(r->'atts', '[]')) loop
      i := i + 1;
      insert into public.card_links (card_id, kind, title, url, position, created_by) values (v_card, x->>0, x->>1, x->>2, i, v_me);
    end loop;

    -- script file
    if r ? 'script' then
      insert into public.script_versions (card_id, body, source, file_name, created_by)
      values (v_card, r->>'script', 'upload', lower(regexp_replace(r->>'a', '[^A-Za-z0-9]+', '-', 'g')) || '.txt', v_me);
    end if;

    -- checklists
    i := 0;
    for c in select value from jsonb_array_elements(coalesce(r->'checklists', '[]')) loop
      insert into public.checklists (card_id, title, position) values (v_card, c->>'title', i) returning id into v_cl;
      i := i + 1; k := 0;
      for x in select value from jsonb_array_elements(c->'items') loop
        insert into public.checklist_items (checklist_id, text, done, position, due_at, assignee_id)
        values (v_cl, x->>0, (x->>1)::boolean, k,
          case when jsonb_array_length(x) > 2 then date_trunc('hour', now()) + make_interval(days => (x->>2)::int, hours => 6) end,
          case when jsonb_array_length(x) > 3 then (case when x->>3 = 'me' then v_me else v_tp end) end);
        k := k + 1;
      end loop;
    end loop;

    -- comments, oldest first
    i := 0;
    for x in select value from jsonb_array_elements(coalesce(r->'comments', '[]')) loop
      i := i + 1;
      insert into public.comments (card_id, author_id, body, created_at)
      values (v_card, coalesce(case when x->>0 = 'me' then v_me else v_tp end, v_me), x->>1, now() - make_interval(hours => 30 - i * 5));
    end loop;
  end loop;

  update public.boards set next_card_number = v_num + 1 where id = v_board;
  insert into public.board_stars (user_id, board_id) values (v_me, v_board) on conflict do nothing;
  raise notice 'TEST BOARD created with % cards', v_num;
end
$tb$;

select b.code, b.name,
  (select count(*) from public.lists l where l.board_id = b.id) as lists,
  (select count(*) from public.cards c where c.board_id = b.id) as cards,
  (select count(*) from public.card_links k join public.cards c on c.id = k.card_id where c.board_id = b.id) as links,
  (select count(*) from public.comments m join public.cards c on c.id = m.card_id where c.board_id = b.id) as comments,
  (select count(*) from public.boards) as boards_total
from public.boards b;
