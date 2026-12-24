// Supabase Edge Function: manage-staff
// Lets Shop Admins create, toggle active state, or reset passwords for Staff inside their own org_id.
// Runs server-side with SUPABASE_SERVICE_ROLE_KEY (never exposed to clients).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') || '';

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authErr } = await callerClient.auth.getUser();
    if (authErr || !authData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('id, org_id, role, is_active')
      .eq('id', authData.user.id)
      .single();

    if (profErr || !callerProfile || !callerProfile.is_active || !['admin', 'super_admin'].includes(callerProfile.role)) {
      return new Response(JSON.stringify({ error: 'Admin access required' }), { status: 403, headers: corsHeaders });
    }

    const body = await req.json();
    const action = String(body.action || '');

    if (action === 'create') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = String(body.full_name || '').trim();
      const role = body.role === 'admin' ? 'admin' : 'staff';

      if (!email || password.length < 6 || !fullName) {
        return new Response(JSON.stringify({ error: 'Valid name, email, and password (6+ chars) are required' }), {
          status: 400,
          headers: corsHeaders,
        });
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (createErr || !created.user) {
        return new Response(JSON.stringify({ error: createErr?.message || 'Failed to create user' }), {
          status: 400,
          headers: corsHeaders,
        });
      }

      const { data: profile, error: insErr } = await adminClient
        .from('profiles')
        .insert({
          id: created.user.id,
          org_id: callerProfile.org_id,
          full_name: fullName,
          username: email.split('@')[0],
          role,
          is_active: true,
        })
        .select()
        .single();

      if (insErr) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return new Response(JSON.stringify({ error: insErr.message }), { status: 400, headers: corsHeaders });
      }

      return new Response(JSON.stringify({ ok: true, profile }), { status: 200, headers: corsHeaders });
    }

    if (action === 'toggle_active') {
      const targetId = String(body.user_id || '');
      const isActive = Boolean(body.is_active);
      if (!targetId || targetId === callerProfile.id) {
        return new Response(JSON.stringify({ error: 'Invalid target user' }), { status: 400, headers: corsHeaders });
      }

      const { data: updated, error: updErr } = await adminClient
        .from('profiles')
        .update({ is_active: isActive })
        .eq('id', targetId)
        .eq('org_id', callerProfile.org_id)
        .select()
        .single();

      if (updErr) {
        return new Response(JSON.stringify({ error: updErr.message }), { status: 400, headers: corsHeaders });
      }
      return new Response(JSON.stringify({ ok: true, profile: updated }), { status: 200, headers: corsHeaders });
    }

    if (action === 'reset_password') {
      const targetId = String(body.user_id || '');
      const newPassword = String(body.new_password || '');
      if (!targetId || newPassword.length < 6) {
        return new Response(JSON.stringify({ error: 'Password must be at least 6 characters' }), {
          status: 400,
          headers: corsHeaders,
        });
      }

      const { data: target } = await adminClient
        .from('profiles')
        .select('id')
        .eq('id', targetId)
        .eq('org_id', callerProfile.org_id)
        .single();

      if (!target) {
        return new Response(JSON.stringify({ error: 'User not in your organization' }), { status: 404, headers: corsHeaders });
      }

      const { error: pwErr } = await adminClient.auth.admin.updateUserById(targetId, { password: newPassword });
      if (pwErr) {
        return new Response(JSON.stringify({ error: pwErr.message }), { status: 400, headers: corsHeaders });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), { status: 400, headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
