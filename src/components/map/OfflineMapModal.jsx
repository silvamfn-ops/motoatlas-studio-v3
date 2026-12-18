import React, { useEffect, useState } from 'react';
import { HardDriveDownload, FolderArchive, X, CheckCircle2, Loader2, Database } from 'lucide-react';
import {
  cacheCorridorTiles,
  importLocalTileArchive,
  getOfflineMapStats
} from '../../utils/mapOfflineManager';

export default function OfflineMapModal({ isOpen, onClose, stageTitle, coordinates = [] }) {
  const [stats, setStats] = useState({ tileCount: 0, sizeMB: 0 });
  const [zoomLevels, setZoomLevels] = useState([8, 10, 12]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [statusMsg, setStatusMsg] = useState('');

  const refreshStats = async () => {
    try {
      const data = await getOfflineMapStats();
      setStats(data);
    } catch {
      // Ignore if IndexedDB blocked
    }
  };

  useEffect(() => {
    if (isOpen) {
      refreshStats();
      setStatusMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleZoom = (z) => {
    setZoomLevels((prev) =>
      prev.includes(z) ? prev.filter((item) => item !== z) : [...prev, z].sort((a, b) => a - b)
    );
  };

  const handleDownloadCorridor = async () => {
    if (!coordinates.length) {
      setStatusMsg('Esta etapa ainda não tem traçado GPX/OSRM para descarregar.');
      return;
    }
    if (!zoomLevels.length) {
      setStatusMsg('Seleciona pelo menos um nível de zoom.');
      return;
    }

    setBusy(true);
    setStatusMsg('A descarregar corredor topográfico para o PC local...');
    try {
      const totalSaved = await cacheCorridorTiles(
        coordinates,
        zoomLevels,
        'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        (done, total) => setProgress({ done, total })
      );
      await refreshStats();
      setStatusMsg(`Concluído: ${totalSaved} mosaicos verificados/guardados localmente.`);
    } catch (err) {
      setStatusMsg(`Erro ao descarregar mapas: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleImportZip = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg(`A importar pacote local "${file.name}"...`);
    try {
      const count = await importLocalTileArchive(file, (done, total) =>
        setProgress({ done, total })
      );
      await refreshStats();
      setStatusMsg(`Importados ${count} mosaicos locais para o IndexedDB.`);
    } catch (err) {
      setStatusMsg(`Falha ao ler arquivo ZIP: ${err.message}`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-[#1C112D] border border-amber-500/30 rounded-2xl shadow-2xl overflow-hidden text-gray-100">
        <div className="bg-[#241738] px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-cyan-400" />
            <div>
              <h3 className="font-bold text-sm text-white">Gestor de Mapas Offline Locais</h3>
              <p className="text-[11px] text-gray-400 truncate max-w-xs">{stageTitle || 'Etapa Ativa'}</p>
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

        <div className="p-5 space-y-5 text-xs">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#11091C] border border-white/10">
            <div>
              <span className="text-gray-400 block">Armazenamento Local (IndexedDB)</span>
              <span className="text-base font-bold font-mono text-amber-400">
                {stats.sizeMB} MB{' '}
                <span className="text-xs font-normal text-gray-400">({stats.tileCount} tiles)</span>
              </span>
            </div>
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
          </div>

          <div className="space-y-3 p-4 rounded-xl bg-[#11091C]/60 border border-white/10">
            <div className="font-semibold text-gray-200 flex items-center gap-2">
              <HardDriveDownload className="w-4 h-4 text-amber-400" />
              <span>1. Descarregar Corredor da Etapa Atual</span>
            </div>
            <p className="text-gray-400 leading-relaxed">
              Guarda os mapas topográficos ao longo do traçado GPX/OSRM para consulta sem rede.
            </p>

            <div className="flex flex-wrap gap-2">
              {[8, 10, 12, 13, 14].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => toggleZoom(z)}
                  className={`px-3 py-1 rounded-lg font-mono border transition ${
                    zoomLevels.includes(z)
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-[#1C112D] border-white/10 text-gray-400'
                  }`}
                >
                  Zoom {z}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleDownloadCorridor}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#11091C] font-bold transition flex items-center justify-center gap-2"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <HardDriveDownload className="w-4 h-4" />}
              <span>Descarregar Mapas da Etapa</span>
            </button>
          </div>

          <div className="space-y-2.5 p-4 rounded-xl bg-[#11091C]/60 border border-white/10">
            <div className="font-semibold text-gray-200 flex items-center gap-2">
              <FolderArchive className="w-4 h-4 text-cyan-400" />
              <span>2. Importar Pacote de Mapas do PC (.ZIP)</span>
            </div>
            <p className="text-gray-400">
              Carrega um arquivo <code className="text-cyan-300">.zip</code> com pastas <code className="text-cyan-300">z/x/y.png</code> gerado previamente.
            </p>
            <label className="block w-full py-2.5 px-4 rounded-xl bg-[#241738] hover:bg-[#2E1E47] border border-cyan-500/30 text-cyan-300 font-medium text-center cursor-pointer transition">
              Selecionar Arquivo .ZIP Local
              <input type="file" accept=".zip" onChange={handleImportZip} disabled={busy} className="hidden" />
            </label>
          </div>

          {busy && progress.total > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between font-mono text-[11px] text-cyan-400">
                <span>A processar mosaicos...</span>
                <span>
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#11091C] rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all"
                  style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {statusMsg && (
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
