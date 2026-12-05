import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '../supabaseClient';
import GTAVMap from '../assets/GTAV-HD-MAP-satellite.jpg';
import { uploadImageToStorage, getProfileImage } from '../utils/imageStorage';
import {
    fetchNarcoticsDrugs,
    saveNarcoticsDrug,
    deleteNarcoticsDrug,
    fetchNarcoticsTraffickers,
    saveNarcoticsTrafficker,
    deleteNarcoticsTrafficker,
    saveNarcoticsZoneLinks,
    fetchNarcoticsLinkOptions
} from '../services/narcoticsService';
import '../index.css';

const DRUG_CATEGORIES = [
    'Estimulante',
    'Cannabinoide',
    'Sintética',
    'Opioide',
    'Alucinógena',
    'Depresora',
    'Química',
    'Otra'
];

const DANGER_COLORS = {
    Bajo: { bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.4)', text: '#34d399' },
    Medio: { bg: 'rgba(245, 158, 11, 0.16)', border: 'rgba(245, 158, 11, 0.4)', text: '#fbbf24' },
    Alto: { bg: 'rgba(249, 115, 22, 0.18)', border: 'rgba(249, 115, 22, 0.45)', text: '#fb923c' },
    Extremo: { bg: 'rgba(239, 68, 68, 0.2)', border: 'rgba(239, 68, 68, 0.5)', text: '#f87171' },
    Crítico: { bg: 'rgba(239, 68, 68, 0.2)', border: 'rgba(239, 68, 68, 0.5)', text: '#f87171' }
};

const STATUS_COLORS = {
    Activo: { bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.4)', text: '#34d399' },
    'En Búsqueda': { bg: 'rgba(239, 68, 68, 0.18)', border: 'rgba(239, 68, 68, 0.45)', text: '#f87171' },
    Detenido: { bg: 'rgba(59, 130, 246, 0.18)', border: 'rgba(59, 130, 246, 0.45)', text: '#60a5fa' },
    Inactivo: { bg: 'rgba(148, 163, 184, 0.16)', border: 'rgba(148, 163, 184, 0.4)', text: '#cbd5e1' },
    Fallecido: { bg: 'rgba(100, 116, 139, 0.22)', border: 'rgba(100, 116, 139, 0.45)', text: '#94a3b8' },
    Activa: { bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.4)', text: '#34d399' },
    'En Investigación': { bg: 'rgba(245, 158, 11, 0.16)', border: 'rgba(245, 158, 11, 0.4)', text: '#fbbf24' },
    Erradicada: { bg: 'rgba(100, 116, 139, 0.2)', border: 'rgba(100, 116, 139, 0.4)', text: '#94a3b8' }
};

const ZONE_COLOR_PRESETS = [
    '#10b981', '#06b6d4', '#a855f7', '#ec4899', '#ef4444', '#f97316', '#eab308', '#3b82f6'
];

const NARCOTICS_EMOJIS = ['💊', '🌿', '🧪', '💉', '📦', '⚗️', '🕶️', '💰', '⚠️', '💀', '🔥', '📍'];

function emptyTraffickerForm() {
    return {
        id: null,
        full_name: '',
        alias: '',
        citizen_id: '',
        phone: '',
        photo_url: '',
        gallery_photos: [],
        status: 'Activo',
        threat_level: 'Medio',
        vehicles: [],
        seized_drugs: [],
        notes: '',
        gang_ids: [],
        incident_ids: [],
        interrogation_ids: [],
        zone_ids: []
    };
}

function emptyDrugForm() {
    return {
        id: null,
        name: '',
        street_name: '',
        category: 'Estimulante',
        street_price: '',
        wholesale_price: '',
        cultivation_cost: '',
        cultivation_method: '',
        effects_notes: '',
        general_info: '',
        photos: [],
        danger_level: 'Medio',
        status: 'Activa',
        zone_ids: []
    };
}

export default function Narcotics() {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('traffickers'); // 'traffickers' | 'drugs' | 'zones'
    const [loading, setLoading] = useState(true);
    const [currentUser, setCurrentUser] = useState(null);
    const [isGU, setIsGU] = useState(false);

    // Core data
    const [traffickers, setTraffickers] = useState([]);
    const [drugs, setDrugs] = useState([]);
    const [gangs, setGangs] = useState([]);
    const [incidents, setIncidents] = useState([]);
    const [interrogations, setInterrogations] = useState([]);
    const [zones, setZones] = useState([]);

    // Filters
    const [searchTraffickers, setSearchTraffickers] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    const [filterGangId, setFilterGangId] = useState('all');
    const [filterZoneId, setFilterZoneId] = useState('all');

    const [searchDrugs, setSearchDrugs] = useState('');
    const [filterDrugCat, setFilterDrugCat] = useState('all');

    const [zoneSearch, setZoneSearch] = useState('');
    const [zoneFilterDrug, setZoneFilterDrug] = useState('all');
    const [zoneFilterTrafficker, setZoneFilterTrafficker] = useState('all');

    // Modals & Forms
    const [showTraffickerModal, setShowTraffickerModal] = useState(false);
    const [traffickerForm, setTraffickerForm] = useState(emptyTraffickerForm());
    const [traffickerModalTab, setTraffickerModalTab] = useState('profile'); // 'profile' | 'assets' | 'links'
    const [incidentSearchQuery, setIncidentSearchQuery] = useState('');
    const [interrogationSearchQuery, setInterrogationSearchQuery] = useState('');
    const [savingTrafficker, setSavingTrafficker] = useState(false);

    // Vehicle inline add form inside Trafficker Modal
    const [newVehicle, setNewVehicle] = useState({ model: '', plate: '', color: '', notes: '', image_url: '' });
    // Seized drug inline add form inside Trafficker Modal
    const [newSeizure, setNewSeizure] = useState({ drug_id: '', drug_name: '', quantity: '', unit: 'gramos', date: new Date().toISOString().split('T')[0], value_est: '', notes: '', photo_url: '' });

    // Drug Modal
    const [showDrugModal, setShowDrugModal] = useState(false);
    const [drugForm, setDrugForm] = useState(emptyDrugForm());
    const [savingDrug, setSavingDrug] = useState(false);

    // Image Lightbox
    const [lightboxUrl, setLightboxUrl] = useState(null);

    // Map refs & state (Zonas de Narcóticos tab)
    const mapContainerRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const zoneLayerRef = useRef(null);
    const drawLayerRef = useRef(null);
    const polygonsRef = useRef({});

    const [mapDrawMode, setMapDrawMode] = useState('view'); // 'view' | 'draw'
    const [drawingPoints, setDrawingPoints] = useState([]);
    const [selectedZoneId, setSelectedZoneId] = useState(null);
    const [showZoneModal, setShowZoneModal] = useState(false);
    const [editingZoneId, setEditingZoneId] = useState(null);
    const [zoneForm, setZoneForm] = useState({
        name: '',
        description: '',
        color: '#10b981',
        emoji: '💊',
        gang_id: '',
        is_narcotics_zone: true,
        is_surveillance: false,
        trafficker_ids: [],
        drug_ids: []
    });
    const [savingZone, setSavingZone] = useState(false);

    const drawModeRef = useRef(mapDrawMode);
    useEffect(() => { drawModeRef.current = mapDrawMode; }, [mapDrawMode]);

    useEffect(() => {
        initPage();
    }, []);

    const initPage = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { data: uData } = await supabase
                    .from('users')
                    .select('id, nombre, apellido, rol, rango, divisions, subdivisions')
                    .eq('id', user.id)
                    .maybeSingle();

                setCurrentUser(uData);
                if (uData) {
                    const roleLow = (uData.rol || '').toLowerCase().trim();
                    const divs = Array.isArray(uData.divisions) ? uData.divisions : [];
                    const subs = Array.isArray(uData.subdivisions) ? uData.subdivisions : [];
                    const guCheck = divs.includes('Gang Unit') ||
                        subs.includes('Gang Unit') ||
                        ['administrador', 'superadmin', 'comisionado', 'coordinador', 'coordinacion', 'coordinación'].includes(roleLow);
                    setIsGU(guCheck);
                }
            }

            try {
                const { data: guRpc } = await supabase.rpc('auth_is_gang_unit_member');
                if (guRpc) setIsGU(true);
            } catch {
                // ignore if SQL migration pending
            }

            await loadAllData();
        } catch (err) {
            console.error('Error initializing Narcotics page:', err);
        } finally {
            setLoading(false);
        }
    };

    const loadAllData = async () => {
        const [traffRes, drugsRes, optsRes] = await Promise.allSettled([
            fetchNarcoticsTraffickers(),
            fetchNarcoticsDrugs(),
            fetchNarcoticsLinkOptions()
        ]);

        if (traffRes.status === 'fulfilled') setTraffickers(traffRes.value || []);
        if (drugsRes.status === 'fulfilled') setDrugs(drugsRes.value || []);
        if (optsRes.status === 'fulfilled' && optsRes.value) {
            setGangs(optsRes.value.gangs || []);
            setIncidents(optsRes.value.incidents || []);
            setInterrogations(optsRes.value.interrogations || []);
            setZones(optsRes.value.zones || []);
        }
    };

    // Quick lookup maps
    const gangById = useMemo(() => new Map(gangs.map(g => [g.id || g.gang_id, g])), [gangs]);
    const drugById = useMemo(() => new Map(drugs.map(d => [d.id, d])), [drugs]);
    const zoneById = useMemo(() => new Map(zones.map(z => [z.id, z])), [zones]);
    const incidentById = useMemo(() => new Map(incidents.map(i => [i.id || i.record_id, i])), [incidents]);
    const interrogationById = useMemo(() => new Map(interrogations.map(it => [it.id, it])), [interrogations]);
    const traffickerById = useMemo(() => new Map(traffickers.map(t => [t.id, t])), [traffickers]);

    // Narcotics zones (either flagged is_narcotics_zone OR has linked drugs/traffickers)
    const narcoticsZones = useMemo(() => {
        return zones.filter(z =>
            z.is_narcotics_zone ||
            (Array.isArray(z.narcotics_drugs) && z.narcotics_drugs.length > 0) ||
            (Array.isArray(z.narcotics_traffickers) && z.narcotics_traffickers.length > 0)
        );
    }, [zones]);

    const filteredZonesForMap = useMemo(() => {
        return narcoticsZones.filter(z => {
            if (zoneSearch.trim()) {
                const q = zoneSearch.toLowerCase();
                const matchName = (z.name || '').toLowerCase().includes(q) || (z.description || '').toLowerCase().includes(q);
                const matchGang = (z.gang_name || '').toLowerCase().includes(q);
                if (!matchName && !matchGang) return false;
            }
            if (zoneFilterDrug !== 'all') {
                const zDrugs = Array.isArray(z.narcotics_drugs) ? z.narcotics_drugs : [];
                if (!zDrugs.some(d => d.id === zoneFilterDrug)) return false;
            }
            if (zoneFilterTrafficker !== 'all') {
                const zTraffs = Array.isArray(z.narcotics_traffickers) ? z.narcotics_traffickers : [];
                if (!zTraffs.some(t => t.id === zoneFilterTrafficker)) return false;
            }
            return true;
        });
    }, [narcoticsZones, zoneSearch, zoneFilterDrug, zoneFilterTrafficker]);

    // Initialize Leaflet Map ONLY when tab === 'zones'
    useEffect(() => {
        if (activeTab !== 'zones') {
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
                zoneLayerRef.current = null;
                drawLayerRef.current = null;
                polygonsRef.current = {};
            }
            return;
        }

        if (!mapInstanceRef.current && mapContainerRef.current) {
            const bounds = [[0, 0], [8192, 8192]];
            const map = L.map(mapContainerRef.current, {
                crs: L.CRS.Simple,
                minZoom: -3,
                maxZoom: 2,
                zoom: -1,
                center: [4096, 4096],
                maxBounds: bounds,
                maxBoundsViscosity: 0.85,
                zoomControl: false,
                attributionControl: false
            });

            L.imageOverlay(GTAVMap, bounds).addTo(map);
            zoneLayerRef.current = L.layerGroup().addTo(map);
            drawLayerRef.current = L.layerGroup().addTo(map);

            map.on('click', (e) => {
                if (drawModeRef.current === 'draw') {
                    setDrawingPoints(prev => [...prev, [e.latlng.lat, e.latlng.lng]]);
                }
            });

            mapInstanceRef.current = map;
        }

        return () => {
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
                zoneLayerRef.current = null;
                drawLayerRef.current = null;
            }
        };
    }, [activeTab]);

    // Render polygons on Narcotics tab map
    useEffect(() => {
        if (activeTab !== 'zones' || !mapInstanceRef.current || !zoneLayerRef.current) return;

        zoneLayerRef.current.clearLayers();
        polygonsRef.current = {};

        filteredZonesForMap.forEach(zone => {
            if (!zone.coordinates || zone.coordinates.length < 3) return;
            const color = zone.color || '#10b981';

            const poly = L.polygon(zone.coordinates, {
                color,
                weight: 2.5,
                dashArray: zone.is_surveillance ? '6, 8' : null,
                fillColor: color,
                fillOpacity: 0.30,
                className: 'tactical-zone-polygon'
            });

            const zDrugs = Array.isArray(zone.narcotics_drugs) ? zone.narcotics_drugs : [];
            const zTraffickers = Array.isArray(zone.narcotics_traffickers) ? zone.narcotics_traffickers : [];

            const drugBadges = zDrugs.map(d => `<span class="tactical-badge" style="background:rgba(16,185,129,0.22);border:1px solid rgba(16,185,129,0.5);color:#6ee7b7;">💊 ${d.name}</span>`).join('');
            const traffBadges = zTraffickers.map(t => `<span class="tactical-badge" style="background:rgba(168,85,247,0.22);border:1px solid rgba(168,85,247,0.5);color:#d8b4fe;">🕶️ ${t.alias ? `${t.full_name} "${t.alias}"` : t.full_name}</span>`).join('');

            const popupEl = document.createElement('div');
            popupEl.className = 'tactical-popup-container';
            popupEl.innerHTML = `
                <div class="tactical-popup-header" style="border-left: 4px solid ${color};">
                    <div style="display:flex;align-items:center;gap:8px;">
                        ${zone.emoji ? `<span class="tactical-emoji-icon">${zone.emoji}</span>` : ''}
                        <h4 class="tactical-popup-title">${zone.name || 'Zona de Narcóticos'}</h4>
                    </div>
                    <div class="tactical-badge-group">
                        <span class="tactical-badge" style="background:rgba(16,185,129,0.2);border:1px solid rgba(16,185,129,0.5);color:#34d399;">💊 ZONA NARCÓTICOS</span>
                        ${zone.gang_name ? `<span class="tactical-badge gang-name">🏴 ${zone.gang_name}</span>` : ''}
                        ${drugBadges}
                        ${traffBadges}
                    </div>
                </div>
                ${zone.description ? `<p class="tactical-popup-desc">${zone.description}</p>` : ''}
            `;

            const actions = document.createElement('div');
            actions.className = 'tactical-popup-actions';

            const linkBtn = document.createElement('button');
            linkBtn.className = 'tactical-popup-btn edit';
            linkBtn.innerHTML = isGU ? '✏️ Editar / Ligar Drogas y Narcos' : '🔗 Ligar Drogas y Narcos';
            linkBtn.onclick = (e) => {
                e.stopPropagation();
                poly.closePopup();
                openEditZoneModal(zone);
            };
            actions.appendChild(linkBtn);

            if (isGU) {
                const delBtn = document.createElement('button');
                delBtn.className = 'tactical-popup-btn delete';
                delBtn.innerHTML = '🗑️ Eliminar';
                delBtn.onclick = (e) => {
                    e.stopPropagation();
                    poly.closePopup();
                    handleDeleteZone(zone.id);
                };
                actions.appendChild(delBtn);
            }
            popupEl.appendChild(actions);

            poly.bindPopup(popupEl, { className: 'tactical-popup', maxWidth: 340 });
            poly.on('click', () => setSelectedZoneId(zone.id));
            poly.addTo(zoneLayerRef.current);
            polygonsRef.current[zone.id] = poly;

            if (zone.emoji) {
                const center = poly.getBounds().getCenter();
                const emojiIcon = L.divIcon({
                    className: 'tactical-map-center-emoji',
                    html: `<span class="tactical-map-emoji-inner">${zone.emoji}</span>`,
                    iconSize: [0, 0]
                });
                const marker = L.marker(center, { icon: emojiIcon });
                marker.on('click', () => {
                    poly.openPopup();
                    setSelectedZoneId(zone.id);
                });
                marker.addTo(zoneLayerRef.current);
            }
        });
    }, [activeTab, filteredZonesForMap, isGU]);

    // Render drawing preview points
    useEffect(() => {
        if (activeTab !== 'zones' || !drawLayerRef.current) return;
        drawLayerRef.current.clearLayers();
        if (drawingPoints.length === 0) return;

        drawingPoints.forEach((pt, idx) => {
            L.circleMarker(pt, {
                radius: 5,
                color: '#10b981',
                fillColor: '#34d399',
                fillOpacity: 1,
                weight: 2
            }).bindTooltip(`Punto #${idx + 1}`).addTo(drawLayerRef.current);
        });

        if (drawingPoints.length >= 2) {
            L.polyline(drawingPoints, { color: '#34d399', weight: 3, dashArray: '6, 6' }).addTo(drawLayerRef.current);
        }
        if (drawingPoints.length >= 3) {
            L.polygon(drawingPoints, { color: '#34d399', fillColor: '#10b981', fillOpacity: 0.25, weight: 2 }).addTo(drawLayerRef.current);
        }
    }, [activeTab, drawingPoints]);

    // Filtered Traffickers
    const filteredTraffickers = useMemo(() => {
        return traffickers.filter(t => {
            if (filterStatus !== 'all' && t.status !== filterStatus) return false;
            if (filterGangId !== 'all' && !(t.gang_ids || []).includes(filterGangId)) return false;
            if (filterZoneId !== 'all' && !(t.zone_ids || []).includes(filterZoneId)) return false;
            if (searchTraffickers.trim()) {
                const q = searchTraffickers.toLowerCase();
                const matchMain =
                    (t.full_name || '').toLowerCase().includes(q) ||
                    (t.alias || '').toLowerCase().includes(q) ||
                    (t.citizen_id || '').toLowerCase().includes(q) ||
                    (t.phone || '').toLowerCase().includes(q) ||
                    (t.notes || '').toLowerCase().includes(q);
                const matchVeh = (t.vehicles || []).some(v =>
                    (v.model || '').toLowerCase().includes(q) || (v.plate || '').toLowerCase().includes(q)
                );
                const matchDrug = (t.seized_drugs || []).some(s =>
                    (s.drug_name || '').toLowerCase().includes(q)
                );
                const matchGang = (t.gang_ids || []).some(gid => (gangById.get(gid)?.name || '').toLowerCase().includes(q));
                if (!matchMain && !matchVeh && !matchDrug && !matchGang) return false;
            }
            return true;
        });
    }, [traffickers, searchTraffickers, filterStatus, filterGangId, filterZoneId, gangById]);

    // Filtered Drugs
    const filteredDrugs = useMemo(() => {
        return drugs.filter(d => {
            if (filterDrugCat !== 'all' && d.category !== filterDrugCat) return false;
            if (searchDrugs.trim()) {
                const q = searchDrugs.toLowerCase();
                return (
                    (d.name || '').toLowerCase().includes(q) ||
                    (d.street_name || '').toLowerCase().includes(q) ||
                    (d.cultivation_method || '').toLowerCase().includes(q) ||
                    (d.general_info || '').toLowerCase().includes(q) ||
                    (d.effects_notes || '').toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [drugs, searchDrugs, filterDrugCat]);

    // --- TRAFFICKER MODAL HANDLERS ---
    const openCreateTrafficker = () => {
        setTraffickerForm(emptyTraffickerForm());
        setTraffickerModalTab('profile');
        setIncidentSearchQuery('');
        setInterrogationSearchQuery('');
        setShowTraffickerModal(true);
    };

    const openEditTrafficker = (t) => {
        setTraffickerForm({
            id: t.id,
            full_name: t.full_name || '',
            alias: t.alias || '',
            citizen_id: t.citizen_id || '',
            phone: t.phone || '',
            photo_url: t.photo_url || '',
            gallery_photos: Array.isArray(t.gallery_photos) ? [...t.gallery_photos] : [],
            status: t.status || 'Activo',
            threat_level: t.threat_level || 'Medio',
            vehicles: Array.isArray(t.vehicles) ? [...t.vehicles] : [],
            seized_drugs: Array.isArray(t.seized_drugs) ? [...t.seized_drugs] : [],
            notes: t.notes || '',
            gang_ids: Array.isArray(t.gang_ids) ? [...t.gang_ids] : [],
            incident_ids: Array.isArray(t.incident_ids) ? [...t.incident_ids] : [],
            interrogation_ids: Array.isArray(t.interrogation_ids) ? [...t.interrogation_ids] : [],
            zone_ids: Array.isArray(t.zone_ids) ? [...t.zone_ids] : []
        });
        setTraffickerModalTab('profile');
        setIncidentSearchQuery('');
        setInterrogationSearchQuery('');
        setShowTraffickerModal(true);
    };

    const handleUploadTraffickerPhoto = async (file, isGallery = false) => {
        if (!file) return;
        try {
            const url = await uploadImageToStorage(file, 'narcotics');
            if (!url) return;
            if (isGallery) {
                setTraffickerForm(prev => ({ ...prev, gallery_photos: [...(prev.gallery_photos || []), url] }));
            } else {
                setTraffickerForm(prev => ({ ...prev, photo_url: url }));
            }
        } catch (err) {
            alert('Error subiendo foto: ' + err.message);
        }
    };

    const handleAddVehicle = async () => {
        if (!newVehicle.model.trim() && !newVehicle.plate.trim()) return;
        const vehItem = {
            id: crypto.randomUUID(),
            model: newVehicle.model.trim(),
            plate: newVehicle.plate.trim().toUpperCase(),
            color: newVehicle.color.trim(),
            notes: newVehicle.notes.trim(),
            image_url: newVehicle.image_url || ''
        };
        setTraffickerForm(prev => ({ ...prev, vehicles: [...prev.vehicles, vehItem] }));
        setNewVehicle({ model: '', plate: '', color: '', notes: '', image_url: '' });
    };

    const handleUploadVehiclePhoto = async (file) => {
        if (!file) return;
        try {
            const url = await uploadImageToStorage(file, 'narcotics');
            if (url) setNewVehicle(prev => ({ ...prev, image_url: url }));
        } catch (err) {
            alert('Error subiendo foto de vehículo: ' + err.message);
        }
    };

    const handleAddSeizure = () => {
        const selectedDrugObj = newSeizure.drug_id ? drugById.get(newSeizure.drug_id) : null;
        const resolvedName = selectedDrugObj ? selectedDrugObj.name : newSeizure.drug_name.trim();
        if (!resolvedName && !newSeizure.quantity.trim()) return;

        const seizureItem = {
            id: crypto.randomUUID(),
            drug_id: newSeizure.drug_id || null,
            drug_name: resolvedName || 'Sustancia sin especificar',
            quantity: newSeizure.quantity.trim(),
            unit: newSeizure.unit || 'gramos',
            date: newSeizure.date || new Date().toISOString().split('T')[0],
            value_est: newSeizure.value_est.trim(),
            notes: newSeizure.notes.trim(),
            photo_url: newSeizure.photo_url || ''
        };
        setTraffickerForm(prev => ({ ...prev, seized_drugs: [...prev.seized_drugs, seizureItem] }));
        setNewSeizure({ drug_id: '', drug_name: '', quantity: '', unit: 'gramos', date: new Date().toISOString().split('T')[0], value_est: '', notes: '', photo_url: '' });
    };

    const handleUploadSeizurePhoto = async (file) => {
        if (!file) return;
        try {
            const url = await uploadImageToStorage(file, 'narcotics');
            if (url) setNewSeizure(prev => ({ ...prev, photo_url: url }));
        } catch (err) {
            alert('Error subiendo foto del decomiso: ' + err.message);
        }
    };

    const toggleIdInTrafficker = (field, id) => {
        setTraffickerForm(prev => {
            const list = prev[field] || [];
            return {
                ...prev,
                [field]: list.includes(id) ? list.filter(x => x !== id) : [...list, id]
            };
        });
    };

    const handleSaveTrafficker = async (e) => {
        e.preventDefault();
        if (!traffickerForm.full_name.trim()) {
            alert('Introduce el nombre del narcotraficante.');
            return;
        }
        setSavingTrafficker(true);
        try {
            await saveNarcoticsTrafficker(traffickerForm, {
                gangIds: traffickerForm.gang_ids,
                incidentIds: traffickerForm.incident_ids,
                interrogationIds: traffickerForm.interrogation_ids,
                zoneIds: traffickerForm.zone_ids
            });
            setShowTraffickerModal(false);
            await loadAllData();
        } catch (err) {
            alert('Error guardando perfil de narcotraficante: ' + err.message);
        } finally {
            setSavingTrafficker(false);
        }
    };

    const handleDeleteTrafficker = async (t) => {
        if (!window.confirm(`¿Eliminar permanentemente el perfil de "${t.full_name}"?`)) return;
        try {
            await deleteNarcoticsTrafficker(t.id);
            await loadAllData();
        } catch (err) {
            alert('Error eliminando perfil: ' + err.message);
        }
    };

    // --- DRUG MODAL HANDLERS ---
    const openCreateDrug = () => {
        setDrugForm(emptyDrugForm());
        setShowDrugModal(true);
    };

    const openEditDrug = (d) => {
        setDrugForm({
            id: d.id,
            name: d.name || '',
            street_name: d.street_name || '',
            category: d.category || 'Estimulante',
            street_price: d.street_price || '',
            wholesale_price: d.wholesale_price || '',
            cultivation_cost: d.cultivation_cost || '',
            cultivation_method: d.cultivation_method || '',
            effects_notes: d.effects_notes || '',
            general_info: d.general_info || '',
            photos: Array.isArray(d.photos) ? [...d.photos] : [],
            danger_level: d.danger_level || 'Medio',
            status: d.status || 'Activa',
            zone_ids: Array.isArray(d.zone_ids) ? [...d.zone_ids] : []
        });
        setShowDrugModal(true);
    };

    const handleUploadDrugPhoto = async (files) => {
        if (!files || files.length === 0) return;
        try {
            const uploaded = [];
            for (const file of Array.from(files)) {
                const url = await uploadImageToStorage(file, 'narcotics');
                if (url) uploaded.push(url);
            }
            if (uploaded.length > 0) {
                setDrugForm(prev => ({ ...prev, photos: [...(prev.photos || []), ...uploaded] }));
            }
        } catch (err) {
            alert('Error subiendo imagen de droga: ' + err.message);
        }
    };

    const handleSaveDrug = async (e) => {
        e.preventDefault();
        if (!drugForm.name.trim()) {
            alert('Introduce el nombre de la droga.');
            return;
        }
        setSavingDrug(true);
        try {
            await saveNarcoticsDrug(drugForm, drugForm.zone_ids);
            setShowDrugModal(false);
            await loadAllData();
        } catch (err) {
            alert('Error guardando ficha de droga: ' + err.message);
        } finally {
            setSavingDrug(false);
        }
    };

    const handleDeleteDrug = async (d) => {
        if (!window.confirm(`¿Eliminar la droga "${d.name}" del catálogo de rastreo?`)) return;
        try {
            await deleteNarcoticsDrug(d.id);
            await loadAllData();
        } catch (err) {
            alert('Error eliminando droga: ' + err.message);
        }
    };

    // --- ZONE MODAL / MAP HANDLERS ---
    const finishDrawingZone = () => {
        if (drawingPoints.length < 3) {
            alert('Marca al menos 3 puntos en el mapa para delimitar la zona.');
            return;
        }
        setEditingZoneId(null);
        setZoneForm({
            name: '',
            description: '',
            color: '#10b981',
            emoji: '💊',
            gang_id: '',
            is_narcotics_zone: true,
            is_surveillance: false,
            trafficker_ids: [],
            drug_ids: []
        });
        setShowZoneModal(true);
    };

    const openEditZoneModal = (zone) => {
        setEditingZoneId(zone.id);
        setZoneForm({
            name: zone.name || '',
            description: zone.description || '',
            color: zone.color || '#10b981',
            emoji: zone.emoji || '💊',
            gang_id: zone.gang_id || '',
            is_narcotics_zone: true,
            is_surveillance: !!zone.is_surveillance,
            trafficker_ids: Array.isArray(zone.narcotics_traffickers) ? zone.narcotics_traffickers.map(t => t.id) : [],
            drug_ids: Array.isArray(zone.narcotics_drugs) ? zone.narcotics_drugs.map(d => d.id) : []
        });
        setShowZoneModal(true);
    };

    const handleSaveZoneModal = async (e) => {
        e.preventDefault();
        setSavingZone(true);
        try {
            let targetZoneId = editingZoneId;

            if (editingZoneId) {
                if (isGU) {
                    const { error } = await supabase.rpc('update_map_zone', {
                        p_id: editingZoneId,
                        p_name: zoneForm.name,
                        p_description: zoneForm.description,
                        p_gang_id: zoneForm.gang_id || null,
                        p_case_id: null,
                        p_incident_id: null,
                        p_color: zoneForm.color,
                        p_is_gang_zone: false,
                        p_emoji: zoneForm.emoji,
                        p_is_surveillance: zoneForm.is_surveillance,
                        p_is_narcotics_zone: true
                    });
                    if (error) {
                        const { error: directErr } = await supabase
                            .from('map_zones')
                            .update({
                                name: zoneForm.name,
                                description: zoneForm.description,
                                gang_id: zoneForm.gang_id || null,
                                color: zoneForm.color,
                                emoji: zoneForm.emoji,
                                is_surveillance: zoneForm.is_surveillance,
                                is_narcotics_zone: true
                            })
                            .eq('id', editingZoneId);
                        if (directErr) throw directErr;
                    }
                }
            } else {
                const { data: createdId, error } = await supabase.rpc('create_map_zone', {
                    p_name: zoneForm.name,
                    p_description: zoneForm.description,
                    p_coordinates: drawingPoints,
                    p_type: 'polygon',
                    p_gang_id: zoneForm.gang_id || null,
                    p_case_id: null,
                    p_incident_id: null,
                    p_color: zoneForm.color,
                    p_is_gang_zone: false,
                    p_emoji: zoneForm.emoji,
                    p_is_surveillance: zoneForm.is_surveillance,
                    p_is_narcotics_zone: true
                });
                if (!error && createdId) {
                    targetZoneId = createdId;
                } else {
                    const { data: insData, error: insErr } = await supabase
                        .from('map_zones')
                        .insert({
                            name: zoneForm.name,
                            description: zoneForm.description,
                            coordinates: drawingPoints,
                            type: 'polygon',
                            gang_id: zoneForm.gang_id || null,
                            color: zoneForm.color,
                            emoji: zoneForm.emoji,
                            is_surveillance: zoneForm.is_surveillance,
                            is_narcotics_zone: true,
                            created_by: currentUser?.id || null
                        })
                        .select('id')
                        .single();
                    if (insErr) throw insErr;
                    targetZoneId = insData.id;
                }
            }

            if (targetZoneId) {
                await saveNarcoticsZoneLinks(targetZoneId, zoneForm.trafficker_ids, zoneForm.drug_ids);
            }

            setShowZoneModal(false);
            setMapDrawMode('view');
            setDrawingPoints([]);
            await loadAllData();
        } catch (err) {
            alert('Error guardando zona de narcóticos: ' + err.message);
        } finally {
            setSavingZone(false);
        }
    };

    const handleDeleteZone = async (zoneId) => {
        if (!window.confirm('¿Eliminar esta zona de narcóticos del mapa?')) return;
        try {
            const { error } = await supabase.rpc('delete_map_zone', { p_id: zoneId });
            if (error) {
                const { error: delErr } = await supabase.from('map_zones').delete().eq('id', zoneId);
                if (delErr) throw delErr;
            }
            await loadAllData();
        } catch (err) {
            alert('Error eliminando zona: ' + err.message);
        }
    };

    const flyToZone = (zoneId) => {
        setSelectedZoneId(zoneId);
        const poly = polygonsRef.current[zoneId];
        if (poly && mapInstanceRef.current) {
            mapInstanceRef.current.fitBounds(poly.getBounds(), { padding: [80, 80], maxZoom: 0.5, animate: true });
            setTimeout(() => poly.openPopup(), 350);
        }
    };

    // Total seizures count across all traffickers
    const totalSeizuresCount = useMemo(
        () => traffickers.reduce((acc, t) => acc + (t.seized_drugs?.length || 0), 0),
        [traffickers]
    );

    const filteredIncidentsPicker = useMemo(() => {
        const q = incidentSearchQuery.toLowerCase().trim();
        return incidents.filter(inc => {
            if (!q) return true;
            return (
                (inc.title || '').toLowerCase().includes(q) ||
                String(inc.tablet_incident_number || inc.tablet_number || '').toLowerCase().includes(q) ||
                (inc.location || '').toLowerCase().includes(q)
            );
        }).slice(0, 40);
    }, [incidents, incidentSearchQuery]);

    const filteredInterrogationsPicker = useMemo(() => {
        const q = interrogationSearchQuery.toLowerCase().trim();
        return interrogations.filter(it => {
            if (!q) return true;
            return (
                (it.title || '').toLowerCase().includes(q) ||
                (it.subjects || '').toLowerCase().includes(q) ||
                (it.agents_present || '').toLowerCase().includes(q)
            );
        }).slice(0, 40);
    }, [interrogations, interrogationSearchQuery]);

    return (
        <div style={{ padding: '1.25rem 1.75rem', maxWidth: '1600px', margin: '0 auto', color: '#f8fafc' }}>
            {/* TOP HERO HEADER */}
            <div style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(168, 85, 247, 0.12) 50%, rgba(15, 23, 42, 0.92) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                borderRadius: '20px',
                padding: '1.35rem 1.75rem',
                marginBottom: '1.25rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem',
                boxShadow: '0 18px 40px rgba(0,0,0,0.4)'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{
                        width: '54px',
                        height: '54px',
                        borderRadius: '14px',
                        background: 'rgba(16, 185, 129, 0.2)',
                        border: '1px solid rgba(16, 185, 129, 0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.75rem'
                    }}>
                        🧪
                    </div>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                textTransform: 'uppercase',
                                letterSpacing: '0.08em',
                                color: '#6ee7b7',
                                background: 'rgba(16, 185, 129, 0.18)',
                                padding: '2px 8px',
                                borderRadius: '6px',
                                border: '1px solid rgba(16, 185, 129, 0.35)'
                            }}>
                                Detective Bureau • División Narcóticos
                            </span>
                            {isGU && (
                                <span style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                    color: '#fcd34d',
                                    background: 'rgba(245, 158, 11, 0.18)',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid rgba(245, 158, 11, 0.35)'
                                }}>
                                    🏴 Gang Unit Autorizado (Zonas de Narcóticos)
                                </span>
                            )}
                        </div>
                        <h1 style={{ margin: '0.3rem 0 0.15rem 0', fontSize: '1.65rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
                            Narcóticos y Rastreo de Estupefacientes
                        </h1>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: '#94a3b8' }}>
                            Expedientes de narcotraficantes, decomisos, mapa de distribución, interrogatorios y catálogo de sustancias.
                        </p>
                    </div>
                </div>

                {/* KPI Strip */}
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {[
                        { label: 'Narcotraficantes', value: traffickers.length, color: '#a855f7', icon: '🕶️' },
                        { label: 'Drogas Rastreadas', value: drugs.length, color: '#10b981', icon: '🧪' },
                        { label: 'Zonas Narcóticos', value: narcoticsZones.length, color: '#38bdf8', icon: '🗺️' },
                        { label: 'Decomisos', value: totalSeizuresCount, color: '#f59e0b', icon: '📦' }
                    ].map(kpi => (
                        <div key={kpi.label} style={{
                            background: 'rgba(15, 23, 42, 0.75)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            borderRadius: '12px',
                            padding: '0.55rem 0.95rem',
                            minWidth: '120px'
                        }}>
                            <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <span>{kpi.icon}</span> {kpi.label}
                            </div>
                            <div style={{ fontSize: '1.25rem', fontWeight: 900, color: kpi.color, marginTop: '2px' }}>
                                {kpi.value}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* SUB-NAVIGATION TABS */}
            <div style={{
                display: 'flex',
                gap: '0.6rem',
                marginBottom: '1.25rem',
                background: 'rgba(15, 23, 42, 0.7)',
                padding: '0.4rem',
                borderRadius: '14px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                width: 'fit-content',
                flexWrap: 'wrap'
            }}>
                {[
                    { id: 'traffickers', label: `🕶️ Perfiles de Narcotraficantes (${traffickers.length})`, accent: 'rgba(168, 85, 247, 0.25)', border: '#a855f7', color: '#e9d5ff' },
                    { id: 'drugs', label: `🧪 Rastreo de Drogas (${drugs.length})`, accent: 'rgba(16, 185, 129, 0.25)', border: '#10b981', color: '#a7f3d0' },
                    { id: 'zones', label: `🗺️ Zonas de Narcóticos (${narcoticsZones.length})`, accent: 'rgba(56, 189, 248, 0.25)', border: '#38bdf8', color: '#bae6fd' }
                ].map(tab => {
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            style={{
                                background: isActive ? tab.accent : 'transparent',
                                border: isActive ? `1px solid ${tab.border}` : '1px solid transparent',
                                color: isActive ? tab.color : '#94a3b8',
                                padding: '0.55rem 1.15rem',
                                borderRadius: '10px',
                                fontWeight: 800,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                            }}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {loading ? (
                <div style={{ padding: '4rem', textAlign: 'center', color: '#94a3b8' }}>
                    Cargando inteligencia de Narcóticos...
                </div>
            ) : (
                <>
                    {/* ============================================================
                        TAB 1: NARCOTRAFICANTES (PROFILES)
                       ============================================================ */}
                    {activeTab === 'traffickers' && (
                        <div>
                            {/* Filter & Action Toolbar */}
                            <div style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '0.75rem',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '1.25rem',
                                background: 'rgba(15, 23, 42, 0.65)',
                                padding: '0.85rem 1rem',
                                borderRadius: '14px',
                                border: '1px solid rgba(255, 255, 255, 0.08)'
                            }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', flex: 1, alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        className="mac-input"
                                        placeholder="🔍 Buscar nombre, alias, matrícula, droga, banda..."
                                        value={searchTraffickers}
                                        onChange={e => setSearchTraffickers(e.target.value)}
                                        style={{ minWidth: '240px', flex: '1 1 260px' }}
                                    />
                                    <select className="mac-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                                        <option value="all">Estado: Todos</option>
                                        <option value="Activo">Activo</option>
                                        <option value="En Búsqueda">En Búsqueda</option>
                                        <option value="Detenido">Detenido</option>
                                        <option value="Inactivo">Inactivo</option>
                                        <option value="Fallecido">Fallecido</option>
                                    </select>
                                    <select className="mac-select" value={filterGangId} onChange={e => setFilterGangId(e.target.value)}>
                                        <option value="all">Grupo Criminal: Todos</option>
                                        {gangs.map(g => (
                                            <option key={g.id || g.gang_id} value={g.id || g.gang_id}>{g.name}</option>
                                        ))}
                                    </select>
                                    <select className="mac-select" value={filterZoneId} onChange={e => setFilterZoneId(e.target.value)}>
                                        <option value="all">Zona de Venta: Todas</option>
                                        {narcoticsZones.map(z => (
                                            <option key={z.id} value={z.id}>{z.emoji || '📍'} {z.name}</option>
                                        ))}
                                    </select>
                                </div>

                                <button
                                    type="button"
                                    className="mac-btn mac-btn-primary"
                                    onClick={openCreateTrafficker}
                                    style={{ background: 'linear-gradient(135deg, #9333ea, #7e22ce)', border: 'none', padding: '0.55rem 1.1rem', fontWeight: 800 }}
                                >
                                    ➕ Nuevo Narcotraficante
                                </button>
                            </div>

                            {filteredTraffickers.length === 0 ? (
                                <div className="mac-doc-empty">
                                    <div style={{ fontSize: '2.2rem', marginBottom: '0.5rem' }}>🕶️</div>
                                    <div style={{ fontWeight: 700, color: '#e2e8f0' }}>No hay perfiles de narcotraficantes registrados</div>
                                    <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '4px' }}>
                                        Crea un expediente para vincular vehículos, droga requisada, bandas, zonas, incidentes e interrogatorios.
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(370px, 1fr))', gap: '1.15rem' }}>
                                    {filteredTraffickers.map(t => {
                                        const st = STATUS_COLORS[t.status] || STATUS_COLORS.Activo;
                                        const th = DANGER_COLORS[t.threat_level] || DANGER_COLORS.Medio;
                                        const linkedGangs = (t.gang_ids || []).map(gid => gangById.get(gid)).filter(Boolean);
                                        const linkedZones = (t.zone_ids || []).map(zid => zoneById.get(zid)).filter(Boolean);
                                        const avatarUrl = getProfileImage(t.photo_url);

                                        return (
                                            <div
                                                key={t.id}
                                                onClick={() => openEditTrafficker(t)}
                                                style={{
                                                    background: 'rgba(15, 23, 42, 0.78)',
                                                    border: '1px solid rgba(255, 255, 255, 0.09)',
                                                    borderTop: `3px solid ${th.text}`,
                                                    borderRadius: '16px',
                                                    padding: '1.15rem',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '0.85rem',
                                                    transition: 'transform 0.18s ease, box-shadow 0.18s ease'
                                                }}
                                                onMouseEnter={e => {
                                                    e.currentTarget.style.transform = 'translateY(-3px)';
                                                    e.currentTarget.style.boxShadow = '0 14px 32px rgba(0,0,0,0.45)';
                                                }}
                                                onMouseLeave={e => {
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                    e.currentTarget.style.boxShadow = 'none';
                                                }}
                                            >
                                                {/* Header */}
                                                <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'center' }}>
                                                    <div style={{
                                                        width: '62px',
                                                        height: '62px',
                                                        borderRadius: '14px',
                                                        background: 'rgba(30, 41, 59, 0.9)',
                                                        border: '1px solid rgba(255, 255, 255, 0.14)',
                                                        overflow: 'hidden',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        flexShrink: 0,
                                                        fontSize: '1.6rem'
                                                    }}>
                                                        {avatarUrl ? (
                                                            <img src={avatarUrl} alt={t.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        ) : (
                                                            <span>🕶️</span>
                                                        )}
                                                    </div>
                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', alignItems: 'flex-start' }}>
                                                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {t.full_name}
                                                            </h3>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteTrafficker(t); }}
                                                                style={{
                                                                    background: 'rgba(239, 68, 68, 0.12)',
                                                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                                                    color: '#f87171',
                                                                    borderRadius: '6px',
                                                                    padding: '2px 6px',
                                                                    fontSize: '0.7rem',
                                                                    cursor: 'pointer'
                                                                }}
                                                                title="Eliminar perfil"
                                                            >
                                                                🗑️
                                                            </button>
                                                        </div>
                                                        {t.alias && (
                                                            <div style={{ fontSize: '0.78rem', color: '#d8b4fe', fontWeight: 700, marginTop: '2px' }}>
                                                                Alias: "{t.alias}"
                                                            </div>
                                                        )}
                                                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '6px' }}>
                                                            <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', background: st.bg, border: `1px solid ${st.border}`, color: st.text }}>
                                                                {t.status}
                                                            </span>
                                                            <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', background: th.bg, border: `1px solid ${th.border}`, color: th.text }}>
                                                                Amenaza: {t.threat_level}
                                                            </span>
                                                            {t.citizen_id && (
                                                                <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px', background: 'rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
                                                                    ID: {t.citizen_id}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Linked Gangs & Zones */}
                                                {(linkedGangs.length > 0 || linkedZones.length > 0) && (
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                                        {linkedGangs.map(g => (
                                                            <span key={g.id} style={{
                                                                fontSize: '0.7rem', fontWeight: 700,
                                                                padding: '2px 8px', borderRadius: '6px',
                                                                background: 'rgba(255,255,255,0.06)',
                                                                border: `1px solid ${g.color || 'rgba(255,255,255,0.2)'}`,
                                                                color: '#f1f5f9',
                                                                display: 'inline-flex', alignItems: 'center', gap: '4px'
                                                            }}>
                                                                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: g.color || '#ef4444' }} />
                                                                {g.name}
                                                            </span>
                                                        ))}
                                                        {linkedZones.map(z => (
                                                            <span key={z.id} style={{
                                                                fontSize: '0.7rem', fontWeight: 700,
                                                                padding: '2px 8px', borderRadius: '6px',
                                                                background: 'rgba(16, 185, 129, 0.14)',
                                                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                                                color: '#6ee7b7'
                                                            }}>
                                                                {z.emoji || '📍'} {z.name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}

                                                {/* Seized Drugs Preview */}
                                                {(t.seized_drugs || []).length > 0 && (
                                                    <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: '8px', padding: '0.5rem 0.65rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                                                        <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', marginBottom: '4px' }}>
                                                            📦 Última Droga Requisada
                                                        </div>
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                                            {t.seized_drugs.slice(0, 3).map((s, idx) => (
                                                                <span key={s.id || idx} style={{
                                                                    fontSize: '0.71rem', padding: '2px 7px', borderRadius: '5px',
                                                                    background: 'rgba(245, 158, 11, 0.14)', color: '#fde68a', fontWeight: 600
                                                                }}>
                                                                    💊 {s.drug_name}: {s.quantity} {s.unit}
                                                                </span>
                                                            ))}
                                                            {t.seized_drugs.length > 3 && (
                                                                <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>+{t.seized_drugs.length - 3} más</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Footer Metrics */}
                                                <div style={{
                                                    display: 'grid',
                                                    gridTemplateColumns: 'repeat(4, 1fr)',
                                                    gap: '4px',
                                                    paddingTop: '0.65rem',
                                                    borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                                                    fontSize: '0.72rem',
                                                    color: '#94a3b8',
                                                    textAlign: 'center',
                                                    marginTop: 'auto'
                                                }}>
                                                    <div>🚗 <strong style={{ color: '#e2e8f0' }}>{t.vehicles?.length || 0}</strong> Veh.</div>
                                                    <div>📦 <strong style={{ color: '#fbbf24' }}>{t.seized_drugs?.length || 0}</strong> Decom.</div>
                                                    <div>⚡ <strong style={{ color: '#38bdf8' }}>{t.incident_ids?.length || 0}</strong> Incid.</div>
                                                    <div>🎙️ <strong style={{ color: '#c084fc' }}>{t.interrogation_ids?.length || 0}</strong> Interr.</div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ============================================================
                        TAB 2: RASTREO DE DROGAS (DRUG TRACKING)
                       ============================================================ */}
                    {activeTab === 'drugs' && (
                        <div>
                            <div style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '0.75rem',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '1.25rem',
                                background: 'rgba(15, 23, 42, 0.65)',
                                padding: '0.85rem 1rem',
                                borderRadius: '14px',
                                border: '1px solid rgba(255, 255, 255, 0.08)'
                            }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', flex: 1, alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        className="mac-input"
                                        placeholder="🔍 Buscar droga, alias callejero, método de cultivo..."
                                        value={searchDrugs}
                                        onChange={e => setSearchDrugs(e.target.value)}
                                        style={{ minWidth: '240px', flex: '1 1 260px' }}
                                    />
                                    <select className="mac-select" value={filterDrugCat} onChange={e => setFilterDrugCat(e.target.value)}>
                                        <option value="all">Categoría: Todas</option>
                                        {DRUG_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>

                                <button
                                    type="button"
                                    className="mac-btn mac-btn-primary"
                                    onClick={openCreateDrug}
                                    style={{ background: 'linear-gradient(135deg, #059669, #10b981)', border: 'none', padding: '0.55rem 1.1rem', fontWeight: 800 }}
                                >
                                    ➕ Registrar Nueva Droga
                                </button>
                            </div>

                            {filteredDrugs.length === 0 ? (
                                <div className="mac-doc-empty">
                                    <div style={{ fontSize: '2.2rem', marginBottom: '0.5rem' }}>🧪</div>
                                    <div style={{ fontWeight: 700, color: '#e2e8f0' }}>No hay sustancias registradas en Rastreo de Drogas</div>
                                    <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '4px' }}>
                                        Registra sustancias incautadas o encontradas para documentar precio de calle, coste de cultivo, elaboración y fotos.
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(390px, 1fr))', gap: '1.15rem' }}>
                                    {filteredDrugs.map(d => {
                                        const dg = DANGER_COLORS[d.danger_level] || DANGER_COLORS.Medio;
                                        const linkedZones = (d.zone_ids || []).map(zid => zoneById.get(zid)).filter(Boolean);
                                        const coverPhoto = d.photos?.[0] ? getProfileImage(d.photos[0]) : null;

                                        return (
                                            <div
                                                key={d.id}
                                                onClick={() => openEditDrug(d)}
                                                style={{
                                                    background: 'rgba(15, 23, 42, 0.78)',
                                                    border: '1px solid rgba(255, 255, 255, 0.09)',
                                                    borderLeft: `4px solid ${dg.text}`,
                                                    borderRadius: '16px',
                                                    padding: '1.15rem',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '0.8rem',
                                                    transition: 'transform 0.18s ease, box-shadow 0.18s ease'
                                                }}
                                                onMouseEnter={e => {
                                                    e.currentTarget.style.transform = 'translateY(-3px)';
                                                    e.currentTarget.style.boxShadow = '0 14px 32px rgba(0,0,0,0.45)';
                                                }}
                                                onMouseLeave={e => {
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                    e.currentTarget.style.boxShadow = 'none';
                                                }}
                                            >
                                                <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'flex-start' }}>
                                                    <div style={{
                                                        width: '68px',
                                                        height: '68px',
                                                        borderRadius: '12px',
                                                        background: 'rgba(16, 185, 129, 0.12)',
                                                        border: '1px solid rgba(16, 185, 129, 0.35)',
                                                        overflow: 'hidden',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        flexShrink: 0,
                                                        fontSize: '1.7rem'
                                                    }}>
                                                        {coverPhoto ? (
                                                            <img src={coverPhoto} alt={d.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        ) : (
                                                            <span>💊</span>
                                                        )}
                                                    </div>

                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                                                            <div>
                                                                <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#fff' }}>
                                                                    {d.name}
                                                                </h3>
                                                                {d.street_name && (
                                                                    <div style={{ fontSize: '0.76rem', color: '#6ee7b7', fontWeight: 700 }}>
                                                                        En la calle: "{d.street_name}"
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteDrug(d); }}
                                                                style={{
                                                                    background: 'rgba(239, 68, 68, 0.12)',
                                                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                                                    color: '#f87171',
                                                                    borderRadius: '6px',
                                                                    padding: '2px 6px',
                                                                    fontSize: '0.7rem',
                                                                    cursor: 'pointer'
                                                                }}
                                                                title="Eliminar droga"
                                                            >
                                                                🗑️
                                                            </button>
                                                        </div>

                                                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '6px' }}>
                                                            <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px', background: 'rgba(56, 189, 248, 0.15)', color: '#7dd3fc' }}>
                                                                {d.category}
                                                            </span>
                                                            <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', background: dg.bg, border: `1px solid ${dg.border}`, color: dg.text }}>
                                                                Peligro: {d.danger_level}
                                                            </span>
                                                            {d.photos?.length > 0 && (
                                                                <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px', background: 'rgba(255,255,255,0.08)', color: '#e2e8f0' }}>
                                                                    📷 {d.photos.length}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Economics Grid */}
                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                                                    <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px', padding: '0.45rem 0.65rem' }}>
                                                        <div style={{ fontSize: '0.65rem', color: '#6ee7b7', fontWeight: 800, textTransform: 'uppercase' }}>💵 Precio en Calle</div>
                                                        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff', marginTop: '2px' }}>{d.street_price || 'Sin estimar'}</div>
                                                    </div>
                                                    <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '8px', padding: '0.45rem 0.65rem' }}>
                                                        <div style={{ fontSize: '0.65rem', color: '#fcd34d', fontWeight: 800, textTransform: 'uppercase' }}>🌱 Coste Cultivo/Prod.</div>
                                                        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff', marginTop: '2px' }}>{d.cultivation_cost || 'Desconocido'}</div>
                                                    </div>
                                                </div>

                                                {d.cultivation_method && (
                                                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1', background: 'rgba(0,0,0,0.25)', padding: '0.5rem 0.7rem', borderRadius: '8px', lineHeight: 1.4 }}>
                                                        <strong style={{ color: '#94a3b8', fontSize: '0.7rem', display: 'block', marginBottom: '2px' }}>⚗️ CULTIVO Y ELABORACIÓN:</strong>
                                                        {d.cultivation_method.length > 130 ? `${d.cultivation_method.slice(0, 130)}...` : d.cultivation_method}
                                                    </div>
                                                )}

                                                {/* Zones where sold */}
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: 'auto' }}>
                                                    {linkedZones.length > 0 ? (
                                                        linkedZones.map(z => (
                                                            <span key={z.id} style={{
                                                                fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px',
                                                                background: 'rgba(56, 189, 248, 0.14)', border: '1px solid rgba(56, 189, 248, 0.3)', color: '#7dd3fc'
                                                            }}>
                                                                {z.emoji || '📍'} {z.name}
                                                            </span>
                                                        ))
                                                    ) : (
                                                        <span style={{ fontSize: '0.72rem', color: '#64748b', fontStyle: 'italic' }}>Sin zonas de distribución asignadas aún</span>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ============================================================
                        TAB 3: ZONAS DE NARCÓTICOS (MAP & DISTRIBUTION)
                       ============================================================ */}
                    {activeTab === 'zones' && (
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'minmax(0, 1fr) 360px',
                            gap: '1rem',
                            height: 'calc(100vh - 280px)',
                            minHeight: '560px'
                        }}>
                            {/* Interactive Map */}
                            <div style={{
                                position: 'relative',
                                borderRadius: '16px',
                                overflow: 'hidden',
                                border: '1px solid rgba(255, 255, 255, 0.12)',
                                background: '#070b14'
                            }}>
                                <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

                                {/* Top Overlay Controls */}
                                <div style={{
                                    position: 'absolute',
                                    top: '12px',
                                    left: '12px',
                                    right: '12px',
                                    zIndex: 1000,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '8px',
                                    pointerEvents: 'none',
                                    flexWrap: 'wrap'
                                }}>
                                    <div style={{
                                        pointerEvents: 'auto',
                                        background: 'rgba(15, 23, 42, 0.9)',
                                        border: '1px solid rgba(16, 185, 129, 0.4)',
                                        padding: '6px 12px',
                                        borderRadius: '10px',
                                        fontSize: '0.78rem',
                                        fontWeight: 800,
                                        color: '#6ee7b7'
                                    }}>
                                        💊 Mapa de Zonas de Narcóticos ({filteredZonesForMap.length})
                                    </div>

                                    <div style={{ pointerEvents: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                        {isGU ? (
                                            mapDrawMode === 'view' ? (
                                                <button
                                                    type="button"
                                                    className="mac-btn mac-btn-primary"
                                                    onClick={() => { setDrawingPoints([]); setMapDrawMode('draw'); }}
                                                    style={{ background: '#059669', border: 'none', fontWeight: 800, fontSize: '0.78rem' }}
                                                >
                                                    ➕ Trazar Zona de Narcóticos (GU)
                                                </button>
                                            ) : (
                                                <>
                                                    <span style={{ background: 'rgba(15,23,42,0.92)', padding: '6px 10px', borderRadius: '8px', fontSize: '0.75rem', border: '1px solid #34d399', color: '#6ee7b7' }}>
                                                        📐 Clic en el mapa ({drawingPoints.length} puntos)
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="mac-btn mac-btn-secondary"
                                                        onClick={() => setDrawingPoints(p => p.slice(0, -1))}
                                                        disabled={drawingPoints.length === 0}
                                                    >
                                                        ↩️ Deshacer
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="mac-btn mac-btn-primary"
                                                        onClick={finishDrawingZone}
                                                        disabled={drawingPoints.length < 3}
                                                        style={{ background: '#10b981', border: 'none' }}
                                                    >
                                                        ✅ Guardar Zona
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="mac-btn mac-btn-secondary"
                                                        onClick={() => { setDrawingPoints([]); setMapDrawMode('view'); }}
                                                        style={{ color: '#f87171' }}
                                                    >
                                                        ✖ Cancelar
                                                    </button>
                                                </>
                                            )
                                        ) : (
                                            <span style={{
                                                background: 'rgba(15, 23, 42, 0.9)',
                                                border: '1px solid rgba(255, 255, 255, 0.14)',
                                                padding: '6px 12px',
                                                borderRadius: '10px',
                                                fontSize: '0.74rem',
                                                color: '#94a3b8'
                                            }}>
                                                🔒 Solo Gang Unit puede trazar nuevas zonas (puedes consultar y vincular drogas/narcos)
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Zones Directory & Filter Sidebar */}
                            <div style={{
                                background: 'rgba(15, 23, 42, 0.85)',
                                border: '1px solid rgba(255, 255, 255, 0.1)',
                                borderRadius: '16px',
                                display: 'flex',
                                flexDirection: 'column',
                                overflow: 'hidden'
                            }}>
                                <div style={{ padding: '0.9rem', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                                    <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#f8fafc' }}>
                                        🗺️ Directorio de Puntos de Venta
                                    </div>
                                    <input
                                        type="text"
                                        className="mac-input"
                                        placeholder="🔍 Buscar zona o banda..."
                                        value={zoneSearch}
                                        onChange={e => setZoneSearch(e.target.value)}
                                        style={{ fontSize: '0.78rem' }}
                                    />
                                    <select className="mac-select" value={zoneFilterDrug} onChange={e => setZoneFilterDrug(e.target.value)} style={{ fontSize: '0.76rem' }}>
                                        <option value="all">💊 Filtrar por Droga: Todas</option>
                                        {drugs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                    </select>
                                    <select className="mac-select" value={zoneFilterTrafficker} onChange={e => setZoneFilterTrafficker(e.target.value)} style={{ fontSize: '0.76rem' }}>
                                        <option value="all">🕶️ Filtrar por Traficante: Todos</option>
                                        {traffickers.map(t => <option key={t.id} value={t.id}>{t.full_name}{t.alias ? ` "${t.alias}"` : ''}</option>)}
                                    </select>
                                </div>

                                <div style={{ flex: 1, overflowY: 'auto', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }} className="custom-scrollbar">
                                    {filteredZonesForMap.length === 0 ? (
                                        <div style={{ textAlign: 'center', color: '#64748b', fontSize: '0.8rem', padding: '2rem 0.5rem' }}>
                                            No hay zonas de narcóticos que coincidan con el filtro.<br />
                                            Los miembros de Gang Unit pueden trazar zonas aquí o en el Mapa Táctico.
                                        </div>
                                    ) : (
                                        filteredZonesForMap.map(z => {
                                            const zDrugs = Array.isArray(z.narcotics_drugs) ? z.narcotics_drugs : [];
                                            const zTraffs = Array.isArray(z.narcotics_traffickers) ? z.narcotics_traffickers : [];
                                            return (
                                                <div
                                                    key={z.id}
                                                    onClick={() => flyToZone(z.id)}
                                                    style={{
                                                        background: selectedZoneId === z.id ? 'rgba(16, 185, 129, 0.14)' : 'rgba(255,255,255,0.03)',
                                                        border: selectedZoneId === z.id ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.08)',
                                                        borderLeft: `4px solid ${z.color || '#10b981'}`,
                                                        borderRadius: '10px',
                                                        padding: '0.7rem',
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                                        <strong style={{ fontSize: '0.84rem', color: '#f8fafc' }}>
                                                            {z.emoji || '💊'} {z.name}
                                                        </strong>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); openEditZoneModal(z); }}
                                                            style={{
                                                                background: 'rgba(56, 189, 248, 0.14)',
                                                                border: '1px solid rgba(56, 189, 248, 0.35)',
                                                                color: '#7dd3fc',
                                                                borderRadius: '6px',
                                                                padding: '2px 7px',
                                                                fontSize: '0.68rem',
                                                                fontWeight: 700,
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            {isGU ? '✏️ Editar' : '🔗 Ligar'}
                                                        </button>
                                                    </div>

                                                    {z.description && (
                                                        <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: '3px' }}>{z.description}</div>
                                                    )}

                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                                        {zDrugs.map(d => (
                                                            <span key={d.id} style={{ fontSize: '0.66rem', padding: '2px 6px', borderRadius: '5px', background: 'rgba(16,185,129,0.18)', color: '#6ee7b7', fontWeight: 700 }}>
                                                                💊 {d.name}
                                                            </span>
                                                        ))}
                                                        {zTraffs.map(t => (
                                                            <span key={t.id} style={{ fontSize: '0.66rem', padding: '2px 6px', borderRadius: '5px', background: 'rgba(168,85,247,0.18)', color: '#d8b4fe', fontWeight: 700 }}>
                                                                🕶️ {t.alias || t.full_name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* =====================================================================
                MODAL 1: TRAFFICKER DOSSIER (CREATE / EDIT / LINK EVERYTHING)
               ===================================================================== */}
            {showTraffickerModal && (
                <div className="mac-modal-overlay" onClick={() => setShowTraffickerModal(false)} style={{ zIndex: 1200 }}>
                    <div
                        className="mac-modal-card"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: '900px', width: '96%', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
                    >
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <span className="mac-window-dot close" onClick={() => setShowTraffickerModal(false)} />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <span className="mac-modal-title">
                                {traffickerForm.id ? `🕶️ Expediente: ${traffickerForm.full_name}` : '➕ Nuevo Perfil de Narcotraficante'}
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        {/* Modal Subtabs */}
                        <div style={{ display: 'flex', gap: '6px', padding: '0.65rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.08)', background: 'rgba(0,0,0,0.2)', flexWrap: 'wrap' }}>
                            {[
                                { id: 'profile', label: '👤 Perfil, Fotos y Bandas' },
                                { id: 'assets', label: `🚗 Vehículos (${traffickerForm.vehicles.length}) y 📦 Droga Requisada (${traffickerForm.seized_drugs.length})` },
                                { id: 'links', label: `🔗 Zonas (${traffickerForm.zone_ids.length}), Incidentes (${traffickerForm.incident_ids.length}) e Interrogatorios (${traffickerForm.interrogation_ids.length})` }
                            ].map(mt => (
                                <button
                                    key={mt.id}
                                    type="button"
                                    onClick={() => setTraffickerModalTab(mt.id)}
                                    style={{
                                        background: traffickerModalTab === mt.id ? 'rgba(168, 85, 247, 0.25)' : 'rgba(255,255,255,0.04)',
                                        border: traffickerModalTab === mt.id ? '1px solid #a855f7' : '1px solid rgba(255,255,255,0.08)',
                                        color: traffickerModalTab === mt.id ? '#e9d5ff' : '#94a3b8',
                                        padding: '0.4rem 0.85rem',
                                        borderRadius: '8px',
                                        fontSize: '0.78rem',
                                        fontWeight: 700,
                                        cursor: 'pointer'
                                    }}
                                >
                                    {mt.label}
                                </button>
                            ))}
                        </div>

                        <form onSubmit={handleSaveTrafficker} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                            <div className="mac-modal-body custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '1.25rem' }}>
                                {traffickerModalTab === 'profile' && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        {/* Photo + Basic Info */}
                                        <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'center', background: 'rgba(0,0,0,0.25)', padding: '1rem', borderRadius: '12px' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                                                <div
                                                    onClick={() => traffickerForm.photo_url && setLightboxUrl(traffickerForm.photo_url)}
                                                    style={{
                                                        width: '92px', height: '92px', borderRadius: '14px',
                                                        background: '#1e293b', border: '2px solid rgba(168, 85, 247, 0.45)',
                                                        overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        fontSize: '2.2rem', cursor: traffickerForm.photo_url ? 'zoom-in' : 'default'
                                                    }}
                                                >
                                                    {traffickerForm.photo_url ? (
                                                        <img src={traffickerForm.photo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    ) : (
                                                        <span>🕶️</span>
                                                    )}
                                                </div>
                                                <label style={{ fontSize: '0.74rem', color: '#c084fc', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
                                                    📷 Subir Foto
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadTraffickerPhoto(e.target.files[0], false)} />
                                                </label>
                                            </div>

                                            <div style={{ flex: 1, minWidth: '250px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                                                <div>
                                                    <label className="mac-form-label">Nombre Completo *</label>
                                                    <input className="mac-input" required value={traffickerForm.full_name} onChange={e => setTraffickerForm({ ...traffickerForm, full_name: e.target.value })} placeholder="Ej: Mateo Mendoza" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Alias / Apodo</label>
                                                    <input className="mac-input" value={traffickerForm.alias} onChange={e => setTraffickerForm({ ...traffickerForm, alias: e.target.value })} placeholder="Ej: El Flaco" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">ID / DNI</label>
                                                    <input className="mac-input" value={traffickerForm.citizen_id} onChange={e => setTraffickerForm({ ...traffickerForm, citizen_id: e.target.value })} placeholder="Ej: L175B97K" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Teléfono</label>
                                                    <input className="mac-input" value={traffickerForm.phone} onChange={e => setTraffickerForm({ ...traffickerForm, phone: e.target.value })} placeholder="Ej: 555-0192" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Estado</label>
                                                    <select className="mac-select" value={traffickerForm.status} onChange={e => setTraffickerForm({ ...traffickerForm, status: e.target.value })}>
                                                        <option value="Activo">Activo</option>
                                                        <option value="En Búsqueda">En Búsqueda</option>
                                                        <option value="Detenido">Detenido</option>
                                                        <option value="Inactivo">Inactivo</option>
                                                        <option value="Fallecido">Fallecido</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Nivel de Amenaza</label>
                                                    <select className="mac-select" value={traffickerForm.threat_level} onChange={e => setTraffickerForm({ ...traffickerForm, threat_level: e.target.value })}>
                                                        <option value="Bajo">Bajo</option>
                                                        <option value="Medio">Medio</option>
                                                        <option value="Alto">Alto</option>
                                                        <option value="Crítico">Crítico</option>
                                                    </select>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Gallery Photos */}
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                                <label className="mac-form-label" style={{ margin: 0 }}>📸 Galería / Fotos de Vigilancia</label>
                                                <label style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 700, cursor: 'pointer' }}>
                                                    + Añadir Foto
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadTraffickerPhoto(e.target.files[0], true)} />
                                                </label>
                                            </div>
                                            {traffickerForm.gallery_photos.length > 0 && (
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                                    {traffickerForm.gallery_photos.map((url, idx) => (
                                                        <div key={idx} style={{ position: 'relative', width: '82px', height: '82px', borderRadius: '8px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.15)' }}>
                                                            <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(url)} />
                                                            <button
                                                                type="button"
                                                                onClick={() => setTraffickerForm(prev => ({ ...prev, gallery_photos: prev.gallery_photos.filter((_, i) => i !== idx) }))}
                                                                style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.75)', color: '#f87171', border: 'none', borderRadius: '4px', fontSize: '0.65rem', cursor: 'pointer', padding: '1px 4px' }}
                                                            >
                                                                ✕
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Linked Criminal Groups */}
                                        <div>
                                            <label className="mac-form-label">🏴 Grupos Criminales / Bandas Ligadas</label>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.25)', padding: '0.75rem', borderRadius: '10px', maxHeight: '140px', overflowY: 'auto' }}>
                                                {gangs.length === 0 ? (
                                                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No hay grupos criminales activos en la carpeta actual.</span>
                                                ) : (
                                                    gangs.map(g => {
                                                        const gId = g.id || g.gang_id;
                                                        const selected = traffickerForm.gang_ids.includes(gId);
                                                        return (
                                                            <button
                                                                key={gId}
                                                                type="button"
                                                                onClick={() => toggleIdInTrafficker('gang_ids', gId)}
                                                                style={{
                                                                    padding: '4px 10px',
                                                                    borderRadius: '8px',
                                                                    fontSize: '0.76rem',
                                                                    fontWeight: 700,
                                                                    cursor: 'pointer',
                                                                    background: selected ? 'rgba(16, 185, 129, 0.22)' : 'rgba(255,255,255,0.04)',
                                                                    border: selected ? `1px solid ${g.color || '#10b981'}` : '1px solid rgba(255,255,255,0.1)',
                                                                    color: selected ? '#fff' : '#94a3b8',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '5px'
                                                                }}
                                                            >
                                                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: g.color || '#ef4444' }} />
                                                                {g.name} {selected ? '✓' : ''}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>

                                        {/* Notes */}
                                        <div>
                                            <label className="mac-form-label">📝 Notas de Inteligencia / Modus Operandi</label>
                                            <textarea
                                                className="mac-input"
                                                rows={3}
                                                value={traffickerForm.notes}
                                                onChange={e => setTraffickerForm({ ...traffickerForm, notes: e.target.value })}
                                                placeholder="Puntos habituales, contactos, propiedades, historial de narcotráfico..."
                                            />
                                        </div>
                                    </div>
                                )}

                                {traffickerModalTab === 'assets' && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                        {/* Vehicles Section */}
                                        <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '12px', padding: '1rem', border: '1px solid rgba(255,255,255,0.08)' }}>
                                            <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', color: '#60a5fa' }}>🚗 Vehículos del Narcotraficante</h4>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem', marginBottom: '0.65rem' }}>
                                                <input className="mac-input" placeholder="Modelo (ej: Sultan RS)" value={newVehicle.model} onChange={e => setNewVehicle({ ...newVehicle, model: e.target.value })} />
                                                <input className="mac-input" placeholder="Matrícula" value={newVehicle.plate} onChange={e => setNewVehicle({ ...newVehicle, plate: e.target.value })} />
                                                <input className="mac-input" placeholder="Color" value={newVehicle.color} onChange={e => setNewVehicle({ ...newVehicle, color: e.target.value })} />
                                                <input className="mac-input" placeholder="Notas" value={newVehicle.notes} onChange={e => setNewVehicle({ ...newVehicle, notes: e.target.value })} />
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                                <label style={{ fontSize: '0.74rem', color: '#94a3b8', cursor: 'pointer' }}>
                                                    📷 {newVehicle.image_url ? 'Foto lista ✓' : 'Adjuntar foto vehículo'}
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadVehiclePhoto(e.target.files[0])} />
                                                </label>
                                                <button type="button" className="mac-btn mac-btn-primary" onClick={handleAddVehicle} style={{ padding: '0.35rem 0.9rem', fontSize: '0.78rem' }}>
                                                    + Añadir Vehículo
                                                </button>
                                            </div>

                                            {traffickerForm.vehicles.length > 0 && (
                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '0.6rem' }}>
                                                    {traffickerForm.vehicles.map((v, idx) => (
                                                        <div key={v.id || idx} style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '0.6rem', display: 'flex', gap: '8px', alignItems: 'center' }}>
                                                            {v.image_url && (
                                                                <img src={v.image_url} alt="" style={{ width: '44px', height: '44px', borderRadius: '6px', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(v.image_url)} />
                                                            )}
                                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                                <div style={{ fontWeight: 800, fontSize: '0.8rem', color: '#fff' }}>{v.model || 'Vehículo'}</div>
                                                                <div style={{ fontSize: '0.72rem', color: '#60a5fa', fontFamily: 'monospace' }}>{v.plate || 'SIN MATRÍCULA'} {v.color ? `• ${v.color}` : ''}</div>
                                                                {v.notes && <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{v.notes}</div>}
                                                            </div>
                                                            <button type="button" onClick={() => setTraffickerForm(prev => ({ ...prev, vehicles: prev.vehicles.filter((_, i) => i !== idx) }))} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}>✕</button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Seized Drugs Section */}
                                        <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '12px', padding: '1rem', border: '1px solid rgba(245,158,11,0.25)' }}>
                                            <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', color: '#fbbf24' }}>📦 Droga Requisada / Decomisos</h4>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem', marginBottom: '0.65rem' }}>
                                                <select
                                                    className="mac-select"
                                                    value={newSeizure.drug_id}
                                                    onChange={e => setNewSeizure({ ...newSeizure, drug_id: e.target.value })}
                                                >
                                                    <option value="">-- Elegir droga registrada --</option>
                                                    {drugs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                                </select>
                                                {!newSeizure.drug_id && (
                                                    <input className="mac-input" placeholder="O escribir sustancia..." value={newSeizure.drug_name} onChange={e => setNewSeizure({ ...newSeizure, drug_name: e.target.value })} />
                                                )}
                                                <input className="mac-input" placeholder="Cantidad (ej: 500)" value={newSeizure.quantity} onChange={e => setNewSeizure({ ...newSeizure, quantity: e.target.value })} />
                                                <select className="mac-select" value={newSeizure.unit} onChange={e => setNewSeizure({ ...newSeizure, unit: e.target.value })}>
                                                    <option value="gramos">gramos</option>
                                                    <option value="kilos">kilos</option>
                                                    <option value="dosis / pastillas">dosis / pastillas</option>
                                                    <option value="plantas">plantas</option>
                                                    <option value="bolsas / fardos">bolsas / fardos</option>
                                                </select>
                                                <input className="mac-input" type="date" value={newSeizure.date} onChange={e => setNewSeizure({ ...newSeizure, date: e.target.value })} />
                                                <input className="mac-input" placeholder="Valor est. ($)" value={newSeizure.value_est} onChange={e => setNewSeizure({ ...newSeizure, value_est: e.target.value })} />
                                            </div>
                                            <input className="mac-input" style={{ width: '100%', marginBottom: '0.6rem' }} placeholder="Observaciones del decomiso (lugar, circunstancias)..." value={newSeizure.notes} onChange={e => setNewSeizure({ ...newSeizure, notes: e.target.value })} />
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                                <label style={{ fontSize: '0.74rem', color: '#94a3b8', cursor: 'pointer' }}>
                                                    📷 {newSeizure.photo_url ? 'Foto evidencia lista ✓' : 'Adjuntar foto del decomiso'}
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadSeizurePhoto(e.target.files[0])} />
                                                </label>
                                                <button type="button" className="mac-btn mac-btn-primary" onClick={handleAddSeizure} style={{ background: '#d97706', border: 'none', padding: '0.35rem 0.9rem', fontSize: '0.78rem' }}>
                                                    + Registrar Decomiso
                                                </button>
                                            </div>

                                            {traffickerForm.seized_drugs.length > 0 && (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                    {traffickerForm.seized_drugs.map((s, idx) => (
                                                        <div key={s.id || idx} style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '8px', padding: '0.6rem', display: 'flex', gap: '10px', alignItems: 'center' }}>
                                                            {s.photo_url && (
                                                                <img src={s.photo_url} alt="" style={{ width: '48px', height: '48px', borderRadius: '6px', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(s.photo_url)} />
                                                            )}
                                                            <div style={{ flex: 1 }}>
                                                                <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#fde68a' }}>
                                                                    💊 {s.drug_name} — {s.quantity} {s.unit}
                                                                </div>
                                                                <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                                                                    📅 {s.date || 'S/F'} {s.value_est ? `• 💵 Valor est.: ${s.value_est}` : ''}
                                                                </div>
                                                                {s.notes && <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: '2px' }}>{s.notes}</div>}
                                                            </div>
                                                            <button type="button" onClick={() => setTraffickerForm(prev => ({ ...prev, seized_drugs: prev.seized_drugs.filter((_, i) => i !== idx) }))} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}>✕</button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {traffickerModalTab === 'links' && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                                        {/* Zonas de Narcóticos donde vende */}
                                        <div>
                                            <label className="mac-form-label">🗺️ Zonas de Narcóticos donde opera / vende</label>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.25)', padding: '0.75rem', borderRadius: '10px', maxHeight: '130px', overflowY: 'auto' }}>
                                                {narcoticsZones.length === 0 ? (
                                                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No hay zonas de narcóticos creadas todavía en el mapa.</span>
                                                ) : (
                                                    narcoticsZones.map(z => {
                                                        const selected = traffickerForm.zone_ids.includes(z.id);
                                                        return (
                                                            <button
                                                                key={z.id}
                                                                type="button"
                                                                onClick={() => toggleIdInTrafficker('zone_ids', z.id)}
                                                                style={{
                                                                    padding: '4px 10px',
                                                                    borderRadius: '8px',
                                                                    fontSize: '0.76rem',
                                                                    fontWeight: 700,
                                                                    cursor: 'pointer',
                                                                    background: selected ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255,255,255,0.04)',
                                                                    border: selected ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                                                                    color: selected ? '#a7f3d0' : '#94a3b8'
                                                                }}
                                                            >
                                                                {z.emoji || '📍'} {z.name} {selected ? '✓' : ''}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>

                                        {/* Linked Incidents */}
                                        <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '12px', padding: '0.9rem', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem', gap: '8px', flexWrap: 'wrap' }}>
                                                <label className="mac-form-label" style={{ margin: 0, color: '#38bdf8' }}>⚡ Incidentes Ligados ({traffickerForm.incident_ids.length})</label>
                                                <input
                                                    type="text"
                                                    className="mac-input"
                                                    placeholder="🔍 Buscar incidente por título o #..."
                                                    value={incidentSearchQuery}
                                                    onChange={e => setIncidentSearchQuery(e.target.value)}
                                                    style={{ maxWidth: '280px', fontSize: '0.76rem', padding: '0.3rem 0.6rem' }}
                                                />
                                            </div>
                                            <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }} className="custom-scrollbar">
                                                {filteredIncidentsPicker.map(inc => {
                                                    const incId = inc.id || inc.record_id;
                                                    const checked = traffickerForm.incident_ids.includes(incId);
                                                    return (
                                                        <div
                                                            key={incId}
                                                            onClick={() => toggleIdInTrafficker('incident_ids', incId)}
                                                            style={{
                                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                                                                padding: '6px 9px', borderRadius: '7px', cursor: 'pointer',
                                                                background: checked ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255,255,255,0.03)',
                                                                border: checked ? '1px solid rgba(56, 189, 248, 0.45)' : '1px solid rgba(255,255,255,0.06)',
                                                                fontSize: '0.78rem'
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                                                <input type="checkbox" checked={checked} readOnly style={{ pointerEvents: 'none' }} />
                                                                <span style={{ fontWeight: 700, color: '#f1f5f9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                    {inc.tablet_incident_number || inc.tablet_number ? `[#${inc.tablet_incident_number || inc.tablet_number}] ` : ''}{inc.title}
                                                                </span>
                                                            </div>
                                                            {checked && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => { e.stopPropagation(); navigate(`/incidents?incident_id=${incId}`); }}
                                                                    style={{ background: 'rgba(56,189,248,0.2)', border: 'none', color: '#7dd3fc', borderRadius: '5px', padding: '2px 7px', fontSize: '0.7rem', cursor: 'pointer', flexShrink: 0 }}
                                                                >
                                                                    Abrir ↗
                                                                </button>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Linked Interrogations */}
                                        <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '12px', padding: '0.9rem', border: '1px solid rgba(168, 85, 247, 0.25)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem', gap: '8px', flexWrap: 'wrap' }}>
                                                <label className="mac-form-label" style={{ margin: 0, color: '#c084fc' }}>🎙️ Interrogatorios Ligados ({traffickerForm.interrogation_ids.length})</label>
                                                <input
                                                    type="text"
                                                    className="mac-input"
                                                    placeholder="🔍 Buscar interrogatorio o sujeto..."
                                                    value={interrogationSearchQuery}
                                                    onChange={e => setInterrogationSearchQuery(e.target.value)}
                                                    style={{ maxWidth: '280px', fontSize: '0.76rem', padding: '0.3rem 0.6rem' }}
                                                />
                                            </div>
                                            <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }} className="custom-scrollbar">
                                                {filteredInterrogationsPicker.map(it => {
                                                    const checked = traffickerForm.interrogation_ids.includes(it.id);
                                                    return (
                                                        <div
                                                            key={it.id}
                                                            onClick={() => toggleIdInTrafficker('interrogation_ids', it.id)}
                                                            style={{
                                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                                                                padding: '6px 9px', borderRadius: '7px', cursor: 'pointer',
                                                                background: checked ? 'rgba(168, 85, 247, 0.18)' : 'rgba(255,255,255,0.03)',
                                                                border: checked ? '1px solid rgba(168, 85, 247, 0.45)' : '1px solid rgba(255,255,255,0.06)',
                                                                fontSize: '0.78rem'
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                                                <input type="checkbox" checked={checked} readOnly style={{ pointerEvents: 'none' }} />
                                                                <span style={{ fontWeight: 700, color: '#f1f5f9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                    {it.interrogation_date ? `[${it.interrogation_date}] ` : ''}{it.title} {it.subjects ? `(${it.subjects})` : ''}
                                                                </span>
                                                            </div>
                                                            {checked && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => { e.stopPropagation(); navigate(`/interrogations?id=${it.id}`); }}
                                                                    style={{ background: 'rgba(168,85,247,0.2)', border: 'none', color: '#e9d5ff', borderRadius: '5px', padding: '2px 7px', fontSize: '0.7rem', cursor: 'pointer', flexShrink: 0 }}
                                                                >
                                                                    Abrir ↗
                                                                </button>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="mac-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', padding: '0.9rem 1.25rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                                <button type="button" className="mac-btn mac-btn-secondary" onClick={() => setShowTraffickerModal(false)}>Cancelar</button>
                                <button type="submit" className="mac-btn mac-btn-primary" disabled={savingTrafficker} style={{ background: '#9333ea', border: 'none' }}>
                                    {savingTrafficker ? 'Guardando...' : '💾 Guardar Perfil'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* =====================================================================
                MODAL 2: DRUG INTELLIGENCE / TRACKING (CREATE / EDIT)
               ===================================================================== */}
            {showDrugModal && (
                <div className="mac-modal-overlay" onClick={() => setShowDrugModal(false)} style={{ zIndex: 1200 }}>
                    <div className="mac-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '820px', width: '96%', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <span className="mac-window-dot close" onClick={() => setShowDrugModal(false)} />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <span className="mac-modal-title">
                                {drugForm.id ? `🧪 Ficha de Sustancia: ${drugForm.name}` : '➕ Registrar Nueva Droga / Rastreo'}
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        <form onSubmit={handleSaveDrug} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                            <div className="mac-modal-body custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                                    <div>
                                        <label className="mac-form-label">Nombre de la Droga *</label>
                                        <input className="mac-input" required value={drugForm.name} onChange={e => setDrugForm({ ...drugForm, name: e.target.value })} placeholder="Ej: Metanfetamina Azul" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label">Nombre Callejero / Alias</label>
                                        <input className="mac-input" value={drugForm.street_name} onChange={e => setDrugForm({ ...drugForm, street_name: e.target.value })} placeholder="Ej: Cristal / Ice" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label">Categoría</label>
                                        <select className="mac-select" value={drugForm.category} onChange={e => setDrugForm({ ...drugForm, category: e.target.value })}>
                                            {DRUG_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mac-form-label">Nivel de Peligro</label>
                                        <select className="mac-select" value={drugForm.danger_level} onChange={e => setDrugForm({ ...drugForm, danger_level: e.target.value })}>
                                            <option value="Bajo">Bajo</option>
                                            <option value="Medio">Medio</option>
                                            <option value="Alto">Alto</option>
                                            <option value="Extremo">Extremo</option>
                                        </select>
                                    </div>
                                </div>

                                {/* Prices & Costs */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '0.9rem', borderRadius: '12px' }}>
                                    <div>
                                        <label className="mac-form-label" style={{ color: '#6ee7b7' }}>💵 Precio de Venta en Calle</label>
                                        <input className="mac-input" value={drugForm.street_price} onChange={e => setDrugForm({ ...drugForm, street_price: e.target.value })} placeholder="Ej: $120 - $180 / gramo" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label" style={{ color: '#93c5fd' }}>📦 Precio al por Mayor / Fardo</label>
                                        <input className="mac-input" value={drugForm.wholesale_price} onChange={e => setDrugForm({ ...drugForm, wholesale_price: e.target.value })} placeholder="Ej: $45,000 / kilo" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label" style={{ color: '#fcd34d' }}>🌱 Coste de Cultivo / Elaboración</label>
                                        <input className="mac-input" value={drugForm.cultivation_cost} onChange={e => setDrugForm({ ...drugForm, cultivation_cost: e.target.value })} placeholder="Ej: $30 semilla + fertilizante" />
                                    </div>
                                </div>

                                <div>
                                    <label className="mac-form-label">⚗️ Cómo se Cultiva / Elabora (Ingredientes, proceso, tiempos)</label>
                                    <textarea className="mac-input" rows={3} value={drugForm.cultivation_method} onChange={e => setDrugForm({ ...drugForm, cultivation_method: e.target.value })} placeholder="Describe el cultivo, laboratorio necesario, químicos o precursores utilizados..." />
                                </div>

                                <div>
                                    <label className="mac-form-label">🧬 Efectos, Apariencia, Empaquetado y Pureza</label>
                                    <textarea className="mac-input" rows={2} value={drugForm.effects_notes} onChange={e => setDrugForm({ ...drugForm, effects_notes: e.target.value })} placeholder="Color, textura, tipo de bolsas/sellos, efectos en consumidores..." />
                                </div>

                                <div>
                                    <label className="mac-form-label">📝 Información Adicional / Inteligencia General</label>
                                    <textarea className="mac-input" rows={2} value={drugForm.general_info} onChange={e => setDrugForm({ ...drugForm, general_info: e.target.value })} placeholder="Cualquier dato extra de interés para Narcóticos..." />
                                </div>

                                {/* Zones where sold */}
                                <div>
                                    <label className="mac-form-label">🗺️ Zonas del Mapa donde se vende esta droga</label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.25)', padding: '0.75rem', borderRadius: '10px', maxHeight: '130px', overflowY: 'auto' }}>
                                        {narcoticsZones.length === 0 ? (
                                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No hay zonas de narcóticos creadas todavía.</span>
                                        ) : (
                                            narcoticsZones.map(z => {
                                                const selected = (drugForm.zone_ids || []).includes(z.id);
                                                return (
                                                    <button
                                                        key={z.id}
                                                        type="button"
                                                        onClick={() => setDrugForm(prev => ({
                                                            ...prev,
                                                            zone_ids: selected ? prev.zone_ids.filter(id => id !== z.id) : [...prev.zone_ids, z.id]
                                                        }))}
                                                        style={{
                                                            padding: '4px 10px', borderRadius: '8px', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                                                            background: selected ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255,255,255,0.04)',
                                                            border: selected ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
                                                            color: selected ? '#e0f2fe' : '#94a3b8'
                                                        }}
                                                    >
                                                        {z.emoji || '📍'} {z.name} {selected ? '✓' : ''}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {/* Photos Gallery */}
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                        <label className="mac-form-label" style={{ margin: 0 }}>📷 Fotos / Evidencias de la Sustancia</label>
                                        <label style={{ fontSize: '0.76rem', color: '#34d399', fontWeight: 800, cursor: 'pointer' }}>
                                            + Subir Fotos
                                            <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => handleUploadDrugPhoto(e.target.files)} />
                                        </label>
                                    </div>
                                    {drugForm.photos.length > 0 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                            {drugForm.photos.map((url, idx) => (
                                                <div key={idx} style={{ position: 'relative', width: '88px', height: '88px', borderRadius: '8px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.15)' }}>
                                                    <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(url)} />
                                                    <button
                                                        type="button"
                                                        onClick={() => setDrugForm(prev => ({ ...prev, photos: prev.photos.filter((_, i) => i !== idx) }))}
                                                        style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.75)', color: '#f87171', border: 'none', borderRadius: '4px', fontSize: '0.65rem', cursor: 'pointer', padding: '1px 4px' }}
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="mac-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', padding: '0.9rem 1.25rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                                <button type="button" className="mac-btn mac-btn-secondary" onClick={() => setShowDrugModal(false)}>Cancelar</button>
                                <button type="submit" className="mac-btn mac-btn-primary" disabled={savingDrug} style={{ background: '#059669', border: 'none' }}>
                                    {savingDrug ? 'Guardando...' : '💾 Guardar Sustancia'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* =====================================================================
                MODAL 3: NARCOTICS ZONE CREATE / EDIT & LINK DRUGS/TRAFFICKERS
               ===================================================================== */}
            {showZoneModal && (
                <div className="mac-modal-overlay" onClick={() => setShowZoneModal(false)} style={{ zIndex: 1300 }}>
                    <div className="mac-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px', width: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <span className="mac-window-dot close" onClick={() => setShowZoneModal(false)} />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <span className="mac-modal-title">
                                {editingZoneId ? '💊 Editar Zona y Enlaces de Narcóticos' : '➕ Nueva Zona de Narcóticos (Gang Unit)'}
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        <form onSubmit={handleSaveZoneModal} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                            <div className="mac-modal-body custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '3fr 1fr', gap: '0.6rem' }}>
                                    <div>
                                        <label className="mac-form-label">Nombre de la Zona *</label>
                                        <input className="mac-input" required disabled={!isGU && Boolean(editingZoneId)} value={zoneForm.name} onChange={e => setZoneForm({ ...zoneForm, name: e.target.value })} placeholder="Ej: Punto de Venta Vespucci Beach" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label">Icono</label>
                                        <input className="mac-input" disabled={!isGU && Boolean(editingZoneId)} value={zoneForm.emoji} onChange={e => setZoneForm({ ...zoneForm, emoji: e.target.value })} style={{ textAlign: 'center' }} />
                                    </div>
                                </div>

                                {isGU && (
                                    <>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                            {NARCOTICS_EMOJIS.map(em => (
                                                <button key={em} type="button" onClick={() => setZoneForm({ ...zoneForm, emoji: em })} style={{ padding: '4px 8px', borderRadius: '6px', background: zoneForm.emoji === em ? 'rgba(16,185,129,0.25)' : 'rgba(255,255,255,0.05)', border: zoneForm.emoji === em ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.1)', cursor: 'pointer' }}>
                                                    {em}
                                                </button>
                                            ))}
                                            <div style={{ display: 'flex', gap: '4px', marginLeft: 'auto', alignItems: 'center' }}>
                                                {ZONE_COLOR_PRESETS.map(hex => (
                                                    <button key={hex} type="button" onClick={() => setZoneForm({ ...zoneForm, color: hex })} style={{ width: '20px', height: '20px', borderRadius: '50%', background: hex, border: zoneForm.color === hex ? '2px solid #fff' : 'none', cursor: 'pointer' }} />
                                                ))}
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mac-form-label">Descripción / Notas</label>
                                            <textarea className="mac-input" rows={2} value={zoneForm.description} onChange={e => setZoneForm({ ...zoneForm, description: e.target.value })} placeholder="Horarios, vendedores habituales, vigilantes..." />
                                        </div>

                                        <div>
                                            <label className="mac-form-label">Banda que controla la zona (Opcional)</label>
                                            <select className="mac-select" value={zoneForm.gang_id} onChange={e => setZoneForm({ ...zoneForm, gang_id: e.target.value })}>
                                                <option value="">-- Ninguna --</option>
                                                {gangs.map(g => <option key={g.id || g.gang_id} value={g.id || g.gang_id}>{g.name}</option>)}
                                            </select>
                                        </div>
                                    </>
                                )}

                                {/* Link Drugs */}
                                <div>
                                    <label className="mac-form-label" style={{ color: '#6ee7b7' }}>💊 Drogas que se venden en esta zona</label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.25)', padding: '0.7rem', borderRadius: '10px', maxHeight: '130px', overflowY: 'auto' }}>
                                        {drugs.length === 0 ? (
                                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Registra drogas en la pestaña "Rastreo de Drogas" primero.</span>
                                        ) : (
                                            drugs.map(d => {
                                                const sel = zoneForm.drug_ids.includes(d.id);
                                                return (
                                                    <button
                                                        key={d.id}
                                                        type="button"
                                                        onClick={() => setZoneForm(prev => ({ ...prev, drug_ids: sel ? prev.drug_ids.filter(x => x !== d.id) : [...prev.drug_ids, d.id] }))}
                                                        style={{
                                                            padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer',
                                                            background: sel ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255,255,255,0.04)',
                                                            border: sel ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                                                            color: sel ? '#a7f3d0' : '#94a3b8'
                                                        }}
                                                    >
                                                        💊 {d.name} {sel ? '✓' : ''}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {/* Link Traffickers */}
                                <div>
                                    <label className="mac-form-label" style={{ color: '#d8b4fe' }}>🕶️ Narcotraficantes que operan / venden aquí</label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.25)', padding: '0.7rem', borderRadius: '10px', maxHeight: '140px', overflowY: 'auto' }}>
                                        {traffickers.length === 0 ? (
                                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Registra narcotraficantes en la pestaña de Perfiles primero.</span>
                                        ) : (
                                            traffickers.map(t => {
                                                const sel = zoneForm.trafficker_ids.includes(t.id);
                                                return (
                                                    <button
                                                        key={t.id}
                                                        type="button"
                                                        onClick={() => setZoneForm(prev => ({ ...prev, trafficker_ids: sel ? prev.trafficker_ids.filter(x => x !== t.id) : [...prev.trafficker_ids, t.id] }))}
                                                        style={{
                                                            padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer',
                                                            background: sel ? 'rgba(168, 85, 247, 0.25)' : 'rgba(255,255,255,0.04)',
                                                            border: sel ? '1px solid #a855f7' : '1px solid rgba(255,255,255,0.1)',
                                                            color: sel ? '#e9d5ff' : '#94a3b8'
                                                        }}
                                                    >
                                                        🕶️ {t.full_name}{t.alias ? ` "${t.alias}"` : ''} {sel ? '✓' : ''}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="mac-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', padding: '0.9rem 1.15rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                                <button type="button" className="mac-btn mac-btn-secondary" onClick={() => setShowZoneModal(false)}>Cancelar</button>
                                <button type="submit" className="mac-btn mac-btn-primary" disabled={savingZone} style={{ background: '#059669', border: 'none' }}>
                                    {savingZone ? 'Guardando...' : '💾 Guardar Zona'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* IMAGE LIGHTBOX */}
            {lightboxUrl && (
                <div
                    onClick={() => setLightboxUrl(null)}
                    style={{
                        position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.88)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', cursor: 'zoom-out'
                    }}
                >
                    <img src={lightboxUrl} alt="Vista ampliada" style={{ maxWidth: '92vw', maxHeight: '90vh', borderRadius: '12px', boxShadow: '0 25px 60px rgba(0,0,0,0.8)' }} />
                </div>
            )}
        </div>
    );
}
