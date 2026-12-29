import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../../supabaseClient';
import { uploadImageToStorage } from '../../utils/imageStorage';
import { calculatePromotionDays, DEFAULT_VALORACIONES, hexToRgba, findVacantBadgesForRank, isPlaceholderAgent, badgesMatch, normalizeBadge } from '../../services/plantillaService';

export default function PlantillaAgentModal({ agent, agents = [], ranks, divisions, valoraciones = [], plantillaMode = 'reservas', onClose, onSave }) {
    const isEdit = Boolean(agent && agent.id);
    const initialRank = agent?.rank_name || '';
    const initialPlaca = agent?.no_placa || '';
    const isModoLibre = plantillaMode === 'libre';

    const [saving, setSaving] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);

    const availableValoraciones = valoraciones && valoraciones.length > 0 ? valoraciones : DEFAULT_VALORACIONES;

    // Form state
    const isInitialPlaceholder = Boolean(agent?.is_placeholder && isPlaceholderAgent(agent));
    const [formData, setFormData] = useState({
        username: agent?.username || '',
        email: agent?.email || '',
        nombre: agent?.nombre || '',
        apellido: agent?.apellido || '',
        no_placa: agent?.no_placa || '',
        rank_name: agent?.rank_name || (ranks?.[0]?.name || ''),
        divisions: Array.isArray(agent?.divisions) ? agent.divisions : [],
        activity_status: agent?.activity_status || 'Activo',
        valoracion: agent?.valoracion || '',
        last_promotion_date: agent?.last_promotion_date ? agent.last_promotion_date.split('T')[0] : '',
        notes: agent?.notes || '',
        absence_from: agent?.absence_from || '',
        absence_until: agent?.absence_until || '',
        absence_note: agent?.absence_note || '',
        avatar_url: agent?.avatar_url || '',
        is_placeholder: isInitialPlaceholder
    });

    // Registered users autocomplete state
    const [systemUsers, setSystemUsers] = useState([]);
    const [userSearch, setUserSearch] = useState('');
    const [showUserDropdown, setShowUserDropdown] = useState(false);
    const userDropdownRef = useRef(null);

    useEffect(() => {
        fetchSystemUsers();
        const handleClickOutside = (e) => {
            if (userDropdownRef.current && !userDropdownRef.current.contains(e.target)) {
                setShowUserDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const fetchSystemUsers = async () => {
        try {
            const { data } = await supabase
                .from('users')
                .select('id, nombre, apellido, no_placa, email, username, avatar_url, rango, rol')
                .limit(100);
            if (data) setSystemUsers(data);
        } catch (e) {
            console.warn('Could not fetch system users:', e);
        }
    };

    const handleAvatarUpload = async (file) => {
        if (!file) return;
        try {
            setUploadingAvatar(true);
            const url = await uploadImageToStorage(file, 'avatars');
            if (url) {
                setFormData(prev => ({ ...prev, avatar_url: url }));
            }
        } catch (err) {
            alert('Error al subir la foto: ' + err.message);
        } finally {
            setUploadingAvatar(false);
        }
    };

    const toggleDivision = (divName) => {
        setFormData(prev => {
            const current = prev.divisions || [];
            if (current.includes(divName)) {
                return { ...prev, divisions: current.filter(d => d !== divName) };
            } else {
                return { ...prev, divisions: [...current, divName] };
            }
        });
    };

    const handleSelectSystemUser = (u) => {
        setFormData(prev => {
            const keepReservedSlot = !isModoLibre && isEdit && isInitialPlaceholder && Boolean((prev.no_placa || '').trim());
            return {
                ...prev,
                username: u.username || prev.username,
                email: u.email || prev.email,
                nombre: u.nombre || prev.nombre,
                apellido: u.apellido || prev.apellido,
                no_placa: keepReservedSlot ? prev.no_placa : (u.no_placa || prev.no_placa),
                avatar_url: u.avatar_url || prev.avatar_url,
                rank_name: keepReservedSlot ? (prev.rank_name || u.rango) : (u.rango || prev.rank_name),
                is_placeholder: false
            };
        });
        setShowUserDropdown(false);
        setUserSearch('');
    };

    const filteredSystemUsers = systemUsers.filter(u => {
        if (!userSearch.trim()) return true;
        const term = userSearch.toLowerCase();
        const full = `${u.nombre || ''} ${u.apellido || ''} ${u.username || ''} ${u.no_placa || ''}`.toLowerCase();
        return full.includes(term);
    });

    const promoDaysInfo = calculatePromotionDays(formData.last_promotion_date);

    const rankChanged = Boolean(
        isEdit &&
        initialRank &&
        formData.rank_name &&
        initialRank.trim().toLowerCase() !== formData.rank_name.trim().toLowerCase()
    );

    const vacantBadgesForRank = useMemo(() => {
        if (isModoLibre || !formData.rank_name) return [];
        return findVacantBadgesForRank(formData.rank_name, ranks, agents);
    }, [isModoLibre, formData.rank_name, ranks, agents]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const cleanPlaca = normalizeBadge(formData.no_placa);
            const cleanNombre = (formData.nombre || '').trim();
            const cleanApellido = (formData.apellido || '').trim();
            const cleanUser = (formData.username || '').trim();

            const isBlankOrDash = (str) => {
                const s = (str || '').toLowerCase();
                return !s || s === '--' || s === '-' || s === '—' || s === 'reserva' || s === 'reservado' || s === 'vacante' || s === '[reserva]' || s === '[reserv.]' || s === '[reservado]' || s === '[libre]' || s === 'libre';
            };
            const isReservationUser = (u) => {
                const s = (u || '').toLowerCase();
                return !s || s === '--' || s.includes('[reserv') || s === 'reserva' || s === 'reservado' || s === 'vacante' || s === 'libre' || s === '[libre]';
            };
            const hasRealIdentity = !isBlankOrDash(cleanNombre) || !isBlankOrDash(cleanApellido) || (!isReservationUser(cleanUser) && Boolean(cleanUser));

            const finalIsPlaceholder = hasRealIdentity ? false : Boolean(formData.is_placeholder);

            if (cleanPlaca && !finalIsPlaceholder) {
                const conflict = agents.find(a => {
                    if (a.is_divider) return false;
                    // Reservations / placeholders can be substituted, so they are not real conflicts
                    if (isPlaceholderAgent(a)) return false;
                    if (agent?.id && a.id === agent.id) return false;
                    return badgesMatch(a.no_placa, cleanPlaca);
                });

                if (conflict) {
                    const conflictName = `${conflict.nombre || ''} ${conflict.apellido || ''}`.trim() || conflict.username || 'otro agente';
                    alert(`⚠️ El número de placa #${cleanPlaca} ya está ocupado por ${conflictName}.\nNo es posible asignar una placa duplicada a otro agente activo.`);
                    return;
                }
            }

            setSaving(true);
            const rankObj = ranks.find(r => r.name.toLowerCase() === (formData.rank_name || '').toLowerCase());
            const payload = {
                ...(agent?.id ? { id: agent.id } : {}),
                ...formData,
                no_placa: cleanPlaca,
                is_placeholder: finalIsPlaceholder,
                rank_id: rankObj?.id || null,
                order_index: agent?.order_index !== undefined ? agent.order_index : 999,
                rankChanged,
                previousRank: initialRank,
                previousPlaca: initialPlaca,
                plantillaMode
            };
            await onSave(payload);
            onClose();
        } catch (err) {
            console.error('Error guardando agente en modal:', err);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mac-modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
            <div
                className="mac-modal-card"
                onClick={e => e.stopPropagation()}
                style={{
                    maxWidth: '820px',
                    width: '95%',
                    maxHeight: '92vh',
                    display: 'flex',
                    flexDirection: 'column',
                    background: '#0f172a',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: '20px',
                    boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7)'
                }}
            >
                {/* Header */}
                <div style={{
                    padding: '1.25rem 1.5rem',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '10px',
                            background: 'rgba(59, 130, 246, 0.2)',
                            border: '1px solid rgba(59, 130, 246, 0.4)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.2rem'
                        }}>
                            👤
                        </div>
                        <div>
                            <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 900, color: '#f8fafc' }}>
                                {isEdit ? (formData.is_placeholder ? 'Editar Casilla Reservada' : 'Editar Agente de Plantilla') : 'Añadir a la Plantilla de Agentes'}
                            </h2>
                            <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                                Configura datos personales, rango, divisiones y tiempos de servicio
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            background: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            color: '#cbd5e1',
                            padding: '0.45rem 0.85rem',
                            borderRadius: '8px',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer'
                        }}
                    >
                        ✕
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                    <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>

                        {/* Top banner: Reserved Slot toggle & Import User */}
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            background: isModoLibre 
                                ? 'rgba(56, 189, 248, 0.08)' 
                                : (formData.is_placeholder ? 'rgba(234, 179, 8, 0.1)' : 'rgba(30, 41, 59, 0.5)'),
                            border: isModoLibre 
                                ? '1px solid rgba(56, 189, 248, 0.3)' 
                                : (formData.is_placeholder ? '1px dashed rgba(234, 179, 8, 0.4)' : '1px solid rgba(255, 255, 255, 0.08)'),
                            borderRadius: '12px',
                            padding: '0.85rem 1rem',
                            flexWrap: 'wrap',
                            gap: '0.75rem'
                        }}>
                            {isModoLibre ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontSize: '1.2rem' }}>🕊️</span>
                                    <div>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#38bdf8', display: 'block' }}>
                                            Modo Libre de Gestión Activo
                                        </span>
                                        <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block' }}>
                                            Las placas son personales e independientes del rango. Al cambiar de rango, el agente conserva su misma placa.
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}>
                                    <input
                                        type="checkbox"
                                        checked={formData.is_placeholder}
                                        onChange={e => {
                                            const checked = e.target.checked;
                                            if (checked) {
                                                setFormData(prev => ({
                                                    ...prev,
                                                    is_placeholder: true,
                                                    nombre: '',
                                                    apellido: '',
                                                    username: '',
                                                    email: '',
                                                    avatar_url: '',
                                                    divisions: [],
                                                    valoracion: '',
                                                    last_promotion_date: '',
                                                    activity_status: 'Activo'
                                                }));
                                            } else {
                                                setFormData(prev => ({ ...prev, is_placeholder: false }));
                                            }
                                        }}
                                        style={{ width: '18px', height: '18px', accentColor: '#eab308', cursor: 'pointer' }}
                                    />
                                    <span style={{ fontSize: '0.85rem', fontWeight: 800, color: formData.is_placeholder ? '#fef08a' : '#cbd5e1' }}>
                                        📌 Marcar como Casilla Reservada / Plaza Vacante (Libera esta placa y limpia los datos personales)
                                    </span>
                                </label>
                            )}

                            {!formData.is_placeholder && (
                                <div style={{ position: 'relative' }} ref={userDropdownRef}>
                                    <button
                                        type="button"
                                        onClick={() => setShowUserDropdown(!showUserDropdown)}
                                        style={{
                                            background: 'rgba(99, 102, 241, 0.18)',
                                            border: '1px solid rgba(129, 140, 248, 0.4)',
                                            color: '#c7d2fe',
                                            padding: '0.35rem 0.75rem',
                                            borderRadius: '8px',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px'
                                        }}
                                    >
                                        <span>🔍</span>
                                        <span>Importar de Usuario Registrado</span>
                                    </button>

                                    {showUserDropdown && (
                                        <div style={{
                                            position: 'absolute',
                                            right: 0,
                                            top: '100%',
                                            marginTop: '6px',
                                            width: '280px',
                                            background: '#1e293b',
                                            border: '1px solid rgba(255, 255, 255, 0.15)',
                                            borderRadius: '10px',
                                            padding: '8px',
                                            boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                                            zIndex: 200
                                        }}>
                                            <input
                                                type="text"
                                                autoFocus
                                                placeholder="Buscar usuario o placa..."
                                                value={userSearch}
                                                onChange={e => setUserSearch(e.target.value)}
                                                style={{
                                                    width: '100%',
                                                    background: 'rgba(15, 23, 42, 0.8)',
                                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                                    borderRadius: '6px',
                                                    padding: '0.4rem 0.6rem',
                                                    color: '#f8fafc',
                                                    fontSize: '0.78rem',
                                                    marginBottom: '6px'
                                                }}
                                            />
                                            <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                                {filteredSystemUsers.slice(0, 10).map(u => (
                                                    <div
                                                        key={u.id}
                                                        onClick={() => handleSelectSystemUser(u)}
                                                        style={{
                                                            padding: '6px 8px',
                                                            borderRadius: '6px',
                                                            cursor: 'pointer',
                                                            background: 'rgba(255, 255, 255, 0.04)',
                                                            display: 'flex',
                                                            justifyContent: 'space-between',
                                                            alignItems: 'center',
                                                            fontSize: '0.78rem',
                                                            color: '#f8fafc'
                                                        }}
                                                    >
                                                        <span>{u.nombre} {u.apellido}</span>
                                                        <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>#{u.no_placa}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Profile Photo & Primary Identifiers */}
                        <div style={{
                            background: 'rgba(30, 41, 59, 0.45)',
                            border: '1px solid rgba(255, 255, 255, 0.08)',
                            borderRadius: '14px',
                            padding: '1.1rem',
                            display: 'flex',
                            gap: '1.25rem',
                            alignItems: 'center',
                            flexWrap: 'wrap'
                        }}>
                            {/* Avatar */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                                <div style={{
                                    width: '64px',
                                    height: '64px',
                                    borderRadius: '50%',
                                    background: 'rgba(15, 23, 42, 0.8)',
                                    border: '2px solid rgba(59, 130, 246, 0.5)',
                                    overflow: 'hidden',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '1.75rem'
                                }}>
                                    {formData.avatar_url ? (
                                        <img
                                            src={formData.avatar_url}
                                            alt="Avatar"
                                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            onError={e => { e.target.style.display = 'none'; }}
                                        />
                                    ) : (
                                        <span>👮</span>
                                    )}
                                </div>
                                <label style={{
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    color: '#60a5fa',
                                    cursor: uploadingAvatar ? 'wait' : 'pointer',
                                    textDecoration: 'underline'
                                }}>
                                    {uploadingAvatar ? 'Subiendo...' : 'Cambiar Foto'}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        style={{ display: 'none' }}
                                        disabled={uploadingAvatar}
                                        onChange={e => {
                                            const file = e.target.files?.[0];
                                            if (file) handleAvatarUpload(file);
                                        }}
                                    />
                                </label>
                            </div>

                            {/* Identifiers inputs */}
                            <div style={{ flex: 1, minWidth: '240px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.85rem' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                        Nº Placa *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Ej: 701"
                                        value={formData.no_placa}
                                        onChange={e => setFormData({ ...formData, no_placa: e.target.value })}
                                        style={{
                                            width: '100%',
                                            background: 'rgba(15, 23, 42, 0.8)',
                                            border: '1px solid rgba(255, 255, 255, 0.15)',
                                            borderRadius: '8px',
                                            padding: '0.5rem 0.75rem',
                                            color: '#f8fafc',
                                            fontSize: '0.85rem',
                                            fontWeight: 800
                                        }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                        Nombre {formData.is_placeholder && '(Opcional)'}
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="Ej: Matthew"
                                        value={formData.nombre}
                                        onChange={e => {
                                            const val = e.target.value;
                                            const isReal = val.trim() && val.trim() !== '--' && val.trim() !== '-';
                                            setFormData(prev => ({
                                                ...prev,
                                                nombre: val,
                                                ...(isReal && prev.is_placeholder ? { is_placeholder: false } : {})
                                            }));
                                        }}
                                        style={{
                                            width: '100%',
                                            background: 'rgba(15, 23, 42, 0.8)',
                                            border: '1px solid rgba(255, 255, 255, 0.15)',
                                            borderRadius: '8px',
                                            padding: '0.5rem 0.75rem',
                                            color: '#f8fafc',
                                            fontSize: '0.85rem'
                                        }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                        Apellido {formData.is_placeholder && '(Opcional)'}
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="Ej: Kleiner"
                                        value={formData.apellido}
                                        onChange={e => {
                                            const val = e.target.value;
                                            const isReal = val.trim() && val.trim() !== '--' && val.trim() !== '-';
                                            setFormData(prev => ({
                                                ...prev,
                                                apellido: val,
                                                ...(isReal && prev.is_placeholder ? { is_placeholder: false } : {})
                                            }));
                                        }}
                                        style={{
                                            width: '100%',
                                            background: 'rgba(15, 23, 42, 0.8)',
                                            border: '1px solid rgba(255, 255, 255, 0.15)',
                                            borderRadius: '8px',
                                            padding: '0.5rem 0.75rem',
                                            color: '#f8fafc',
                                            fontSize: '0.85rem'
                                        }}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Account Details: Username & Email */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                    Nombre de Usuario (Login / Discord)
                                </label>
                                <input
                                    type="text"
                                    placeholder="Ej: marcuscurrie"
                                    value={formData.username}
                                    onChange={e => {
                                        const val = e.target.value;
                                        const isReal = val.trim() && !val.toLowerCase().includes('[reserv') && val.trim() !== '--';
                                        setFormData(prev => ({
                                            ...prev,
                                            username: val,
                                            ...(isReal && prev.is_placeholder ? { is_placeholder: false } : {})
                                        }));
                                    }}
                                    style={{
                                        width: '100%',
                                        background: 'rgba(15, 23, 42, 0.8)',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        borderRadius: '8px',
                                        padding: '0.5rem 0.75rem',
                                        color: '#f8fafc',
                                        fontSize: '0.85rem'
                                    }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                    Correo Electrónico
                                </label>
                                <input
                                    type="email"
                                    placeholder="Ej: marcuscurrie@gmail.com"
                                    value={formData.email}
                                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                                    style={{
                                        width: '100%',
                                        background: 'rgba(15, 23, 42, 0.8)',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        borderRadius: '8px',
                                        padding: '0.5rem 0.75rem',
                                        color: '#f8fafc',
                                        fontSize: '0.85rem'
                                    }}
                                />
                            </div>
                        </div>

                        {/* Rank and Activity Status */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                    Rango Oficial *
                                </label>
                                <select
                                    value={formData.rank_name}
                                    onChange={e => setFormData({ ...formData, rank_name: e.target.value })}
                                    style={{
                                        width: '100%',
                                        background: 'rgba(15, 23, 42, 0.8)',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        borderRadius: '8px',
                                        padding: '0.55rem 0.75rem',
                                        color: '#f8fafc',
                                        fontSize: '0.85rem',
                                        fontWeight: 700
                                    }}
                                >
                                    {ranks.map(r => (
                                        <option key={r.id || r.name} value={r.name}>
                                            {r.name} ({r.category || 'General'})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                    Estado de Actividad
                                </label>
                                <select
                                    value={formData.activity_status}
                                    onChange={e => setFormData({ ...formData, activity_status: e.target.value })}
                                    style={{
                                        width: '100%',
                                        background: 'rgba(15, 23, 42, 0.8)',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        borderRadius: '8px',
                                        padding: '0.55rem 0.75rem',
                                        color: '#f8fafc',
                                        fontSize: '0.85rem'
                                    }}
                                >
                                    <option value="Activo">🟢 Activo / Activa</option>
                                    <option value="Poco activa">🟡 Poco activa</option>
                                    <option value="Vacaciones">🏖️ Vacaciones</option>
                                    <option value="Inactivo">🔴 Inactivo / No activa</option>
                                </select>
                            </div>
                        </div>

                        {/* Asistente de placas vacantes / cambio de rango en Modo Reserva */}
                        {!isModoLibre && !formData.is_placeholder && (rankChanged || vacantBadgesForRank.length > 0) && (
                            <div style={{
                                background: rankChanged ? 'rgba(234, 179, 8, 0.10)' : 'rgba(56, 189, 248, 0.08)',
                                border: rankChanged ? '1px solid rgba(234, 179, 8, 0.4)' : '1px solid rgba(56, 189, 248, 0.3)',
                                borderRadius: '10px',
                                padding: '0.85rem 1rem',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px'
                            }}>
                                {rankChanged ? (
                                    <>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 800, color: '#fef08a' }}>
                                            <span>🔄</span>
                                            <span>Cambio de Rango Detectado: {initialRank} ➔ {formData.rank_name}</span>
                                        </div>
                                        <p style={{ margin: 0, fontSize: '0.75rem', color: '#cbd5e1', lineHeight: 1.45 }}>
                                            En <strong>Modo Reserva de Placas</strong>, la placa anterior <strong>#{initialPlaca}</strong> quedará registrada automáticamente como plaza vacante <em>[Reserva]</em> en <strong>{initialRank}</strong>.<br />
                                            {vacantBadgesForRank.length > 0
                                                ? `Selecciona una placa vacante para ${formData.rank_name} o escribe un número de placa arriba:`
                                                : `Escribe en el campo superior "Nº Placa" el número correspondiente a su nuevo rango.`}
                                        </p>
                                    </>
                                ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 800, color: '#7dd3fc' }}>
                                        <span>📌</span>
                                        <span>Placas libres / reservadas disponibles en {formData.rank_name} (clic para asignar):</span>
                                    </div>
                                )}

                                {vacantBadgesForRank.length > 0 && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                                        {rankChanged && (
                                            <span style={{ fontSize: '0.70rem', color: '#94a3b8', fontWeight: 700 }}>
                                                Placas vacantes disponibles en {formData.rank_name}:
                                            </span>
                                        )}
                                        {vacantBadgesForRank.map(badge => {
                                            const isSelected = badgesMatch(formData.no_placa, badge);
                                            return (
                                                <button
                                                    key={badge}
                                                    type="button"
                                                    onClick={() => setFormData(prev => ({ ...prev, no_placa: badge }))}
                                                    style={{
                                                        background: isSelected ? '#eab308' : 'rgba(234, 179, 8, 0.18)',
                                                        color: isSelected ? '#000000' : '#fef08a',
                                                        border: isSelected ? '1px solid #fde047' : '1px solid rgba(234, 179, 8, 0.4)',
                                                        borderRadius: '6px',
                                                        padding: '3px 8px',
                                                        fontSize: '0.74rem',
                                                        fontWeight: 800,
                                                        cursor: 'pointer',
                                                        transition: 'all 0.15s ease'
                                                    }}
                                                    title={`Asignar placa vacante #${badge}`}
                                                >
                                                    #{badge} {isSelected ? '✓' : ''}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Valoración / Acotación de Fila */}
                        {(() => {
                            const valObj = availableValoraciones.find(v => (v.name || '').trim().toLowerCase() === (formData.valoracion || '').trim().toLowerCase());
                            return (
                                <div style={{
                                    background: valObj ? hexToRgba(valObj.color, 0.15) : 'rgba(30, 41, 59, 0.45)',
                                    border: valObj ? `1px solid ${valObj.color}` : '1px solid rgba(255, 255, 255, 0.1)',
                                    borderLeft: valObj ? `5px solid ${valObj.color}` : '5px solid rgba(255, 255, 255, 0.1)',
                                    borderRadius: '12px',
                                    padding: '0.85rem 1rem',
                                    transition: 'all 0.2s ease'
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                        <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#f8fafc', textTransform: 'uppercase' }}>
                                            🏷️ Valoración / Acotación de Fila
                                        </label>
                                        {valObj && (
                                            <span style={{
                                                fontSize: '0.72rem',
                                                fontWeight: 900,
                                                background: hexToRgba(valObj.color, 0.35),
                                                border: `1px solid ${valObj.color}`,
                                                color: '#ffffff',
                                                padding: '2px 8px',
                                                borderRadius: '5px'
                                            }}>
                                                ● Toda la fila se marcará en {valObj.name}
                                            </span>
                                        )}
                                    </div>
                                    <select
                                        value={formData.valoracion}
                                        onChange={e => setFormData({ ...formData, valoracion: e.target.value })}
                                        style={{
                                            width: '100%',
                                            background: 'rgba(15, 23, 42, 0.85)',
                                            border: '1px solid rgba(255, 255, 255, 0.15)',
                                            borderRadius: '8px',
                                            padding: '0.55rem 0.75rem',
                                            color: '#f8fafc',
                                            fontSize: '0.85rem',
                                            fontWeight: 700
                                        }}
                                    >
                                        <option value="">— Ninguna (Fila sin marcar) —</option>
                                        {availableValoraciones.map(v => (
                                            <option key={v.id || v.name} value={v.name}>
                                                ● {v.name} {v.description ? `(${v.description})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                    <span style={{ display: 'block', fontSize: '0.72rem', color: valObj ? '#cbd5e1' : '#94a3b8', marginTop: '4px' }}>
                                        {valObj ? (valObj.description || `La fila de este agente se destacará completamente en color ${valObj.color}`) : 'Permite marcar toda la fila en verde (Ascenso), azul (Val. Ascenso), amarillo (Observación), rojo (Degrado), etc.'}
                                    </span>
                                </div>
                            );
                        })()}

                        {/* Promotion Dates and Calculation Indicator */}
                        <div style={{
                            background: 'rgba(30, 41, 59, 0.45)',
                            border: '1px solid rgba(255, 255, 255, 0.08)',
                            borderRadius: '12px',
                            padding: '1rem',
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '1rem',
                            alignItems: 'center'
                        }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                    Fecha del Último Ascenso
                                </label>
                                <input
                                    type="date"
                                    value={formData.last_promotion_date}
                                    onChange={e => setFormData({ ...formData, last_promotion_date: e.target.value })}
                                    style={{
                                        width: '100%',
                                        background: 'rgba(15, 23, 42, 0.8)',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        borderRadius: '8px',
                                        padding: '0.5rem 0.75rem',
                                        color: '#f8fafc',
                                        fontSize: '0.85rem'
                                    }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                    Días sin Ascender (Calculado Automáticamente)
                                </label>
                                <div style={{
                                    background: promoDaysInfo.bg,
                                    border: promoDaysInfo.border,
                                    color: promoDaysInfo.color,
                                    padding: '0.5rem 0.85rem',
                                    borderRadius: '8px',
                                    fontWeight: 900,
                                    fontSize: '0.9rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px'
                                }}>
                                    <span>⏳</span>
                                    <span>{promoDaysInfo.text}</span>
                                </div>
                            </div>
                        </div>

                        {/* Divisions Assignment (Checkboxes) */}
                        <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '6px' }}>
                                Divisiones Asignadas (Marca todas las divisiones en las que participa)
                            </label>
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                                gap: '6px',
                                background: 'rgba(15, 23, 42, 0.6)',
                                border: '1px solid rgba(255, 255, 255, 0.1)',
                                borderRadius: '10px',
                                padding: '10px'
                            }}>
                                {divisions.map(div => {
                                    const isSelected = formData.divisions.includes(div.short_name) || formData.divisions.includes(div.name);
                                    return (
                                        <div
                                            key={div.id || div.name}
                                            onClick={() => toggleDivision(div.short_name || div.name)}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                padding: '5px 8px',
                                                borderRadius: '6px',
                                                cursor: 'pointer',
                                                background: isSelected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.03)',
                                                border: isSelected ? '1px solid rgba(16, 185, 129, 0.5)' : '1px solid rgba(255, 255, 255, 0.06)',
                                                color: isSelected ? '#6ee7b7' : '#94a3b8',
                                                fontSize: '0.78rem',
                                                fontWeight: isSelected ? 800 : 500,
                                                transition: 'all 0.12s ease'
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                readOnly
                                                style={{ accentColor: '#10b981', pointerEvents: 'none' }}
                                            />
                                            {div.badge_image_url ? (
                                                <img src={div.badge_image_url} alt="" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
                                            ) : (
                                                <span>🏢</span>
                                            )}
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {div.short_name || div.name}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Ausencia Programada (independiente de Notas) */}
                        <div style={{
                            background: 'rgba(56, 189, 248, 0.06)',
                            border: '1px solid rgba(56, 189, 248, 0.22)',
                            borderRadius: '10px',
                            padding: '0.75rem 0.9rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.55rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#7dd3fc', textTransform: 'uppercase', margin: 0 }}>
                                    Ausencia / Vacaciones Programadas
                                </label>
                                {(formData.absence_from || formData.absence_until || formData.absence_note) && (
                                    <button
                                        type="button"
                                        onClick={() => setFormData({ ...formData, absence_from: '', absence_until: '', absence_note: '' })}
                                        style={{
                                            background: 'rgba(239, 68, 68, 0.14)',
                                            border: '1px solid rgba(239, 68, 68, 0.35)',
                                            color: '#fca5a5',
                                            borderRadius: '6px',
                                            padding: '2px 8px',
                                            fontSize: '0.7rem',
                                            fontWeight: 700,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Limpiar Ausencia
                                    </button>
                                )}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                                <div>
                                    <span style={{ display: 'block', fontSize: '0.68rem', color: '#94a3b8', marginBottom: '3px' }}>Desde</span>
                                    <input
                                        type="date"
                                        value={formData.absence_from}
                                        onChange={e => setFormData({ ...formData, absence_from: e.target.value })}
                                        style={{ width: '100%', background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '7px', padding: '0.4rem 0.6rem', color: '#f8fafc', fontSize: '0.8rem' }}
                                    />
                                </div>
                                <div>
                                    <span style={{ display: 'block', fontSize: '0.68rem', color: '#94a3b8', marginBottom: '3px' }}>Hasta</span>
                                    <input
                                        type="date"
                                        value={formData.absence_until}
                                        onChange={e => setFormData({ ...formData, absence_until: e.target.value })}
                                        style={{ width: '100%', background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '7px', padding: '0.4rem 0.6rem', color: '#f8fafc', fontSize: '0.8rem' }}
                                    />
                                </div>
                            </div>
                            <input
                                type="text"
                                placeholder="Motivo de ausencia (se muestra aparte de Notas Especiales)..."
                                value={formData.absence_note}
                                onChange={e => setFormData({ ...formData, absence_note: e.target.value })}
                                style={{ width: '100%', background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '7px', padding: '0.45rem 0.65rem', color: '#f8fafc', fontSize: '0.8rem' }}
                            />
                        </div>

                        {/* Notes */}
                        <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                Notas Especiales / Observaciones
                            </label>
                            <textarea
                                rows={2}
                                placeholder="Anotaciones de Comandancia, méritos, condiciones especiales..."
                                value={formData.notes}
                                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                style={{
                                    width: '100%',
                                    background: 'rgba(15, 23, 42, 0.8)',
                                    border: '1px solid rgba(255, 255, 255, 0.15)',
                                    borderRadius: '8px',
                                    padding: '0.5rem 0.75rem',
                                    color: '#f8fafc',
                                    fontSize: '0.85rem',
                                    resize: 'vertical'
                                }}
                            />
                        </div>

                    </div>

                    {/* Footer Actions */}
                    <div style={{
                        padding: '1rem 1.5rem',
                        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: '0.75rem',
                        background: 'rgba(15, 23, 42, 0.95)'
                    }}>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{
                                background: 'rgba(255, 255, 255, 0.08)',
                                border: '1px solid rgba(255, 255, 255, 0.15)',
                                color: '#cbd5e1',
                                padding: '0.55rem 1.1rem',
                                borderRadius: '8px',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                                cursor: 'pointer'
                            }}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            style={{
                                background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                                border: 'none',
                                color: '#ffffff',
                                padding: '0.55rem 1.4rem',
                                borderRadius: '8px',
                                fontWeight: 800,
                                fontSize: '0.85rem',
                                cursor: 'pointer'
                            }}
                        >
                            {saving ? 'Guardando...' : (isEdit ? 'Actualizar Fila' : 'Añadir a Plantilla')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

