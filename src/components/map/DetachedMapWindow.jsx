import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Radio, Maximize2, Navigation } from 'lucide-react';
import { getTileBlob } from '../../utils/mapOfflineManager';

const TILE_LAYERS = {
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  topo: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
  satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
};

export default function DetachedMapWindow() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const tileLayerRef = useRef(null);

  const [layerMode, setLayerMode] = useState('topo');
  const [syncPayload, setSyncPayload] = useState({
    tripTitle: 'MotoAtlas Studio — Monitor Secundário',
    stage: null,
    waypoints: []
  });
  const [lastSyncAt, setLastSyncAt] = useState(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [40.2, -7.8],
      zoom: 7,
      zoomControl: true
    });

    const offlineAwareLayer = createOfflineAwareTileLayer(TILE_LAYERS.topo);
    offlineAwareLayer.addTo(map);

    tileLayerRef.current = offlineAwareLayer;
    routeLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    mapRef.current.removeLayer(tileLayerRef.current);
    const nextLayer = createOfflineAwareTileLayer(TILE_LAYERS[layerMode]);
    nextLayer.addTo(mapRef.current);
    tileLayerRef.current = nextLayer;
  }, [layerMode]);

  useEffect(() => {
    const channel = new BroadcastChannel('motoatlas_map_sync');
    channel.postMessage({ type: 'REQUEST_STATE' });

    channel.onmessage = (event) => {
      const msg = event.data;
      if (msg?.type === 'SYNC_STAGE') {
        setSyncPayload(msg.payload);
        setLastSyncAt(new Date().toLocaleTimeString('pt-PT'));
      } else if (msg?.type === 'FOCUS_WAYPOINT' && mapRef.current && msg.coords) {
        mapRef.current.flyTo(msg.coords, 14, { duration: 0.8 });
      }
    };

    return () => channel.close();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !routeLayerRef.current || !markersLayerRef.current) return;

    routeLayerRef.current.clearLayers();
    markersLayerRef.current.clearLayers();

    const coords = syncPayload.stage?.route_geometry?.coordinates || [];
    if (coords.length > 0) {
      const latLngs = coords.map(([lat, lng]) => [lat, lng]);
      const polyline = L.polyline(latLngs, {
        color: '#06B6D4',
        weight: 5,
        opacity: 0.9
      }).addTo(routeLayerRef.current);

      map.fitBounds(polyline.getBounds(), { padding: [45, 45] });
    }

    (syncPayload.waypoints || []).forEach((wp, idx) => {
      const isBorder = wp.has_border_shift;
      const hasWalk = Array.isArray(wp.sub_itinerary) && wp.sub_itinerary.length > 0;

      const markerHtml = `
        <div style="
          background:${isBorder ? '#F59E0B' : '#241738'};
          color:${isBorder ? '#11091C' : '#F3F4F6'};
          border:2px solid ${hasWalk ? '#10B981' : '#06B6D4'};
          border-radius:9999px;
          width:26px;
          height:26px;
          display:flex;
          align-items:center;
          justify-content:center;
          font-weight:700;
          font-size:11px;
          box-shadow:0 4px 12px rgba(0,0,0,0.5);
        ">${idx + 1}</div>
      `;

      const icon = L.divIcon({
        html: markerHtml,
        className: '',
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });

      L.marker([wp.latitude, wp.longitude], { icon })
        .bindPopup(
          `<div style="color:#11091C;font-size:12px;">
            <strong>${idx + 1}. ${wp.name}</strong><br/>
            Km ${wp.km_from_start || 0} • Chegada: ${wp.computed_arrival || '--:--'} (${wp.tz_label || ''})
            ${hasWalk ? `<br/><em>Inclui ${wp.sub_itinerary.length} sub-roteiro(s) a pé</em>` : ''}
          </div>`
        )
        .addTo(markersLayerRef.current);
    });
  }, [syncPayload]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#11091C] text-gray-100 overflow-hidden">
      <header className="bg-[#241738] border-b border-amber-500/25 px-4 py-2.5 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="./icon-192.png"
            alt="MotoAtlas Studio"
            className="w-8 h-8 rounded-lg border border-amber-500/40 shrink-0"
          />
          <div className="truncate">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-400">
                ECRÃ EXPANDIDO • LIVE SYNC
              </span>
              {lastSyncAt && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                  <Radio className="w-3 h-3 animate-pulse" /> {lastSyncAt}
                </span>
              )}
            </div>
            <h1 className="text-sm font-bold text-white truncate">
              {syncPayload.stage
                ? `Etapa ${syncPayload.stage.day_number}: ${syncPayload.stage.title} (${syncPayload.stage.estimated_distance_km || 0} km)`
                : syncPayload.tripTitle}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-[#11091C] p-1 rounded-xl border border-white/10 text-xs">
            {[
              { id: 'topo', label: 'Topográfico' },
              { id: 'dark', label: 'Tático Escuro' },
              { id: 'satellite', label: 'Satélite' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLayerMode(item.id)}
                className={`px-2.5 py-1 rounded-lg transition ${
                  layerMode === item.id
                    ? 'bg-[#241738] text-amber-400 font-semibold'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen?.();
              } else {
                document.exitFullscreen?.();
              }
            }}
            title="Ecrã Inteiro"
            className="p-2 rounded-xl bg-[#11091C] border border-white/10 text-cyan-400 hover:bg-white/10"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="relative flex-1">
        <div ref={mapContainerRef} className="w-full h-full" />

        {syncPayload.stage && (
          <div className="absolute bottom-4 left-4 z-[1000] bg-[#1C112D]/95 border border-amber-500/30 rounded-xl px-4 py-2.5 backdrop-blur-md flex items-center gap-5 text-xs shadow-xl">
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-cyan-400" />
              <span className="font-mono text-gray-300">
                Distância: <strong className="text-white">{syncPayload.stage.estimated_distance_km || 0} km</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              <span className="font-mono text-gray-300">
                Paragens: <strong className="text-white">{syncPayload.waypoints?.length || 0}</strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function createOfflineAwareTileLayer(urlTemplate) {
  const OfflineLayer = L.TileLayer.extend({
    createTile(coords, done) {
      const tile = document.createElement('img');
      tile.alt = '';
      tile.setAttribute('role', 'presentation');

      getTileBlob(coords.z, coords.x, coords.y)
        .then((blob) => {
          if (blob) {
            const objectUrl = URL.createObjectURL(blob);
            tile.onload = () => {
              URL.revokeObjectURL(objectUrl);
              done(null, tile);
            };
            tile.src = objectUrl;
          } else {
            tile.onload = () => done(null, tile);
            tile.onerror = (err) => done(err, tile);
            tile.src = this.getTileUrl(coords);
          }
        })
        .catch(() => {
          tile.onload = () => done(null, tile);
          tile.src = this.getTileUrl(coords);
        });

      return tile;
    }
  });

  return new OfflineLayer(urlTemplate, { maxZoom: 18 });
}
