import React, { useState } from 'react';
import {
  Shield,
  FileText,
  Hotel,
  Upload,
  ExternalLink,
  Plus,
  Lock,
  Calendar
} from 'lucide-react';
import { getSupabase, uploadVaultFile, getVaultSignedUrl } from '../../lib/supabase';

export default function VaultAndStaysStudio({
  tripId,
  documents = [],
  accommodations = [],
  onDataChanged,
  isOfflineMode
}) {
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('insurance');
  const [uploading, setUploading] = useState(false);

  const [hotelName, setHotelName] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [bookingCode, setBookingCode] = useState('');
  const [parkingNotes, setParkingNotes] = useState('Garagem privada para motas');

  const handleUploadDocument = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !tripId || isOfflineMode) return;

    setUploading(true);
    try {
      const storagePath = await uploadVaultFile(tripId, file, docCategory);
      const supabase = getSupabase();
      await supabase.from('vault_documents').insert({
        trip_id: tripId,
        title: docTitle.trim() || file.name,
        category: docCategory,
        file_url: storagePath,
        file_name: file.name,
        mime_type: file.type
      });
      setDocTitle('');
      await onDataChanged?.();
    } catch (err) {
      alert(`Erro no upload seguro: ${err.message}`);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleOpenSecureDocument = async (doc) => {
    if (isOfflineMode) {
      alert('A pré-visualização de PDFs do Storage requer ligação à internet.');
      return;
    }
    try {
      const signed = await getVaultSignedUrl(doc.file_url, 1800);
      if (signed) window.open(signed, '_blank', 'noopener,noreferrer');
    } catch (err) {
      alert(`Não foi possível gerar link seguro: ${err.message}`);
    }
  };

  const handleAddStay = async (e) => {
    e.preventDefault();
    if (!hotelName.trim() || !tripId || isOfflineMode) return;
    const supabase = getSupabase();

    const { error } = await supabase.from('accommodations').insert({
      trip_id: tripId,
      hotel_name: hotelName.trim(),
      check_in_date: checkIn || null,
      check_out_date: checkOut || null,
      booking_code: bookingCode.trim(),
      notes: parkingNotes.trim()
    });

    if (!error) {
      setHotelName('');
      setBookingCode('');
      await onDataChanged?.();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      <div className="lg:col-span-6 bg-[#1C112D] border border-amber-500/15 rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <Shield className="w-4 h-4" />
            Cofre Digital Privado (Signed URLs)
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
            <Lock className="w-3 h-3" /> Bucket Privado
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-[#11091C] border border-white/10 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Título (ex: Carta Verde / Apólice)"
              className="px-3 py-2 rounded-xl bg-[#1C112D] border border-white/10 text-white"
            />
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#1C112D] border border-white/10 text-white"
            >
              <option value="insurance">Seguro / Carta Verde</option>
              <option value="identity">Identificação / Passaporte</option>
              <option value="vehicle">DUA / Livre-Trânsito Mota</option>
              <option value="booking">Voucher / Reserva</option>
            </select>
          </div>

          <label className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#11091C] font-bold flex items-center justify-center gap-2 cursor-pointer transition">
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'A encriptar & enviar...' : 'Carregar PDF ou Imagem no Cofre'}</span>
            <input
              type="file"
              accept=".pdf,image/*"
              disabled={uploading || isOfflineMode}
              onChange={handleUploadDocument}
              className="hidden"
            />
          </label>
        </div>

        <div className="space-y-2">
          {documents.length === 0 ? (
            <p className="text-gray-400 text-center py-4">Nenhum documento guardado no cofre.</p>
          ) : (
            documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between p-3 rounded-xl bg-[#11091C]/80 border border-white/10"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div className="truncate">
                    <p className="font-semibold text-white truncate">{doc.title}</p>
                    <p className="text-[11px] font-mono text-gray-400 uppercase">{doc.category}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenSecureDocument(doc)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#241738] text-amber-300 hover:bg-[#2E1E47]"
                >
                  <span>Abrir</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-6 bg-[#1C112D] border border-amber-500/15 rounded-2xl p-4 space-y-4">
        <h3 className="font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
          <Hotel className="w-4 h-4" />
          Alojamentos & Garagem de Motas
        </h3>

        <form onSubmit={handleAddStay} className="p-3.5 rounded-xl bg-[#11091C] border border-white/10 space-y-2.5">
          <input
            type="text"
            required
            value={hotelName}
            onChange={(e) => setHotelName(e.target.value)}
            placeholder="Nome do Hotel / Parador / Alojamento"
            className="w-full px-3 py-2 rounded-xl bg-[#1C112D] border border-white/10 text-white"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-[#1C112D] border border-white/10 text-white"
            />
            <input
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-[#1C112D] border border-white/10 text-white"
            />
            <input
              type="text"
              value={bookingCode}
              onChange={(e) => setBookingCode(e.target.value)}
              placeholder="Cód. Reserva"
              className="px-2.5 py-2 rounded-xl bg-[#1C112D] border border-white/10 font-mono text-white"
            />
          </div>
          <input
            type="text"
            value={parkingNotes}
            onChange={(e) => setParkingNotes(e.target.value)}
            placeholder="Condições de estacionamento / garagem..."
            className="w-full px-3 py-2 rounded-xl bg-[#1C112D] border border-white/10 text-gray-200"
          />
          <button
            type="submit"
            disabled={isOfflineMode}
            className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-[#11091C] font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Registar Alojamento
          </button>
        </form>

        <div className="space-y-2">
          {accommodations.map((stay) => (
            <div
              key={stay.id}
              className="p-3 rounded-xl bg-[#11091C]/80 border border-white/10 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{stay.hotel_name}</span>
                {stay.booking_code && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[11px]">
                    #{stay.booking_code}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-gray-400">
                <Calendar className="w-3 h-3 text-cyan-400" />
                <span>
                  {stay.check_in_date || 'Check-in'} → {stay.check_out_date || 'Check-out'}
                </span>
              </div>
              {stay.notes && <p className="text-[11px] text-emerald-300">{stay.notes}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
