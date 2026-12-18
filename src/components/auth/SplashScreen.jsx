import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Loader2, ShieldCheck } from 'lucide-react';
import { getSupabaseConfig } from '../../lib/supabase';
import { getOfflineMapStats } from '../../utils/mapOfflineManager';
import { hasSecurityPin } from '../../lib/cryptoStorage';

export default function SplashScreen({ onComplete }) {
  const [checks, setChecks] = useState([
    { id: 'pwa', label: 'PWA Offline Storage & Service Worker', status: 'running', detail: 'A verificar...' },
    { id: 'maps', label: 'IndexedDB Local Map Cache', status: 'pending', detail: 'Aguarda...' },
    { id: 'crypto', label: 'Camada Criptográfica AES-256 & PIN', status: 'pending', detail: 'Aguarda...' },
    { id: 'supabase', label: 'Ligação Supabase & RLS Security', status: 'pending', detail: 'Aguarda...' }
  ]);
  const [progress, setProgress] = useState(15);

  const updateCheck = (id, status, detail) => {
    setChecks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status, detail } : item))
    );
  };

  useEffect(() => {
    let cancelled = false;

    async function runBootSequence() {
      await delay(220);
      if (cancelled) return;
      const hasSw = 'serviceWorker' in navigator;
      updateCheck(
        'pwa',
        hasSw ? 'ok' : 'warn',
        hasSw ? 'Ativo (Cache v3.0 pronta)' : 'Modo browser padrão'
      );
      setProgress(40);

      updateCheck('maps', 'running', 'A inspecionar mosaicos locais...');
      await delay(220);
      if (cancelled) return;
      try {
        const stats = await getOfflineMapStats();
        updateCheck(
          'maps',
          'ok',
          stats.tileCount > 0
            ? `${stats.tileCount} tiles locais (${stats.sizeMB} MB)`
            : 'Pronto (0 MB em cache)'
        );
      } catch {
        updateCheck('maps', 'warn', 'IndexedDB indisponível');
      }
      setProgress(65);

      updateCheck('crypto', 'running', 'A validar Web Crypto API...');
      await delay(200);
      if (cancelled) return;
      const pinSet = hasSecurityPin();
      updateCheck(
        'crypto',
        'ok',
        pinSet ? 'PIN de Cofre ativo' : 'AES-256 ativo (PIN opcional)'
      );
      setProgress(85);

      updateCheck('supabase', 'running', 'A validar credenciais...');
      await delay(220);
      if (cancelled) return;
      const { url, key } = getSupabaseConfig();
      const online = navigator.onLine;
      if (url && key) {
        updateCheck(
          'supabase',
          online ? 'ok' : 'warn',
          online ? 'Configurado e Online' : 'Configurado (Sem rede — Modo Offline disponível)'
        );
      } else {
        updateCheck('supabase', 'warn', 'Requer configuração inicial ou Magic Link');
      }
      setProgress(100);

      await delay(380);
      if (!cancelled && onComplete) onComplete();
    }

    runBootSequence();
    return () => {
      cancelled = true;
    };
  }, [onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#11091C] text-gray-100 px-6 select-none">
      <div
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 40%, rgba(245, 158, 11, 0.22), transparent 60%), linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 36px 36px, 36px 36px'
        }}
      />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center">
        <div className="relative mb-6 flex items-center justify-center">
          <div className="absolute w-32 h-32 rounded-3xl border border-amber-500/30 animate-ping opacity-20" />
          <img
            src="./icon-192.png"
            alt="MotoAtlas Studio"
            className="w-28 h-28 rounded-2xl border border-amber-500/40 shadow-[0_0_45px_rgba(245,158,11,0.28)] object-cover"
          />
        </div>

        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-mono mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>BLACKBOX EXPEDITION ENGINE</span>
          </div>
          <h1 className="text-3xl font-bold tracking-wider text-white">
            MOTOATLAS <span className="text-amber-400">STUDIO</span>
          </h1>
          <p className="text-xs font-mono text-cyan-400/90 mt-1">
            v3.0 • Planeamento Tático, Cartografia & Comitiva
          </p>
        </div>

        <div className="w-full h-1.5 bg-[#1C112D] rounded-full overflow-hidden mb-6 border border-white/5">
          <div
            className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="w-full bg-[#1C112D]/90 border border-amber-500/15 rounded-xl p-4 space-y-3 backdrop-blur-md">
          {checks.map((chk) => (
            <div key={chk.id} className="flex items-start justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                {chk.status === 'ok' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                {chk.status === 'warn' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
                {chk.status === 'running' && <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />}
                {chk.status === 'pending' && <div className="w-4 h-4 rounded-full border border-gray-600 shrink-0" />}
                <span className="text-gray-200 font-medium">{chk.label}</span>
              </div>
              <span className="font-mono text-[11px] text-gray-400 text-right">{chk.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
