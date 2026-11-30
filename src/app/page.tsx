'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import SettingsPanel from './settings-panel';
import { Activity, ArrowRight, CalendarDays, Check, FileText, LogOut, Plus, ReceiptText, ShieldCheck, Trash2, Users, Wallet } from 'lucide-react';

type Provider = { id: string; full_name: string; cpf: string; phone: string | null; default_daily_rate: number; active: boolean };
type Receipt = { id: string; provider_id: string; receipt_number: number; description: string; total_amount: number; status: string; issued_at: string; provider_name_snapshot: string; daily_count: number };
type Tab = 'overview' | 'receipts' | 'providers' | 'settings';
type DailyEntry = { id: string; service_date: string; daily_rate: string };
type PrintableReceipt = { receipt_number: string | number; provider_name: string; provider_cpf: string; description: string; entries: DailyEntry[]; total: number; issued_at: string; company: string };
const errorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const value = err as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const parts = [value.message, value.details, value.hint].filter((part): part is string => typeof part === 'string' && part.trim().length > 0);
    if (parts.length) return `${typeof value.code === 'string' ? `(${value.code}) ` : ''}${parts.join(' — ')}`;
  }
  return fallback;
};
const money = (n: number) => new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(n)||0);
const formatCpf = (cpf: string): string => { const digits=cpf.replace(/\D/g,''); return digits.length===11 ? digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4') : cpf; };
const amountInWords = (amount: number): string => {
  const units = ['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
  const tens = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
  const hundreds = ['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
  const words = (n: number): string => {
    if (n < 20) return units[n];
    if (n < 100) return tens[Math.floor(n/10)] + (n%10 ? ' e ' + units[n%10] : '');
    if (n === 100) return 'cem';
    if (n < 1000) return hundreds[Math.floor(n/100)] + (n%100 ? ' e ' + words(n%100) : '');
    if (n < 1000000) return (Math.floor(n/1000) === 1 ? 'mil' : words(Math.floor(n/1000)) + ' mil') + (n%1000 ? (n%1000 < 100 ? ' e ' : ' ') + words(n%1000) : '');
    if (n < 1000000000) {
      const millions = Math.floor(n / 1000000), remainder = n % 1000000;
      const prefix = millions === 1 ? 'um milhão' : words(millions) + ' milhões';
      return prefix + (remainder ? (remainder < 100 ? ' e ' : ' ') + words(remainder) : '');
    }
    if (n < 1000000000000) {
      const billions = Math.floor(n / 1000000000), remainder = n % 1000000000;
      const prefix = billions === 1 ? 'um bilhão' : words(billions) + ' bilhões';
      return prefix + (remainder ? (remainder < 100 ? ' e ' : ' ') + words(remainder) : '');
    }
    return String(n);
  };
  const centsTotal = Math.round((Number(amount)||0)*100);
  const reais = Math.floor(centsTotal/100), cents = centsTotal%100;
  const realText = reais === 1 ? 'um real' : words(reais) + ' reais';
  const centsText = cents ? (cents === 1 ? 'um centavo' : words(cents) + ' centavos') : '';
  return centsText ? realText + ' e ' + centsText : realText;
};
const localDateInputValue = () => { const date = new Date(); const offset = date.getTimezoneOffset(); return new Date(date.getTime() - offset * 60_000).toISOString().slice(0,10); };

export default function Home() {
  const supabase = useMemo(() => createClient(), []);
  const [user,setUser] = useState<string|null>(null), [loading,setLoading] = useState(true), [busy,setBusy] = useState(false);
  const [error,setError] = useState(''), [notice,setNotice] = useState(''), [tab,setTab] = useState<Tab>('overview');
  const [memberRole,setMemberRole] = useState<string|null>(null);
  const [company,setCompany] = useState('London Drinks'), [providers,setProviders] = useState<Provider[]>([]), [receipts,setReceipts] = useState<Receipt[]>([]);
  const [email,setEmail] = useState(''), [password,setPassword] = useState(''), [search,setSearch] = useState('');
  const [modal,setModal] = useState<'provider'|'receipt'|null>(null);
  const [provider,setProvider] = useState({full_name:'',cpf:'',phone:'',default_daily_rate:''});
  const [showInlineProvider,setShowInlineProvider] = useState(false);
  const [inlineProvider,setInlineProvider] = useState({full_name:'',cpf:'',phone:'',default_daily_rate:''});
  const [inlineProviderBusy,setInlineProviderBusy] = useState(false);
  const [providerSearch,setProviderSearch] = useState('');
  const [selectedProviderId,setSelectedProviderId] = useState<string|null>(null);
  const [receipt,setReceipt] = useState({provider_id:'',description:'',signature_mode:'manual'});
  const [dailyEntries,setDailyEntries] = useState<DailyEntry[]>([{id:'1',service_date:localDateInputValue(),daily_rate:''}]);
  const [printReceipt,setPrintReceipt] = useState<PrintableReceipt|null>(null);
  const [receiptToDelete,setReceiptToDelete] = useState<Receipt|null>(null);
  const [deletingReceipt,setDeletingReceipt] = useState(false);
  const dailyTotal = dailyEntries.reduce((sum,item)=>sum+Math.max(0,Number(item.daily_rate)||0),0);
  const addDailyEntry = () => { const selected=providers.find(p=>p.id===receipt.provider_id); setDailyEntries(items=>[...items,{id:crypto.randomUUID(),service_date:localDateInputValue(),daily_rate:selected&&Number(selected.default_daily_rate)>0?String(selected.default_daily_rate):''}]); };
  const updateDailyEntry = (id:string,field:'service_date'|'daily_rate',value:string) => setDailyEntries(items=>items.map(item=>item.id===id?{...item,[field]:value}:item));
  const removeDailyEntry = (id:string) => setDailyEntries(items=>items.length>1?items.filter(item=>item.id!==id):items);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    if (!supabase) { setError('Supabase não configurado. Cadastre NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY na Vercel.'); setLoading(false); return; }
    try {
      const {data:{user:u},error:authError} = await supabase.auth.getUser();
      // An unauthenticated visitor has no session yet; this is the normal login state.
      // Only surface authentication errors other than the expected missing-session case.
      if (authError && authError.name !== 'AuthSessionMissingError') throw authError;
      if (!u) { setUser(null); setMemberRole(null); setProviders([]); setReceipts([]); setLoading(false); return; }
      setUser(u.email || 'Usuário');
      const {data:m,error:e} = await supabase.from('company_members').select('company_id,role').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();
      if (e) throw e;
      if (!m) { setMemberRole(null); setError('Seu usuário ainda não está associado a uma empresa. Solicite acesso ao administrador.'); setProviders([]); setReceipts([]); setLoading(false); return; }
      setMemberRole(m.role || 'operator');
      const [co,ps,rs] = await Promise.all([
        supabase.from('companies').select('legal_name').eq('id',m.company_id).maybeSingle(),
        supabase.from('providers').select('id,full_name,cpf,phone,default_daily_rate,active').eq('company_id',m.company_id).order('full_name'),
        supabase.from('receipts').select('id,provider_id,receipt_number,description,total_amount,status,issued_at,provider_name_snapshot,daily_count').eq('company_id',m.company_id).order('issued_at',{ascending:false}).limit(100)
      ]);
      if(co.error) throw co.error;
      if(ps.error) throw ps.error;
      if(rs.error) throw rs.error;
      if(co.data?.legal_name) setCompany(co.data.legal_name);
      setProviders((ps.data||[]) as Provider[]); setReceipts((rs.data||[]) as Receipt[]);
    } catch (err) { setError(errorMessage(err, 'Falha ao carregar os dados.')); }
    finally { setLoading(false); }
  },[supabase]);
  useEffect(()=>{
    let active = true;
    const initialize = async () => {
      // Wait until the effect has completed before starting the stateful load.
      await Promise.resolve();
      if (!active) return;
      await load();
    };
    void initialize();

    if (!supabase) return () => { active = false; };
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { setUser(null); setProviders([]); setReceipts([]); }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  },[load,supabase]);
  async function login(e:React.FormEvent){e.preventDefault();if(!supabase){setError('Supabase não configurado. Verifique as variáveis de ambiente na Vercel.');return;}setBusy(true);setError('');try{const {error:e2}=await supabase.auth.signInWithPassword({email,password});if(e2)throw e2;await load();}catch(err){setError(errorMessage(err,'Não foi possível entrar.'));}finally{setBusy(false);}}
  async function signInWithGoogle(){if(!supabase){setError('Supabase não configurado. Verifique as variáveis de ambiente na Vercel.');return;}setBusy(true);setError('');try{const {error:e}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:`${window.location.origin}/auth/callback`,queryParams:{access_type:'offline',prompt:'select_account'}}});if(e)throw e;}catch(err){setError(errorMessage(err,'Não foi possível iniciar o cadastro com Google.'));setBusy(false);}}
  async function logout(){if(!supabase)return;setBusy(true);try{const {error:e}=await supabase.auth.signOut();if(e)throw e;setUser(null);setMemberRole(null);setProviders([]);setReceipts([]);}catch(err){setError(errorMessage(err,'Não foi possível sair.'));}finally{setBusy(false);}}
  async function saveProvider(e:React.FormEvent){
    e.preventDefault();
    if(!supabase){setError('Supabase não configurado.');return;}
    const cpf=provider.cpf.replace(/\D/g,'');
    if(cpf.length!==11){setError('Informe um CPF com 11 dígitos.');return;}
    setBusy(true);setError('');
    try {
      const {data:{user:u},error:authError}=await supabase.auth.getUser();
      if(authError)throw authError;
      if(!u)throw new Error('Sua sessão expirou. Entre novamente.');
      const {data:m,error:memberError}=await supabase.from('company_members').select('company_id').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();
      if(memberError)throw memberError;
      if(!m)throw new Error('Associação da empresa não encontrada.');
      const {error:e2}=await supabase.from('providers').insert({company_id:m.company_id,created_by:u.id,full_name:provider.full_name.trim(),cpf,phone:provider.phone.trim()||null,default_daily_rate:Number(provider.default_daily_rate||0)});
      if(e2)throw e2;
      setNotice('Prestador cadastrado.');setModal(null);setProvider({full_name:'',cpf:'',phone:'',default_daily_rate:''});await load();
    } catch(err) { setError('Falha ao cadastrar prestador: '+errorMessage(err,'verifique os campos e as permissões no Supabase.')); }
    finally { setBusy(false); }
  }
  async function createProviderDuringReceipt(){
    if(!supabase){setError('Supabase não configurado.');return;}
    const cpf=inlineProvider.cpf.replace(/\D/g,'');
    if(!inlineProvider.full_name.trim()){setError('Informe o nome completo do prestador.');return;}
    if(cpf.length!==11){setError('Informe um CPF com 11 dígitos.');return;}
    setInlineProviderBusy(true);setError('');
    try {
      const {data:{user:u},error:authError}=await supabase.auth.getUser();
      if(authError)throw authError;
      if(!u)throw new Error('Sua sessão expirou. Entre novamente.');
      const {data:m,error:memberError}=await supabase.from('company_members').select('company_id').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();
      if(memberError)throw memberError;
      if(!m)throw new Error('Associação da empresa não encontrada.');
      const {data:created,error:insertError}=await supabase.from('providers').insert({
        company_id:m.company_id,created_by:u.id,full_name:inlineProvider.full_name.trim(),cpf,
        phone:inlineProvider.phone.trim()||null,default_daily_rate:Number(inlineProvider.default_daily_rate||0),active:true
      }).select('id,full_name,cpf,phone,default_daily_rate,active').single();
      if(insertError)throw insertError;
      const newProvider=created as Provider;
      setProviders(items=>[...items,newProvider].sort((a,b)=>a.full_name.localeCompare(b.full_name,'pt-BR')));
      setReceipt(current=>({...current,provider_id:newProvider.id}));
      if(Number(newProvider.default_daily_rate)>0){
        setDailyEntries(items=>items.map(item=>!item.daily_rate?{...item,daily_rate:String(newProvider.default_daily_rate)}:item));
      }
      setInlineProvider({full_name:'',cpf:'',phone:'',default_daily_rate:''});
      setShowInlineProvider(false);
      setNotice('Prestador cadastrado e selecionado no recibo.');
    } catch(err) {
      // Supabase/PostgREST errors may be plain objects rather than Error instances.
      // Preserve the database message (RLS, duplicate CPF, constraints) so the user
      // can understand why the inline provider registration was rejected.
      const dbError = err && typeof err === 'object'
        ? err as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown }
        : null;
      const parts = [dbError?.message, dbError?.details, dbError?.hint]
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
      const code = typeof dbError?.code === 'string' ? ` (${dbError.code})` : '';
      setError(parts.length
        ? `Falha ao cadastrar o prestador${code}: ${parts.join(' — ')}`
        : err instanceof Error ? err.message : 'Não foi possível cadastrar o prestador. Verifique sua sessão e as permissões de cadastro.');
    }
    finally { setInlineProviderBusy(false); }
  }
  async function editProvider(item:Provider) {
    const name=window.prompt('Nome completo do prestador',item.full_name); if(name===null)return;
    const phone=window.prompt('Telefone',item.phone||''); if(phone===null)return;
    const rate=window.prompt('Valor padrão da diária',String(item.default_daily_rate)); if(rate===null)return;
    const amount=Number(rate.replace(',','.')); if(!name.trim()||!Number.isFinite(amount)||amount<0){setError('Informe nome e valor de diária válidos.');return;}
    setBusy(true);setError('');
    try {
      const {data:{user:u},error:ae}=await supabase.auth.getUser();if(ae)throw ae;if(!u)throw new Error('Sua sessão expirou.');
      const {data:m,error:me}=await supabase.from('company_members').select('company_id').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();if(me)throw me;if(!m)throw new Error('Associação da empresa não encontrada.');
      const {data,error}=await supabase.from('providers').update({full_name:name.trim(),phone:phone.trim()||null,default_daily_rate:amount}).eq('id',item.id).eq('company_id',m.company_id).select('id').maybeSingle();if(error)throw error;if(!data)throw new Error('Prestador não encontrado ou sem permissão.');
      setNotice('Prestador atualizado.');await load();
    }catch(err){setError('Falha ao atualizar prestador: '+errorMessage(err,'verifique as permissões.'));}finally{setBusy(false);}
  }
  async function deleteProvider(item:Provider) {
    if(!window.confirm('Excluir definitivamente '+item.full_name+'? Recibos vinculados podem impedir a exclusão.'))return;
    setBusy(true);setError('');
    try {
      const {data:{user:u},error:ae}=await supabase.auth.getUser();if(ae)throw ae;if(!u)throw new Error('Sua sessão expirou.');
      const {data:m,error:me}=await supabase.from('company_members').select('company_id').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();if(me)throw me;if(!m)throw new Error('Associação da empresa não encontrada.');
      const {data,error}=await supabase.from('providers').delete().eq('id',item.id).eq('company_id',m.company_id).select('id').maybeSingle();if(error)throw error;if(!data)throw new Error('Prestador não encontrado ou sem permissão.');
      setSelectedProviderId(null);setNotice('Prestador excluído.');await load();
    }catch(err){setError('Falha ao excluir prestador: '+errorMessage(err,'verifique se existem recibos vinculados.'));}finally{setBusy(false);}
  }
  async function editReceiptDescription(item:Receipt) {
    const description=window.prompt('Descrição do serviço',item.description);if(description===null)return;
    if(!description.trim()){setError('A descrição não pode ficar vazia.');return;}
    setBusy(true);setError('');
    try {
      const {data:{user:u},error:ae}=await supabase.auth.getUser();if(ae)throw ae;if(!u)throw new Error('Sua sessão expirou.');
      const {data:m,error:me}=await supabase.from('company_members').select('company_id').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();if(me)throw me;if(!m)throw new Error('Associação da empresa não encontrada.');
      const {data,error}=await supabase.from('receipts').update({description:description.trim()}).eq('id',item.id).eq('company_id',m.company_id).select('id').maybeSingle();if(error)throw error;if(!data)throw new Error('Recibo não encontrado ou sem permissão.');
      setNotice('Descrição do recibo atualizada.');await load();
    }catch(err){setError('Falha ao atualizar recibo: '+errorMessage(err,'verifique as permissões.'));}finally{setBusy(false);}
  }
  async function deleteReceipt(){
    if(!supabase||!receiptToDelete)return;
    setDeletingReceipt(true);setError('');
    try {
      const {data:{user:u},error:authError}=await supabase.auth.getUser();
      if(authError)throw authError;
      if(!u)throw new Error('Sua sessão expirou. Entre novamente.');
      const {data:m,error:memberError}=await supabase.from('company_members').select('company_id').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();
      if(memberError)throw memberError;
      if(!m)throw new Error('Associação da empresa não encontrada.');
      const {data:deleted,error:deleteError}=await supabase.from('receipts').delete().eq('id',receiptToDelete.id).eq('company_id',m.company_id).select('id').maybeSingle();
      if(deleteError)throw deleteError;
      if(!deleted)throw new Error('Não foi possível excluir o recibo. Verifique as permissões de exclusão da sua conta.');
      setReceipts(items=>items.filter(item=>item.id!==receiptToDelete.id));
      setNotice('Recibo excluído com sucesso.');
      setReceiptToDelete(null);
    } catch(err) {
      // Supabase PostgREST errors are plain objects, not always Error instances.
      // Preserve the database message so RLS/FK failures can be diagnosed in the UI.
      const dbError = err && typeof err === 'object' ? err as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown } : null;
      const parts = [dbError?.message, dbError?.details, dbError?.hint]
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
      const code = typeof dbError?.code === 'string' ? ` (${dbError.code})` : '';
      setError(parts.length ? `Falha ao excluir o recibo${code}: ${parts.join(' — ')}` : err instanceof Error ? err.message : 'Não foi possível excluir o recibo. Consulte os logs do banco de dados.');
    }
    finally { setDeletingReceipt(false); }
  }
  function printReceiptDocument(){
    if(!printReceipt)return;
    const printWindow=window.open('','_blank');
    if(!printWindow){setError('O navegador bloqueou a janela de impressão. Permita pop-ups para este site e tente novamente.');return;}
    const escapeHtml=(value:string|number)=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]||char));
    const rows=printReceipt.entries.map(item=>`<tr><td><strong>${escapeHtml(new Date(item.service_date+'T12:00:00').toLocaleDateString('pt-BR'))}</strong></td><td>${escapeHtml(printReceipt.description)}</td><td>${escapeHtml(money(Number(item.daily_rate)))}</td></tr>`).join('');
    const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Recibo ${escapeHtml(printReceipt.receipt_number)}</title><style>
      @page{size:A4;margin:18mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#202b3b;font-family:Arial,sans-serif;font-size:12px;line-height:1.7;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .document{width:100%;padding:0}.brand{font-size:17px;font-weight:800;letter-spacing:.5px;border-bottom:2px solid #26364d;padding-bottom:14px;margin-bottom:42px}
      h1{text-align:center;font-size:21px;letter-spacing:.7px;margin:0 0 8px}.number{text-align:center;color:#63738b;font-weight:700;margin:0 0 42px}
      .intro{margin:0 0 36px;font-size:13px}.intro strong{font-weight:700}h2{font-size:14px;margin:0 0 12px}
      table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:14px}th,td{border:1px solid #dce2ea;padding:10px;text-align:left;font-size:12px}th{font-weight:700}th:nth-child(1){width:40%}th:nth-child(2){width:30%}th:nth-child(3){width:30%}tfoot td{font-weight:800}.written{margin-top:24px}.date{margin-top:30px}
      .signature{width:65%;margin:95px auto 10px;border-top:1px solid #26364d;text-align:center;padding-top:8px;font-size:11px}.footnote{text-align:center;color:#748196;font-size:9px;margin-top:28px}
      @media print{body{width:100%}table{break-inside:avoid}tr{break-inside:avoid}}
    </style></head><body><main class="document"><div class="brand">${escapeHtml(printReceipt.company)}</div><h1>RECIBO DE PRESTAÇÃO DE SERVIÇOS</h1><p class="number">Nº ${escapeHtml(String(printReceipt.receipt_number).padStart(6,'0'))}</p>
      <p class="intro">Eu, <strong>${escapeHtml(printReceipt.provider_name)}</strong>, CPF <strong>${escapeHtml(formatCpf(printReceipt.provider_cpf))}</strong>, recebi da empresa <strong>LONDON DRINKS LTDA</strong>, CNPJ nº <strong>38.498.322/0001-85</strong>, o valor total de <strong>${escapeHtml(money(printReceipt.total))}</strong> (<strong>${escapeHtml(amountInWords(printReceipt.total))}</strong>), referente ao pagamento de prestação de serviço freelancer (<strong>${escapeHtml(printReceipt.description)}</strong>). Brasília, ${escapeHtml(new Date(printReceipt.issued_at).toLocaleDateString("pt-BR"))}.</p>
      <h2>Discriminação das diárias</h2><table><thead><tr><th>Data do serviço</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="2">TOTAL</td><td>${escapeHtml(money(printReceipt.total))}</td></tr></tfoot></table>
      <p class="written">Total do recibo: ${escapeHtml(money(printReceipt.total))}.</p><p class="date">Emitido em ${escapeHtml(new Date(printReceipt.issued_at).toLocaleDateString('pt-BR'))}.</p>
      <div class="signature">Assinatura do prestador</div><p class="footnote">Documento emitido eletronicamente pelo Receipt Manager. Assinatura manual deve ser realizada no campo acima.</p>
    </main><script>window.addEventListener('load',function(){window.focus();window.print();});window.addEventListener('afterprint',function(){window.close();});</script></body></html>`;
    printWindow.document.open();printWindow.document.write(html);printWindow.document.close();
  }
  async function saveReceipt(e:React.FormEvent){
    e.preventDefault();
    if(!supabase){setError('Supabase não configurado.');return;}
    const dates=dailyEntries.map(item=>item.service_date);
    if(!receipt.provider_id){setError('Selecione um prestador.');return;}
    if(!receipt.description.trim()){setError('Informe a descrição do serviço.');return;}
    if(new Set(dates).size!==dates.length){setError('Não repita a mesma data no recibo.');return;}
    if(dailyEntries.some(item=>!item.service_date||!Number.isFinite(Number(item.daily_rate))||Number(item.daily_rate)<=0)){setError('Informe uma data e um valor válido para cada diária.');return;}
    setBusy(true);setError('');
    try {
      const {data:{user:u},error:authError}=await supabase.auth.getUser();
      if(authError)throw authError;
      if(!u)throw new Error('Sua sessão expirou. Entre novamente.');
      const {data:m,error:memberError}=await supabase.from('company_members').select('company_id').eq('user_id',u.id).eq('active',true).limit(1).maybeSingle();
      if(memberError)throw memberError;
      if(!m)throw new Error('Associação da empresa não encontrada.');
      const selectedProvider=providers.find(p=>p.id===receipt.provider_id);
      if(!selectedProvider)throw new Error('Prestador não encontrado ou inativo.');
      const {data:createdId,error:rpcError}=await supabase.rpc('create_paid_receipt',{
        p_company_id:m.company_id,p_provider_id:receipt.provider_id,p_description:receipt.description.trim(),
        p_daily_entries:dailyEntries.map(({service_date,daily_rate})=>({service_date,daily_rate:Number(daily_rate)})),
        p_signature_mode:receipt.signature_mode
      });
      if(rpcError)throw rpcError;
      if(typeof createdId!=='string')throw new Error('O banco não retornou o identificador do recibo.');
      const {data:createdReceipt,error:receiptError}=await supabase.from('receipts')
        .select('id,receipt_number,issued_at,provider_name_snapshot,total_amount,daily_count').eq('id',createdId).single();
      if(receiptError)throw new Error('Recibo registrado, mas não foi possível carregar seus dados: '+receiptError.message);
      setPrintReceipt({receipt_number:createdReceipt.receipt_number,provider_name:createdReceipt.provider_name_snapshot,provider_cpf:selectedProvider.cpf,description:receipt.description.trim(),entries:dailyEntries.map(item=>({...item})),total:Number(createdReceipt.total_amount),issued_at:createdReceipt.issued_at,company});
      setNotice('Recibo emitido e registrado.');setModal(null);setReceipt({provider_id:'',description:'',signature_mode:'manual'});
      setDailyEntries([{id:crypto.randomUUID(),service_date:localDateInputValue(),daily_rate:''}]);
      await load();
    } catch(err) { setError('Falha ao emitir recibo: '+errorMessage(err,'verifique os dados e as permissões no Supabase.')); }
    finally { setBusy(false); }
  }
  if(loading)return <main className="loading"> <ReceiptText/> Carregando ambiente...</main>;
  if(!user)return <main className="auth"><section className="auth-brand"><ReceiptText size={34}/><span>Receipt Manager</span><h1>Organize seus pagamentos.<br/><em>Emita com confiança.</em></h1><p>Centralize prestadores, diárias e comprovantes em um só lugar.</p></section><form className="auth-form" onSubmit={login}><ShieldCheck size={28}/><small>BEM-VINDO DE VOLTA</small><h2>Acesse sua conta</h2><label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<p className="error">{error}</p>}<button disabled={busy}>{busy?'Entrando...':'Entrar na plataforma'} <ArrowRight size={17}/></button><div className="auth-divider"><span>ou</span></div><button type="button" className="google-button" onClick={signInWithGoogle} disabled={busy}><span className="google-mark">G</span>{busy?'Conectando...':'Continuar com Google'}</button><p className="auth-caption">Novo por aqui? O cadastro será criado automaticamente na primeira autorização.</p></form></main>;
  const issued=receipts.filter(r=>r.status==='issued'), total=issued.reduce((s,r)=>s+Number(r.total_amount),0), q=search.toLowerCase();
  const shownReceipts=receipts.filter(r=>(r.provider_name_snapshot+' '+r.description+' '+r.receipt_number).toLowerCase().includes(q));
  const shownProviders=providers.filter(p=>(p.full_name+' '+p.cpf).toLowerCase().includes(q));
  const selectedProvider=providers.find(p=>p.id===selectedProviderId)||null;
  const selectedProviderReceipts=selectedProvider?receipts.filter(r=>r.provider_id===selectedProvider.id).sort((a,b)=>new Date(b.issued_at).getTime()-new Date(a.issued_at).getTime()):[];
  const selectedProviderIssued=selectedProviderReceipts.filter(r=>r.status==='issued');
  const selectedProviderTotal=selectedProviderIssued.reduce((sum,r)=>sum+Number(r.total_amount),0);
  const selectedProviderDailyCount=selectedProviderIssued.reduce((sum,r)=>sum+Number(r.daily_count||0),0);
  const canOperate=Boolean(memberRole);
  return <main className="shell"><aside className="sidebar"><div className="brand"><ReceiptText/> <b>Receipt Manager</b></div><div className="company">{company}</div><small>ESPAÇO DE TRABALHO</small>{(['overview','receipts','providers','settings'] as Tab[]).map(t=><button className={tab===t?'nav active':'nav'} key={t} onClick={()=>{setTab(t);setSearch('')}}>{t==='overview'?'Visão geral':t==='receipts'?'Recibos':t==='providers'?'Prestadores':'Configurações'}</button>)}<div className="account"><span>{user}</span><button className="logout" onClick={logout}><LogOut size={17}/> Sair</button></div></aside><section className="main"><header><span>Workspace / <b>{tab==='overview'?'Visão geral':tab==='receipts'?'Recibos':tab==='providers'?'Prestadores':'Configurações'}</b></span><span className="secure"><i/> Conexão segura</span></header><div className="content">{error&&<div className="error"><Activity size={16}/>{error}<button onClick={()=>setError('')}>×</button></div>}{notice&&<div className="success"><Check size={16}/>{notice}<button onClick={()=>setNotice('')}>×</button></div>}
  <div className="heading"><div><small>PAINEL DE CONTROLE</small><h1>{tab==='overview'?'Visão geral':tab==='receipts'?'Recibos':tab==='providers'?'Prestadores':'Configurações'}</h1><p>Resumo da operação e movimentação de recibos.</p></div>{tab!=='settings'&&canOperate&&<button className="primary" onClick={()=>setModal(tab==='providers'?'provider':'receipt')}><Plus size={17}/> {tab==='providers'?'Novo prestador':'Novo recibo'}</button>}</div>
  {tab==='overview'&&<><div className="notice"><ShieldCheck/> <div><b>Emissão segura e rastreável</b><p>Os recibos são registrados após confirmação do pagamento e recebem numeração automática.</p></div></div><div className="metrics"><article><FileText/><small>Recibos emitidos</small><strong>{issued.length}</strong></article><article><Wallet/><small>Valor registrado</small><strong>{money(total)}</strong></article><article><Users/><small>Prestadores ativos</small><strong>{providers.filter(p=>p.active).length}</strong></article><article><CalendarDays/><small>Diárias registradas</small><strong>{issued.reduce((s,r)=>s+r.daily_count,0)}</strong></article></div></>}
  {(tab==='overview'||tab==='receipts')&&<section className="panel"><div className="panel-title"><div><h2>{tab==='overview'?'Últimos recibos':'Todos os recibos'}</h2><p>Acompanhe as emissões mais recentes.</p></div>{tab==='overview'&&<button className="link" onClick={()=>setTab('receipts')}>Ver todos →</button>}</div>{tab==='receipts'&&<input className="search" placeholder="Buscar número, prestador ou descrição" value={search} onChange={e=>setSearch(e.target.value)}/>}<div className="table-wrap"><table><thead><tr><th>Nº RECIBO</th><th>PRESTADOR</th><th>DESCRIÇÃO</th><th>EMISSÃO</th><th>VALOR</th><th>STATUS</th>{tab==='receipts'&&canOperate&&<th>AÇÕES</th>}</tr></thead><tbody>{(tab==='overview'?receipts.slice(0,6):shownReceipts).map(r=><tr key={r.id}><td>#{String(r.receipt_number).padStart(6,'0')}</td><td>{r.provider_name_snapshot}</td><td>{r.description}</td><td>{new Date(r.issued_at).toLocaleDateString('pt-BR')}</td><td>{money(r.total_amount)}</td><td><span className="status">{r.status==='issued'?'Emitido':'Cancelado'}</span></td>{tab==='receipts'&&canOperate&&<td><button type="button" className="link" onClick={()=>void editReceiptDescription(r)}>Editar</button> <button type="button" className="delete-receipt-button" onClick={()=>setReceiptToDelete(r)} title="Excluir recibo" aria-label={'Excluir recibo '+r.receipt_number}><Trash2 size={15}/></button></td>}</tr>)}</tbody></table>{receipts.length===0&&<p className="empty">Nenhum recibo emitido ainda.</p>}</div></section>}
  {tab==='providers'&&<section className="panel"><div className="panel-title"><h2>Prestadores cadastrados</h2><span>{shownProviders.length} cadastro(s)</span></div><input className="search" placeholder="Buscar nome ou CPF" value={search} onChange={e=>setSearch(e.target.value)}/><div className="table-wrap"><table><thead><tr><th>PRESTADOR</th><th>CPF</th><th>TELEFONE</th><th>DIÁRIA PADRÃO</th><th>STATUS</th>{canOperate&&<th>AÇÕES</th>}</tr></thead><tbody>{shownProviders.map(p=><tr key={p.id} className="provider-table-row" onClick={()=>setSelectedProviderId(p.id)}><td><button type="button" className="provider-name-link" onClick={e=>{e.stopPropagation();setSelectedProviderId(p.id)}}>{p.full_name}</button></td><td>{p.cpf}</td><td>{p.phone||'—'}</td><td>{money(p.default_daily_rate)}</td><td><span className="status">{p.active?'Ativo':'Inativo'}</span></td>{canOperate&&<td><button type="button" className="link" onClick={e=>{e.stopPropagation();void editProvider(p)}}>Editar</button> <button type="button" className="link" onClick={e=>{e.stopPropagation();void deleteProvider(p)}}>Excluir</button></td>}</tr>)}</tbody></table>{shownProviders.length===0&&<p className="empty">Nenhum prestador cadastrado.</p>}</div></section>}
  {tab==='settings'&&<SettingsPanel isAdmin={memberRole==='admin'}/>}
  <footer>Receipt Manager · {company} <span>Dados sincronizados com Supabase</span></footer></div></section>
  {receiptToDelete&&<div className="backdrop" onClick={e=>{if(e.target===e.currentTarget&&!deletingReceipt)setReceiptToDelete(null)}}><section className="modal delete-confirm-modal"><div className="panel-title"><div><small>CONFIRMAÇÃO</small><h2>Excluir recibo?</h2></div><button className="close" disabled={deletingReceipt} onClick={()=>setReceiptToDelete(null)}>×</button></div><p>Você está prestes a excluir o recibo <b>#{String(receiptToDelete.receipt_number).padStart(6,'0')}</b> de <b>{receiptToDelete.provider_name_snapshot}</b>, no valor de <b>{money(receiptToDelete.total_amount)}</b>.</p><p className="delete-warning">Esta ação é permanente e o recibo deixará de aparecer no histórico e no dashboard do prestador.</p><div className="delete-confirm-actions"><button type="button" className="secondary-button" disabled={deletingReceipt} onClick={()=>setReceiptToDelete(null)}>Manter recibo</button><button type="button" className="danger-button" disabled={deletingReceipt} onClick={()=>void deleteReceipt()}><Trash2 size={15}/>{deletingReceipt?'Excluindo...':'Excluir definitivamente'}</button></div></section></div>}  {selectedProvider&&<div className="backdrop provider-dashboard-backdrop" onClick={e=>{if(e.target===e.currentTarget)setSelectedProviderId(null)}}><section className="modal provider-dashboard"><div className="panel-title"><div><small>PERFIL DO PRESTADOR</small><h2>{selectedProvider.full_name}</h2><p>Cadastro, desempenho e histórico de recibos.</p></div><button className="close" onClick={()=>setSelectedProviderId(null)}>×</button></div><div className="provider-profile-grid"><article><span>CPF</span><b>{selectedProvider.cpf}</b></article><article><span>Telefone</span><b>{selectedProvider.phone||'Não informado'}</b></article><article><span>Diária padrão</span><b>{money(selectedProvider.default_daily_rate)}</b></article><article><span>Situação</span><b>{selectedProvider.active?'Ativo':'Inativo'}</b></article></div><div className="provider-dashboard-metrics"><article><small>Recibos emitidos</small><strong>{selectedProviderIssued.length}</strong></article><article><small>Total recebido</small><strong>{money(selectedProviderTotal)}</strong></article><article><small>Diárias registradas</small><strong>{selectedProviderDailyCount}</strong></article></div><section className="provider-receipt-history"><div className="panel-title"><div><h3>Histórico de recibos</h3><p>{selectedProviderReceipts.length} registro(s) encontrado(s)</p></div></div>{selectedProviderReceipts.length===0?<p className="empty">Este prestador ainda não possui recibos.</p>:<div className="table-wrap"><table><thead><tr><th>Nº RECIBO</th><th>DESCRIÇÃO</th><th>EMISSÃO</th><th>VALOR</th><th>STATUS</th></tr></thead><tbody>{selectedProviderReceipts.map(r=><tr key={r.id}><td>#{String(r.receipt_number).padStart(6,'0')}</td><td>{r.description}</td><td>{new Date(r.issued_at).toLocaleDateString('pt-BR')}</td><td>{money(r.total_amount)}</td><td><span className="status">{r.status==='issued'?'Emitido':'Cancelado'}</span></td></tr>)}</tbody></table></div>}</section>{canOperate&&<div className="provider-dashboard-actions"><button type="button" className="primary" onClick={()=>{setReceipt(current=>({...current,provider_id:selectedProvider.id}));setProviderSearch(selectedProvider.full_name);setSelectedProviderId(null);setModal('receipt')}}><Plus size={16}/> Emitir recibo para este prestador</button></div>}</section></div>}  {modal&&<div className="backdrop" onClick={e=>{if(e.target===e.currentTarget)setModal(null)}}><section className="modal"><div className="panel-title"><div><small>{modal==='provider'?'BASE DE CADASTROS':'EMISSÃO DE DOCUMENTO'}</small><h2>{modal==='provider'?'Novo prestador':'Emitir novo recibo'}</h2></div><button className="close" onClick={()=>setModal(null)}>×</button></div>{modal==='provider'?<form onSubmit={saveProvider}><label>Nome completo<input value={provider.full_name} onChange={e=>setProvider({...provider,full_name:e.target.value})} required/></label><label>CPF<input value={provider.cpf} onChange={e=>setProvider({...provider,cpf:e.target.value})} minLength={11} required/></label><label>Telefone<input value={provider.phone} onChange={e=>setProvider({...provider,phone:e.target.value})}/></label><label>Valor padrão da diária<input type="number" min="0" step=".01" value={provider.default_daily_rate} onChange={e=>setProvider({...provider,default_daily_rate:e.target.value})}/></label><button className="primary" disabled={busy}>{busy?'Salvando...':'Salvar prestador'}</button></form>:<form onSubmit={saveReceipt}><div className="provider-field"><label>Prestador<input list="active-providers" placeholder="Digite para pesquisar pelo nome..." value={providers.find(p=>p.id===receipt.provider_id)?.full_name||providerSearch} onChange={e=>{const typed=e.target.value;setProviderSearch(typed);const match=providers.find(p=>p.active&&p.full_name.toLocaleLowerCase('pt-BR')===typed.trim().toLocaleLowerCase('pt-BR'));setReceipt(current=>({...current,provider_id:match?.id||''}));if(match&&Number(match.default_daily_rate)>0)setDailyEntries(items=>items.map(item=>!item.daily_rate?{...item,daily_rate:String(match.default_daily_rate)}:item));}} required={!receipt.provider_id}/><datalist id="active-providers">{providers.filter(p=>p.active).map(p=><option key={p.id} value={p.full_name}/>)}</datalist></label><button type="button" className="link add-provider-inline" onClick={()=>setShowInlineProvider(value=>!value)}><Plus size={15}/>{showInlineProvider?"Fechar cadastro":"Novo prestador"}</button></div>{showInlineProvider&&<section className="inline-provider"><div className="inline-provider-heading"><b>Cadastrar prestador</b><span>O cadastro será salvo e selecionado automaticamente.</span></div><div className="inline-provider-grid"><label>Nome completo<input value={inlineProvider.full_name} onChange={e=>setInlineProvider({...inlineProvider,full_name:e.target.value})} required/></label><label>CPF<input value={inlineProvider.cpf} onChange={e=>setInlineProvider({...inlineProvider,cpf:e.target.value})} minLength={11} placeholder="11 dígitos" required/></label><label>Telefone<input value={inlineProvider.phone} onChange={e=>setInlineProvider({...inlineProvider,phone:e.target.value})}/></label><label>Diária padrão (R$)<input type="number" min="0" step=".01" value={inlineProvider.default_daily_rate} onChange={e=>setInlineProvider({...inlineProvider,default_daily_rate:e.target.value})}/></label></div><button type="button" className="primary inline-save" onClick={()=>void createProviderDuringReceipt()} disabled={inlineProviderBusy}>{inlineProviderBusy?'Salvando...':'Salvar e selecionar prestador'}</button></section>}<label>Descrição do serviço<input list="service-descriptions" value={receipt.description} onChange={e=>setReceipt({...receipt,description:e.target.value})} placeholder="Selecione ou digite o serviço" required/><datalist id="service-descriptions"><option value="Cumin"/><option value="Bar"/><option value="Garçom"/><option value="Karaokê"/></datalist></label><div className="daily-heading"><b>Diárias do recibo</b><button type="button" className="link" onClick={addDailyEntry}><Plus size={15}/> Adicionar diária</button></div>{dailyEntries.map((entry,index)=><div className="daily-row" key={entry.id}><div className="daily-index">{String(index+1).padStart(2,'0')}</div><label>Data do serviço<input type="date" value={entry.service_date} onChange={e=>updateDailyEntry(entry.id,'service_date',e.target.value)} required/></label><label>Valor da diária (R$)<input type="number" min=".01" step=".01" value={entry.daily_rate} onChange={e=>updateDailyEntry(entry.id,'daily_rate',e.target.value)} required/></label><button type="button" className="remove-daily" onClick={()=>removeDailyEntry(entry.id)} disabled={dailyEntries.length===1} aria-label="Remover diária"><span>×</span></button></div>)}<div className="receipt-total"><span>{dailyEntries.length} diária(s) · Total do recibo</span><strong>{money(dailyTotal)}</strong></div><label>Forma de assinatura<select value={receipt.signature_mode} onChange={e=>setReceipt({...receipt,signature_mode:e.target.value})}><option value="manual">Manual (papel)</option></select></label><p className="hint">Ao emitir, você confirma que todos os serviços foram pagos. As datas não podem se repetir.</p><button className="primary" disabled={busy||providers.length===0||dailyTotal<=0}>{busy?'Emitindo...':'Confirmar e emitir recibo'}</button></form>}</section></div>}{printReceipt&&<div className="print-preview"><div className="print-actions"><button className="primary" onClick={printReceiptDocument}><FileText size={16}/> Imprimir / salvar PDF</button><button className="close" onClick={()=>setPrintReceipt(null)}>×</button></div><article className="print-document"><div className="print-brand">{printReceipt.company}</div><h1>RECIBO DE PRESTAÇÃO DE SERVIÇOS</h1><p className="print-number">Nº {String(printReceipt.receipt_number).padStart(6,'0')}</p><p>Eu, <b>{printReceipt.provider_name}</b>, CPF <b>{formatCpf(printReceipt.provider_cpf)}</b>, recebi da empresa <b>LONDON DRINKS LTDA</b>, CNPJ nº <b>38.498.322/0001-85</b>, o valor total de <b>{money(printReceipt.total)}</b> (<b>{amountInWords(printReceipt.total)}</b>), referente ao pagamento de prestação de serviço freelancer (<b>{printReceipt.description}</b>). Brasília, {new Date(printReceipt.issued_at).toLocaleDateString("pt-BR")}.</p><h3>Discriminação das diárias</h3><table><thead><tr><th>Data do serviço</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>{printReceipt.entries.map(item=><tr key={item.id}><td>{new Date(item.service_date+'T12:00:00').toLocaleDateString('pt-BR')}</td><td>{printReceipt.description}</td><td>{money(Number(item.daily_rate))}</td></tr>)}</tbody><tfoot><tr><td colSpan={2}>TOTAL</td><td>{money(printReceipt.total)}</td></tr></tfoot></table><p className="print-written">Total do recibo: {money(printReceipt.total)}.</p><p className="print-date">Emitido em {new Date(printReceipt.issued_at).toLocaleDateString('pt-BR')}.</p><div className="signature-line"><span>Assinatura do prestador</span></div><small>Documento emitido eletronicamente pelo Receipt Manager. Assinatura manual deve ser realizada no campo acima.</small></article></div>}</main>;
}
