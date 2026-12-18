export function detectTimezoneOffsetMinutes(lat, lng, dateStr) {
  const date = dateStr ? new Date(`${dateStr}T12:00:00Z`) : new Date();
  const month = date.getUTCMonth() + 1;
  const isSummer = month >= 4 && month <= 10;
  const dstBonus = isSummer ? 60 : 0;

  if (lng < -20) {
    return -60 + dstBonus;
  }

  let borderLng = -7.0;
  if (lat > 41.85) borderLng = -8.15;
  else if (lat > 41.2) borderLng = -6.55;
  else if (lat > 39.0) borderLng = -7.05;
  else borderLng = -7.42;

  if (lng > borderLng) {
    return 60 + dstBonus;
  }
  return 0 + dstBonus;
}

export function formatOffsetLabel(offsetMinutes) {
  const hours = offsetMinutes / 60;
  return hours >= 0 ? `UTC+${hours}` : `UTC${hours}`;
}

export function computeStageTimeline(waypoints = [], stageDate, startTimeStr = '09:00', avgSpeedKmh = 68) {
  let [startH, startM] = startTimeStr.split(':').map(Number);
  let currentMinutesFromMidnight = (startH || 9) * 60 + (startM || 0);
  let prevKm = 0;
  let prevOffset = null;

  return waypoints.map((wp, idx) => {
    const autoOffset = detectTimezoneOffsetMinutes(wp.latitude, wp.longitude, stageDate);
    const activeOffset =
      wp.tz_mode === 'manual' ? Number(wp.manual_tz_offset_minutes || 0) : autoOffset;

    const tzShiftMinutes = prevOffset !== null ? activeOffset - prevOffset : 0;
    const distanceDelta = Math.max(0, (Number(wp.km_from_start) || 0) - prevKm);
    const ridingMinutes = idx === 0 ? 0 : Math.round((distanceDelta / avgSpeedKmh) * 60);

    currentMinutesFromMidnight += ridingMinutes + tzShiftMinutes;

    const arrivalTime = minutesToHHMM(currentMinutesFromMidnight);

    const walkMinutes = Array.isArray(wp.sub_itinerary)
      ? wp.sub_itinerary.reduce((acc, item) => acc + (Number(item.duration_minutes) || 0), 0)
      : 0;

    const totalStop = (Number(wp.stop_duration_minutes) || 0) + walkMinutes;
    currentMinutesFromMidnight += totalStop;
    const departureTime = minutesToHHMM(currentMinutesFromMidnight);

    prevKm = Number(wp.km_from_start) || prevKm;
    prevOffset = activeOffset;

    return {
      ...wp,
      computed_arrival: arrivalTime,
      computed_departure: departureTime,
      active_tz_offset: activeOffset,
      tz_label: formatOffsetLabel(activeOffset),
      tz_shift_minutes: tzShiftMinutes,
      has_border_shift: tzShiftMinutes !== 0,
      walk_total_minutes: walkMinutes
    };
  });
}

export function minutesToHHMM(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function calculateStageFuelAndAutonomy({
  distanceKm = 0,
  consumptionL100km = 5.5,
  fuelPricePerLiter = 1.75,
  safetyMarginPct = 10,
  tankCapacityLiters = 20
}) {
  const baseLiters = (distanceKm * consumptionL100km) / 100;
  const totalLiters = baseLiters * (1 + safetyMarginPct / 100);
  const estimatedCost = totalLiters * fuelPricePerLiter;
  const maxBikeRangeKm = consumptionL100km > 0 ? (tankCapacityLiters / consumptionL100km) * 100 : 0;
  const refuelStopsNeeded = maxBikeRangeKm > 0 ? Math.floor(distanceKm / (maxBikeRangeKm * 0.85)) : 0;

  return {
    liters: Number(totalLiters.toFixed(2)),
    cost: Number(estimatedCost.toFixed(2)),
    maxBikeRangeKm: Math.round(maxBikeRangeKm),
    refuelStopsNeeded,
    autonomySafe: distanceKm <= maxBikeRangeKm * 0.85
  };
}
