import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Car,
    ShieldAlert,
    Users,
    Plus,
    Search,
    MapPin,
    Calendar,
    Trash2,
    Edit3,
    FileText,
    Lock,
    CheckCircle2,
    Clock,
    Camera,
    X
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { uploadImageToStorage, getProfileImage } from '../utils/imageStorage';
import '../index.css';

const TRAFICO_DIV_KEYS = ['Trafico', 'Tráfico', 'Traffic', 'TED'];

const OP_TYPES = ['Control Vial', 'Control de Velocidad (Radar)', 'Control de Alcoholemia', 'Escolta / Convoy', 'Operativo Especial'];
const OP_STATUSES = ['Activo', 'Finalizado', 'Programado'];

export default function Trafico() {
    const navigate = useNavigate();

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [accessDenied, setAccessDenied] = useState(false);

    const [activeTab, setActiveTab] = useState('operations'); // 'operations' | 'citations' | 'roster'
    const [searchQuery, setSearchQuery] = useState('');

    const [operations, setOperations] = useState([]);
    const [citations, setCitations] = useState([]);
    const [rosterUsers, setRosterUsers] = useState([]);

    // Operation Modal
    const [showOpModal, setShowOpModal] = useState(false);
    const [editingOp, setEditingOp] = useState(null);
    const [opForm, setOpForm] = useState({
        title: '',
        location: '',
        operation_type: OP_TYPES[0],
        status: 'Activo',
        scheduled_at: new Date().toISOString().slice(0, 16),
        officers_assigned: '',
        vehicles_checked: 0,
        citations_issued: 0,
        notes: '',
        images: []
    });

    // Citation Modal
    const [showCitModal, setShowCitModal] = useState(false);
    const [editingCit, setEditingCit] = useState(null);
    const [citForm, setCitForm] = useState({
        driver_name: '',
        vehicle_model: '',
        plate: '',
        infraction: '',
        fine_amount: '',
        impounded: false,
        location: '',
        notes: '',
        images: []
    });

    const [saving, setSaving] = useState(false);
    const [uploadingImg, setUploadingImg] = useState(false);
    const [expandedImg, setExpandedImg] = useState(null);
    const [notice, setNotice] = useState(null);

    useEffect(() => {
        checkAccessAndLoad();
    }, []);

    const hasTraficoDivision = (userObj) => {
        if (!userObj) return false;
        const divs = Array.isArray(userObj.divisions) ? userObj.divisions : [];
        const subs = Array.isArray(userObj.subdivisions) ? userObj.subdivisions : [];
        return [...divs, ...subs].some(d => TRAFICO_DIV_KEYS.includes(String(d || '').trim()));
    };

    const checkAccessAndLoad = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                navigate('/');
                return;
            }

            const { data: userData } = await supabase
                .from('users')
                .select('*')
                .eq('id', user.id)
                .single();

            if (!userData) {
                setAccessDenied(true);
                return;
            }

            setProfile(userData);

            const role = (userData.rol || '').toLowerCase().trim();
            const isAdmin = ['administrador', 'admin', 'superadmin', 'comisionado'].includes(role);
            if (!isAdmin && !hasTraficoDivision(userData)) {
                setAccessDenied(true);
                return;
            }

            await Promise.all([loadOperations(), loadCitations(), loadRoster()]);
        } catch (err) {
            console.error('Error verifying Trafico access:', err);
            setAccessDenied(true);
        } finally {
            setLoading(false);
        }
    };

    const loadOperations = async () => {
        try {
            const { data, error } = await supabase
                .from('trafico_operations')
                .select('*')
                .order('scheduled_at', { ascending: false });
            if (!error && data) setOperations(data);
        } catch (err) {
            console.warn('trafico_operations fetch:', err);
        }
    };

    const loadCitations = async () => {
        try {
            const { data, error } = await supabase
                .from('trafico_citations')
                .select('*')
                .order('issued_at', { ascending: false });
            if (!error && data) setCitations(data);
        } catch (err) {
            console.warn('trafico_citations fetch:', err);
        }
    };

    const loadRoster = async () => {
        try {
            const { data } = await supabase
                .from('users')
                .select('id, nombre, apellido, no_placa, rango, divisions, subdivisions, profile_image, rango_interno')
                .order('no_placa', { ascending: true });
            if (data) {
                setRosterUsers(data.filter(u => hasTraficoDivision(u)));
            }
        } catch (err) {
            console.warn('Error loading Trafico roster:', err);
        }
    };

    const handleUploadImage = async (file, target) => {
        if (!file) return;
        try {
            setUploadingImg(true);
            const url = await uploadImageToStorage(file, 'incidents');
            if (url) {
                if (target === 'op') {
                    setOpForm(prev => ({ ...prev, images: [...(prev.images || []), url] }));
                } else {
                    setCitForm(prev => ({ ...prev, images: [...(prev.images || []), url] }));
                }
            }
        } catch (err) {
            alert('Error subiendo imagen: ' + err.message);
        } finally {
            setUploadingImg(false);
        }
    };

    const openNewOp = () => {
        setEditingOp(null);
        setOpForm({
            title: '',
            location: '',
            operation_type: OP_TYPES[0],
            status: 'Activo',
            scheduled_at: new Date().toISOString().slice(0, 16),
            officers_assigned: profile ? `${profile.nombre} ${profile.apellido}` : '',
            vehicles_checked: 0,
            citations_issued: 0,
            notes: '',
            images: []
        });
        setShowOpModal(true);
    };

    const openEditOp = (op) => {
        setEditingOp(op);
        setOpForm({
            title: op.title || '',
            location: op.location || '',
            operation_type: op.operation_type || OP_TYPES[0],
            status: op.status || 'Activo',
            scheduled_at: op.scheduled_at ? op.scheduled_at.slice(0, 16) : new Date().toISOString().slice(0, 16),
            officers_assigned: op.officers_assigned || '',
            vehicles_checked: op.vehicles_checked || 0,
            citations_issued: op.citations_issued || 0,
            notes: op.notes || '',
            images: Array.isArray(op.images) ? op.images : []
        });
        setShowOpModal(true);
    };

    const handleSaveOp = async (e) => {
        e.preventDefault();
        if (!opForm.title.trim()) return;
        try {
            setSaving(true);
            const payload = {
                title: opForm.title.trim(),
                location: opForm.location.trim(),
                operation_type: opForm.operation_type,
                status: opForm.status,
                scheduled_at: opForm.scheduled_at ? new Date(opForm.scheduled_at).toISOString() : new Date().toISOString(),
                officers_assigned: opForm.officers_assigned.trim(),
                vehicles_checked: Number(opForm.vehicles_checked) || 0,
                citations_issued: Number(opForm.citations_issued) || 0,
                notes: opForm.notes.trim(),
                images: opForm.images || [],
                updated_at: new Date().toISOString()
            };

            if (editingOp) {
                const { error } = await supabase.from('trafico_operations').update(payload).eq('id', editingOp.id);
                if (error) throw error;
            } else {
                payload.created_by = profile?.id || null;
                const { error } = await supabase.from('trafico_operations').insert([payload]);
                if (error) throw error;
            }

            setShowOpModal(false);
            setNotice(editingOp ? 'Operativo actualizado' : 'Operativo registrado');
            setTimeout(() => setNotice(null), 3000);
            await loadOperations();
        } catch (err) {
            alert('Error guardando operativo: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteOp = async (id) => {
        if (!window.confirm('¿Eliminar este operativo de Tráfico?')) return;
        const { error } = await supabase.from('trafico_operations').delete().eq('id', id);
        if (!error) loadOperations();
    };

    const openNewCit = () => {
        setEditingCit(null);
        setCitForm({
            driver_name: '',
            vehicle_model: '',
            plate: '',
            infraction: '',
            fine_amount: '',
            impounded: false,
            location: '',
            notes: '',
            images: []
        });
        setShowCitModal(true);
    };

    const openEditCit = (cit) => {
        setEditingCit(cit);
        setCitForm({
            driver_name: cit.driver_name || '',
            vehicle_model: cit.vehicle_model || '',
            plate: cit.plate || '',
            infraction: cit.infraction || '',
            fine_amount: cit.fine_amount || '',
            impounded: Boolean(cit.impounded),
            location: cit.location || '',
            notes: cit.notes || '',
            images: Array.isArray(cit.images) ? cit.images : []
        });
        setShowCitModal(true);
    };

    const handleSaveCit = async (e) => {
        e.preventDefault();
        if (!citForm.driver_name.trim() || !citForm.plate.trim() || !citForm.infraction.trim()) return;
        try {
            setSaving(true);
            const payload = {
                driver_name: citForm.driver_name.trim(),
                vehicle_model: citForm.vehicle_model.trim(),
                plate: citForm.plate.trim().toUpperCase(),
                infraction: citForm.infraction.trim(),
                fine_amount: citForm.fine_amount.trim(),
                impounded: Boolean(citForm.impounded),
                location: citForm.location.trim(),
                notes: citForm.notes.trim(),
                images: citForm.images || []
            };

            if (editingCit) {
                const { error } = await supabase.from('trafico_citations').update(payload).eq('id', editingCit.id);
                if (error) throw error;
            } else {
                payload.created_by = profile?.id || null;
                const { error } = await supabase.from('trafico_citations').insert([payload]);
                if (error) throw error;
            }

            setShowCitModal(false);
            setNotice(editingCit ? 'Infracción actualizada' : 'Infracción registrada');
            setTimeout(() => setNotice(null), 3000);
            await loadCitations();
        } catch (err) {
            alert('Error guardando infracción: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteCit = async (id) => {
        if (!window.confirm('¿Eliminar esta infracción registrada?')) return;
        const { error } = await supabase.from('trafico_citations').delete().eq('id', id);
        if (!error) loadCitations();
    };

    const filteredOps = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return operations;
        return operations.filter(o =>
            `${o.title || ''} ${o.location || ''} ${o.operation_type || ''} ${o.officers_assigned || ''}`.toLowerCase().includes(q)
        );
    }, [operations, searchQuery]);

    const filteredCits = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return citations;
        return citations.filter(c =>
            `${c.driver_name || ''} ${c.vehicle_model || ''} ${c.plate || ''} ${c.infraction || ''} ${c.location || ''}`.toLowerCase().includes(q)
        );
    }, [citations, searchQuery]);

    if (loading) {
        return (
            <div className="mac-dashboard-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <div className="mac-doc-card" style={{ padding: '2rem 3rem', textAlign: 'center' }}>
                    <div className="mac-status-dot" style={{ margin: '0 auto 1rem auto' }} />
                    <div style={{ color: '#e2e8f0', fontSize: '0.92rem', fontWeight: 600 }}>
                        Verificando credenciales de Tráfico...
                    </div>
                </div>
            </div>
        );
    }

    if (accessDenied) {
        return (
            <div className="mac-dashboard-container" style={{ maxWidth: '560px', margin: '3rem auto' }}>
                <div className="mac-command-banner" style={{ flexDirection: 'column', textAlign: 'center', padding: '2.5rem' }}>
                    <div style={{
                        width: '56px',
                        height: '56px',
                        borderRadius: '16px',
                        background: 'rgba(255, 69, 58, 0.14)',
                        border: '1px solid rgba(255, 69, 58, 0.35)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 1rem auto'
                    }}>
                        <Lock size={26} color="#ff453a" />
                    </div>
                    <h2 style={{ margin: '0 0 0.5rem', color: '#fff', fontSize: '1.35rem', fontWeight: 800 }}>
                        Acceso Restringido · División de Tráfico
                    </h2>
                    <p style={{ margin: '0 0 1.5rem', color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.5 }}>
                        Este apartado es exclusivo para personal asignado a la división <strong>Tráfico</strong>.
                    </p>
                    <button type="button" onClick={() => navigate('/personnel')} className="mac-btn mac-btn-secondary">
                        Volver
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="mac-dashboard-container">
            {/* Header Banner */}
            <div className="mac-command-banner" style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <div style={{
                            width: '52px',
                            height: '52px',
                            borderRadius: '14px',
                            background: 'rgba(245, 158, 11, 0.16)',
                            border: '1px solid rgba(245, 158, 11, 0.38)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            <Car size={26} color="#fbbf24" />
                        </div>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span className="mac-status-dot" />
                                <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#fbbf24' }}>
                                    División de Tráfico
                                </span>
                            </div>
                            <h1 className="mac-title-text" style={{ margin: '2px 0 0', fontSize: '1.5rem' }}>
                                Control Vial y Tráfico
                            </h1>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <button type="button" onClick={openNewOp} className="mac-btn mac-btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <Plus size={15} />
                            <span>Nuevo Control</span>
                        </button>
                        <button type="button" onClick={openNewCit} className="mac-btn mac-btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <ShieldAlert size={15} />
                            <span>Registrar Infracción</span>
                        </button>
                    </div>
                </div>
            </div>

            {notice && (
                <div style={{
                    background: 'rgba(48, 209, 88, 0.14)',
                    border: '1px solid rgba(48, 209, 88, 0.35)',
                    color: '#6ee7b7',
                    padding: '0.7rem 1rem',
                    borderRadius: '12px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                }}>
                    <CheckCircle2 size={16} />
                    <span>{notice}</span>
                </div>
            )}

            {/* Tabs & Search */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '1.25rem' }}>
                <div className="mac-doc-tabs" style={{ marginBottom: 0 }}>
                    <button
                        type="button"
                        className={`mac-doc-tab ${activeTab === 'operations' ? 'active' : ''}`}
                        onClick={() => setActiveTab('operations')}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                        <Clock size={14} />
                        <span>Controles y Operativos ({operations.length})</span>
                    </button>
                    <button
                        type="button"
                        className={`mac-doc-tab ${activeTab === 'citations' ? 'active' : ''}`}
                        onClick={() => setActiveTab('citations')}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                        <FileText size={14} />
                        <span>Infracciones y Vehículos ({citations.length})</span>
                    </button>
                    <button
                        type="button"
                        className={`mac-doc-tab ${activeTab === 'roster' ? 'active' : ''}`}
                        onClick={() => setActiveTab('roster')}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                        <Users size={14} />
                        <span>Personal de Tráfico ({rosterUsers.length})</span>
                    </button>
                </div>

                {activeTab !== 'roster' && (
                    <div className="mac-doc-search-box" style={{ minWidth: '240px' }}>
                        <Search size={14} color="#94a3b8" />
                        <input
                            type="text"
                            placeholder="Buscar..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            style={{ background: 'transparent', border: 'none', color: '#fff', outline: 'none', fontSize: '0.84rem', width: '100%' }}
                        />
                    </div>
                )}
            </div>

            {/* Tab 1: Operations */}
            {activeTab === 'operations' && (
                filteredOps.length === 0 ? (
                    <div className="mac-doc-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#94a3b8' }}>
                        No hay controles viales registrados todavía.
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
                        {filteredOps.map(op => (
                            <div key={op.id} className="mac-doc-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                    <div>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#fbbf24', textTransform: 'uppercase' }}>
                                            {op.operation_type}
                                        </span>
                                        <h3 style={{ margin: '2px 0 0', fontSize: '1.05rem', fontWeight: 800, color: '#fff' }}>
                                            {op.title}
                                        </h3>
                                    </div>
                                    <span style={{
                                        fontSize: '0.7rem',
                                        fontWeight: 700,
                                        padding: '2px 8px',
                                        borderRadius: '8px',
                                        background: op.status === 'Activo' ? 'rgba(48, 209, 88, 0.16)' : 'rgba(148, 163, 184, 0.16)',
                                        color: op.status === 'Activo' ? '#6ee7b7' : '#cbd5e1'
                                    }}>
                                        {op.status}
                                    </span>
                                </div>

                                <div style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    {op.location && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                            <MapPin size={13} /> {op.location}
                                        </span>
                                    )}
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <Calendar size={13} /> {op.scheduled_at ? new Date(op.scheduled_at).toLocaleString('es-ES') : '—'}
                                    </span>
                                    {op.officers_assigned && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                            <Users size={13} /> {op.officers_assigned}
                                        </span>
                                    )}
                                </div>

                                <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.76rem', color: '#cbd5e1' }}>
                                    <span style={{ background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: '6px' }}>
                                        Vehículos: <strong>{op.vehicles_checked || 0}</strong>
                                    </span>
                                    <span style={{ background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: '6px' }}>
                                        Multas: <strong>{op.citations_issued || 0}</strong>
                                    </span>
                                </div>

                                {op.notes && (
                                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.45 }}>
                                        {op.notes}
                                    </p>
                                )}

                                {Array.isArray(op.images) && op.images.length > 0 && (
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                        {op.images.map((img, idx) => (
                                            <img
                                                key={idx}
                                                src={img}
                                                alt="Evidencia"
                                                onClick={() => setExpandedImg(img)}
                                                style={{ width: '56px', height: '56px', objectFit: 'cover', borderRadius: '8px', cursor: 'pointer', border: '1px solid rgba(255,255,255,0.12)' }}
                                            />
                                        ))}
                                    </div>
                                )}

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.45rem', marginTop: 'auto', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                                    <button type="button" onClick={() => openEditOp(op)} className="mac-btn mac-btn-secondary" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}>
                                        <Edit3 size={13} />
                                    </button>
                                    <button type="button" onClick={() => handleDeleteOp(op.id)} className="mac-btn mac-btn-secondary" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', color: '#ff453a' }}>
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )
            )}

            {/* Tab 2: Citations */}
            {activeTab === 'citations' && (
                filteredCits.length === 0 ? (
                    <div className="mac-doc-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#94a3b8' }}>
                        No hay infracciones registradas todavía.
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
                        {filteredCits.map(c => (
                            <div key={c.id} className="mac-doc-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                    <div>
                                        <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
                                            {c.plate} {c.vehicle_model ? `· ${c.vehicle_model}` : ''}
                                        </span>
                                        <h3 style={{ margin: '2px 0 0', fontSize: '1.02rem', fontWeight: 800, color: '#fff' }}>
                                            {c.driver_name}
                                        </h3>
                                    </div>
                                    {c.impounded && (
                                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', background: 'rgba(255, 69, 58, 0.16)', color: '#fca5a5' }}>
                                            Incautado
                                        </span>
                                    )}
                                </div>

                                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#fde68a' }}>
                                    {c.infraction}
                                </div>

                                <div style={{ fontSize: '0.78rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                    {c.fine_amount && <span>Importe / Sanción: <strong style={{ color: '#e2e8f0' }}>{c.fine_amount}</strong></span>}
                                    {c.location && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><MapPin size={12} /> {c.location}</span>}
                                    <span>{c.issued_at ? new Date(c.issued_at).toLocaleString('es-ES') : '—'}</span>
                                </div>

                                {c.notes && <p style={{ margin: 0, fontSize: '0.8rem', color: '#cbd5e1' }}>{c.notes}</p>}

                                {Array.isArray(c.images) && c.images.length > 0 && (
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                        {c.images.map((img, idx) => (
                                            <img
                                                key={idx}
                                                src={img}
                                                alt="Prueba"
                                                onClick={() => setExpandedImg(img)}
                                                style={{ width: '56px', height: '56px', objectFit: 'cover', borderRadius: '8px', cursor: 'pointer', border: '1px solid rgba(255,255,255,0.12)' }}
                                            />
                                        ))}
                                    </div>
                                )}

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.45rem', marginTop: 'auto', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                                    <button type="button" onClick={() => openEditCit(c)} className="mac-btn mac-btn-secondary" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}>
                                        <Edit3 size={13} />
                                    </button>
                                    <button type="button" onClick={() => handleDeleteCit(c.id)} className="mac-btn mac-btn-secondary" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', color: '#ff453a' }}>
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )
            )}

            {/* Tab 3: Roster */}
            {activeTab === 'roster' && (
                rosterUsers.length === 0 ? (
                    <div className="mac-doc-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#94a3b8' }}>
                        No hay agentes asignados a la división Tráfico todavía.
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.9rem' }}>
                        {rosterUsers.map(u => (
                            <div
                                key={u.id}
                                className="mac-doc-card"
                                onClick={() => navigate(`/personnel/${u.id}`)}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', cursor: 'pointer' }}
                            >
                                <img
                                    src={getProfileImage(u.profile_image)}
                                    alt={u.nombre}
                                    style={{ width: '46px', height: '46px', borderRadius: '50%', objectFit: 'cover', border: '1px solid rgba(255,255,255,0.16)' }}
                                />
                                <div>
                                    <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.92rem' }}>
                                        #{u.no_placa || '—'} · {u.nombre} {u.apellido}
                                    </div>
                                    <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                                        {u.rango || 'Agente'}{u.rango_interno ? ` · ${u.rango_interno}` : ''}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )
            )}

            {/* Modal: Operation */}
            {showOpModal && (
                <div className="mac-modal-overlay" onClick={() => setShowOpModal(false)}>
                    <div className="mac-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                        <div className="mac-modal-header">
                            <h3>{editingOp ? 'Editar Control Vial' : 'Nuevo Control Vial'}</h3>
                            <button type="button" onClick={() => setShowOpModal(false)} className="mac-btn mac-btn-secondary" style={{ padding: '0.3rem 0.55rem' }}>
                                <X size={15} />
                            </button>
                        </div>
                        <form onSubmit={handleSaveOp} className="mac-modal-body">
                            <div className="mac-form-group">
                                <label className="mac-form-label">Título del Control *</label>
                                <input className="mac-form-input" required value={opForm.title} onChange={e => setOpForm({ ...opForm, title: e.target.value })} placeholder="Ej. Control Radar Ruta 68" />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Tipo</label>
                                    <select className="mac-form-input" value={opForm.operation_type} onChange={e => setOpForm({ ...opForm, operation_type: e.target.value })}>
                                        {OP_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                </div>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Estado</label>
                                    <select className="mac-form-input" value={opForm.status} onChange={e => setOpForm({ ...opForm, status: e.target.value })}>
                                        {OP_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Ubicación</label>
                                    <input className="mac-form-input" value={opForm.location} onChange={e => setOpForm({ ...opForm, location: e.target.value })} placeholder="Autopista / Calle" />
                                </div>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Fecha y Hora</label>
                                    <input type="datetime-local" className="mac-form-input" value={opForm.scheduled_at} onChange={e => setOpForm({ ...opForm, scheduled_at: e.target.value })} />
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Vehículos Revisados</label>
                                    <input type="number" min="0" className="mac-form-input" value={opForm.vehicles_checked} onChange={e => setOpForm({ ...opForm, vehicles_checked: e.target.value })} />
                                </div>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Multas Emitidas</label>
                                    <input type="number" min="0" className="mac-form-input" value={opForm.citations_issued} onChange={e => setOpForm({ ...opForm, citations_issued: e.target.value })} />
                                </div>
                            </div>
                            <div className="mac-form-group">
                                <label className="mac-form-label">Agentes Asignados</label>
                                <input className="mac-form-input" value={opForm.officers_assigned} onChange={e => setOpForm({ ...opForm, officers_assigned: e.target.value })} />
                            </div>
                            <div className="mac-form-group">
                                <label className="mac-form-label">Notas</label>
                                <textarea rows={3} className="mac-form-textarea" value={opForm.notes} onChange={e => setOpForm({ ...opForm, notes: e.target.value })} />
                            </div>
                            <div className="mac-form-group">
                                <label className="mac-btn mac-btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', width: 'fit-content' }}>
                                    <Camera size={14} />
                                    <span>{uploadingImg ? 'Subiendo...' : 'Adjuntar Foto'}</span>
                                    <input type="file" accept="image/*" hidden onChange={e => handleUploadImage(e.target.files?.[0], 'op')} />
                                </label>
                            </div>
                            <div className="mac-modal-actions">
                                <button type="button" onClick={() => setShowOpModal(false)} className="mac-btn mac-btn-secondary">Cancelar</button>
                                <button type="submit" disabled={saving} className="mac-btn mac-btn-primary">{saving ? 'Guardando...' : 'Guardar'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Citation */}
            {showCitModal && (
                <div className="mac-modal-overlay" onClick={() => setShowCitModal(false)}>
                    <div className="mac-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                        <div className="mac-modal-header">
                            <h3>{editingCit ? 'Editar Infracción' : 'Registrar Infracción Vial'}</h3>
                            <button type="button" onClick={() => setShowCitModal(false)} className="mac-btn mac-btn-secondary" style={{ padding: '0.3rem 0.55rem' }}>
                                <X size={15} />
                            </button>
                        </div>
                        <form onSubmit={handleSaveCit} className="mac-modal-body">
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Conductor *</label>
                                    <input className="mac-form-input" required value={citForm.driver_name} onChange={e => setCitForm({ ...citForm, driver_name: e.target.value })} />
                                </div>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Matrícula *</label>
                                    <input className="mac-form-input" required value={citForm.plate} onChange={e => setCitForm({ ...citForm, plate: e.target.value })} />
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Modelo de Vehículo</label>
                                    <input className="mac-form-input" value={citForm.vehicle_model} onChange={e => setCitForm({ ...citForm, vehicle_model: e.target.value })} />
                                </div>
                                <div className="mac-form-group">
                                    <label className="mac-form-label">Importe / Sanción</label>
                                    <input className="mac-form-input" value={citForm.fine_amount} onChange={e => setCitForm({ ...citForm, fine_amount: e.target.value })} placeholder="Ej. $1,500" />
                                </div>
                            </div>
                            <div className="mac-form-group">
                                <label className="mac-form-label">Infracción *</label>
                                <input className="mac-form-input" required value={citForm.infraction} onChange={e => setCitForm({ ...citForm, infraction: e.target.value })} placeholder="Exceso de velocidad, conducción temeraria..." />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.75rem', alignItems: 'center' }}>
                                <div className="mac-form-group" style={{ marginBottom: 0 }}>
                                    <label className="mac-form-label">Ubicación</label>
                                    <input className="mac-form-input" value={citForm.location} onChange={e => setCitForm({ ...citForm, location: e.target.value })} />
                                </div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.84rem', color: '#fca5a5', fontWeight: 700, marginTop: '18px' }}>
                                    <input type="checkbox" checked={citForm.impounded} onChange={e => setCitForm({ ...citForm, impounded: e.target.checked })} />
                                    <span>Vehículo Incautado</span>
                                </label>
                            </div>
                            <div className="mac-form-group" style={{ marginTop: '0.85rem' }}>
                                <label className="mac-form-label">Notas</label>
                                <textarea rows={3} className="mac-form-textarea" value={citForm.notes} onChange={e => setCitForm({ ...citForm, notes: e.target.value })} />
                            </div>
                            <div className="mac-form-group">
                                <label className="mac-btn mac-btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', width: 'fit-content' }}>
                                    <Camera size={14} />
                                    <span>{uploadingImg ? 'Subiendo...' : 'Adjuntar Foto'}</span>
                                    <input type="file" accept="image/*" hidden onChange={e => handleUploadImage(e.target.files?.[0], 'cit')} />
                                </label>
                            </div>
                            <div className="mac-modal-actions">
                                <button type="button" onClick={() => setShowCitModal(false)} className="mac-btn mac-btn-secondary">Cancelar</button>
                                <button type="submit" disabled={saving} className="mac-btn mac-btn-primary">{saving ? 'Guardando...' : 'Guardar'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Expanded Image Modal */}
            {expandedImg && (
                <div className="mac-modal-overlay" onClick={() => setExpandedImg(null)}>
                    <img src={expandedImg} alt="Ampliada" style={{ maxWidth: '90vw', maxHeight: '88vh', borderRadius: '14px', boxShadow: '0 24px 60px rgba(0,0,0,0.85)' }} />
                </div>
            )}
        </div>
    );
}
