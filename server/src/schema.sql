-- 可重複執行。日後改欄位請新增 ALTER ... IF NOT EXISTS，不要改寫既有定義。
create table if not exists users (
  id            bigint generated always as identity primary key,
  email         text not null,
  display_name  text not null check (char_length(display_name) between 1 and 30),
  password_hash text not null,
  is_admin      boolean not null default false,
  created_at    timestamptz not null default now()
);
create unique index if not exists users_email_key on users (lower(email));

create table if not exists sessions (
  token_hash bytea primary key,
  user_id    bigint not null references users on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_user_idx on sessions (user_id);

create table if not exists cafes (
  id            bigint generated always as identity primary key,
  osm_id        text unique,
  name          text not null check (name <> ''),
  address       text,
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  website       text,
  instagram     text,
  hours_text    text,              -- 解析不了時仍保留原文
  -- null 一律代表「未知」
  price_level   smallint check (price_level between 1 and 3),
  quiet         boolean,
  has_sockets   boolean,
  has_wifi      boolean,
  no_time_limit boolean,
  closed        boolean not null default false,
  reviewed_fields text[] not null default '{}', -- 經用戶回報並審核的欄位，匯入時不可覆蓋
  star_sum      integer not null default 0,
  star_count    integer not null default 0
);
alter table cafes add column if not exists source_id text unique; -- Overture Maps 的 id；管理員新增的店為 null
create index if not exists cafes_lat_lng_idx on cafes (lat, lng);

create table if not exists cafe_hours (
  cafe_id bigint not null references cafes on delete cascade,
  opens   integer not null check (opens between 0 and 10079), -- 週一 00:00 起算的分鐘
  closes  integer not null check (closes > opens),
  primary key (cafe_id, opens)
);

create table if not exists menu_photos (
  file       text primary key,
  cafe_id    bigint not null references cafes on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists menu_photos_cafe_idx on menu_photos (cafe_id, created_at desc);

create table if not exists cafe_links ( -- 資料出處：貼文原文連結
  cafe_id    bigint not null references cafes on delete cascade,
  url        text not null,
  created_at timestamptz not null default now(),
  primary key (cafe_id, url)
);

create table if not exists reviews (
  cafe_id    bigint not null references cafes on delete cascade,
  user_id    bigint not null references users on delete cascade,
  stars      smallint not null check (stars between 1 and 5),
  comment    text not null default '' check (char_length(comment) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (cafe_id, user_id)   -- 一人一店一票
);
create index if not exists reviews_user_idx on reviews (user_id);

create table if not exists favorites (
  user_id    bigint not null references users on delete cascade,
  cafe_id    bigint not null references cafes on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, cafe_id)
);
create index if not exists favorites_cafe_idx on favorites (cafe_id);

create table if not exists suggestions (
  id         bigint generated always as identity primary key,
  cafe_id    bigint not null references cafes on delete cascade,
  user_id    bigint references users on delete set null,
  field      text not null,
  value      text not null,
  status     text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists suggestions_pending_idx on suggestions (id) where status = 'pending';
create index if not exists suggestions_cafe_idx on suggestions (cafe_id);
create index if not exists suggestions_user_idx on suggestions (user_id);

create table if not exists recommendations (
  user_id bigint not null references users on delete cascade,
  cafe_id bigint not null references cafes on delete cascade,
  sent_on date not null,
  primary key (user_id, sent_on),  -- 每人每天最多一則
  unique (user_id, cafe_id)        -- 同一家不重複推薦
);
create index if not exists recommendations_cafe_idx on recommendations (cafe_id);

create or replace function count_stars() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' then
    update cafes set star_sum = star_sum - old.stars, star_count = star_count - 1 where id = old.cafe_id;
  end if;
  if tg_op <> 'DELETE' then
    update cafes set star_sum = star_sum + new.stars, star_count = star_count + 1 where id = new.cafe_id;
  end if;
  return null;
end $$;
create or replace trigger reviews_count_stars after insert or update or delete on reviews
  for each row execute function count_stars();

-- 貝氏平均：10 票的先驗。全站滿 500 票前假設平均 3.8，之後用實際平均。
create or replace function site_mean() returns double precision language sql stable as $$
  select case when sum(star_count) >= 500 then sum(star_sum)::float8 / sum(star_count) else 3.8 end from cafes
$$;
create or replace function bayes_score(mean double precision, star_sum integer, star_count integer)
returns double precision language sql immutable as $$
  select (10 * mean + star_sum) / (10 + star_count)
$$;

create or replace function distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(least(1,
    sin(radians(lat2 - lat1) / 2) ^ 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)))
$$;

-- true 營業中 / false 休息中 / null 未知。+10080 處理週日跨到週一。
create or replace function is_open(cafe bigint, minute integer) returns boolean language sql stable as $$
  select bool_or((opens <= minute and minute < closes) or (opens <= minute + 10080 and minute + 10080 < closes))
  from cafe_hours where cafe_id = cafe
$$;

-- 距離打烊還有幾分鐘；沒開或未知為 null
create or replace function minutes_left(cafe bigint, minute integer) returns integer language sql stable as $$
  select max(case when opens <= minute and minute < closes then closes - minute
                  when opens <= minute + 10080 and minute + 10080 < closes then closes - minute - 10080 end)
  from cafe_hours where cafe_id = cafe
$$;

create table if not exists password_resets (
  user_id    bigint primary key references users on delete cascade,
  code_hash  text not null,
  attempts   integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists review_reports (
  cafe_id     bigint not null,
  author_id   bigint not null,
  reporter_id bigint not null references users on delete cascade,
  reason      text not null,
  created_at  timestamptz not null default now(),
  primary key (cafe_id, author_id, reporter_id),
  foreign key (cafe_id, author_id) references reviews (cafe_id, user_id) on delete cascade
);
create index if not exists review_reports_reporter_idx on review_reports (reporter_id);

create table if not exists blocks (
  user_id    bigint not null references users on delete cascade,
  blocked_id bigint not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on blocks (blocked_id);
