import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

type Role = 'admin' | 'operator' | 'reader';
const jsonError = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

async function getAdminContext() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('UNAUTHENTICATED');
  const { data: membership, error } = await supabase
    .from('company_members')
    .select('company_id,role,active')
    .eq('user_id', user.id)
    .eq('active', true)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!membership || membership.role !== 'admin') throw new Error('FORBIDDEN');
  return { user, companyId: membership.company_id };
}

function handleError(error: unknown) {
  const message = error instanceof Error ? error.message : 'Falha inesperada ao gerenciar usuários.';
  if (message === 'UNAUTHENTICATED') return jsonError('Sua sessão expirou. Entre novamente.', 401);
  if (message === 'FORBIDDEN') return jsonError('Somente administradores podem gerenciar usuários.', 403);
  return jsonError(message, 500);
}

export async function GET() {
  try {
    const { companyId } = await getAdminContext();
    const admin = createAdminClient();
    const [{ data: members, error: membersError }, { data: authUsers, error: usersError }] = await Promise.all([
      admin.from('company_members').select('user_id,role,active').eq('company_id', companyId),
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
    if (membersError) throw membersError;
    if (usersError) throw usersError;
    const usersById = new Map(authUsers.users.map((user) => [user.id, user]));
    const users = (members || []).map((member) => {
      const authUser = usersById.get(member.user_id);
      return {
        id: member.user_id,
        email: authUser?.email || 'E-mail indisponível',
        full_name: String(authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || ''),
        role: member.role,
        active: member.active,
        last_sign_in_at: authUser?.last_sign_in_at || null,
      };
    });
    return NextResponse.json({ users });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { companyId } = await getAdminContext();
    const body = await request.json() as { email?: string; password?: string; full_name?: string; role?: Role };
    const email = body.email?.trim().toLowerCase();
    const password = body.password || '';
    const fullName = body.full_name?.trim() || '';
    const role: Role = body.role === 'admin' || body.role === 'reader' ? body.role : 'operator';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonError('Informe um e-mail válido.');
    if (password.length < 8) return jsonError('A senha inicial deve ter pelo menos 8 caracteres.');
    if (!fullName) return jsonError('Informe o nome do usuário.');
    const admin = createAdminClient();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName },
    });
    if (createError) return jsonError(createError.message, 400);
    const { error: memberError } = await admin.from('company_members').insert({
      company_id: companyId, user_id: created.user.id, role, active: true,
    });
    if (memberError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return jsonError(memberError.message, 400);
    }
    return NextResponse.json({ success: true, id: created.user.id }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user: currentUser, companyId } = await getAdminContext();
    const body = await request.json() as { id?: string; role?: Role; active?: boolean; full_name?: string };
    if (!body.id) return jsonError('Usuário não informado.');
    if (body.id === currentUser.id && body.active === false) return jsonError('Você não pode desativar seu próprio acesso.');
    if (body.id === currentUser.id && body.role && body.role !== 'admin') return jsonError('Você não pode remover seu próprio perfil de administrador.');
    const admin = createAdminClient();
    const { data: membership, error: lookupError } = await admin.from('company_members')
      .select('user_id,role,active').eq('company_id', companyId).eq('user_id', body.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!membership) return jsonError('Usuário não encontrado nesta empresa.', 404);
    const removesAdmin = membership.role === 'admin' && membership.active && (body.role === 'operator' || body.role === 'reader' || body.active === false);
    if (removesAdmin) {
      const { count, error: countError } = await admin.from('company_members').select('user_id', { count: 'exact', head: true }).eq('company_id', companyId).eq('role', 'admin').eq('active', true);
      if (countError) throw countError;
      if ((count || 0) <= 1) return jsonError('A empresa precisa manter pelo menos um administrador ativo.');
    }
    const updates: { role?: Role; active?: boolean } = {};
    if (body.role) updates.role = body.role === 'admin' || body.role === 'reader' ? body.role : 'operator';
    if (typeof body.active === 'boolean') updates.active = body.active;
    if (Object.keys(updates).length) {
      const { error } = await admin.from('company_members').update(updates).eq('company_id', companyId).eq('user_id', body.id);
      if (error) throw error;
    }
    if (typeof body.full_name === 'string') {
      const { data: authUser, error: getUserError } = await admin.auth.admin.getUserById(body.id);
      if (getUserError) throw getUserError;
      const { error } = await admin.auth.admin.updateUserById(body.id, {
        user_metadata: { ...authUser.user.user_metadata, full_name: body.full_name.trim() },
      });
      if (error) throw error;
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user: currentUser, companyId } = await getAdminContext();
    const { id } = await request.json() as { id?: string };
    if (!id) return jsonError('Usuário não informado.');
    if (id === currentUser.id) return jsonError('Você não pode remover seu próprio acesso.');
    const admin = createAdminClient();
    const { data: membership, error: lookupError } = await admin.from('company_members')
      .select('role,active').eq('company_id', companyId).eq('user_id', id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!membership) return jsonError('Usuário não encontrado nesta empresa.', 404);
    if (membership.role === 'admin' && membership.active) {
      const { count, error: countError } = await admin.from('company_members').select('user_id', { count: 'exact', head: true }).eq('company_id', companyId).eq('role', 'admin').eq('active', true);
      if (countError) throw countError;
      if ((count || 0) <= 1) return jsonError('A empresa precisa manter pelo menos um administrador ativo.');
    }
    const { error } = await admin.from('company_members')
      .update({ active: false }).eq('company_id', companyId).eq('user_id', id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleError(error);
  }
}
