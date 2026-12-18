import React, { useState } from 'react';
import { Shield, Download, Upload, X, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { createEncryptedTripPackage, decryptTripPackage } from '../../lib/cryptoStorage';

export default function OfflinePackageModal({
  isOpen,
  onClose,
  activeTripBundle,
  onImportDecryptedBundle
}) {
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  if (!isOpen) return null;

  const handleExportPackage = async () => {
    if (!activeTripBundle?.trip) {
      setFeedback({ type: 'error', text: 'Seleciona uma expedição antes de exportar.' });
      return;
    }
    if (passphrase.trim().length < 4) {
      setFeedback({
        type: 'error',
        text: 'Define um PIN ou palavra-passe (mínimo 4 caracteres) para encriptar o ficheiro.'
      });
      return;
    }

    setBusy(true);
    setFeedback({ type: '', text: '' });
    try {
      const encryptedObj = await createEncryptedTripPackage(activeTripBundle, passphrase);
      const blob = new Blob([JSON.stringify(encryptedObj, null, 2)], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const safeTitle = (activeTripBundle.trip.title || 'expedicao')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_');

      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeTitle}_offline_AES256.json`;
      a.click();
      URL.revokeObjectURL(url);

      setFeedback({
        type: 'ok',
        text: 'Pacote offline encriptado exportado com sucesso! Guarda o PIN usado para o abrir.'
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (passphrase.trim().length < 4) {
      setFeedback({
        type: 'error',
        text: 'Introduz primeiro o PIN ou palavra-passe usada na encriptação deste ficheiro.'
      });
      e.target.value = '';
      return;
    }

    setBusy(true);
    setFeedback({ type: '', text: '' });
    try {
      const rawText = await file.text();
      const parsedJson = JSON.parse(rawText);
      const decryptedBundle = await decryptTripPackage(parsedJson, passphrase);

      await onImportDecryptedBundle?.(decryptedBundle);
      setFeedback({
        type: 'ok',
        text: `Expedição "${decryptedBundle.trip?.title}" desencriptada e carregada em Modo Offline!`
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#1C112D] border border-amber-500/30 rounded-2xl shadow-2xl overflow-hidden text-gray-100 text-xs">
        <div className="bg-[#241738] px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="font-bold text-sm text-white">Pacote Offline Encriptado (.JSON)</h3>
              <p className="text-[11px] text-cyan-400 font-mono">Cifragem AES-256-GCM Portátil</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-gray-300 leading-relaxed">
            Exporta toda a expedição (etapas, traçados GPX/OSRM, cronograma, fichas culturais, alojamentos, orçamento e comitiva) num único ficheiro protegido para usar sem rede ou partilhar com o grupo.
          </p>

          <div>
            <label className="block text-gray-300 font-semibold mb-1.5">
              PIN ou Chave de Encriptação (Obrigatório)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 top-2.5" />
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Mínimo 4 caracteres..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#11091C] border border-white/15 font-mono text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy || !activeTripBundle?.trip}
              onClick={handleExportPackage}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#11091C] font-bold flex items-center justify-center gap-2 transition"
            >
              <Download className="w-4 h-4" />
              <span>Exportar Expedição Atual (.json Encriptado)</span>
            </button>

            <label className="w-full py-2.5 px-4 rounded-xl bg-[#241738] hover:bg-[#2E1E47] border border-cyan-500/35 text-cyan-300 font-semibold flex items-center justify-center gap-2 cursor-pointer transition">
              <Upload className="w-4 h-4" />
              <span>Importar & Desencriptar Pacote Offline</span>
              <input
                type="file"
                accept=".json,application/json"
                disabled={busy}
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
          </div>

          {feedback.text && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-red-500/10 border-red-500/30 text-red-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
