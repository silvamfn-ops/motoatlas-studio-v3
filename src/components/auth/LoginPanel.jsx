import React, { useState } from 'react';
import {
  Lock,
  Mail,
  KeyRound,
  WifiOff,
  Settings,
  Link2,
  Check,
  ShieldAlert,
  UserPlus,
  LogIn
} from 'lucide-react';
import {
  getSupabase,
  getSupabaseConfig,
  saveSupabaseConfig,
  generateMagicSetupLink
} from '../../lib/supabase';
import {
  hasSecurityPin,
  setSecurityPin,
  verifySecurityPin
} from '../../lib/cryptoStorage';

export default function LoginPanel({ onAuthenticated, onEnterOffline }) {
  const initialCfg = getSupabaseConfig();
  const [showConfig, setShowConfig] = useState(!initialCfg.url || !initialCfg.key);
  const [supabaseUrl, setSupabaseUrl] = useState(initialCfg.url);
  const [supabaseKey, setSupabaseKey] = useState(initialCfg.key);
  const [magicCopied, setMagicCopied] = useState(false);

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const pinConfigured = hasSecurityPin();

  const handleSaveConfig = (e) => {
    e.preventDefault();
    if (!supabaseUrl.trim() || !supabaseKey.trim()) {
      setErrorMsg('Preenche o Project URL e a Anon Key do Supabase.');
      return;
    }
    saveSupabaseConfig(supabaseUrl, supabaseKey);
    setErrorMsg('');
    setInfoMsg('Credenciais Supabase guardadas localmente.');
    setShowConfig(false);
  };

  const handleCopyMagicLink = async () => {
    const link = generateMagicSetupLink();
    if (!link) {
      setErrorMsg('Guarda primeiro o URL e a Anon Key para gerar o Magic Link.');
      return;
    }
    await navigator.clipboard.writeText(link);
    setMagicCopied(true);
    setTimeout(() => setMagicCopied(false), 2500);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const supabase = getSupabase();
    if (!supabase) {
      setShowConfig(true);
      setErrorMsg('Configura primeiro a ligação ao projeto Supabase.');
      return;
    }

    if (pin.trim()) {
      if (!/^\d{4,6}$/.test(pin.trim())) {
        setErrorMsg('O PIN de segurança deve ter entre 4 e 6 dígitos numéricos.');
        return;
      }
      if (pinConfigured) {
        const valid = await verifySecurityPin(pin.trim());
        if (!valid) {
          setErrorMsg('PIN de privacidade do Cofre incorreto.');
          return;
        }
      } else {
        await setSecurityPin(pin.trim());
      }
    } else if (pinConfigured) {
      setErrorMsg('Introduz o PIN de segurança configurado para desbloquear o Cofre.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password
        });
        if (error) throw error;
        if (data.session) {
          onAuthenticated(data.session);
        } else {
          setInfoMsg('Conta criada! Verifica o teu email ou inicia sessão.');
          setMode('login');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });
        if (error) throw error;
        if (data.session) {
          onAuthenticated(data.session);
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Falha na autenticação.');
    } finally {
      setLoading(false);
    }
  };

  const handleOfflineBypass = async () => {
    if (pinConfigured) {
      const valid = await verifySecurityPin(pin.trim());
      if (!valid) {
        setErrorMsg('Introduz o PIN correto para aceder aos dados locais em Modo Offline.');
        return;
      }
    }
    onEnterOffline();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#11091C] text-gray-100 p-4 relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(6, 182, 212, 0.15), transparent 45%), radial-gradient(circle at 80% 80%, rgba(245, 158, 11, 0.18), transparent 50%)'
        }}
      />

      <div className="relative z-10 w-full max-w-md bg-[#1C112D]/95 border border-amber-500/20 rounded-2xl shadow-2xl backdrop-blur-xl overflow-hidden">
        <div className="bg-[#241738] px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="./icon-192.png"
              alt="MotoAtlas Studio"
              className="w-11 h-11 rounded-xl border border-amber-500/40 object-cover"
            />
            <div>
              <h2 className="font-bold text-lg tracking-wide text-white leading-tight">
                MOTOATLAS <span className="text-amber-400">STUDIO</span>
              </h2>
              <p className="text-[11px] font-mono text-cyan-400">Acesso Seguro & Comitiva</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowConfig(!showConfig)}
            title="Configuração Supabase & Magic Link"
            className={`p-2 rounded-lg border transition ${
              showConfig
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-[#1C112D] border-white/10 text-gray-400 hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs">
              {infoMsg}
            </div>
          )}

          {showConfig ? (
            <form onSubmit={handleSaveConfig} className="space-y-3.5 bg-[#11091C]/70 p-4 rounded-xl border border-amber-500/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Ligação Supabase Backend
                </span>
                <button
                  type="button"
                  onClick={handleCopyMagicLink}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono text-cyan-400 hover:text-cyan-300"
                >
                  {magicCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  {magicCopied ? 'Magic Link Copiado!' : 'Gerar Magic Link'}
                </button>
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Project URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://xyzcompany.supabase.co"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#1C112D] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Anon Public Key</label>
                <input
                  type="password"
                  required
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  value={supabaseKey}
                  onChange={(e) => setSupabaseKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#1C112D] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11091C] font-semibold text-xs transition"
              >
                Guardar Credenciais Supabase
              </button>
            </form>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#11091C] border border-white/10">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition ${
                    mode === 'login'
                      ? 'bg-[#241738] text-amber-400 border border-amber-500/30'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Iniciar Sessão
                </button>
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition ${
                    mode === 'signup'
                      ? 'bg-[#241738] text-amber-400 border border-amber-500/30'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Novo Organizador
                </button>
              </div>

              <div>
                <label className="block text-xs text-gray-300 mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="piloto@motoatlas.pt"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-300 mb-1">Palavra-passe</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  {pinConfigured
                    ? 'PIN de Privacidade do Cofre (Obrigatório)'
                    : 'Definir PIN do Cofre (4-6 dígitos, opcional)'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-cyan-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    placeholder={pinConfigured ? 'Introduz o teu PIN' : 'Ex: 2580'}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-sm font-mono tracking-widest text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#11091C] font-bold text-sm transition shadow-lg shadow-amber-500/15"
              >
                {loading
                  ? 'A autenticar...'
                  : mode === 'login'
                  ? 'Entrar no Cockpit'
                  : 'Criar Conta & Entrar'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={handleOfflineBypass}
              className="w-full py-2.5 px-4 rounded-xl bg-[#11091C] hover:bg-[#241738] border border-cyan-500/30 text-cyan-300 text-xs font-medium flex items-center justify-center gap-2 transition"
            >
              <WifiOff className="w-4 h-4 text-cyan-400" />
              <span>Entrar em Modo Offline (Cache Local Encriptada)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
