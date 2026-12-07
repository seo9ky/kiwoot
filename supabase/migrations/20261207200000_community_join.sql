-- 커뮤니티 가입(12/7 석이 요청, 가안): 04의 둥지 스토리 · 둥지 목록을 처음 누르면 가입 화면을 거쳐요.
-- 약관 · 개인(신용)정보 동의(준법 검토 전) → 닉네임과 프로필 그림 고르기 → 대표 계좌(시연용) → 등록.
-- 지우는 SQL 없음(drop · truncate · delete 없음).

-- 1 프로필 그림과 가입(동의) 시각
--   avatar: 고른 그림 이름(피그마 '새 얼굴' 21장, face-01 ~ face-21). 비어 있으면 화면이 닉네임으로 골라요.
--   joined_at: 가입 화면에서 동의하고 등록한 시각. 비어 있으면 가입 전(채팅 · 투표로만 프로필이 생긴 사람).
alter table public.profiles
  add column avatar text check (avatar is null or avatar ~ '^face-(0[1-9]|1[0-9]|2[01])$'),
  add column joined_at timestamptz;

-- 2 가입하기: 서버만 불러요. 서버가 둥지 지킴이 규칙으로 닉네임을 본 뒤에
--   prepare_profile()로 프로필을 만들고, 이 함수로 그림과 가입 시각을 넣어요.
--   이미 프로필이 있던 사람은 닉네임을 바꾸지 않아요(닉네임은 처음 한 번 정해요).
create function public.join_community(p_user_id uuid, p_avatar text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles%rowtype;
begin
  if p_avatar is null or p_avatar !~ '^face-(0[1-9]|1[0-9]|2[01])$' then
    return jsonb_build_object('ok', false, 'code', 'bad_avatar');
  end if;
  update public.profiles
     set avatar = p_avatar,
         joined_at = coalesce(joined_at, now())
   where id = p_user_id
  returning * into v_row;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_profile');
  end if;
  return jsonb_build_object('ok', true, 'nickname', v_row.nickname, 'avatar', v_row.avatar);
end;
$$;
revoke execute on function public.join_community(uuid, text) from public, anon, authenticated;
grant execute on function public.join_community(uuid, text) to service_role;

-- 3 내 가입 상태: 로그인한 본인 것만. 프로필이 없으면 joined=false.
create function public.my_join()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('joined', p.joined_at is not null, 'nickname', p.nickname, 'avatar', p.avatar)
       from public.profiles p where p.id = auth.uid()),
    jsonb_build_object('joined', false, 'nickname', null, 'avatar', null)
  );
$$;
revoke execute on function public.my_join() from public, anon;
grant execute on function public.my_join() to authenticated;

-- 4 채팅 줄 얼굴: 닉네임으로 고른 그림을 찾아요. 닉네임과 그림은 채팅에 이미 보이는 공개 정보예요.
--   한 번에 200개까지, 그림을 고른 사람만 돌려줘요.
create function public.profile_avatars(p_nicknames text[])
returns table (nickname text, avatar text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.nickname, p.avatar
    from public.profiles p
   where p.avatar is not null
     and p.nickname = any (p_nicknames[1:200]);
$$;
revoke execute on function public.profile_avatars(text[]) from public;
grant execute on function public.profile_avatars(text[]) to anon, authenticated;
