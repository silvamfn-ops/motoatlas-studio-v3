import React, { useEffect, useState } from 'react';
import {
  Map,
  BookOpen,
  Shield,
  Wallet,
  Users,
  Plus,
  LogOut,
  WifiOff,
  FileSpreadsheet,
  ShieldCheck
} from 'lucide-react';
import { getSupabase } from './lib/supabase';
import { saveEncryptedSnapshot, loadEncryptedSnapshot } from './lib/cryptoStorage';
import SplashScreen from './components/auth/SplashScreen';
import LoginPanel from './components/auth/LoginPanel';
import DetachedMapWindow from './components/map/DetachedMapWindow';
import StageBuilder from './components/map/StageBuilder';
import CulturalStudio from './components/studio/CulturalStudio';
import VaultAndStaysStudio from './components/studio/VaultAndStaysStudio';
import BudgetStudio from './components/studio/BudgetStudio';
import TravelersAndAccessStudio from './components/studio/TravelersAndAccessStudio';
import OfflinePackageModal from './components/studio/OfflinePackageModal';

export default function App() {
  const isDetachedWindow =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('detachedMap') === '1';

  const [bootFinished, setBootFinished] = useState(isDetachedWindow);
  const [session, setSession] = useState(null);
  const [isOfflineMode, setIsOfflineMode] = useState(false);

  const [trips, setTrips] = useState([]);
  const [activeTripId, setActiveTripId] = useState(null);
  const [stages, setStages] = useState([]);
  const [activeStageId, setActiveStageId] = useState(null);
  const [pois, setPois] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [accommodations, setAccommodations] = useState([]);
  const [travelers, setTravelers] = useState([]);
  const [budgetSettings, setBudgetSettings] = useState(null);
  const [budgetItems, setBudgetItems] = useState([]);
  const [activeTab, setActiveTab] = useState('routes');
  const [packageModalOpen, setPackageModalOpen] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      if (data?.session) setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => listener?.subscription?.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session && !isOfflineMode) return;
    loadTrips();
  }, [session, isOfflineMode]);

  useEffect(() => {
    if (!activeTripId) return;
    loadTripDetails(activeTripId);
  }, [activeTripId, isOfflineMode]);

  if (isDetachedWindow) {
    return <DetachedMapWindow />;
  }

  async function loadTrips() {
    if (isOfflineMode) {
      const cached = await loadEncryptedSnapshot('trips_list');
      if (cached?.trips?.length) {
        setTrips(cached.trips);
        setActiveTripId(cached.trips[0].id);
      }
      return;
    }

    const supabase = getSupabase();
    if (!supabase) return;

    const { data, error } = await supabase
      .from('trips')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setTrips(data);
      if (data.length > 0 && !activeTripId) {
        setActiveTripId(data[0].id);
      }
      await saveEncryptedSnapshot('trips_list', { trips: data });
    }
  }

  async function loadTripDetails(tripId) {
    if (isOfflineMode) {
      const cached = await loadEncryptedSnapshot(`trip_bundle_${tripId}`);
      if (cached) {
        setStages(cached.stages || []);
        setActiveStageId(cached.stages?.[0]?.id || null);
        setPois(cached.pois || []);
        setDocuments(cached.documents || []);
        setAccommodations(cached.accommodations || []);
        setTravelers(cached.travelers || []);
        setBudgetSettings(cached.budgetSettings || null);
        setBudgetItems(cached.budgetItems || []);
      }
      return;
    }

    const supabase = getSupabase();
    if (!supabase) return;

    const [stRes, poiRes, docRes, stayRes, travRes, budSetRes, budItemRes] = await Promise.all([
      supabase.from('stages').select('*').eq('trip_id', tripId).order('day_number', { ascending: true }),
      supabase.from('pois').select('*').eq('trip_id', tripId),
      supabase.from('vault_documents').select('*').eq('trip_id', tripId),
      supabase.from('accommodations').select('*').eq('trip_id', tripId),
      supabase.from('trip_travelers').select('*').eq('trip_id', tripId),
      supabase.from('trip_budget_settings').select('*').eq('trip_id', tripId).maybeSingle(),
      supabase.from('trip_budget_items').select('*').eq('trip_id', tripId)
    ]);

    const nextStages = stRes.data || [];
    setStages(nextStages);
    if (nextStages.length > 0 && !nextStages.some((s) => s.id === activeStageId)) {
      setActiveStageId(nextStages[0].id);
    }

    setPois(poiRes.data || []);
    setDocuments(docRes.data || []);
    setAccommodations(stayRes.data || []);
    setTravelers(travRes.data || []);
    setBudgetSettings(budSetRes.data || null);
    setBudgetItems(budItemRes.data || []);

    await saveEncryptedSnapshot(`trip_bundle_${tripId}`, {
      trip: trips.find((t) => t.id === tripId) || { id: tripId },
      stages: nextStages,
      pois: poiRes.data || [],
      documents: docRes.data || [],
      accommodations: stayRes.data || [],
      travelers: travRes.data || [],
      budgetSettings: budSetRes.data || null,
      budgetItems: budItemRes.data || []
    });
  }

  const handleCreateTrip = async () => {
    if (isOfflineMode) return;
    const title = window.prompt('Nome da nova expedição (ex: Andaluzia & Serra Nevada 2027):');
    if (!title?.trim()) return;

    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('trips')
      .insert({
        user_id: session.user.id,
        title: title.trim()
      })
      .select()
      .single();

    if (!error && data) {
      await loadTrips();
      setActiveTripId(data.id);
    }
  };

  const handleImportDecryptedBundle = async (bundle) => {
    if (!bundle?.trip) return;
    const importedTrip = bundle.trip;

    const nextTrips = [importedTrip, ...trips.filter((t) => t.id !== importedTrip.id)];
    setTrips(nextTrips);
    setActiveTripId(importedTrip.id);
    setStages(bundle.stages || []);
    setActiveStageId(bundle.stages?.[0]?.id || null);
    setPois(bundle.pois || []);
    setDocuments(bundle.documents || []);
    setAccommodations(bundle.accommodations || []);
    setTravelers(bundle.travelers || []);
    setBudgetSettings(bundle.budgetSettings || null);
    setBudgetItems(bundle.budgetItems || []);

    await saveEncryptedSnapshot('trips_list', { trips: nextTrips });
    await saveEncryptedSnapshot(`trip_bundle_${importedTrip.id}`, bundle);
    setIsOfflineMode(true);
  };

  const handleLogout = async () => {
    const supabase = getSupabase();
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setIsOfflineMode(false);
  };

  if (!bootFinished) {
    return <SplashScreen onComplete={() => setBootFinished(true)} />;
  }

  if (!session && !isOfflineMode) {
    return (
      <LoginPanel
        onAuthenticated={(sess) => setSession(sess)}
        onEnterOffline={() => setIsOfflineMode(true)}
      />
    );
  }

  const activeTrip = trips.find((t) => t.id === activeTripId) || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#11091C] text-gray-100">
      <header className="bg-[#241738] border-b border-amber-500/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <img
            src="./icon-192.png"
            alt="MotoAtlas Studio"
            className="w-9 h-9 rounded-xl border border-amber-500/40 object-cover"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-wide text-white">
                MOTOATLAS <span className="text-amber-400">STUDIO</span>
              </span>
              {isOfflineMode && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-[10px] font-mono">
                  <WifiOff className="w-3 h-3" /> OFFLINE
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-400 font-mono">v3.0 • Cockpit de Expedição</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeTripId || ''}
            onChange={(e) => setActiveTripId(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-[#11091C] border border-white/15 text-xs font-semibold text-white max-w-[240px]"
          >
            {trips.length === 0 && <option value="">Sem expedições criadas</option>}
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreateTrip}
            disabled={isOfflineMode}
            title="Nova Expedição"
            className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#11091C] font-bold transition"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setPackageModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#11091C] hover:bg-white/10 border border-cyan-500/35 text-cyan-300 text-xs font-semibold transition"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Backup / Offline .JSON</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="Imprimir / Exportar Roadbook PDF"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#11091C] hover:bg-white/10 border border-white/10 text-xs text-gray-200"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">Roadbook PDF</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title="Terminar Sessão"
            className="p-2 rounded-xl bg-[#11091C] hover:bg-red-500/20 border border-white/10 text-gray-300 hover:text-red-300"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <nav className="bg-[#180F26] border-b border-white/10 px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
        {[
          { id: 'routes', label: 'Etapas & Mapa Tático', icon: Map },
          { id: 'cultural', label: 'Guia Cultural IA', icon: BookOpen },
          { id: 'vault', label: 'Cofre & Alojamentos', icon: Shield },
          { id: 'budget', label: 'Orçamento & Combustível', icon: Wallet },
          { id: 'travelers', label: 'Comitiva & ICE', icon: Users }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                active
                  ? 'bg-[#241738] text-amber-400 border border-amber-500/40 shadow'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <main className="flex-1 p-4 max-w-[1600px] w-full mx-auto">
        {!activeTrip ? (
          <div className="h-80 flex flex-col items-center justify-center bg-[#1C112D] border border-amber-500/20 rounded-2xl p-6 text-center space-y-3">
            <img
              src="./icon-192.png"
              alt="MotoAtlas Studio"
              className="w-16 h-16 rounded-2xl border border-amber-500/40"
            />
            <h2 className="text-lg font-bold text-white">Bem-vindo ao MotoAtlas Studio v3.0</h2>
            <p className="text-xs text-gray-400 max-w-md">
              Cria a tua primeira expedição ou importa um pacote offline encriptado (.json) para começar.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleCreateTrip}
                disabled={isOfflineMode}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#11091C] font-bold text-xs"
              >
                + Criar Primeira Expedição
              </button>
              <button
                type="button"
                onClick={() => setPackageModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-[#241738] hover:bg-[#2E1E47] border border-cyan-500/35 text-cyan-300 font-semibold text-xs"
              >
                Importar Pacote Offline (.JSON)
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'routes' && (
              <StageBuilder
                trip={activeTrip}
                stages={stages}
                activeStageId={activeStageId}
                onSelectStage={setActiveStageId}
                onStagesChanged={() => loadTripDetails(activeTrip.id)}
                budgetSettings={budgetSettings}
                isOfflineMode={isOfflineMode}
              />
            )}

            {activeTab === 'cultural' && (
              <CulturalStudio
                tripId={activeTrip.id}
                pois={pois}
                onPoisChanged={() => loadTripDetails(activeTrip.id)}
                isOfflineMode={isOfflineMode}
              />
            )}

            {activeTab === 'vault' && (
              <VaultAndStaysStudio
                tripId={activeTrip.id}
                documents={documents}
                accommodations={accommodations}
                onDataChanged={() => loadTripDetails(activeTrip.id)}
                isOfflineMode={isOfflineMode}
              />
            )}

            {activeTab === 'budget' && (
              <BudgetStudio
                tripId={activeTrip.id}
                stages={stages}
                budgetSettings={budgetSettings}
                budgetItems={budgetItems}
                travelers={travelers}
                onBudgetChanged={() => loadTripDetails(activeTrip.id)}
                isOfflineMode={isOfflineMode}
              />
            )}

            {activeTab === 'travelers' && (
              <TravelersAndAccessStudio
                tripId={activeTrip.id}
                travelers={travelers}
                onTravelersChanged={() => loadTripDetails(activeTrip.id)}
                isOfflineMode={isOfflineMode}
              />
            )}
          </>
        )}
      </main>

      <OfflinePackageModal
        isOpen={packageModalOpen}
        onClose={() => setPackageModalOpen(false)}
        activeTripBundle={{
          trip: activeTrip,
          stages,
          pois,
          documents,
          accommodations,
          travelers,
          budgetSettings,
          budgetItems
        }}
        onImportDecryptedBundle={handleImportDecryptedBundle}
      />
    </div>
  );
}
