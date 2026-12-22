-- Gives one person access to the dashboard.
-- First create the person in Supabase: Authentication -> Users -> Add user.
-- Then put the same email below and run this in the SQL Editor. Repeat for each person.

do $$
declare
  admin_email text := 'YOUR-EMAIL-HERE';
  admin_id uuid;
begin
  select id into admin_id from auth.users where lower(email) = lower(trim(admin_email));
  if admin_id is null then
    raise exception 'No user with the email %. Create it first under Authentication -> Users.', admin_email;
  end if;
  insert into private.admins (user_id) values (admin_id) on conflict do nothing;
end
$$;
