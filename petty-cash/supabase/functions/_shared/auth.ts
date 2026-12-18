// Shared sign-in check for the Tunai functions. Returns the signed-in person (never trust ids sent by the browser).
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export type Me = { id: string; full_name: string; role: string; email: string | null; designation: string | null; department: string | null; signature_png: string | null };

export async function authenticate(req: Request): Promise<{ admin: SupabaseClient; user: { id: string }; me: Me } | { error: string; status: number }> {
  const url = Deno.env.get('SUPABASE_URL')!;
  const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return { error: 'Please sign in again.', status: 401 };
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: me } = await admin.from('profiles').select('id,full_name,role,email,designation,department,signature_png').eq('id', user.id).single();
  if (!me || !['staff', 'admin'].includes(me.role)) return { error: 'This account is not approved yet.', status: 403 };
  return { admin, user, me: me as Me };
}

// A request is visible to its requestor, its approver and administrators.
export const canSee = (r: { requestor_id: string; approver_id: string }, me: Me) =>
  r.requestor_id === me.id || r.approver_id === me.id || me.role === 'admin';

export async function loadRequest(admin: SupabaseClient, id: string) {
  const { data: request } = await admin.from('petty_cash_requests').select('*').eq('id', id).single();
  if (!request) return null;
  const [{ data: lines }, { data: sigs }] = await Promise.all([
    admin.from('petty_cash_request_lines').select('*').eq('request_id', id).order('line_no'),
    admin.from('pcrf_signatures').select('*').eq('request_id', id),
  ]);
  return { request, lines: lines ?? [], sigs: sigs ?? [] };
}
