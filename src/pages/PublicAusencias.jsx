import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Clock, AlertTriangle, CheckCircle2, Search, User, FileText, ArrowLeft } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useTheme } from '../contexts/ThemeContext';
import { sendAbsenceToDiscord } from '../utils/discordWebhook';
import '../index.css';

export default function PublicAusencias() {
    const navigate = useNavigate();
    const { isLSSD, branding } = useTheme();

    const todayStr = new Date().toISOString().split('T')[0];

    const [agents, setAgents] = useState([]);
    const [loadingAgents, setLoadingAgents] = useState(true);

    const [selectedAgent, setSelectedAgent] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);

    const [startDate, setStartDate] = useState(todayStr);
    const [endDate, setEndDate] = useState(todayStr);
    const [reason, setReason] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [submittedInfo, setSubmittedInfo] = useState(null);
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        const prevOverflowY = document.body.style.overflowY;
        const prevHeight = document.body.style.height;
        document.body.style.overflowY = 'auto';
        document.body.style.height = 'auto';

        loadPlantillaAgents();

        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);

        return () => {
            document.body.style.overflowY = prevOverflowY;
            document.body.style.height = prevHeight;
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const loadPlantillaAgents = async () => {
        try {
            setLoadingAgents(true);
            const { data, error } = await supabase.rpc('get_public_plantilla_agents');
            if (error) throw error;
            setAgents(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Error loading public plantilla agents:', err);
            setErrorMsg('No se pudo cargar la plantilla de personal. Inténtalo de nuevo más tarde.');
        } finally {
            setLoadingAgents(false);
        }
    };

    const filteredAgents = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return agents;
        return agents.filter(a => {
            const full = `${a.no_placa || ''} ${a.nombre || ''} ${a.apellido || ''} ${a.rank_name || ''}`.toLowerCase();
            return full.includes(q);
        });
    }, [agents, searchQuery]);

    const durationDays = useMemo(() => {
        if (!startDate || !endDate) return 0;
        const start = new Date(`${startDate}T00:00:00`);
        const end = new Date(`${endDate}T00:00:00`);
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
        return Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;
    }, [startDate, endDate]);

    const exceedsTwoWeeks = durationDays > 14;
    const invalidRange = startDate && endDate && durationDays < 1;

    const handleSelectAgent = (agent) => {
        setSelectedAgent(agent);
        const label = `${agent.no_placa ? `#${agent.no_placa} ` : ''}${agent.nombre || ''} ${agent.apellido || ''}`.trim();
        setSearchQuery(label);
        setIsDropdownOpen(false);
        setErrorMsg('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg('');

        if (!selectedAgent) {
            setErrorMsg('Debes seleccionar a una persona de la plantilla.');
            return;
        }
        if (!startDate || !endDate) {
            setErrorMsg('Debes indicar la fecha de inicio y la fecha de finalización.');
            return;
        }
        if (invalidRange) {
            setErrorMsg('La fecha de fin no puede ser anterior a la fecha de inicio.');
            return;
        }
        if (exceedsTwoWeeks) {
            setErrorMsg('Las ausencias de más de 2 semanas (14 días) o indefinidas deben tramitarse abriendo un ticket.');
            return;
        }
        if (!reason.trim()) {
            setErrorMsg('Debes escribir el motivo de la ausencia.');
            return;
        }

        try {
            setSubmitting(true);
            const { data, error } = await supabase.rpc('submit_public_absence', {
                p_agent_id: selectedAgent.id,
                p_start_date: startDate,
                p_end_date: endDate,
                p_reason: reason.trim()
            });

            if (error) throw error;

            const resolvedAgentName = data?.agent_name || `${selectedAgent.nombre} ${selectedAgent.apellido}`.trim();
            const activatedNow = Boolean(data?.activated_now);

            // Enviar notificación al webhook de Discord configurado en Comandancia (no bloqueante)
            sendAbsenceToDiscord({
                agentName: resolvedAgentName,
                noPlaca: selectedAgent.no_placa,
                rankName: selectedAgent.rank_name,
                startDate,
                endDate,
                days: durationDays,
                reason: reason.trim(),
                activatedNow
            }).catch(err => console.warn('Absence Discord webhook warning:', err));

            setSubmittedInfo({
                agentName: resolvedAgentName,
                noPlaca: selectedAgent.no_placa,
                startDate,
                endDate,
                days: durationDays,
                reason: reason.trim(),
                activatedNow
            });
        } catch (err) {
            console.error('Error submitting absence:', err);
            setErrorMsg(err.message || 'No se pudo registrar la ausencia.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleReset = () => {
        setSelectedAgent(null);
        setSearchQuery('');
        setStartDate(todayStr);
        setEndDate(todayStr);
        setReason('');
        setErrorMsg('');
        setSubmittedInfo(null);
        loadPlantillaAgents();
    };

    const accentColor = isLSSD ? '#10b981' : '#38bdf8';

    return (
        <div style={{
            minHeight: '100vh',
            padding: '2.5rem 1.25rem',
            background: 'radial-gradient(circle at 18% 18%, rgba(56, 189, 248, 0.08), transparent 45%), radial-gradient(circle at 82% 80%, rgba(16, 185, 129, 0.08), transparent 45%), #090b10',
            color: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
        }}>
            <div style={{ width: '100%', maxWidth: '640px' }}>
                {/* Header */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '1.5rem',
                    gap: '1rem',
                    flexWrap: 'wrap'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                        <img
                            src={branding?.app_logo || (isLSSD ? '/logowebp/SCUB.webp' : '/logowebp/dblogo.webp')}
                            alt="Logo"
                            style={{ width: '44px', height: '44px', objectFit: 'contain', borderRadius: '10px' }}
                        />
                        <div>
                            <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#ffffff' }}>
                                Registro de Ausencias
                            </h1>
                            <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
                                Comunicación directa a la plantilla oficial · Sin inicio de sesión
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => navigate('/')}
                        style={{
                            background: 'rgba(255, 255, 255, 0.06)',
                            border: '1px solid rgba(255, 255, 255, 0.12)',
                            color: '#cbd5e1',
                            borderRadius: '10px',
                            padding: '0.45rem 0.85rem',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px'
                        }}
                    >
                        <ArrowLeft size={14} />
                        <span>Volver</span>
                    </button>
                </div>

                {/* Mandatory Ticket Notice Banner */}
                <div style={{
                    background: 'rgba(245, 158, 11, 0.1)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    borderRadius: '14px',
                    padding: '0.95rem 1.15rem',
                    marginBottom: '1.35rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                    backdropFilter: 'blur(16px)'
                }}>
                    <AlertTriangle size={19} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div style={{ fontSize: '0.83rem', lineHeight: 1.5, color: '#fde68a' }}>
                        <strong style={{ display: 'block', color: '#fef3c7', marginBottom: '2px' }}>
                            Aviso importante sobre ausencias prolongadas o indefinidas
                        </strong>
                        Si tu ausencia es <strong>indefinida</strong> o va a durar <strong>más de dos semanas (14 días)</strong>, no la registres aquí: <strong>debes abrir un ticket</strong> para que Comandancia lo gestione.
                    </div>
                </div>

                {/* Main Card */}
                <div style={{
                    background: 'rgba(20, 24, 34, 0.78)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '18px',
                    padding: '1.65rem',
                    backdropFilter: 'blur(24px) saturate(160%)',
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)'
                }}>
                    {submittedInfo ? (
                        <div style={{ textAlign: 'center', padding: '1rem 0.5rem' }}>
                            <div style={{
                                width: '56px',
                                height: '56px',
                                borderRadius: '50%',
                                background: 'rgba(16, 185, 129, 0.15)',
                                border: '1px solid rgba(16, 185, 129, 0.4)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '1rem'
                            }}>
                                <CheckCircle2 size={28} color="#34d399" />
                            </div>
                            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.25rem', fontWeight: 800, color: '#ffffff' }}>
                                Ausencia Registrada
                            </h2>
                            <p style={{ margin: '0 0 1.25rem', fontSize: '0.88rem', color: '#94a3b8' }}>
                                Se ha actualizado automáticamente el estado en la plantilla sin modificar notas anteriores.
                            </p>

                            <div style={{
                                background: 'rgba(15, 23, 42, 0.65)',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                borderRadius: '12px',
                                padding: '1rem',
                                textAlign: 'left',
                                fontSize: '0.85rem',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.45rem',
                                marginBottom: '1.35rem'
                            }}>
                                <div><strong style={{ color: '#94a3b8' }}>Agente:</strong> {submittedInfo.noPlaca ? `#${submittedInfo.noPlaca} ` : ''}{submittedInfo.agentName}</div>
                                <div><strong style={{ color: '#94a3b8' }}>Periodo:</strong> {submittedInfo.startDate} → {submittedInfo.endDate} ({submittedInfo.days} {submittedInfo.days === 1 ? 'día' : 'días'})</div>
                                <div><strong style={{ color: '#94a3b8' }}>Estado en plantilla:</strong> {submittedInfo.activatedNow ? 'Vacaciones (hasta finalizar la ausencia)' : 'Programada (se activará en la fecha de inicio)'}</div>
                                <div><strong style={{ color: '#94a3b8' }}>Motivo:</strong> {submittedInfo.reason}</div>
                            </div>

                            <button
                                type="button"
                                onClick={handleReset}
                                className="mac-btn mac-btn-primary"
                                style={{ padding: '0.65rem 1.4rem', fontSize: '0.88rem' }}
                            >
                                Registrar otra ausencia
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                            {errorMsg && (
                                <div style={{
                                    background: 'rgba(239, 68, 68, 0.14)',
                                    border: '1px solid rgba(239, 68, 68, 0.4)',
                                    color: '#fca5a5',
                                    padding: '0.75rem 1rem',
                                    borderRadius: '10px',
                                    fontSize: '0.83rem',
                                    fontWeight: 600
                                }}>
                                    {errorMsg}
                                </div>
                            )}

                            {/* 1. Person Picker */}
                            <div ref={dropdownRef} style={{ position: 'relative' }}>
                                <label className="mac-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.45rem' }}>
                                    <User size={14} color={accentColor} />
                                    <span>Persona de la Plantilla *</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                                    <input
                                        type="text"
                                        className="mac-form-input"
                                        style={{ paddingLeft: '2.35rem' }}
                                        placeholder={loadingAgents ? 'Cargando plantilla...' : 'Busca por nombre, apellido o número de placa...'}
                                        value={searchQuery}
                                        onFocus={() => setIsDropdownOpen(true)}
                                        onChange={(e) => {
                                            setSearchQuery(e.target.value);
                                            setSelectedAgent(null);
                                            setIsDropdownOpen(true);
                                        }}
                                        disabled={loadingAgents}
                                    />
                                </div>

                                {isDropdownOpen && !loadingAgents && (
                                    <div style={{
                                        position: 'absolute',
                                        top: '100%',
                                        left: 0,
                                        right: 0,
                                        marginTop: '6px',
                                        maxHeight: '240px',
                                        overflowY: 'auto',
                                        background: 'rgba(15, 20, 30, 0.98)',
                                        border: '1px solid rgba(255, 255, 255, 0.14)',
                                        borderRadius: '12px',
                                        boxShadow: '0 16px 36px rgba(0, 0, 0, 0.65)',
                                        zIndex: 40,
                                        padding: '4px'
                                    }}>
                                        {filteredAgents.length === 0 ? (
                                            <div style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.82rem', color: '#94a3b8' }}>
                                                No se encontraron agentes en la plantilla.
                                            </div>
                                        ) : (
                                            filteredAgents.map(agent => (
                                                <button
                                                    key={agent.id}
                                                    type="button"
                                                    onClick={() => handleSelectAgent(agent)}
                                                    style={{
                                                        width: '100%',
                                                        textAlign: 'left',
                                                        background: selectedAgent?.id === agent.id ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                                                        border: 'none',
                                                        borderRadius: '8px',
                                                        padding: '0.55rem 0.75rem',
                                                        color: '#f8fafc',
                                                        cursor: 'pointer',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        gap: '8px',
                                                        fontSize: '0.84rem'
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.07)'}
                                                    onMouseLeave={e => e.currentTarget.style.background = selectedAgent?.id === agent.id ? 'rgba(56, 189, 248, 0.15)' : 'transparent'}
                                                >
                                                    <span style={{ fontWeight: 700 }}>
                                                        {agent.no_placa ? `#${agent.no_placa} ` : ''}{agent.nombre} {agent.apellido}
                                                    </span>
                                                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                                                        {agent.rank_name}
                                                    </span>
                                                </button>
                                            ))
                                        )}
                                    </div>
                                )}

                                {selectedAgent && (
                                    <div style={{ marginTop: '0.45rem', fontSize: '0.76rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <span>Seleccionado: <strong style={{ color: '#e2e8f0' }}>{selectedAgent.nombre} {selectedAgent.apellido}</strong> ({selectedAgent.rank_name || 'Sin rango'})</span>
                                        {selectedAgent.absence_until && (
                                            <span style={{ color: '#38bdf8', background: 'rgba(56, 189, 248, 0.12)', padding: '2px 7px', borderRadius: '6px', fontWeight: 600 }}>
                                                Ausencia actual hasta {selectedAgent.absence_until}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* 2. Date Range */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
                                <div>
                                    <label className="mac-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.45rem' }}>
                                        <Calendar size={14} color={accentColor} />
                                        <span>Desde (Día inicio) *</span>
                                    </label>
                                    <input
                                        type="date"
                                        className="mac-form-input"
                                        value={startDate}
                                        onChange={e => {
                                            setStartDate(e.target.value);
                                            if (endDate && e.target.value > endDate) {
                                                setEndDate(e.target.value);
                                            }
                                        }}
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="mac-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.45rem' }}>
                                        <Calendar size={14} color={accentColor} />
                                        <span>Hasta (Día fin) *</span>
                                    </label>
                                    <input
                                        type="date"
                                        className="mac-form-input"
                                        value={endDate}
                                        min={startDate || undefined}
                                        onChange={e => setEndDate(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            {/* Live Duration Indicator */}
                            {startDate && endDate && (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.6rem 0.85rem',
                                    borderRadius: '10px',
                                    background: exceedsTwoWeeks || invalidRange ? 'rgba(239, 68, 68, 0.12)' : 'rgba(56, 189, 248, 0.08)',
                                    border: `1px solid ${exceedsTwoWeeks || invalidRange ? 'rgba(239, 68, 68, 0.35)' : 'rgba(56, 189, 248, 0.25)'}`,
                                    fontSize: '0.8rem',
                                    color: exceedsTwoWeeks || invalidRange ? '#fca5a5' : '#bae6fd'
                                }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                                        <Clock size={14} />
                                        {invalidRange
                                            ? 'Rango de fechas inválido'
                                            : `Duración total: ${durationDays} ${durationDays === 1 ? 'día' : 'días'}`}
                                    </span>
                                    {exceedsTwoWeeks && (
                                        <span style={{ fontWeight: 700 }}>
                                            Supera 2 semanas → Abre ticket
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* 3. Reason / Note */}
                            <div>
                                <label className="mac-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.45rem' }}>
                                    <FileText size={14} color={accentColor} />
                                    <span>Motivo / Nota de Ausencia *</span>
                                </label>
                                <textarea
                                    className="mac-form-textarea"
                                    rows={3}
                                    placeholder="Indica brevemente el motivo de tu ausencia..."
                                    value={reason}
                                    onChange={e => setReason(e.target.value)}
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={submitting || exceedsTwoWeeks || invalidRange}
                                className="mac-btn mac-btn-primary"
                                style={{
                                    width: '100%',
                                    padding: '0.78rem',
                                    fontSize: '0.92rem',
                                    fontWeight: 700,
                                    opacity: (submitting || exceedsTwoWeeks || invalidRange) ? 0.55 : 1,
                                    cursor: (submitting || exceedsTwoWeeks || invalidRange) ? 'not-allowed' : 'pointer'
                                }}
                            >
                                {submitting ? 'Registrando ausencia...' : 'Enviar Ausencia'}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
