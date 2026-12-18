import React, { useState } from 'react';
import { Sparkles, BookOpen, Plus, Search, MapPin, Trash2 } from 'lucide-react';
import { getSupabase } from '../../lib/supabase';

export default function CulturalStudio({ tripId, pois = [], onPoisChanged, isOfflineMode }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('monument');
  const [city, setCity] = useState('');
  const [aiNotes, setAiNotes] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);

  const filteredPois = pois.filter(
    (p) =>
      p.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.cultural_notes?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleGenerateLocalBrief = () => {
    if (!title.trim()) return;
    setGeneratingAi(true);
    setTimeout(() => {
      setAiNotes(
        `• Contexto Histórico (${city || 'Rota'}): ${title.trim()} representa um marco patrimonial emblemático na região, ligado às rotas históricas e à arquitetura local.\n` +
          `• Destaque para Motociclistas: Acesso panorâmico com boa visibilidade; recomenda-se estacionamento junto à entrada principal e visita rápida de 25 a 40 minutos.\n` +
          `• Dica Cultural & Gastronómica: Aproveitar a paragem para provar as especialidades regionais nas imediações e registar fotografia panorâmica.`
      );
      setGeneratingAi(false);
    }, 350);
  };

  const handleSavePoi = async (e) => {
    e.preventDefault();
    if (!title.trim() || !tripId || isOfflineMode) return;
    const supabase = getSupabase();

    const { error } = await supabase.from('pois').insert({
      trip_id: tripId,
      title: title.trim(),
      category,
      latitude: 39.8,
      longitude: -7.5,
      cultural_notes: aiNotes.trim(),
      ai_generated: Boolean(aiNotes.trim())
    });

    if (!error) {
      setTitle('');
      setCity('');
      setAiNotes('');
      await onPoisChanged?.();
    }
  };

  const handleDeletePoi = async (id) => {
    if (isOfflineMode) return;
    const supabase = getSupabase();
    await supabase.from('pois').delete().eq('id', id);
    await onPoisChanged?.();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <form
        onSubmit={handleSavePoi}
        className="lg:col-span-5 bg-[#1C112D] border border-amber-500/15 rounded-2xl p-4 space-y-3 text-xs h-fit"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4" />
            Nova Ficha Cultural & Guia IA
          </h3>
        </div>

        <div>
          <label className="block text-gray-300 mb-1">Nome do Local / Monumento</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Mesquita-Catedral de Córdoba"
            className="w-full px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-gray-300 mb-1">Localidade</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ex: Córdoba"
              className="w-full px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
            />
          </div>
          <div>
            <label className="block text-gray-300 mb-1">Categoria</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
            >
              <option value="monument">Monumento / Património</option>
              <option value="viewpoint">Miradouro / Estrada Mítica</option>
              <option value="gastronomy">Gastronomia Regional</option>
              <option value="museum">Museu / Cultura</option>
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-gray-300">Resumo Cultural & Curiosidades</label>
            <button
              type="button"
              onClick={handleGenerateLocalBrief}
              disabled={generatingAi || !title.trim()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-40"
            >
              <Sparkles className="w-3 h-3" />
              {generatingAi ? 'A sintetizar...' : 'Gerar Síntese Cultural'}
            </button>
          </div>
          <textarea
            rows={5}
            value={aiNotes}
            onChange={(e) => setAiNotes(e.target.value)}
            placeholder="Notas históricas, horários de visita, estacionamento de motas..."
            className="w-full p-3 rounded-xl bg-[#11091C] border border-white/10 text-gray-200 leading-relaxed"
          />
        </div>

        <button
          type="submit"
          disabled={isOfflineMode}
          className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#11091C] font-bold flex items-center justify-center gap-1.5 transition"
        >
          <Plus className="w-4 h-4" /> Guardar no Guia Cultural
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        <div className="bg-[#1C112D] border border-white/10 rounded-2xl p-3 flex items-center gap-2">
          <Search className="w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Pesquisar monumentos, miradouros ou notas culturais..."
            className="w-full bg-transparent text-xs text-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredPois.map((poi) => (
            <div
              key={poi.id}
              className="bg-[#1C112D] border border-amber-500/15 rounded-2xl p-4 flex flex-col justify-between gap-3 text-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-mono text-[10px] uppercase">
                    {poi.category}
                  </span>
                  {!isOfflineMode && (
                    <button
                      type="button"
                      onClick={() => handleDeletePoi(poi.id)}
                      className="text-gray-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <h4 className="font-bold text-sm text-white mt-2 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  {poi.title}
                </h4>
                <p className="text-gray-300 mt-2 whitespace-pre-line leading-relaxed">
                  {poi.cultural_notes || 'Sem notas adicionais.'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
