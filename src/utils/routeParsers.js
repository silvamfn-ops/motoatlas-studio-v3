import JSZip from 'jszip';

export async function parseRouteFile(file) {
  const fileName = file.name.toLowerCase();

  if (fileName.endsWith('.kmz')) {
    const zip = await JSZip.loadAsync(file);
    const kmlEntry = Object.values(zip.files).find((f) => f.name.toLowerCase().endsWith('.kml'));
    if (!kmlEntry) throw new Error('Nenhum ficheiro KML encontrado dentro do KMZ.');
    const kmlText = await kmlEntry.async('text');
    return parseKmlString(kmlText);
  }

  const text = await file.text();
  if (fileName.endsWith('.kml')) {
    return parseKmlString(text);
  }
  return parseGpxString(text);
}

export function parseGpxString(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const trkpts = Array.from(doc.querySelectorAll('trkpt, rtept'));
  const wpts = Array.from(doc.querySelectorAll('wpt'));

  const coordinates = trkpts.map((pt) => {
    const lat = parseFloat(pt.getAttribute('lat'));
    const lng = parseFloat(pt.getAttribute('lon'));
    const eleNode = pt.querySelector('ele');
    const ele = eleNode ? parseFloat(eleNode.textContent) : 0;
    return [lat, lng, ele];
  });

  const waypoints = wpts.map((wpt, idx) => ({
    name: wpt.querySelector('name')?.textContent || `Waypoint ${idx + 1}`,
    latitude: parseFloat(wpt.getAttribute('lat')),
    longitude: parseFloat(wpt.getAttribute('lon')),
    notes: wpt.querySelector('desc')?.textContent || ''
  }));

  return buildRouteMetrics(coordinates, waypoints);
}

export function parseKmlString(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const coordNodes = Array.from(doc.querySelectorAll('LineString > coordinates'));
  const coordinates = [];

  coordNodes.forEach((node) => {
    const tuples = node.textContent.trim().split(/\s+/);
    tuples.forEach((tuple) => {
      const [lng, lat, ele] = tuple.split(',').map(Number);
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        coordinates.push([lat, lng, ele || 0]);
      }
    });
  });

  const placemarks = Array.from(doc.querySelectorAll('Placemark'));
  const waypoints = placemarks
    .filter((pm) => pm.querySelector('Point > coordinates'))
    .map((pm, idx) => {
      const [lng, lat] = pm
        .querySelector('Point > coordinates')
        .textContent.trim()
        .split(',')
        .map(Number);
      return {
        name: pm.querySelector('name')?.textContent || `Ponto ${idx + 1}`,
        latitude: lat,
        longitude: lng,
        notes: pm.querySelector('description')?.textContent || ''
      };
    });

  return buildRouteMetrics(coordinates, waypoints);
}

function buildRouteMetrics(coordinates, waypoints) {
  let totalKm = 0;
  let elevationGain = 0;
  const elevationProfile = [];

  for (let i = 0; i < coordinates.length; i++) {
    const [lat, lng, ele] = coordinates[i];
    if (i > 0) {
      const [prevLat, prevLng, prevEle] = coordinates[i - 1];
      totalKm += haversineKm(prevLat, prevLng, lat, lng);
      if (ele > prevEle) elevationGain += ele - prevEle;
    }
    if (i % Math.max(1, Math.floor(coordinates.length / 120)) === 0) {
      elevationProfile.push({ km: Number(totalKm.toFixed(1)), ele: Math.round(ele) });
    }
  }

  return {
    coordinates,
    waypoints,
    distanceKm: Number(totalKm.toFixed(2)),
    elevationGainM: Math.round(elevationGain),
    elevationProfile
  };
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function exportStageToGpx(stageTitle, coordinates = [], waypoints = []) {
  const wptXml = waypoints
    .map(
      (w) =>
        `  <wpt lat="${w.latitude}" lon="${w.longitude}"><name>${escapeXml(w.name)}</name></wpt>`
    )
    .join('\n');

  const trkptsXml = coordinates
    .map(([lat, lng, ele = 0]) => `      <trkpt lat="${lat}" lon="${lng}"><ele>${ele}</ele></trkpt>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="MotoAtlas Studio v3.0" xmlns="http://www.topografix.com/GPX/1/1">
${wptXml}
  <trk>
    <name>${escapeXml(stageTitle)}</name>
    <trkseg>
${trkptsXml}
    </trkseg>
  </trk>
</gpx>`;
}

function escapeXml(str = '') {
  return String(str).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}
