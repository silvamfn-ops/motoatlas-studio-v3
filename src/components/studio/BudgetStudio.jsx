import React, { useMemo, useState } from 'react';
import { Wallet, Fuel, Plus, Calculator } from 'lucide-react';
import { getSupabase } from '../../lib/supabase';
import { calculateStageFuelAndAutonomy } from '../../utils/timelineUtils';

export default function BudgetStudio({
  tripId,
  stages = [],
  budgetSettings,
  budgetItems = [],
  travelers = [],
  onBudgetChanged,
  isOfflineMode
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('fuel');
  const [amount, setAmount] = useState('');

  const totalDistanceKm = useMemo(
    () => stages.reduce((acc, st) => acc + (Number(st.estimated_distance_km) || 0), 0),
    [stages]
  );

  const fuelProjection = useMemo(
    () =>
      calculateStageFuelAndAutonomy({
        distanceKm: totalDistanceKm,
        consumptionL100km: Number(budgetSettings?.avg_consumption_l100km || 5.5),
        fuelPricePerLiter: Number(budgetSettings?.fuel_price_per_liter || 1.75),
        safetyMarginPct: Number(budgetSettings?.fuel_safety_margin_pct || 10)
      }),
    [totalDistanceKm, budgetSettings]
  );

  const manualTotal = useMemo(
    () => budgetItems.reduce((acc, item) => acc + (Number(item.amount) || 0), 0),
    [budgetItems]
  );

  const grandTotal = Number((fuelProjection.cost + manualTotal).toFixed(2));
  const riderCount = Math.max(1, travelers.filter((t) => t.role !== 'pillion').length || travelers.length || 1);
  const costPerMoto = Number((grandTotal / riderCount).toFixed(2));

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!title.trim() || !amount || !tripId || isOfflineMode) return;
    const supabase = getSupabase();

    const { error } = await supabase.from('trip_budget_items').insert({
      trip_id: tripId,
      title: title.trim(),
      category,
      amount: Number(amount),
      currency: budgetSettings?.currency || 'EUR'
    });

    if (!error) {
      setTitle('');
      setAmount('');
      await onBudgetChanged?.();
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-[#1C112D] border border-amber-500/20 rounded-2xl p-4">
          <span className="text-gray-400 block">Distância Total</span>
          <span className="text-2xl font-bold font-mono text-white">{totalDistanceKm.toFixed(0)} km</span>
        </div>
        <div className="bg-[#1C112D] border border-cyan-500/20 rounded-2xl p-4">
          <span className="text-gray-400 block">Combustível Previsto (+10%)</span>
          <span className="text-2xl font-bold font-mono text-cyan-400">{fuelProjection.cost.toFixed(2)} €</span>
          <span className="text-[11px] text-gray-400 block font-mono">{fuelProjection.liters} Litros</span>
        </div>
        <div className="bg-[#1C112D] border border-amber-500/20 rounded-2xl p-4">
          <span className="text-gray-400 block">Orçamento Global</span>
          <span className="text-2xl font-bold font-mono text-amber-400">{grandTotal.toFixed(2)} €</span>
        </div>
        <div className="bg-[#1C112D] border border-emerald-500/20 rounded-2xl p-4">
          <span className="text-gray-400 block">Rateio por Mota ({riderCount})</span>
          <span className="text-2xl font-bold font-mono text-emerald-400">{costPerMoto.toFixed(2)} €</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleAddExpense}
          className="lg:col-span-5 bg-[#1C112D] border border-amber-500/15 rounded-2xl p-4 space-y-3 h-fit"
        >
          <h3 className="font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <Calculator className="w-4 h-4" />
            Adicionar Rubrica de Despesa
          </h3>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Portagens AP-4 / Jantar de Grupo"
            className="w-full px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
            >
              <option value="tolls">Portagens / Ferry</option>
              <option value="accommodation">Alojamento</option>
              <option value="food">Alimentação</option>
              <option value="tickets">Bilhetes / Monumentos</option>
              <option value="fuel">Combustível Extra</option>
              <option value="other">Outros</option>
            </select>

            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Valor (€)"
              className="px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 font-mono text-white"
            />
          </div>

          <button
            type="submit"
            disabled={isOfflineMode}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#11091C] font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Registar Despesa
          </button>
        </form>

        <div className="lg:col-span-7 bg-[#1C112D] border border-white/10 rounded-2xl p-4 space-y-2">
          <h3 className="font-bold uppercase tracking-wider text-gray-300 flex items-center gap-1.5 mb-2">
            <Wallet className="w-4 h-4 text-cyan-400" />
            Detalhe de Custos da Expedição
          </h3>

          <div className="flex items-center justify-between p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/25">
            <span className="flex items-center gap-2 font-semibold text-cyan-200">
              <Fuel className="w-4 h-4 text-cyan-400" />
              Estimativa Automática de Combustível ({totalDistanceKm.toFixed(0)} km)
            </span>
            <span className="font-mono font-bold text-cyan-300">{fuelProjection.cost.toFixed(2)} €</span>
          </div>

          {budgetItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3 rounded-xl bg-[#11091C]/80 border border-white/10"
            >
              <div>
                <span className="font-semibold text-white">{item.title}</span>
                <span className="ml-2 px-2 py-0.5 rounded bg-white/5 font-mono text-[10px] text-gray-400 uppercase">
                  {item.category}
                </span>
              </div>
              <span className="font-mono font-bold text-amber-400">{Number(item.amount).toFixed(2)} €</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
