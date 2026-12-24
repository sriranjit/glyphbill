// Supabase Edge Function: onboard-business
// Lets super_admin provision a brand-new client business (organization) + its initial Shop Admin account.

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
    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', authData.user.id)
      .single();

    if (!callerProfile || !callerProfile.is_active || callerProfile.role !== 'super_admin') {
      return new Response(JSON.stringify({ error: 'Super Admin access required' }), { status: 403, headers: corsHeaders });
    }

    const body = await req.json();
    const orgPayload = body.organization || {};
    const adminEmail = String(body.admin_email || '').trim().toLowerCase();
    const adminPassword = String(body.admin_password || '');
    const adminName = String(body.admin_name || orgPayload.owner_name || 'Shop Admin').trim();

    if (!orgPayload.name || !adminEmail || adminPassword.length < 6) {
      return new Response(
        JSON.stringify({ error: 'Business name, admin email, and password (6+ chars) are required' }),
        { status: 400, headers: corsHeaders },
      );
    }

    const slug = String(orgPayload.slug || orgPayload.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `shop-${Date.now()}`;

    const { data: org, error: orgErr } = await adminClient
      .from('organizations')
      .insert({
        slug,
        name: orgPayload.name,
        tagline: orgPayload.tagline || '',
        owner_name: orgPayload.owner_name || adminName,
        address: orgPayload.address || '',
        phone: orgPayload.phone || '',
        email: orgPayload.email || adminEmail,
        upi_id: orgPayload.upi_id || '',
        upi_name: orgPayload.upi_name || orgPayload.name,
        currency_symbol: orgPayload.currency_symbol || '₹',
        brand_color: orgPayload.brand_color || '#7C2D4F',
        business_preset: orgPayload.business_preset || 'tailoring',
        enabled_modules: orgPayload.enabled_modules,
        addon_catalog: orgPayload.addon_catalog || [],
        measurement_catalog: orgPayload.measurement_catalog || [],
      })
      .select()
      .single();

    if (orgErr || !org) {
      return new Response(JSON.stringify({ error: orgErr?.message || 'Failed to create organization' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const { data: createdUser, error: userErr } = await adminClient.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      user_metadata: { full_name: adminName },
    });

    if (userErr || !createdUser.user) {
      await adminClient.from('organizations').delete().eq('id', org.id);
      return new Response(JSON.stringify({ error: userErr?.message || 'Failed to create admin user' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const { error: profErr } = await adminClient.from('profiles').insert({
      id: createdUser.user.id,
      org_id: org.id,
      full_name: adminName,
      username: adminEmail.split('@')[0],
      role: 'admin',
      is_active: true,
    });

    if (profErr) {
      await adminClient.auth.admin.deleteUser(createdUser.user.id);
      await adminClient.from('organizations').delete().eq('id', org.id);
      return new Response(JSON.stringify({ error: profErr.message }), { status: 400, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ ok: true, organization: org, admin_user_id: createdUser.user.id }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
