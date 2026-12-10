-- DB 변경 39번: 프로필 그림을 고르지 않고도 커뮤니티에 가입(12/10 석이 요청)
--
-- 1 join_community(): p_avatar가 비어 있으면 그림 칸은 그대로 두고 가입 시각만 남겨요.
--   그림을 주면 전처럼 face-01~21만 받아요. 돌려주는 모양은 같아요(avatar가 null일 수 있음).
-- 2 profile_avatars(): 가입했는데 그림이 없는 사람은 'default'를 돌려줘요. 화면은 기본 프로필 그림(피그마 04)을 그려요.
--   가입하지 않은 사람(채팅 · 투표로 프로필만 있음)은 전처럼 돌려주지 않아 화면이 닉네임으로 골라요.
--
-- 둘 다 create or replace라 권한은 그대로예요. 지우는 SQL(drop · truncate · 조건 없는 delete)은 없어요.
-- 적용 전에는 그림을 고르지 않은 가입이 '등록하지 못했어요'로 끝나요(그림을 고르면 전처럼 돼요).

create or replace function public.join_community(p_user_id uuid, p_avatar text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles%rowtype;
begin
  if p_avatar is not null and p_avatar !~ '^face-(0[1-9]|1[0-9]|2[01])$' then
    return jsonb_build_object('ok', false, 'code', 'bad_avatar');
  end if;
  update public.profiles
     set avatar = coalesce(p_avatar, avatar),
         joined_at = coalesce(joined_at, now())
   where id = p_user_id
  returning * into v_row;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_profile');
  end if;
  return jsonb_build_object('ok', true, 'nickname', v_row.nickname, 'avatar', v_row.avatar);
end;
$$;

create or replace function public.profile_avatars(p_nicknames text[])
returns table (nickname text, avatar text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.nickname, coalesce(p.avatar, 'default')
    from public.profiles p
   where (p.avatar is not null or p.joined_at is not null)
     and p.nickname = any (p_nicknames[1:200]);
$$;
