-- Σταθερό search_path στις βοηθητικές συναρτήσεις και αφαίρεση δημόσιας κλήσης των trigger functions
alter function public.now_iso() set search_path = public;
alter function public.today_athens() set search_path = public;
revoke execute on function public.requests_prepare() from public, anon, authenticated;
revoke execute on function public.requests_capacity() from public, anon, authenticated;
