-- Staging only, one-off data fix (2026-12-13). Not a schema migration: not in MIGRATIONS, and
-- production starts clean.
--
-- Before 2026-12-11 19:27 UTC (commit d807749, decision 117) the app saved any post started from a
-- library photo as typed in: photo_verified false, is_ranked false, so its metres never reached the
-- leaderboards. This marks every such post whose pieces ALL have a monitor photo as photographed and
-- ranked, and adds its metres to the leaderboard columns of that day's daily_totals (a private
-- post's metres stay off, as set_session_private does). Truly typed-in posts (a piece without a
-- photo) are left alone. Safe to run twice: a fixed post is no longer photo_verified = false.

begin;

drop table if exists pg_temp.fixed_posts;
create temporary table fixed_posts as
  select s.id, s.user_id, s.session_date, s.total_distance_m, s.is_private
  from sessions s
  where not s.photo_verified
    and exists (select 1 from segments g where g.session_id = s.id)
    and not exists (select 1 from segments g where g.session_id = s.id and g.monitor_photo_path is null);

update sessions s set photo_verified = true, is_ranked = true
from fixed_posts f where f.id = s.id;

update daily_totals d set
  ranked_distance_m     = d.ranked_distance_m + b.metres,
  ranked_erg_distance_m = d.ranked_erg_distance_m + b.metres
from (
  select user_id, session_date, sum(total_distance_m)::int as metres
  from fixed_posts where not is_private
  group by 1, 2
) b
where d.user_id = b.user_id and d.day = b.session_date;

commit;

-- What was fixed: one row per post.
select p.display_name, f.session_date as day, f.total_distance_m as metres,
       case when f.is_private then 'private, stays off the boards' else 'now on the boards' end as result
from fixed_posts f join profiles p on p.id = f.user_id
order by f.session_date desc, p.display_name;

