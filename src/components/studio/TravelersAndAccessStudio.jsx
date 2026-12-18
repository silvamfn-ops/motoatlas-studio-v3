import React, { useState } from 'react';
import { Users, ShieldAlert, Bike, Phone, Plus, Link2, Check } from 'lucide-react';
import { getSupabase, generateMagicSetupLink } from '../../lib/supabase';

export default function TravelersAndAccessStudio({
  tripId,
  travelers = [],
  onTravelersChanged,
  isOfflineMode
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('rider');
  const [bikeModel, setBikeModel] = useState('');
  const [bloodType, setBloodType] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [copied, setCopied] = useState(false);

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !tripId || isOfflineMode) return;
    const supabase = getSupabase();

    const { error } = await supabase.from('trip_travelers').insert({
      trip_id: tripId,
      full_name: fullName.trim(),
      email: email.trim() || null,
      role,
      bike_model: bikeModel.trim(),
      blood_type: bloodType.trim(),
      emergency_contact: emergencyContact.trim()
    });

    if (!error) {
      setFullName('');
      setEmail('');
      setBikeModel('');
      setBloodType('');
      setEmergencyContact('');
      await onTravelersChanged?.();
    }
  };

  const handleCopyInvite = async () => {
    const link = generateMagicSetupLink();
    if (link) {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      <form
        onSubmit={handleAddMember}
        className="lg:col-span-5 bg-[#1C112D] border border-amber-500/15 rounded-2xl p-4 space-y-3 h-fit"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            Adicionar Membro à Comitiva
          </h3>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-400 hover:underline"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            {copied ? 'Link Copiado!' : 'Magic Setup Link'}
          </button>
        </div>

        <input
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Nome completo do piloto / pendura"
          className="w-full px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
        />

        <div className="grid grid-cols-2 gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (acesso RLS)"
            className="px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
          >
            <option value="leader">Chefe de Fila / Road Captain</option>
            <option value="rider">Piloto</option>
            <option value="pillion">Pendura</option>
            <option value="sweeper">Cerrafia / Sweeper</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={bikeModel}
            onChange={(e) => setBikeModel(e.target.value)}
            placeholder="Mota (ex: BMW R1250GS)"
            className="px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
          />
          <input
            type="text"
            value={bloodType}
            onChange={(e) => setBloodType(e.target.value)}
            placeholder="Grupo Sanguíneo (ex: A+)"
            className="px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 font-mono text-white"
          />
        </div>

        <input
          type="text"
          value={emergencyContact}
          onChange={(e) => setEmergencyContact(e.target.value)}
          placeholder="Contacto ICE (Nome + Telefone)"
          className="w-full px-3 py-2 rounded-xl bg-[#11091C] border border-white/10 text-white"
        />

        <button
          type="submit"
          disabled={isOfflineMode}
          className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#11091C] font-bold flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Registar na Comitiva
        </button>
      </form>

      <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-3 h-fit">
        {travelers.map((member) => (
          <div
            key={member.id}
            className="bg-[#1C112D] border border-amber-500/15 rounded-2xl p-4 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-white">{member.full_name}</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-mono text-[10px] uppercase">
                {member.role}
              </span>
            </div>

            {member.bike_model && (
              <div className="flex items-center gap-1.5 text-cyan-300">
                <Bike className="w-3.5 h-3.5" />
                <span>{member.bike_model}</span>
              </div>
            )}

            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono">
              <span className="text-red-300 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                Sangue: {member.blood_type || 'N/D'}
              </span>
              <span className="text-gray-300 flex items-center gap-1">
                <Phone className="w-3 h-3 text-emerald-400" />
                {member.emergency_contact || 'Sem ICE'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
