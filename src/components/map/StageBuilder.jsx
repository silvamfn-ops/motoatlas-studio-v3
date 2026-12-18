import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Plus,
  Upload,
  Download,
  MonitorUp,
  Route,
  Footprints,
  AlertTriangle,
  Fuel,
  Database,
  Clock,
  RefreshCw
} from 'lucide-react';
import { getSupabase } from '../../lib/supabase';
import { parseRouteFile, exportStageToGpx } from '../../utils/routeParsers';
import { computeStageTimeline, calculateStageFuelAndAutonomy } from '../../utils/timelineUtils';
import { createOfflineAwareTileLayer } from './DetachedMapWindow';
import OfflineMapModal from './OfflineMapModal';

export default function StageBuilder({
  trip,
  stages = [],
  activeStageId,
  onSelectStage,
  onStagesChanged,
  budgetSettings,
  isOfflineMode
}) {
  const [waypoints, setWaypoints] = useState([]);
  const [loadingWps, setLoadingWps] = useState(false);
  const [osrmLoading, setOsrmLoading] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [newWalkTitle, setNewWalkTitle] = useState('');
  const [newWalkMinutes, setNewWalkMinutes] = useState(25);
  const [activeWalkWpId, setActiveWalkWpId] = useState(null);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const broadcastRef = useRef(null);

  const activeStage = useMemo(
    () => stages.find((s) => s.id === activeStageId) || stages[0] || null,
    [stages, activeStageId]
  );

  const computedTimeline = useMemo(
    () => computeStageTimeline(waypoints, activeStage?.stage_date, '09:00', 68),
    [waypoints, activeStage?.stage_date]
  );

  const fuelInfo = useMemo(
    () =>
      calculateStageFuelAndAutonomy({
        distanceKm: Number(activeStage?.estimated_distance_km || 0),
        consumptionL100km: Number(budgetSettings?.avg_consumption_l100km || 5.5),
        fuelPricePerLiter: Number(budgetSettings?.fuel_price_per_liter || 1.75),
        safetyMarginPct: Number(budgetSettings?.fuel_safety_margin_pct || 10)
      }),
    [activeStage?.estimated_distance_km, budgetSettings]
  );

  useEffect(() => {
    async function fetchWaypoints() {
      if (!activeStage?.id || isOfflineMode) {
        setWaypoints(activeStage?.cached_waypoints || []);
        return;
      }
      const supabase = getSupabase();
      if (!supabase) return;

      setLoadingWps(true);
      const { data, error } = await supabase
        .from('route_waypoints')
        .select('*')
        .eq('stage_id', activeStage.id)
        .order('order_index', { ascending: true });

      if (!error && data) {
        setWaypoints(data);
      }
      setLoadingWps(false);
    }

    fetchWaypoints();
  }, [activeStage?.id, isOfflineMode]);

  useEffect(() => {
    const channel = new BroadcastChannel('motoatlas_map_sync');
    broadcastRef.current = channel;

    channel.onmessage = (event) => {
      if (event.data?.type === 'REQUEST_STATE') {
        channel.postMessage({
          type: 'SYNC_STAGE',
          payload: {
            tripTitle: trip?.title || 'MotoAtlas Studio',
            stage: activeStage,
            waypoints: computedTimeline
          }
        });
      }
    };

    return () => channel.close();
  }, [trip?.title, activeStage, computedTimeline]);

  useEffect(() => {
    broadcastRef.current?.postMessage({
      type: 'SYNC_STAGE',
      payload: {
        tripTitle: trip?.title || 'MotoAtlas Studio',
        stage: activeStage,
        waypoints: computedTimeline
      }
    });
  }, [trip?.title, activeStage, computedTimeline]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [40.2, -7.8],
      zoom: 7
    });

    createOfflineAwareTileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png').addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', async (e) => {
      if (!activeStage?.id || isOfflineMode) return;
      const supabase = getSupabase();
      if (!supabase) return;

      const nextIndex = waypoints.length + 1;
      const { data, error } = await supabase
        .from('route_waypoints')
        .insert({
          stage_id: activeStage.id,
          order_index: nextIndex,
          name: `Ponto de Passagem ${nextIndex}`,
          waypoint_type: 'via_point',
          latitude: Number(e.latlng.lat.toFixed(6)),
          longitude: Number(e.latlng.lng.toFixed(6)),
          km_from_start: Math.round((activeStage.estimated_distance_km || 0) * (nextIndex / (nextIndex + 1))),
          stop_duration_minutes: 15
        })
        .select()
        .single();

      if (!error && data) {
        setWaypoints((prev) => [...prev, data]);
      }
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [activeStage?.id, isOfflineMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !routeLayerRef.current || !markersLayerRef.current) return;

    routeLayerRef.current.clearLayers();
    markersLayerRef.current.clearLayers();

    const coords = activeStage?.route_geometry?.coordinates || [];
    if (coords.length > 0) {
      const latLngs = coords.map(([lat, lng]) => [lat, lng]);
      const poly = L.polyline(latLngs, { color: '#06B6D4', weight: 4 }).addTo(routeLayerRef.current);
      map.fitBounds(poly.getBounds(), { padding: [30, 30] });
    }

    computedTimeline.forEach((wp, idx) => {
      const icon = L.divIcon({
        html: `<div style="background:${wp.has_border_shift ? '#F59E0B' : '#241738'};color:${
          wp.has_border_shift ? '#11091C' : '#fff'
        };border:2px solid #06B6D4;border-radius:9999px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;">${
          idx + 1
        }</div>`,
        className: '',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      L.marker([wp.latitude, wp.longitude], { icon })
        .bindPopup(`<strong>${wp.name}</strong><br/>ETA: ${wp.computed_arrival} (${wp.tz_label})`)
        .addTo(markersLayerRef.current);
    });
  }, [activeStage, computedTimeline]);

  const handleCreateStage = async () => {
    if (!trip?.id || isOfflineMode) return;
    const supabase = getSupabase();
    const nextDay = stages.length + 1;

    const { data, error } = await supabase
      .from('stages')
      .insert({
        trip_id: trip.id,
        day_number: nextDay,
        title: `Etapa ${String(nextDay).padStart(2, '0')} — Nova Rota`,
        estimated_distance_km: 0,
        estimated_duration_minutes: 0
      })
      .select()
      .single();

    if (!error && data) {
      await onStagesChanged?.();
      onSelectStage?.(data.id);
    }
  };

  const handleImportRouteFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeStage?.id) return;

    try {
      const parsed = await parseRouteFile(file);
      const supabase = getSupabase();
      if (supabase && !isOfflineMode) {
        await supabase
          .from('stages')
          .update({
            estimated_distance_km: parsed.distanceKm,
            estimated_duration_minutes: Math.round((parsed.distanceKm / 65) * 60),
            route_geometry: {
              coordinates: parsed.coordinates,
              elevationProfile: parsed.elevationProfile,
              elevationGainM: parsed.elevationGainM
            }
          })
          .eq('id', activeStage.id);

        if (parsed.waypoints.length > 0) {
          const rows = parsed.waypoints.map((w, i) => ({
            stage_id: activeStage.id,
            order_index: waypoints.length + i + 1,
            name: w.name,
            latitude: w.latitude,
            longitude: w.longitude,
            notes: w.notes
          }));
          await supabase.from('route_waypoints').insert(rows);
        }
        await onStagesChanged?.();
      }
    } catch (err) {
      alert(`Erro ao importar ficheiro de rota: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleRecalculateOsrm = async () => {
    if (waypoints.length < 2 || !activeStage?.id) {
      alert('Adiciona pelo menos 2 waypoints na etapa para recalcular a rota via OSRM.');
      return;
    }

    setOsrmLoading(true);
    try {
      const coordString = waypoints.map((w) => `${w.longitude},${w.latitude}`).join(';');
      const url = `https://router.project-osrm.org/route/v1/driving/${coordString}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      const json = await res.json();

      if (json.code !== 'Ok' || !json.routes?.[0]) {
        throw new Error('Não foi possível calcular o traçado OSRM.');
      }

      const route = json.routes[0];
      const latLngEle = route.geometry.coordinates.map(([lng, lat]) => [lat, lng, 0]);
      const distanceKm = Number((route.distance / 1000).toFixed(2));
      const durationMin = Math.round(route.duration / 60);

      const supabase = getSupabase();
      if (supabase && !isOfflineMode) {
        await supabase
          .from('stages')
          .update({
            estimated_distance_km: distanceKm,
            estimated_duration_minutes: durationMin,
            route_geometry: {
              ...(activeStage.route_geometry || {}),
              coordinates: latLngEle
            }
          })
          .eq('id', activeStage.id);
        await onStagesChanged?.();
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setOsrmLoading(false);
    }
  };

  const handleAddWalkSubItinerary = async (wp) => {
    if (!newWalkTitle.trim() || isOfflineMode) return;
    const updatedSub = [
      ...(Array.isArray(wp.sub_itinerary) ? wp.sub_itinerary : []),
      {
        id: crypto.randomUUID(),
        title: newWalkTitle.trim(),
        duration_minutes: Number(newWalkMinutes) || 20
      }
    ];

    const supabase = getSupabase();
    const { error } = await supabase
      .from('route_waypoints')
      .update({ sub_itinerary: updatedSub })
      .eq('id', wp.id);

    if (!error) {
      setWaypoints((prev) => prev.map((item) => (item.id === wp.id ? { ...item, sub_itinerary: updatedSub } : item)));
      setNewWalkTitle('');
      setActiveWalkWpId(null);
    }
  };

  const handleOpenDetachedWindow = () => {
    const url = `${window.location.origin}${window.location.pathname}?detachedMap=1`;
    window.open(url, 'MotoAtlasDetachedMap', 'width=1280,height=800,menubar=no,toolbar=no');
  };

  const handleExportGpx = () => {
    if (!activeStage) return;
    const coords = activeStage.route_geometry?.coordinates || [];
    const gpxText = exportStageToGpx(activeStage.title, coords, waypoints);
    const blob = new Blob([gpxText], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Etapa_${activeStage.day_number}_${activeStage.title.replace(/\s+/g, '_')}.gpx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const elevationProfile = activeStage?.route_geometry?.elevationProfile || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
      <div className="lg:col-span-4 flex flex-col gap-3 bg-[#1C112D] border border-amber-500/15 rounded-2xl p-3.5 overflow-y-auto max-h-[calc(100vh-120px)]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Etapas da Expedição ({stages.length})
          </span>
          <button
            type="button"
            onClick={handleCreateStage}
            disabled={isOfflineMode}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#11091C] font-bold text-xs transition"
          >
            <Plus className="w-3.5 h-3.5" /> Nova Etapa
          </button>
        </div>

        <div className="space-y-2">
          {stages.map((st) => {
            const isSelected = st.id === activeStage?.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStage?.(st.id)}
                className={`w-full text-left p-3 rounded-xl border transition ${
                  isSelected
                    ? 'bg-[#241738] border-cyan-400/70 shadow-lg'
                    : 'bg-[#11091C]/70 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="truncate">
                    Dia {st.day_number}: {st.title}
                  </span>
                  <span className="font-mono text-cyan-400 shrink-0 ml-2">
                    {st.estimated_distance_km || 0} km
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-[11px] font-mono text-gray-400">
                  <span className="px-1.5 py-0.5 rounded bg-white/5 text-gray-300">GPX/KMZ</span>
                  <span>~{Math.round((st.estimated_duration_minutes || 0) / 60)}h</span>
                  {st.stage_date && <span>• {st.stage_date}</span>}
                </div>
              </button>
            );
          })}
        </div>

        {activeStage && (
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                Cronograma & Fusos Horários
              </span>
              {loadingWps && <span className="text-[11px] text-gray-400">A carregar...</span>}
            </div>

            {computedTimeline.length === 0 ? (
              <p className="text-xs text-gray-400 bg-[#11091C]/60 p-3 rounded-xl">
                Clica diretamente no mapa para marcar pontos de passagem ou importa um ficheiro GPX/KML/KMZ.
              </p>
            ) : (
              <div className="space-y-2">
                {computedTimeline.map((wp, idx) => (
                  <div
                    key={wp.id}
                    onClick={() =>
                      broadcastRef.current?.postMessage({
                        type: 'FOCUS_WAYPOINT',
                        coords: [wp.latitude, wp.longitude]
                      })
                    }
                    className="p-2.5 rounded-xl bg-[#11091C] border border-white/10 hover:border-cyan-500/40 cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-[#241738] text-cyan-400 text-[10px] flex items-center justify-center font-mono">
                          {idx + 1}
                        </span>
                        {wp.name}
                      </span>
                      <span className="font-mono text-amber-400 text-[11px]">
                        {wp.computed_arrival} ({wp.tz_label})
                      </span>
                    </div>

                    {wp.has_border_shift && (
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-mono">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Fronteira: {wp.tz_shift_minutes > 0 ? `+${wp.tz_shift_minutes / 60}h` : `${wp.tz_shift_minutes / 60}h`} ajuste automático
                        </span>
                      </div>
                    )}

                    {Array.isArray(wp.sub_itinerary) &&
                      wp.sub_itinerary.map((walk) => (
                        <div
                          key={walk.id}
                          className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px]"
                        >
                          <span className="flex items-center gap-1.5">
                            <Footprints className="w-3 h-3" /> {walk.title}
                          </span>
                          <span className="font-mono">{walk.duration_minutes} min</span>
                        </div>
                      ))}

                    {activeWalkWpId === wp.id ? (
                      <div className="flex items-center gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          placeholder="Ex: Miradouro a pé"
                          value={newWalkTitle}
                          onChange={(e) => setNewWalkTitle(e.target.value)}
                          className="flex-1 px-2 py-1 rounded bg-[#1C112D] border border-white/15 text-[11px] text-white"
                        />
                        <input
                          type="number"
                          min={5}
                          max={240}
                          value={newWalkMinutes}
                          onChange={(e) => setNewWalkMinutes(e.target.value)}
                          className="w-14 px-1.5 py-1 rounded bg-[#1C112D] border border-white/15 text-[11px] font-mono text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddWalkSubItinerary(wp)}
                          className="px-2 py-1 rounded bg-emerald-500 text-[#11091C] font-bold text-[11px]"
                        >
                          OK
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveWalkWpId(wp.id);
                        }}
                        className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1"
                      >
                        <Footprints className="w-3 h-3" /> + Sub-roteiro a pé
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="lg:col-span-8 flex flex-col gap-3">
        <div className="bg-[#1C112D] border border-amber-500/15 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#241738] hover:bg-[#2E1E47] border border-white/10 text-gray-200 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>Importar GPX/KML/KMZ</span>
              <input
                type="file"
                accept=".gpx,.kml,.kmz"
                onChange={handleImportRouteFile}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleRecalculateOsrm}
              disabled={osrmLoading || isOfflineMode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#241738] hover:bg-[#2E1E47] border border-cyan-500/30 text-cyan-300 disabled:opacity-40 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${osrmLoading ? 'animate-spin' : ''}`} />
              <span>Recálculo OSRM</span>
            </button>

            <button
              type="button"
              onClick={() => setOfflineModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#241738] hover:bg-[#2E1E47] border border-white/10 text-gray-200 transition"
            >
              <Database className="w-3.5 h-3.5 text-emerald-400" />
              <span>Mapas Offline PC</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenDetachedWindow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-semibold transition"
            >
              <MonitorUp className="w-3.5 h-3.5" />
              <span>Expandir Mapa (2.º Ecrã)</span>
            </button>

            <button
              type="button"
              onClick={handleExportGpx}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#11091C] hover:bg-white/10 border border-white/10 text-gray-300 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>GPX</span>
            </button>
          </div>
        </div>

        <div className="relative flex-1 min-h-[360px] rounded-2xl overflow-hidden border border-amber-500/20">
          <div ref={mapContainerRef} className="w-full h-full" />

          <div className="absolute bottom-3 left-3 z-[1000] bg-[#11091C]/90 border border-amber-500/30 rounded-xl px-3.5 py-2 backdrop-blur-md flex items-center gap-3 text-xs">
            <Fuel className={`w-4 h-4 ${fuelInfo.autonomySafe ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div className="font-mono">
              <span className="text-gray-300">
                Consumo est.: <strong className="text-white">{fuelInfo.liters} L</strong> ({fuelInfo.cost} €)
              </span>
              <span className="mx-2 text-gray-600">|</span>
              <span className={fuelInfo.autonomySafe ? 'text-emerald-400' : 'text-amber-400'}>
                {fuelInfo.autonomySafe
                  ? `Autonomia OK (máx. ~${fuelInfo.maxBikeRangeKm} km)`
                  : `Requer ${fuelInfo.refuelStopsNeeded} abastecimento(s)`}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-[#1C112D] border border-amber-500/15 rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-bold uppercase tracking-wider text-gray-300 flex items-center gap-1.5">
              <Route className="w-4 h-4 text-cyan-400" />
              Perfil de Elevação & Gradiente
            </span>
            <span className="font-mono text-amber-400">
              Ganho acumulado: +{activeStage?.route_geometry?.elevationGainM || 0} m
            </span>
          </div>

          {elevationProfile.length > 1 ? (
            <ElevationSvgChart points={elevationProfile} />
          ) : (
            <div className="h-20 flex items-center justify-center text-xs text-gray-500 bg-[#11091C]/60 rounded-xl">
              Importa um ficheiro GPX/KML com dados de altitude para visualizar o perfil topográfico.
            </div>
          )}
        </div>
      </div>

      <OfflineMapModal
        isOpen={offlineModalOpen}
        onClose={() => setOfflineModalOpen(false)}
        stageTitle={activeStage?.title}
        coordinates={activeStage?.route_geometry?.coordinates || []}
      />
    </div>
  );
}

function ElevationSvgChart({ points }) {
  const maxEle = Math.max(...points.map((p) => p.ele), 100);
  const minEle = Math.min(...points.map((p) => p.ele), 0);
  const span = Math.max(maxEle - minEle, 1);

  const svgPoints = points
    .map((pt, idx) => {
      const x = (idx / (points.length - 1)) * 600;
      const y = 85 - ((pt.ele - minEle) / span) * 70;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 600 95" className="w-full h-24 overflow-visible">
      <defs>
        <linearGradient id="eleGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <polygon points={`0,90 ${svgPoints} 600,90`} fill="url(#eleGrad)" />
      <polyline fill="none" stroke="#22D3EE" strokeWidth="2.5" points={svgPoints} />
    </svg>
  );
}
