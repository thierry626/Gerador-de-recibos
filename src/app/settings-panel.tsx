'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { KeyRound, Plus, RefreshCw, ShieldCheck, UserCog, Users } from 'lucide-react';

type ManagedUser = {
  id: string; email: string; full_name: string; role: 'admin' | 'operator' | 'reader';
  active: boolean; created_at: string; last_sign_in_at: string | null;
};

const dateTime = (value: string | null) => value
  ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  : 'Nunca acessou';

export default function SettingsPanel({ isAdmin }: { isAdmin: boolean }) {
  const supabase = createClient();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [draft, setDraft] = useState({ full_name: '', email: '', password: '', role: 'operator' as 'admin' | 'operator' | 'reader' });

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true); setError('');
    try {
      const response = await fetch('/api/settings/users', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar os usuários.');
      setUsers(data.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar usuários.');
    } finally { setLoadingUsers(false); }
  }, []);

  useEffect(() => { if (isAdmin) void loadUsers(); }, [isAdmin, loadUsers]);

  async function changePassword(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    if (!supabase) { setError('Supabase não está configurado.'); return; }
    if (newPassword.length < 8) { setError('A nova senha deve ter pelo menos 8 caracteres.'); return; }
    if (newPassword !== confirmPassword) { setError('A confirmação da senha não confere.'); return; }
    setSaving(true);
    try {
      const { error: authError } = await supabase.auth.updateUser({ password: newPassword });
      if (authError) throw authError;
      setNewPassword(''); setConfirmPassword('');
      setMessage('Senha alterada com sucesso.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível alterar a senha.'); }
    finally { setSaving(false); }
  }

  async function createUser(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/settings/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível criar o usuário.');
      setDraft({ full_name: '', email: '', password: '', role: 'operator' });
      setShowCreate(false); setMessage('Usuário criado e vinculado à empresa.'); await loadUsers();
    } catch (err) { setError(err instanceof Error ? err.message : 'Falha ao criar usuário.'); }
    finally { setSaving(false); }
  }

  async function updateUser(id: string, updates: Partial<Pick<ManagedUser, 'role' | 'active' | 'full_name'>>) {
    setError(''); setMessage('');
    try {
      const response = await fetch('/api/settings/users', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...updates }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível atualizar o usuário.');
      setMessage('Acesso atualizado.'); await loadUsers();
    } catch (err) { setError(err instanceof Error ? err.message : 'Falha ao atualizar usuário.'); }
  }

  async function deactivateUser(id: string) {
    if (!window.confirm('Desativar o acesso deste usuário à empresa?')) return;
    try {
      const response = await fetch('/api/settings/users', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível desativar o usuário.');
      setMessage('Acesso desativado.'); await loadUsers();
    } catch (err) { setError(err instanceof Error ? err.message : 'Falha ao desativar usuário.'); }
  }

  return <div className="settings-layout">
    <section className="panel settings-card">
      <div className="panel-title"><div><h2><KeyRound size={18}/> Minha conta</h2><p>Altere sua senha de acesso.</p></div></div>
      <form className="settings-form" onSubmit={changePassword}>
        <label>Nova senha<input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} required placeholder="Mínimo de 8 caracteres"/></label>
        <label>Confirmar nova senha<input type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required/></label>
        <button className="primary" disabled={saving}> {saving ? 'Salvando...' : 'Atualizar senha'}</button>
      </form>
    </section>
    {isAdmin ? <section className="panel settings-card">
      <div className="panel-title"><div><h2><Users size={18}/> Usuários e acessos</h2><p>Crie logins, altere permissões e controle o acesso à empresa.</p></div>
        <div className="settings-toolbar"><button className="secondary-button" onClick={() => void loadUsers()} disabled={loadingUsers}><RefreshCw size={15}/> Atualizar</button><button className="primary" onClick={() => setShowCreate(value => !value)}><Plus size={15}/> Novo usuário</button></div>
      </div>
      {showCreate && <form className="settings-form create-user-form" onSubmit={createUser}>
        <label>Nome completo<input value={draft.full_name} onChange={e => setDraft({ ...draft, full_name: e.target.value })} required/></label>
        <label>E-mail de acesso<input type="email" autoComplete="email" value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} required/></label>
        <label>Senha inicial<input type="password" autoComplete="new-password" minLength={8} value={draft.password} onChange={e => setDraft({ ...draft, password: e.target.value })} required/></label>
        <label>Perfil<select value={draft.role} onChange={e => setDraft({ ...draft, role: e.target.value as 'admin' | 'operator' | 'reader' })}><option value="operator">Operador</option><option value="admin">Administrador</option><option value="reader">Leitor (somente consulta)</option></select></label>
        <button className="primary" disabled={saving}>{saving ? 'Criando...' : 'Criar usuário e login'}</button>
      </form>}
      {loadingUsers ? <p className="empty">Carregando usuários...</p> : <div className="table-wrap"><table><thead><tr><th>USUÁRIO</th><th>PERFIL</th><th>ÚLTIMO LOGIN</th><th>STATUS</th><th>AÇÕES</th></tr></thead><tbody>
        {users.map(user => <tr key={user.id}><td><b>{user.full_name || user.email}</b><br/>{user.email}<br/><button className="link" type="button" onClick={() => { const name = window.prompt('Nome completo', user.full_name); if (name !== null && name.trim()) void updateUser(user.id, { full_name: name.trim() }); }}>Editar nome</button></td>
          <td><select aria-label={'Perfil de '+user.email} value={user.role} onChange={e => void updateUser(user.id, { role: e.target.value as 'admin' | 'operator' | 'reader' })}><option value="operator">Operador</option><option value="admin">Administrador</option><option value="reader">Leitor</option></select></td>
          <td>{dateTime(user.last_sign_in_at)}</td><td><span className={user.active ? 'status' : 'status status-inactive'}>{user.active ? 'Ativo' : 'Inativo'}</span></td>
          <td><button className="link" onClick={() => void updateUser(user.id, { active: !user.active })}>{user.active ? 'Desativar' : 'Reativar'}</button>{user.active&&<button className="link" onClick={() => void deactivateUser(user.id)}>Remover acesso</button>}</td>
        </tr>)}
        {users.length === 0 && <tr><td colSpan={5}>Nenhum usuário vinculado.</td></tr>}
      </tbody></table></div>}
      <div className="settings-role-note"><ShieldCheck size={16}/><span><b>Administrador:</b> gerencia usuários e configurações. <b>Operador:</b> utiliza as rotinas de prestadores e recibos. <b>Leitor:</b> apenas consulta os registros.</span></div>
    </section> : <section className="panel settings-card"><div className="panel-title"><div><h2><UserCog size={18}/> Acesso da conta</h2><p>Seu perfil não possui permissão para gerenciar outros usuários.</p></div></div></section>}
    {error && <div className="error">{error}</div>}
    {message && <div className="success">{message}</div>}
  </div>;
}
