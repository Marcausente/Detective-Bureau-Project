import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
    FlaskConical,
    Users,
    User,
    MapPin,
    Map as MapIcon,
    Car,
    Package,
    Search,
    Plus,
    Trash2,
    Edit3,
    Camera,
    ExternalLink,
    ShieldAlert,
    DollarSign,
    Sprout,
    Mic,
    Zap,
    Check,
    X,
    Layers,
    FileText,
    Lock,
    Undo2,
    Save,
    Tag,
    Phone,
    CreditCard,
    Calendar,
    Activity,
    Image as ImageIcon,
    Crosshair
} from 'lucide-react';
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

// Apple System Colors palette
const APPLE_GLASS = {
    surface: 'rgba(28, 28, 32, 0.72)',
    surfaceElevated: 'rgba(38, 38, 44, 0.78)',
    surfaceSubtle: 'rgba(255, 255, 255, 0.04)',
    border: 'rgba(255, 255, 255, 0.1)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    shadow: '0 20px 50px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.07)',
    blur: 'blur(28px) saturate(180%)',
    blue: '#0A84FF',
    green: '#30D158',
    amber: '#FF9F0A',
    red: '#FF453A',
    purple: '#BF5AF2',
    cyan: '#64D2FF',
    muted: '#8E8E93',
    secondary: '#AEAEB2'
};

const DANGER_COLORS = {
    Bajo: { bg: 'rgba(48, 209, 88, 0.14)', border: 'rgba(48, 209, 88, 0.35)', text: '#30D158' },
    Medio: { bg: 'rgba(255, 159, 10, 0.14)', border: 'rgba(255, 159, 10, 0.35)', text: '#FF9F0A' },
    Alto: { bg: 'rgba(255, 105, 97, 0.16)', border: 'rgba(255, 105, 97, 0.4)', text: '#FF6961' },
    Extremo: { bg: 'rgba(255, 69, 58, 0.18)', border: 'rgba(255, 69, 58, 0.45)', text: '#FF453A' },
    Crítico: { bg: 'rgba(255, 69, 58, 0.18)', border: 'rgba(255, 69, 58, 0.45)', text: '#FF453A' }
};

const STATUS_COLORS = {
    Activo: { bg: 'rgba(48, 209, 88, 0.14)', border: 'rgba(48, 209, 88, 0.35)', text: '#30D158' },
    'En Búsqueda': { bg: 'rgba(255, 69, 58, 0.16)', border: 'rgba(255, 69, 58, 0.4)', text: '#FF453A' },
    Detenido: { bg: 'rgba(10, 132, 255, 0.16)', border: 'rgba(10, 132, 255, 0.4)', text: '#64D2FF' },
    Inactivo: { bg: 'rgba(142, 142, 147, 0.16)', border: 'rgba(142, 142, 147, 0.35)', text: '#AEAEB2' },
    Fallecido: { bg: 'rgba(99, 99, 102, 0.2)', border: 'rgba(99, 99, 102, 0.4)', text: '#8E8E93' },
    Activa: { bg: 'rgba(48, 209, 88, 0.14)', border: 'rgba(48, 209, 88, 0.35)', text: '#30D158' },
    'En Investigación': { bg: 'rgba(255, 159, 10, 0.14)', border: 'rgba(255, 159, 10, 0.35)', text: '#FF9F0A' },
    Erradicada: { bg: 'rgba(99, 99, 102, 0.2)', border: 'rgba(99, 99, 102, 0.4)', text: '#8E8E93' }
};

const ZONE_COLOR_PRESETS = [
    { name: 'Esmeralda', hex: '#30D158' },
    { name: 'Cian', hex: '#64D2FF' },
    { name: 'Azul', hex: '#0A84FF' },
    { name: 'Púrpura', hex: '#BF5AF2' },
    { name: 'Ámbar', hex: '#FF9F0A' },
    { name: 'Carmesí', hex: '#FF453A' }
];

// Clean inline SVGs for Leaflet HTML popups (no emojis)
const POPUP_SVG = {
    pill: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v6l-5 8a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-8V3"/><path d="M7.5 14h9"/></svg>',
    user: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    shield: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>'
};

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
        color: '#30D158',
        emoji: '',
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
            const color = zone.color || APPLE_GLASS.green;

            const poly = L.polygon(zone.coordinates, {
                color,
                weight: 2.5,
                dashArray: zone.is_surveillance ? '6, 8' : null,
                fillColor: color,
                fillOpacity: 0.28,
                className: 'tactical-zone-polygon'
            });

            const zDrugs = Array.isArray(zone.narcotics_drugs) ? zone.narcotics_drugs : [];
            const zTraffickers = Array.isArray(zone.narcotics_traffickers) ? zone.narcotics_traffickers : [];

            const drugBadges = zDrugs.map(d => `<span class="tactical-badge" style="gap:4px;background:rgba(48,209,88,0.18);border:1px solid rgba(48,209,88,0.45);color:#30D158;">${POPUP_SVG.pill}${d.name}</span>`).join('');
            const traffBadges = zTraffickers.map(t => `<span class="tactical-badge" style="gap:4px;background:rgba(191,90,242,0.18);border:1px solid rgba(191,90,242,0.45);color:#d8b4fe;">${POPUP_SVG.user}${t.alias ? `${t.full_name} "${t.alias}"` : t.full_name}</span>`).join('');

            const popupEl = document.createElement('div');
            popupEl.className = 'tactical-popup-container';
            popupEl.innerHTML = `
                <div class="tactical-popup-header" style="border-left: 4px solid ${color};">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <span style="color:${color};display:inline-flex;">${POPUP_SVG.pin}</span>
                        <h4 class="tactical-popup-title">${zone.name || 'Zona de Narcóticos'}</h4>
                    </div>
                    <div class="tactical-badge-group">
                        <span class="tactical-badge" style="gap:4px;background:rgba(48,209,88,0.16);border:1px solid rgba(48,209,88,0.4);color:#30D158;">${POPUP_SVG.pill}ZONA NARCÓTICOS</span>
                        ${zone.gang_name ? `<span class="tactical-badge gang-name" style="gap:4px;">${POPUP_SVG.shield}${zone.gang_name}</span>` : ''}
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
            linkBtn.textContent = isGU ? 'Editar y Vincular' : 'Vincular Drogas / Narcos';
            linkBtn.onclick = (e) => {
                e.stopPropagation();
                poly.closePopup();
                openEditZoneModal(zone);
            };
            actions.appendChild(linkBtn);

            if (isGU) {
                const delBtn = document.createElement('button');
                delBtn.className = 'tactical-popup-btn delete';
                delBtn.textContent = 'Eliminar';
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

            // Clean Apple frosted vector pin at polygon centroid
            const center = poly.getBounds().getCenter();
            const pinIcon = L.divIcon({
                className: 'tactical-map-center-emoji',
                html: `<div style="width:28px;height:28px;border-radius:50%;background:rgba(28,28,32,0.88);border:2px solid ${color};display:flex;align-items:center;justify-content:center;color:${color};box-shadow:0 4px 12px rgba(0,0,0,0.5);transform:translate(-14px,-14px);">${POPUP_SVG.pin}</div>`,
                iconSize: [0, 0]
            });
            const marker = L.marker(center, { icon: pinIcon });
            marker.on('click', () => {
                poly.openPopup();
                setSelectedZoneId(zone.id);
            });
            marker.addTo(zoneLayerRef.current);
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
                color: APPLE_GLASS.green,
                fillColor: '#ffffff',
                fillOpacity: 1,
                weight: 2
            }).bindTooltip(`Vértice ${idx + 1}`).addTo(drawLayerRef.current);
        });

        if (drawingPoints.length >= 2) {
            L.polyline(drawingPoints, { color: APPLE_GLASS.green, weight: 2.5, dashArray: '6, 6' }).addTo(drawLayerRef.current);
        }
        if (drawingPoints.length >= 3) {
            L.polygon(drawingPoints, { color: APPLE_GLASS.green, fillColor: APPLE_GLASS.green, fillOpacity: 0.22, weight: 2 }).addTo(drawLayerRef.current);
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

    const handleAddVehicle = () => {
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
            color: '#30D158',
            emoji: '',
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
            color: zone.color || '#30D158',
            emoji: zone.emoji || '',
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
                        p_emoji: zoneForm.emoji || null,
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
                                emoji: zoneForm.emoji || null,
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
                    p_emoji: zoneForm.emoji || null,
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
                            emoji: zoneForm.emoji || null,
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
        <div className="mac-dashboard-container narcotics-page" style={{ maxWidth: '1440px', padding: '1.75rem 2rem', color: '#F5F5F7' }}>
            {/* APPLE FROSTED COMMAND HEADER */}
            <div className="narcotics-command-header" style={{
                background: APPLE_GLASS.surface,
                backdropFilter: APPLE_GLASS.blur,
                WebkitBackdropFilter: APPLE_GLASS.blur,
                border: `1px solid ${APPLE_GLASS.border}`,
                borderRadius: '22px',
                padding: '1.4rem 1.75rem',
                marginBottom: '1.25rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1.25rem',
                boxShadow: APPLE_GLASS.shadow
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem' }}>
                    <div style={{
                        width: '50px',
                        height: '50px',
                        borderRadius: '14px',
                        background: 'linear-gradient(145deg, rgba(48, 209, 88, 0.24), rgba(10, 132, 255, 0.18))',
                        border: '1px solid rgba(255, 255, 255, 0.16)',
                        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 8px 20px rgba(0,0,0,0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: APPLE_GLASS.green,
                        flexShrink: 0
                    }}>
                        <FlaskConical size={24} strokeWidth={1.9} />
                    </div>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span className="mac-status-dot" style={{ backgroundColor: APPLE_GLASS.green, boxShadow: `0 0 8px ${APPLE_GLASS.green}` }} />
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: APPLE_GLASS.secondary }}>
                                Detective Bureau • Narcóticos
                            </span>
                            {isGU && (
                                <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.68rem',
                                    fontWeight: 600,
                                    color: APPLE_GLASS.amber,
                                    background: 'rgba(255, 159, 10, 0.14)',
                                    border: '1px solid rgba(255, 159, 10, 0.32)',
                                    padding: '2px 8px',
                                    borderRadius: '9999px'
                                }}>
                                    <ShieldAlert size={11} strokeWidth={2.2} />
                                    Gang Unit • Zonas habilitado
                                </span>
                            )}
                        </div>
                        <h1 style={{ margin: '0.25rem 0 0.1rem 0', fontSize: '1.65rem', fontWeight: 700, letterSpacing: '-0.025em', color: '#FFFFFF' }}>
                            Inteligencia de Narcóticos
                        </h1>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: APPLE_GLASS.muted }}>
                            Perfiles de narcotraficantes, sustancias rastreadas, decomisos, mapa de distribución e interrogatorios.
                        </p>
                    </div>
                </div>

                {/* Apple Segmented KPI Summary Strip */}
                <div className="narcotics-kpis" style={{
                    display: 'flex',
                    alignItems: 'stretch',
                    background: 'rgba(0, 0, 0, 0.32)',
                    border: `1px solid ${APPLE_GLASS.border}`,
                    borderRadius: '14px',
                    overflow: 'hidden'
                }}>
                    {[
                        { label: 'Objetivos', value: traffickers.length, icon: Users, color: APPLE_GLASS.purple },
                        { label: 'Sustancias', value: drugs.length, icon: FlaskConical, color: APPLE_GLASS.green },
                        { label: 'Zonas', value: narcoticsZones.length, icon: MapPin, color: APPLE_GLASS.cyan },
                        { label: 'Decomisos', value: totalSeizuresCount, icon: Package, color: APPLE_GLASS.amber }
                    ].map((stat, idx) => {
                        const Icon = stat.icon;
                        return (
                            <div
                                key={stat.label}
                                style={{
                                    padding: '0.6rem 1.05rem',
                                    minWidth: '96px',
                                    borderLeft: idx > 0 ? `1px solid ${APPLE_GLASS.border}` : 'none',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'center'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.68rem', fontWeight: 600, color: APPLE_GLASS.muted }}>
                                    <Icon size={12} color={stat.color} strokeWidth={2.2} />
                                    <span>{stat.label}</span>
                                </div>
                                <div style={{ fontSize: '1.22rem', fontWeight: 700, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums', marginTop: '2px' }}>
                                    {stat.value}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* APPLE SEGMENTED CONTROL TABS */}
            <div className="narcotics-toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '1.25rem' }}>
                <div className="mac-doc-tabs">
                    {[
                        { id: 'traffickers', label: 'Narcotraficantes', count: traffickers.length, icon: Users },
                        { id: 'drugs', label: 'Rastreo de Drogas', count: drugs.length, icon: FlaskConical },
                        { id: 'zones', label: 'Zonas de Narcóticos', count: narcoticsZones.length, icon: MapIcon }
                    ].map(tab => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`mac-doc-tab ${active ? 'active' : ''}`}
                            >
                                <Icon size={15} strokeWidth={2} />
                                <span>{tab.label}</span>
                                <span style={{
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    padding: '1px 7px',
                                    borderRadius: '9999px',
                                    background: active ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.08)',
                                    color: active ? '#FFFFFF' : APPLE_GLASS.muted,
                                    fontVariantNumeric: 'tabular-nums'
                                }}>
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {activeTab === 'traffickers' && (
                    <button
                        type="button"
                        onClick={openCreateTrafficker}
                        className="mac-btn mac-btn-primary"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: APPLE_GLASS.blue,
                            border: '1px solid rgba(255,255,255,0.18)',
                            color: '#FFFFFF',
                            borderRadius: '11px',
                            padding: '0.55rem 1.05rem',
                            fontWeight: 600,
                            fontSize: '0.84rem',
                            boxShadow: '0 6px 18px rgba(10, 132, 255, 0.35)'
                        }}
                    >
                        <Plus size={16} strokeWidth={2.3} />
                        <span>Nuevo Narcotraficante</span>
                    </button>
                )}

                {activeTab === 'drugs' && (
                    <button
                        type="button"
                        onClick={openCreateDrug}
                        className="mac-btn mac-btn-primary"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: '#248A3D',
                            border: '1px solid rgba(255,255,255,0.18)',
                            color: '#FFFFFF',
                            borderRadius: '11px',
                            padding: '0.55rem 1.05rem',
                            fontWeight: 600,
                            fontSize: '0.84rem',
                            boxShadow: '0 6px 18px rgba(48, 209, 88, 0.28)'
                        }}
                    >
                        <Plus size={16} strokeWidth={2.3} />
                        <span>Registrar Sustancia</span>
                    </button>
                )}
            </div>

            {loading ? (
                <div className="mac-doc-empty">
                    <span className="mac-status-dot" style={{ animation: 'pulse 1s infinite', backgroundColor: APPLE_GLASS.blue, width: '10px', height: '10px', display: 'inline-block', borderRadius: '50%', marginBottom: '0.5rem' }} />
                    <div style={{ color: APPLE_GLASS.secondary, fontSize: '0.9rem' }}>Cargando inteligencia de Narcóticos...</div>
                </div>
            ) : (
                <>
                    {/* ============================================================
                        TAB 1: NARCOTRAFICANTES (PROFILES)
                       ============================================================ */}
                    {activeTab === 'traffickers' && (
                        <div>
                            {/* Frosted Search & Filter Bar */}
                            <div style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '0.65rem',
                                alignItems: 'center',
                                marginBottom: '1.25rem',
                                background: APPLE_GLASS.surface,
                                backdropFilter: APPLE_GLASS.blur,
                                WebkitBackdropFilter: APPLE_GLASS.blur,
                                padding: '0.75rem 1rem',
                                borderRadius: '16px',
                                border: `1px solid ${APPLE_GLASS.border}`
                            }}>
                                <div className="mac-input-with-icon" style={{ flex: '1 1 260px', minWidth: '220px' }}>
                                    <span className="mac-input-icon">
                                        <Search size={15} />
                                    </span>
                                    <input
                                        type="text"
                                        className="mac-form-input has-icon"
                                        placeholder="Buscar por nombre, alias, matrícula, droga o banda..."
                                        value={searchTraffickers}
                                        onChange={e => setSearchTraffickers(e.target.value)}
                                        style={{ padding: '0.5rem 0.85rem 0.5rem 2.4rem', fontSize: '0.83rem' }}
                                    />
                                </div>

                                <select className="mac-form-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: '0.48rem 2.2rem 0.48rem 0.8rem', fontSize: '0.82rem' }}>
                                    <option value="all">Estado: Todos</option>
                                    <option value="Activo">Activo</option>
                                    <option value="En Búsqueda">En Búsqueda</option>
                                    <option value="Detenido">Detenido</option>
                                    <option value="Inactivo">Inactivo</option>
                                    <option value="Fallecido">Fallecido</option>
                                </select>

                                <select className="mac-form-select" value={filterGangId} onChange={e => setFilterGangId(e.target.value)} style={{ padding: '0.48rem 2.2rem 0.48rem 0.8rem', fontSize: '0.82rem' }}>
                                    <option value="all">Banda: Todas</option>
                                    {gangs.map(g => (
                                        <option key={g.id || g.gang_id} value={g.id || g.gang_id}>{g.name}</option>
                                    ))}
                                </select>

                                <select className="mac-form-select" value={filterZoneId} onChange={e => setFilterZoneId(e.target.value)} style={{ padding: '0.48rem 2.2rem 0.48rem 0.8rem', fontSize: '0.82rem' }}>
                                    <option value="all">Zona: Todas</option>
                                    {narcoticsZones.map(z => (
                                        <option key={z.id} value={z.id}>{z.name}</option>
                                    ))}
                                </select>
                            </div>

                            {filteredTraffickers.length === 0 ? (
                                <div className="mac-doc-empty">
                                    <Users size={36} strokeWidth={1.5} style={{ opacity: 0.4, marginBottom: '0.6rem' }} />
                                    <div style={{ fontWeight: 600, color: '#FFFFFF', fontSize: '0.95rem' }}>No hay perfiles de narcotraficantes registrados</div>
                                    <div style={{ fontSize: '0.82rem', color: APPLE_GLASS.muted, marginTop: '4px' }}>
                                        Crea un expediente para asociar foto, vehículos, droga requisada, bandas, incidentes, zonas e interrogatorios.
                                    </div>
                                </div>
                            ) : (
                                <div className="narcotics-trafficker-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(365px, 1fr))', gap: '1.1rem' }}>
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
                                                    background: APPLE_GLASS.surface,
                                                    backdropFilter: APPLE_GLASS.blur,
                                                    WebkitBackdropFilter: APPLE_GLASS.blur,
                                                    border: `1px solid ${APPLE_GLASS.border}`,
                                                    borderRadius: '18px',
                                                    padding: '1.15rem',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '0.85rem',
                                                    boxShadow: APPLE_GLASS.shadow,
                                                    transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s ease'
                                                }}
                                                onMouseEnter={e => {
                                                    e.currentTarget.style.transform = 'translateY(-3px)';
                                                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.22)';
                                                }}
                                                onMouseLeave={e => {
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                    e.currentTarget.style.borderColor = APPLE_GLASS.border;
                                                }}
                                            >
                                                {/* Profile Header */}
                                                <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'center' }}>
                                                    <div style={{
                                                        width: '60px',
                                                        height: '60px',
                                                        borderRadius: '15px',
                                                        background: 'rgba(255, 255, 255, 0.05)',
                                                        border: `1px solid ${APPLE_GLASS.borderStrong}`,
                                                        overflow: 'hidden',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        flexShrink: 0,
                                                        color: APPLE_GLASS.muted
                                                    }}>
                                                        {avatarUrl ? (
                                                            <img src={avatarUrl} alt={t.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        ) : (
                                                            <User size={26} strokeWidth={1.7} />
                                                        )}
                                                    </div>

                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start' }}>
                                                            <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#FFFFFF', letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {t.full_name}
                                                            </h3>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteTrafficker(t); }}
                                                                style={{
                                                                    background: 'rgba(255, 69, 58, 0.12)',
                                                                    border: '1px solid rgba(255, 69, 58, 0.28)',
                                                                    color: APPLE_GLASS.red,
                                                                    borderRadius: '8px',
                                                                    padding: '4px 6px',
                                                                    cursor: 'pointer',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center'
                                                                }}
                                                                title="Eliminar perfil"
                                                            >
                                                                <Trash2 size={13} strokeWidth={2} />
                                                            </button>
                                                        </div>

                                                        {t.alias && (
                                                            <div style={{ fontSize: '0.78rem', color: APPLE_GLASS.purple, fontWeight: 600, marginTop: '1px' }}>
                                                                Alias: &ldquo;{t.alias}&rdquo;
                                                            </div>
                                                        )}

                                                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '6px' }}>
                                                            <span style={{ fontSize: '0.67rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: st.bg, border: `1px solid ${st.border}`, color: st.text }}>
                                                                {t.status}
                                                            </span>
                                                            <span style={{ fontSize: '0.67rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: th.bg, border: `1px solid ${th.border}`, color: th.text }}>
                                                                Amenaza {t.threat_level}
                                                            </span>
                                                            {t.citizen_id && (
                                                                <span style={{ fontSize: '0.67rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: 'rgba(255,255,255,0.06)', border: `1px solid ${APPLE_GLASS.border}`, color: APPLE_GLASS.secondary }}>
                                                                    {t.citizen_id}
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
                                                                fontSize: '0.7rem', fontWeight: 600,
                                                                padding: '2px 8px', borderRadius: '8px',
                                                                background: 'rgba(255, 255, 255, 0.05)',
                                                                border: `1px solid ${g.color || APPLE_GLASS.borderStrong}`,
                                                                color: '#F5F5F7',
                                                                display: 'inline-flex', alignItems: 'center', gap: '5px'
                                                            }}>
                                                                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: g.color || APPLE_GLASS.red }} />
                                                                {g.name}
                                                            </span>
                                                        ))}
                                                        {linkedZones.map(z => (
                                                            <span key={z.id} style={{
                                                                fontSize: '0.7rem', fontWeight: 600,
                                                                padding: '2px 8px', borderRadius: '8px',
                                                                background: 'rgba(48, 209, 88, 0.12)',
                                                                border: '1px solid rgba(48, 209, 88, 0.3)',
                                                                color: APPLE_GLASS.green,
                                                                display: 'inline-flex', alignItems: 'center', gap: '4px'
                                                            }}>
                                                                <MapPin size={10} />
                                                                {z.name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}

                                                {/* Seized Drugs Preview */}
                                                {(t.seized_drugs || []).length > 0 && (
                                                    <div style={{ background: 'rgba(0, 0, 0, 0.26)', borderRadius: '11px', padding: '0.55rem 0.7rem', border: `1px solid ${APPLE_GLASS.border}` }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.67rem', fontWeight: 700, color: APPLE_GLASS.amber, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '5px' }}>
                                                            <Package size={11} />
                                                            <span>Droga Requisada</span>
                                                        </div>
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                                            {t.seized_drugs.slice(0, 3).map((s, idx) => (
                                                                <span key={s.id || idx} style={{
                                                                    fontSize: '0.71rem', padding: '2px 8px', borderRadius: '6px',
                                                                    background: 'rgba(255, 159, 10, 0.14)', color: '#FFD60A', fontWeight: 600,
                                                                    display: 'inline-flex', alignItems: 'center', gap: '4px'
                                                                }}>
                                                                    <FlaskConical size={10} />
                                                                    {s.drug_name}: {s.quantity} {s.unit}
                                                                </span>
                                                            ))}
                                                            {t.seized_drugs.length > 3 && (
                                                                <span style={{ fontSize: '0.7rem', color: APPLE_GLASS.muted }}>+{t.seized_drugs.length - 3}</span>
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
                                                    borderTop: `1px solid ${APPLE_GLASS.border}`,
                                                    fontSize: '0.72rem',
                                                    color: APPLE_GLASS.muted,
                                                    marginTop: 'auto'
                                                }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                                                        <Car size={12} color={APPLE_GLASS.blue} />
                                                        <strong style={{ color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>{t.vehicles?.length || 0}</strong>
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                                                        <Package size={12} color={APPLE_GLASS.amber} />
                                                        <strong style={{ color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>{t.seized_drugs?.length || 0}</strong>
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                                                        <Zap size={12} color={APPLE_GLASS.cyan} />
                                                        <strong style={{ color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>{t.incident_ids?.length || 0}</strong>
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                                                        <Mic size={12} color={APPLE_GLASS.purple} />
                                                        <strong style={{ color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>{t.interrogation_ids?.length || 0}</strong>
                                                    </div>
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
                                gap: '0.65rem',
                                alignItems: 'center',
                                marginBottom: '1.25rem',
                                background: APPLE_GLASS.surface,
                                backdropFilter: APPLE_GLASS.blur,
                                WebkitBackdropFilter: APPLE_GLASS.blur,
                                padding: '0.75rem 1rem',
                                borderRadius: '16px',
                                border: `1px solid ${APPLE_GLASS.border}`
                            }}>
                                <div className="mac-input-with-icon" style={{ flex: '1 1 260px', minWidth: '220px' }}>
                                    <span className="mac-input-icon">
                                        <Search size={15} />
                                    </span>
                                    <input
                                        type="text"
                                        className="mac-form-input has-icon"
                                        placeholder="Buscar sustancia, alias en la calle o método de cultivo..."
                                        value={searchDrugs}
                                        onChange={e => setSearchDrugs(e.target.value)}
                                        style={{ padding: '0.5rem 0.85rem 0.5rem 2.4rem', fontSize: '0.83rem' }}
                                    />
                                </div>

                                <select className="mac-form-select" value={filterDrugCat} onChange={e => setFilterDrugCat(e.target.value)} style={{ padding: '0.48rem 2.2rem 0.48rem 0.8rem', fontSize: '0.82rem' }}>
                                    <option value="all">Categoría: Todas</option>
                                    {DRUG_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>

                            {filteredDrugs.length === 0 ? (
                                <div className="mac-doc-empty">
                                    <FlaskConical size={36} strokeWidth={1.5} style={{ opacity: 0.4, marginBottom: '0.6rem' }} />
                                    <div style={{ fontWeight: 600, color: '#FFFFFF', fontSize: '0.95rem' }}>No hay sustancias registradas en Rastreo de Drogas</div>
                                    <div style={{ fontSize: '0.82rem', color: APPLE_GLASS.muted, marginTop: '4px' }}>
                                        Registra sustancias incautadas o encontradas para documentar precio de calle, coste de cultivo, elaboración y fotos.
                                    </div>
                                </div>
                            ) : (
                                <div className="narcotics-drug-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(385px, 1fr))', gap: '1.1rem' }}>
                                    {filteredDrugs.map(d => {
                                        const dg = DANGER_COLORS[d.danger_level] || DANGER_COLORS.Medio;
                                        const linkedZones = (d.zone_ids || []).map(zid => zoneById.get(zid)).filter(Boolean);
                                        const coverPhoto = d.photos?.[0] ? getProfileImage(d.photos[0]) : null;

                                        return (
                                            <div
                                                key={d.id}
                                                onClick={() => openEditDrug(d)}
                                                style={{
                                                    background: APPLE_GLASS.surface,
                                                    backdropFilter: APPLE_GLASS.blur,
                                                    WebkitBackdropFilter: APPLE_GLASS.blur,
                                                    border: `1px solid ${APPLE_GLASS.border}`,
                                                    borderRadius: '18px',
                                                    padding: '1.15rem',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '0.85rem',
                                                    boxShadow: APPLE_GLASS.shadow,
                                                    transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s ease'
                                                }}
                                                onMouseEnter={e => {
                                                    e.currentTarget.style.transform = 'translateY(-3px)';
                                                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.22)';
                                                }}
                                                onMouseLeave={e => {
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                    e.currentTarget.style.borderColor = APPLE_GLASS.border;
                                                }}
                                            >
                                                <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'flex-start' }}>
                                                    <div style={{
                                                        width: '64px',
                                                        height: '64px',
                                                        borderRadius: '14px',
                                                        background: 'rgba(48, 209, 88, 0.1)',
                                                        border: '1px solid rgba(48, 209, 88, 0.3)',
                                                        overflow: 'hidden',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        flexShrink: 0,
                                                        color: APPLE_GLASS.green
                                                    }}>
                                                        {coverPhoto ? (
                                                            <img src={coverPhoto} alt={d.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        ) : (
                                                            <FlaskConical size={26} strokeWidth={1.8} />
                                                        )}
                                                    </div>

                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                                                            <div style={{ minWidth: 0 }}>
                                                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#FFFFFF', letterSpacing: '-0.01em' }}>
                                                                    {d.name}
                                                                </h3>
                                                                {d.street_name && (
                                                                    <div style={{ fontSize: '0.76rem', color: APPLE_GLASS.green, fontWeight: 600, marginTop: '1px' }}>
                                                                        En calle: &ldquo;{d.street_name}&rdquo;
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteDrug(d); }}
                                                                style={{
                                                                    background: 'rgba(255, 69, 58, 0.12)',
                                                                    border: '1px solid rgba(255, 69, 58, 0.28)',
                                                                    color: APPLE_GLASS.red,
                                                                    borderRadius: '8px',
                                                                    padding: '4px 6px',
                                                                    cursor: 'pointer',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center'
                                                                }}
                                                                title="Eliminar sustancia"
                                                            >
                                                                <Trash2 size={13} strokeWidth={2} />
                                                            </button>
                                                        </div>

                                                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '6px' }}>
                                                            <span style={{ fontSize: '0.67rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: 'rgba(100, 210, 255, 0.14)', border: '1px solid rgba(100, 210, 255, 0.3)', color: APPLE_GLASS.cyan }}>
                                                                {d.category}
                                                            </span>
                                                            <span style={{ fontSize: '0.67rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: dg.bg, border: `1px solid ${dg.border}`, color: dg.text }}>
                                                                Peligro {d.danger_level}
                                                            </span>
                                                            {d.photos?.length > 0 && (
                                                                <span style={{ fontSize: '0.67rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: 'rgba(255,255,255,0.07)', color: APPLE_GLASS.secondary, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                    <ImageIcon size={10} />
                                                                    {d.photos.length}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Economics Grid */}
                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                                    <div style={{ background: 'rgba(48, 209, 88, 0.08)', border: '1px solid rgba(48, 209, 88, 0.24)', borderRadius: '11px', padding: '0.5rem 0.7rem' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.66rem', color: APPLE_GLASS.green, fontWeight: 700, textTransform: 'uppercase' }}>
                                                            <DollarSign size={11} />
                                                            <span>Precio en Calle</span>
                                                        </div>
                                                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF', marginTop: '2px' }}>{d.street_price || 'Sin estimar'}</div>
                                                    </div>
                                                    <div style={{ background: 'rgba(255, 159, 10, 0.08)', border: '1px solid rgba(255, 159, 10, 0.24)', borderRadius: '11px', padding: '0.5rem 0.7rem' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.66rem', color: APPLE_GLASS.amber, fontWeight: 700, textTransform: 'uppercase' }}>
                                                            <Sprout size={11} />
                                                            <span>Coste Cultivo</span>
                                                        </div>
                                                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF', marginTop: '2px' }}>{d.cultivation_cost || 'Desconocido'}</div>
                                                    </div>
                                                </div>

                                                {d.cultivation_method && (
                                                    <div style={{ fontSize: '0.78rem', color: APPLE_GLASS.secondary, background: 'rgba(0, 0, 0, 0.25)', padding: '0.55rem 0.75rem', borderRadius: '10px', lineHeight: 1.45, border: `1px solid ${APPLE_GLASS.border}` }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: APPLE_GLASS.muted, fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>
                                                            <FlaskConical size={11} />
                                                            <span>Cultivo y Elaboración</span>
                                                        </div>
                                                        {d.cultivation_method.length > 130 ? `${d.cultivation_method.slice(0, 130)}...` : d.cultivation_method}
                                                    </div>
                                                )}

                                                {/* Zones where sold */}
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: 'auto' }}>
                                                    {linkedZones.length > 0 ? (
                                                        linkedZones.map(z => (
                                                            <span key={z.id} style={{
                                                                fontSize: '0.69rem', fontWeight: 600, padding: '2px 8px', borderRadius: '8px',
                                                                background: 'rgba(10, 132, 255, 0.14)', border: '1px solid rgba(10, 132, 255, 0.3)', color: APPLE_GLASS.cyan,
                                                                display: 'inline-flex', alignItems: 'center', gap: '4px'
                                                            }}>
                                                                <MapPin size={10} />
                                                                {z.name}
                                                            </span>
                                                        ))
                                                    ) : (
                                                        <span style={{ fontSize: '0.73rem', color: APPLE_GLASS.muted, fontStyle: 'italic' }}>Sin zonas de venta vinculadas</span>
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
                        <div className="narcotics-zone-workspace" style={{
                            display: 'grid',
                            gridTemplateColumns: 'minmax(0, 1fr) 365px',
                            gap: '1rem',
                            height: 'calc(100vh - 285px)',
                            minHeight: '560px'
                        }}>
                            {/* Interactive Map */}
                            <div className="narcotics-map-panel" style={{
                                position: 'relative',
                                borderRadius: '18px',
                                overflow: 'hidden',
                                border: `1px solid ${APPLE_GLASS.border}`,
                                background: '#070b14',
                                boxShadow: APPLE_GLASS.shadow
                            }}>
                                <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

                                {/* Top Floating Apple Control Pill */}
                                <div style={{
                                    position: 'absolute',
                                    top: '14px',
                                    left: '14px',
                                    right: '14px',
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
                                        background: APPLE_GLASS.surface,
                                        backdropFilter: APPLE_GLASS.blur,
                                        WebkitBackdropFilter: APPLE_GLASS.blur,
                                        border: `1px solid ${APPLE_GLASS.borderStrong}`,
                                        padding: '6px 12px',
                                        borderRadius: '12px',
                                        fontSize: '0.78rem',
                                        fontWeight: 600,
                                        color: '#FFFFFF',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '7px'
                                    }}>
                                        <MapPin size={14} color={APPLE_GLASS.green} />
                                        <span>Zonas de Narcóticos ({filteredZonesForMap.length})</span>
                                    </div>

                                    <div style={{ pointerEvents: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                        {isGU ? (
                                            mapDrawMode === 'view' ? (
                                                <button
                                                    type="button"
                                                    className="mac-btn mac-btn-primary"
                                                    onClick={() => { setDrawingPoints([]); setMapDrawMode('draw'); }}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '6px',
                                                        background: '#248A3D',
                                                        border: '1px solid rgba(255,255,255,0.18)',
                                                        fontWeight: 600,
                                                        fontSize: '0.78rem',
                                                        borderRadius: '11px'
                                                    }}
                                                >
                                                    <Plus size={14} />
                                                    <span>Trazar Zona (Gang Unit)</span>
                                                </button>
                                            ) : (
                                                <>
                                                    <span style={{
                                                        background: APPLE_GLASS.surface,
                                                        backdropFilter: APPLE_GLASS.blur,
                                                        padding: '6px 11px',
                                                        borderRadius: '10px',
                                                        fontSize: '0.75rem',
                                                        border: `1px solid ${APPLE_GLASS.green}`,
                                                        color: APPLE_GLASS.green,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '5px'
                                                    }}>
                                                        <Crosshair size={13} />
                                                        Vértices: {drawingPoints.length}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="mac-btn mac-btn-secondary"
                                                        onClick={() => setDrawingPoints(p => p.slice(0, -1))}
                                                        disabled={drawingPoints.length === 0}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem' }}
                                                    >
                                                        <Undo2 size={13} />
                                                        <span>Deshacer</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="mac-btn mac-btn-primary"
                                                        onClick={finishDrawingZone}
                                                        disabled={drawingPoints.length < 3}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#248A3D', border: 'none', fontSize: '0.75rem' }}
                                                    >
                                                        <Check size={13} />
                                                        <span>Guardar Zona</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="mac-btn mac-btn-secondary"
                                                        onClick={() => { setDrawingPoints([]); setMapDrawMode('view'); }}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: APPLE_GLASS.red, fontSize: '0.75rem' }}
                                                    >
                                                        <X size={13} />
                                                        <span>Cancelar</span>
                                                    </button>
                                                </>
                                            )
                                        ) : (
                                            <span style={{
                                                background: APPLE_GLASS.surface,
                                                backdropFilter: APPLE_GLASS.blur,
                                                border: `1px solid ${APPLE_GLASS.border}`,
                                                padding: '6px 12px',
                                                borderRadius: '12px',
                                                fontSize: '0.74rem',
                                                color: APPLE_GLASS.secondary,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px'
                                            }}>
                                                <Lock size={12} color={APPLE_GLASS.amber} />
                                                <span>Trazado reservado a Gang Unit (puedes vincular drogas y narcos)</span>
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Frosted Directory Sidebar */}
                            <div className="narcotics-zone-directory" style={{
                                background: APPLE_GLASS.surface,
                                backdropFilter: APPLE_GLASS.blur,
                                WebkitBackdropFilter: APPLE_GLASS.blur,
                                border: `1px solid ${APPLE_GLASS.border}`,
                                borderRadius: '18px',
                                display: 'flex',
                                flexDirection: 'column',
                                overflow: 'hidden',
                                boxShadow: APPLE_GLASS.shadow
                            }}>
                                <div style={{ padding: '1rem', borderBottom: `1px solid ${APPLE_GLASS.border}`, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.88rem', color: '#FFFFFF' }}>
                                        <Layers size={15} color={APPLE_GLASS.blue} />
                                        <span>Puntos de Distribución</span>
                                    </div>
                                    <div className="mac-input-with-icon">
                                        <span className="mac-input-icon"><Search size={13} /></span>
                                        <input
                                            type="text"
                                            className="mac-form-input has-icon"
                                            placeholder="Buscar zona o banda..."
                                            value={zoneSearch}
                                            onChange={e => setZoneSearch(e.target.value)}
                                            style={{ fontSize: '0.78rem', padding: '0.45rem 0.7rem 0.45rem 2.2rem' }}
                                        />
                                    </div>
                                    <select className="mac-form-select" value={zoneFilterDrug} onChange={e => setZoneFilterDrug(e.target.value)} style={{ fontSize: '0.77rem', padding: '0.42rem 2rem 0.42rem 0.7rem' }}>
                                        <option value="all">Droga: Todas las sustancias</option>
                                        {drugs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                    </select>
                                    <select className="mac-form-select" value={zoneFilterTrafficker} onChange={e => setZoneFilterTrafficker(e.target.value)} style={{ fontSize: '0.77rem', padding: '0.42rem 2rem 0.42rem 0.7rem' }}>
                                        <option value="all">Traficante: Todos</option>
                                        {traffickers.map(t => <option key={t.id} value={t.id}>{t.full_name}{t.alias ? ` "${t.alias}"` : ''}</option>)}
                                    </select>
                                </div>

                                <div style={{ flex: 1, overflowY: 'auto', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }} className="custom-scrollbar">
                                    {filteredZonesForMap.length === 0 ? (
                                        <div style={{ textAlign: 'center', color: APPLE_GLASS.muted, fontSize: '0.8rem', padding: '2.5rem 0.75rem', lineHeight: 1.5 }}>
                                            No hay zonas de narcóticos que coincidan.<br />
                                            Gang Unit puede trazarlas aquí o desde el Mapa Táctico.
                                        </div>
                                    ) : (
                                        filteredZonesForMap.map(z => {
                                            const zDrugs = Array.isArray(z.narcotics_drugs) ? z.narcotics_drugs : [];
                                            const zTraffs = Array.isArray(z.narcotics_traffickers) ? z.narcotics_traffickers : [];
                                            const isSel = selectedZoneId === z.id;
                                            return (
                                                <div
                                                    key={z.id}
                                                    onClick={() => flyToZone(z.id)}
                                                    style={{
                                                        background: isSel ? 'rgba(48, 209, 88, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                                                        border: isSel ? `1px solid ${APPLE_GLASS.green}` : `1px solid ${APPLE_GLASS.border}`,
                                                        borderLeft: `3.5px solid ${z.color || APPLE_GLASS.green}`,
                                                        borderRadius: '12px',
                                                        padding: '0.75rem',
                                                        cursor: 'pointer',
                                                        transition: 'background 0.15s ease'
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                                                            <MapPin size={13} color={z.color || APPLE_GLASS.green} style={{ flexShrink: 0 }} />
                                                            <strong style={{ fontSize: '0.83rem', color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {z.name}
                                                            </strong>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); openEditZoneModal(z); }}
                                                            style={{
                                                                background: 'rgba(10, 132, 255, 0.15)',
                                                                border: '1px solid rgba(10, 132, 255, 0.32)',
                                                                color: APPLE_GLASS.cyan,
                                                                borderRadius: '7px',
                                                                padding: '2px 8px',
                                                                fontSize: '0.68rem',
                                                                fontWeight: 600,
                                                                cursor: 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                flexShrink: 0
                                                            }}
                                                        >
                                                            <Edit3 size={10} />
                                                            <span>{isGU ? 'Editar' : 'Ligar'}</span>
                                                        </button>
                                                    </div>

                                                    {z.description && (
                                                        <div style={{ fontSize: '0.73rem', color: APPLE_GLASS.muted, marginTop: '4px' }}>{z.description}</div>
                                                    )}

                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                                        {zDrugs.map(d => (
                                                            <span key={d.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.66rem', padding: '2px 6px', borderRadius: '6px', background: 'rgba(48,209,88,0.16)', color: APPLE_GLASS.green, fontWeight: 600 }}>
                                                                <FlaskConical size={9} />
                                                                {d.name}
                                                            </span>
                                                        ))}
                                                        {zTraffs.map(t => (
                                                            <span key={t.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.66rem', padding: '2px 6px', borderRadius: '6px', background: 'rgba(191,90,242,0.16)', color: '#d8b4fe', fontWeight: 600 }}>
                                                                <User size={9} />
                                                                {t.alias || t.full_name}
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
                        style={{ maxWidth: '900px', width: '96%', maxHeight: '92vh', display: 'flex', flexDirection: 'column', background: '#141418', borderRadius: '22px' }}
                    >
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <span className="mac-window-dot close" onClick={() => setShowTraffickerModal(false)} />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <span className="mac-modal-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                                <User size={15} color={APPLE_GLASS.purple} />
                                {traffickerForm.id ? `Expediente: ${traffickerForm.full_name}` : 'Nuevo Perfil de Narcotraficante'}
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        {/* Modal Apple Segmented Bar */}
                        <div style={{ padding: '0.65rem 1.25rem', borderBottom: `1px solid ${APPLE_GLASS.border}`, background: 'rgba(0,0,0,0.25)' }}>
                            <div className="mac-doc-tabs" style={{ width: 'fit-content' }}>
                                {[
                                    { id: 'profile', label: 'Perfil, Fotos y Bandas', icon: User },
                                    { id: 'assets', label: `Vehículos (${traffickerForm.vehicles.length}) y Decomisos (${traffickerForm.seized_drugs.length})`, icon: Package },
                                    { id: 'links', label: `Zonas (${traffickerForm.zone_ids.length}), Incidentes (${traffickerForm.incident_ids.length}) e Interrogatorios (${traffickerForm.interrogation_ids.length})`, icon: Layers }
                                ].map(mt => {
                                    const Icon = mt.icon;
                                    return (
                                        <button
                                            key={mt.id}
                                            type="button"
                                            onClick={() => setTraffickerModalTab(mt.id)}
                                            className={`mac-doc-tab ${traffickerModalTab === mt.id ? 'active' : ''}`}
                                            style={{ fontSize: '0.78rem', padding: '0.42rem 0.9rem' }}
                                        >
                                            <Icon size={13} />
                                            <span>{mt.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <form onSubmit={handleSaveTrafficker} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                            <div className="mac-modal-body custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '1.25rem' }}>
                                {traffickerModalTab === 'profile' && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        {/* Photo + Basic Info */}
                                        <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'center', background: 'rgba(255,255,255,0.03)', border: `1px solid ${APPLE_GLASS.border}`, padding: '1rem', borderRadius: '14px' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '7px' }}>
                                                <div
                                                    onClick={() => traffickerForm.photo_url && setLightboxUrl(traffickerForm.photo_url)}
                                                    style={{
                                                        width: '92px', height: '92px', borderRadius: '18px',
                                                        background: '#1c1c22', border: '1px solid rgba(191, 90, 242, 0.45)',
                                                        overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        color: APPLE_GLASS.muted, cursor: traffickerForm.photo_url ? 'zoom-in' : 'default'
                                                    }}
                                                >
                                                    {traffickerForm.photo_url ? (
                                                        <img src={traffickerForm.photo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    ) : (
                                                        <User size={34} strokeWidth={1.6} />
                                                    )}
                                                </div>
                                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.73rem', color: APPLE_GLASS.blue, fontWeight: 600, cursor: 'pointer' }}>
                                                    <Camera size={12} />
                                                    <span>Subir Foto</span>
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadTraffickerPhoto(e.target.files[0], false)} />
                                                </label>
                                            </div>

                                            <div style={{ flex: 1, minWidth: '250px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                                                <div>
                                                    <label className="mac-form-label">Nombre Completo *</label>
                                                    <input className="mac-form-input" required value={traffickerForm.full_name} onChange={e => setTraffickerForm({ ...traffickerForm, full_name: e.target.value })} placeholder="Ej: Mateo Mendoza" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Alias / Apodo</label>
                                                    <input className="mac-form-input" value={traffickerForm.alias} onChange={e => setTraffickerForm({ ...traffickerForm, alias: e.target.value })} placeholder="Ej: El Flaco" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">ID / DNI</label>
                                                    <input className="mac-form-input" value={traffickerForm.citizen_id} onChange={e => setTraffickerForm({ ...traffickerForm, citizen_id: e.target.value })} placeholder="Ej: L175B97K" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Teléfono</label>
                                                    <input className="mac-form-input" value={traffickerForm.phone} onChange={e => setTraffickerForm({ ...traffickerForm, phone: e.target.value })} placeholder="Ej: 555-0192" />
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Estado</label>
                                                    <select className="mac-form-select" value={traffickerForm.status} onChange={e => setTraffickerForm({ ...traffickerForm, status: e.target.value })}>
                                                        <option value="Activo">Activo</option>
                                                        <option value="En Búsqueda">En Búsqueda</option>
                                                        <option value="Detenido">Detenido</option>
                                                        <option value="Inactivo">Inactivo</option>
                                                        <option value="Fallecido">Fallecido</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="mac-form-label">Nivel de Amenaza</label>
                                                    <select className="mac-form-select" value={traffickerForm.threat_level} onChange={e => setTraffickerForm({ ...traffickerForm, threat_level: e.target.value })}>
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
                                                <label className="mac-form-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                    <ImageIcon size={13} color={APPLE_GLASS.cyan} />
                                                    <span>Galería y Vigilancia</span>
                                                </label>
                                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', color: APPLE_GLASS.blue, fontWeight: 600, cursor: 'pointer' }}>
                                                    <Plus size={12} />
                                                    <span>Añadir Foto</span>
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadTraffickerPhoto(e.target.files[0], true)} />
                                                </label>
                                            </div>
                                            {traffickerForm.gallery_photos.length > 0 && (
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                                    {traffickerForm.gallery_photos.map((url, idx) => (
                                                        <div key={idx} style={{ position: 'relative', width: '82px', height: '82px', borderRadius: '10px', overflow: 'hidden', border: `1px solid ${APPLE_GLASS.borderStrong}` }}>
                                                            <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(url)} />
                                                            <button
                                                                type="button"
                                                                onClick={() => setTraffickerForm(prev => ({ ...prev, gallery_photos: prev.gallery_photos.filter((_, i) => i !== idx) }))}
                                                                style={{ position: 'absolute', top: '3px', right: '3px', background: 'rgba(0,0,0,0.75)', color: APPLE_GLASS.red, border: 'none', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                                                            >
                                                                <X size={11} />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Linked Criminal Groups */}
                                        <div>
                                            <label className="mac-form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                <ShieldAlert size={13} color={APPLE_GLASS.red} />
                                                <span>Grupos Criminales / Bandas Asociadas</span>
                                            </label>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.28)', border: `1px solid ${APPLE_GLASS.border}`, padding: '0.75rem', borderRadius: '12px', maxHeight: '140px', overflowY: 'auto' }}>
                                                {gangs.length === 0 ? (
                                                    <span style={{ fontSize: '0.78rem', color: APPLE_GLASS.muted }}>No hay grupos criminales activos en la carpeta actual.</span>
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
                                                                    borderRadius: '9px',
                                                                    fontSize: '0.75rem',
                                                                    fontWeight: 600,
                                                                    cursor: 'pointer',
                                                                    background: selected ? 'rgba(48, 209, 88, 0.18)' : 'rgba(255,255,255,0.04)',
                                                                    border: selected ? `1px solid ${g.color || APPLE_GLASS.green}` : `1px solid ${APPLE_GLASS.border}`,
                                                                    color: selected ? '#FFFFFF' : APPLE_GLASS.muted,
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '5px'
                                                                }}
                                                            >
                                                                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: g.color || APPLE_GLASS.red }} />
                                                                <span>{g.name}</span>
                                                                {selected && <Check size={11} color={APPLE_GLASS.green} />}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>

                                        {/* Notes */}
                                        <div>
                                            <label className="mac-form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                <FileText size={13} color={APPLE_GLASS.secondary} />
                                                <span>Notas de Inteligencia / Modus Operandi</span>
                                            </label>
                                            <textarea
                                                className="mac-form-textarea"
                                                rows={3}
                                                value={traffickerForm.notes}
                                                onChange={e => setTraffickerForm({ ...traffickerForm, notes: e.target.value })}
                                                placeholder="Puntos habituales, contactos, propiedades, historial de narcotráfico..."
                                            />
                                        </div>
                                    </div>
                                )}

                                {traffickerModalTab === 'assets' && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                                        {/* Vehicles Section */}
                                        <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '14px', padding: '1rem', border: `1px solid ${APPLE_GLASS.border}` }}>
                                            <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', fontWeight: 700, color: APPLE_GLASS.blue, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Car size={16} />
                                                <span>Vehículos del Narcotraficante</span>
                                            </h4>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem', marginBottom: '0.65rem' }}>
                                                <input className="mac-form-input" placeholder="Modelo (ej: Sultan RS)" value={newVehicle.model} onChange={e => setNewVehicle({ ...newVehicle, model: e.target.value })} />
                                                <input className="mac-form-input" placeholder="Matrícula" value={newVehicle.plate} onChange={e => setNewVehicle({ ...newVehicle, plate: e.target.value })} />
                                                <input className="mac-form-input" placeholder="Color" value={newVehicle.color} onChange={e => setNewVehicle({ ...newVehicle, color: e.target.value })} />
                                                <input className="mac-form-input" placeholder="Notas" value={newVehicle.notes} onChange={e => setNewVehicle({ ...newVehicle, notes: e.target.value })} />
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: newVehicle.image_url ? APPLE_GLASS.green : APPLE_GLASS.secondary, cursor: 'pointer' }}>
                                                    <Camera size={13} />
                                                    <span>{newVehicle.image_url ? 'Foto adjuntada' : 'Adjuntar foto del vehículo'}</span>
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadVehiclePhoto(e.target.files[0])} />
                                                </label>
                                                <button type="button" className="mac-btn mac-btn-primary" onClick={handleAddVehicle} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '0.38rem 0.9rem', fontSize: '0.78rem', background: APPLE_GLASS.blue, border: 'none', borderRadius: '9px' }}>
                                                    <Plus size={14} />
                                                    <span>Añadir Vehículo</span>
                                                </button>
                                            </div>

                                            {traffickerForm.vehicles.length > 0 && (
                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: '0.6rem' }}>
                                                    {traffickerForm.vehicles.map((v, idx) => (
                                                        <div key={v.id || idx} style={{ background: 'rgba(0,0,0,0.32)', border: `1px solid ${APPLE_GLASS.border}`, borderRadius: '10px', padding: '0.6rem', display: 'flex', gap: '9px', alignItems: 'center' }}>
                                                            {v.image_url && (
                                                                <img src={v.image_url} alt="" style={{ width: '44px', height: '44px', borderRadius: '7px', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(v.image_url)} />
                                                            )}
                                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#FFFFFF' }}>{v.model || 'Vehículo'}</div>
                                                                <div style={{ fontSize: '0.72rem', color: APPLE_GLASS.cyan, fontFamily: 'monospace' }}>{v.plate || 'SIN MATRÍCULA'} {v.color ? `• ${v.color}` : ''}</div>
                                                                {v.notes && <div style={{ fontSize: '0.7rem', color: APPLE_GLASS.muted }}>{v.notes}</div>}
                                                            </div>
                                                            <button type="button" onClick={() => setTraffickerForm(prev => ({ ...prev, vehicles: prev.vehicles.filter((_, i) => i !== idx) }))} style={{ background: 'none', border: 'none', color: APPLE_GLASS.red, cursor: 'pointer', display: 'inline-flex' }}>
                                                                <X size={14} />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Seized Drugs Section */}
                                        <div style={{ background: 'rgba(255, 159, 10, 0.05)', borderRadius: '14px', padding: '1rem', border: '1px solid rgba(255, 159, 10, 0.24)' }}>
                                            <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', fontWeight: 700, color: APPLE_GLASS.amber, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Package size={16} />
                                                <span>Droga Requisada / Decomisos</span>
                                            </h4>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem', marginBottom: '0.65rem' }}>
                                                <select
                                                    className="mac-form-select"
                                                    value={newSeizure.drug_id}
                                                    onChange={e => setNewSeizure({ ...newSeizure, drug_id: e.target.value })}
                                                >
                                                    <option value="">-- Elegir droga registrada --</option>
                                                    {drugs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                                </select>
                                                {!newSeizure.drug_id && (
                                                    <input className="mac-form-input" placeholder="O escribir sustancia..." value={newSeizure.drug_name} onChange={e => setNewSeizure({ ...newSeizure, drug_name: e.target.value })} />
                                                )}
                                                <input className="mac-form-input" placeholder="Cantidad (ej: 500)" value={newSeizure.quantity} onChange={e => setNewSeizure({ ...newSeizure, quantity: e.target.value })} />
                                                <select className="mac-form-select" value={newSeizure.unit} onChange={e => setNewSeizure({ ...newSeizure, unit: e.target.value })}>
                                                    <option value="gramos">gramos</option>
                                                    <option value="kilos">kilos</option>
                                                    <option value="dosis / pastillas">dosis / pastillas</option>
                                                    <option value="plantas">plantas</option>
                                                    <option value="bolsas / fardos">bolsas / fardos</option>
                                                </select>
                                                <input className="mac-form-input" type="date" value={newSeizure.date} onChange={e => setNewSeizure({ ...newSeizure, date: e.target.value })} />
                                                <input className="mac-form-input" placeholder="Valor est. ($)" value={newSeizure.value_est} onChange={e => setNewSeizure({ ...newSeizure, value_est: e.target.value })} />
                                            </div>
                                            <input className="mac-form-input" style={{ width: '100%', marginBottom: '0.65rem' }} placeholder="Observaciones del decomiso (lugar, circunstancias)..." value={newSeizure.notes} onChange={e => setNewSeizure({ ...newSeizure, notes: e.target.value })} />
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: newSeizure.photo_url ? APPLE_GLASS.green : APPLE_GLASS.secondary, cursor: 'pointer' }}>
                                                    <Camera size={13} />
                                                    <span>{newSeizure.photo_url ? 'Foto evidencia lista' : 'Adjuntar foto del decomiso'}</span>
                                                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleUploadSeizurePhoto(e.target.files[0])} />
                                                </label>
                                                <button type="button" className="mac-btn mac-btn-primary" onClick={handleAddSeizure} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#B25000', border: 'none', padding: '0.38rem 0.9rem', fontSize: '0.78rem', borderRadius: '9px' }}>
                                                    <Plus size={14} />
                                                    <span>Registrar Decomiso</span>
                                                </button>
                                            </div>

                                            {traffickerForm.seized_drugs.length > 0 && (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                    {traffickerForm.seized_drugs.map((s, idx) => (
                                                        <div key={s.id || idx} style={{ background: 'rgba(0,0,0,0.32)', border: '1px solid rgba(255,159,10,0.22)', borderRadius: '10px', padding: '0.65rem', display: 'flex', gap: '10px', alignItems: 'center' }}>
                                                            {s.photo_url && (
                                                                <img src={s.photo_url} alt="" style={{ width: '48px', height: '48px', borderRadius: '7px', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(s.photo_url)} />
                                                            )}
                                                            <div style={{ flex: 1 }}>
                                                                <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#FFD60A', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                                    <FlaskConical size={12} />
                                                                    <span>{s.drug_name} — {s.quantity} {s.unit}</span>
                                                                </div>
                                                                <div style={{ fontSize: '0.72rem', color: APPLE_GLASS.muted, marginTop: '2px' }}>
                                                                    Fecha: {s.date || 'S/F'} {s.value_est ? `• Valor estimado: ${s.value_est}` : ''}
                                                                </div>
                                                                {s.notes && <div style={{ fontSize: '0.74rem', color: APPLE_GLASS.secondary, marginTop: '2px' }}>{s.notes}</div>}
                                                            </div>
                                                            <button type="button" onClick={() => setTraffickerForm(prev => ({ ...prev, seized_drugs: prev.seized_drugs.filter((_, i) => i !== idx) }))} style={{ background: 'none', border: 'none', color: APPLE_GLASS.red, cursor: 'pointer', display: 'inline-flex' }}>
                                                                <X size={14} />
                                                            </button>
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
                                            <label className="mac-form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: APPLE_GLASS.green }}>
                                                <MapPin size={13} />
                                                <span>Zonas de Narcóticos donde opera / vende</span>
                                            </label>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.28)', border: `1px solid ${APPLE_GLASS.border}`, padding: '0.75rem', borderRadius: '12px', maxHeight: '130px', overflowY: 'auto' }}>
                                                {narcoticsZones.length === 0 ? (
                                                    <span style={{ fontSize: '0.78rem', color: APPLE_GLASS.muted }}>No hay zonas de narcóticos creadas todavía en el mapa.</span>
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
                                                                    fontSize: '0.75rem',
                                                                    fontWeight: 600,
                                                                    cursor: 'pointer',
                                                                    background: selected ? 'rgba(48, 209, 88, 0.2)' : 'rgba(255,255,255,0.04)',
                                                                    border: selected ? `1px solid ${APPLE_GLASS.green}` : `1px solid ${APPLE_GLASS.border}`,
                                                                    color: selected ? '#FFFFFF' : APPLE_GLASS.muted,
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '5px'
                                                                }}
                                                            >
                                                                <MapPin size={11} color={selected ? APPLE_GLASS.green : APPLE_GLASS.muted} />
                                                                <span>{z.name}</span>
                                                                {selected && <Check size={11} color={APPLE_GLASS.green} />}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>

                                        {/* Linked Incidents */}
                                        <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: '12px', padding: '0.9rem', border: '1px solid rgba(100, 210, 255, 0.22)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', gap: '8px', flexWrap: 'wrap' }}>
                                                <label className="mac-form-label" style={{ margin: 0, color: APPLE_GLASS.cyan, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                    <Zap size={13} />
                                                    <span>Incidentes Ligados ({traffickerForm.incident_ids.length})</span>
                                                </label>
                                                <div className="mac-input-with-icon" style={{ width: '250px' }}>
                                                    <span className="mac-input-icon"><Search size={12} /></span>
                                                    <input
                                                        type="text"
                                                        className="mac-form-input has-icon"
                                                        placeholder="Buscar incidente..."
                                                        value={incidentSearchQuery}
                                                        onChange={e => setIncidentSearchQuery(e.target.value)}
                                                        style={{ fontSize: '0.75rem', padding: '0.32rem 0.6rem 0.32rem 2rem' }}
                                                    />
                                                </div>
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
                                                                padding: '6px 9px', borderRadius: '8px', cursor: 'pointer',
                                                                background: checked ? 'rgba(10, 132, 255, 0.16)' : 'rgba(255,255,255,0.03)',
                                                                border: checked ? '1px solid rgba(10, 132, 255, 0.45)' : '1px solid rgba(255,255,255,0.06)',
                                                                fontSize: '0.78rem'
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                                                <input type="checkbox" checked={checked} readOnly style={{ pointerEvents: 'none', accentColor: APPLE_GLASS.blue }} />
                                                                <span style={{ fontWeight: 600, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                    {inc.tablet_incident_number || inc.tablet_number ? `[#${inc.tablet_incident_number || inc.tablet_number}] ` : ''}{inc.title}
                                                                </span>
                                                            </div>
                                                            {checked && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => { e.stopPropagation(); navigate(`/incidents?incident_id=${incId}`); }}
                                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', background: 'rgba(10,132,255,0.2)', border: 'none', color: APPLE_GLASS.cyan, borderRadius: '6px', padding: '2px 7px', fontSize: '0.7rem', cursor: 'pointer', flexShrink: 0 }}
                                                                >
                                                                    <span>Abrir</span>
                                                                    <ExternalLink size={10} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Linked Interrogations */}
                                        <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: '12px', padding: '0.9rem', border: '1px solid rgba(191, 90, 242, 0.25)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', gap: '8px', flexWrap: 'wrap' }}>
                                                <label className="mac-form-label" style={{ margin: 0, color: APPLE_GLASS.purple, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                    <Mic size={13} />
                                                    <span>Interrogatorios Ligados ({traffickerForm.interrogation_ids.length})</span>
                                                </label>
                                                <div className="mac-input-with-icon" style={{ width: '250px' }}>
                                                    <span className="mac-input-icon"><Search size={12} /></span>
                                                    <input
                                                        type="text"
                                                        className="mac-form-input has-icon"
                                                        placeholder="Buscar interrogatorio..."
                                                        value={interrogationSearchQuery}
                                                        onChange={e => setInterrogationSearchQuery(e.target.value)}
                                                        style={{ fontSize: '0.75rem', padding: '0.32rem 0.6rem 0.32rem 2rem' }}
                                                    />
                                                </div>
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
                                                                padding: '6px 9px', borderRadius: '8px', cursor: 'pointer',
                                                                background: checked ? 'rgba(191, 90, 242, 0.16)' : 'rgba(255,255,255,0.03)',
                                                                border: checked ? '1px solid rgba(191, 90, 242, 0.45)' : '1px solid rgba(255,255,255,0.06)',
                                                                fontSize: '0.78rem'
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                                                <input type="checkbox" checked={checked} readOnly style={{ pointerEvents: 'none', accentColor: APPLE_GLASS.purple }} />
                                                                <span style={{ fontWeight: 600, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                    {it.interrogation_date ? `[${it.interrogation_date}] ` : ''}{it.title} {it.subjects ? `(${it.subjects})` : ''}
                                                                </span>
                                                            </div>
                                                            {checked && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => { e.stopPropagation(); navigate(`/interrogations?id=${it.id}`); }}
                                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', background: 'rgba(191,90,242,0.2)', border: 'none', color: '#e9d5ff', borderRadius: '6px', padding: '2px 7px', fontSize: '0.7rem', cursor: 'pointer', flexShrink: 0 }}
                                                                >
                                                                    <span>Abrir</span>
                                                                    <ExternalLink size={10} />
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

                            <div className="mac-modal-actions" style={{ padding: '0.9rem 1.25rem', borderTop: `1px solid ${APPLE_GLASS.border}`, marginTop: 0 }}>
                                <button type="button" className="mac-btn mac-btn-secondary" onClick={() => setShowTraffickerModal(false)}>Cancelar</button>
                                <button type="submit" className="mac-btn mac-btn-primary" disabled={savingTrafficker} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: APPLE_GLASS.blue, border: 'none' }}>
                                    <Save size={14} />
                                    <span>{savingTrafficker ? 'Guardando...' : 'Guardar Perfil'}</span>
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
                    <div className="mac-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '820px', width: '96%', maxHeight: '92vh', display: 'flex', flexDirection: 'column', background: '#141418', borderRadius: '22px' }}>
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <span className="mac-window-dot close" onClick={() => setShowDrugModal(false)} />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <span className="mac-modal-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                                <FlaskConical size={15} color={APPLE_GLASS.green} />
                                {drugForm.id ? `Ficha de Sustancia: ${drugForm.name}` : 'Registrar Sustancia en Rastreo'}
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        <form onSubmit={handleSaveDrug} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                            <div className="mac-modal-body custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                                    <div>
                                        <label className="mac-form-label">Nombre de la Droga *</label>
                                        <input className="mac-form-input" required value={drugForm.name} onChange={e => setDrugForm({ ...drugForm, name: e.target.value })} placeholder="Ej: Metanfetamina Azul" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label">Nombre Callejero / Alias</label>
                                        <input className="mac-form-input" value={drugForm.street_name} onChange={e => setDrugForm({ ...drugForm, street_name: e.target.value })} placeholder="Ej: Cristal / Ice" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label">Categoría</label>
                                        <select className="mac-form-select" value={drugForm.category} onChange={e => setDrugForm({ ...drugForm, category: e.target.value })}>
                                            {DRUG_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mac-form-label">Nivel de Peligro</label>
                                        <select className="mac-form-select" value={drugForm.danger_level} onChange={e => setDrugForm({ ...drugForm, danger_level: e.target.value })}>
                                            <option value="Bajo">Bajo</option>
                                            <option value="Medio">Medio</option>
                                            <option value="Alto">Alto</option>
                                            <option value="Extremo">Extremo</option>
                                        </select>
                                    </div>
                                </div>

                                {/* Prices & Costs */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem', background: 'rgba(48, 209, 88, 0.06)', border: '1px solid rgba(48, 209, 88, 0.22)', padding: '0.9rem', borderRadius: '14px' }}>
                                    <div>
                                        <label className="mac-form-label" style={{ color: APPLE_GLASS.green, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            <DollarSign size={12} />
                                            <span>Precio de Venta en Calle</span>
                                        </label>
                                        <input className="mac-form-input" value={drugForm.street_price} onChange={e => setDrugForm({ ...drugForm, street_price: e.target.value })} placeholder="Ej: $120 - $180 / gramo" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label" style={{ color: APPLE_GLASS.cyan, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            <Package size={12} />
                                            <span>Precio al por Mayor / Fardo</span>
                                        </label>
                                        <input className="mac-form-input" value={drugForm.wholesale_price} onChange={e => setDrugForm({ ...drugForm, wholesale_price: e.target.value })} placeholder="Ej: $45,000 / kilo" />
                                    </div>
                                    <div>
                                        <label className="mac-form-label" style={{ color: APPLE_GLASS.amber, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            <Sprout size={12} />
                                            <span>Coste de Cultivo / Elaboración</span>
                                        </label>
                                        <input className="mac-form-input" value={drugForm.cultivation_cost} onChange={e => setDrugForm({ ...drugForm, cultivation_cost: e.target.value })} placeholder="Ej: $30 semilla + fertilizante" />
                                    </div>
                                </div>

                                <div>
                                    <label className="mac-form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <FlaskConical size={13} color={APPLE_GLASS.green} />
                                        <span>Cómo se Cultiva / Elabora (Ingredientes, proceso, tiempos)</span>
                                    </label>
                                    <textarea className="mac-form-textarea" rows={3} value={drugForm.cultivation_method} onChange={e => setDrugForm({ ...drugForm, cultivation_method: e.target.value })} placeholder="Describe el cultivo, laboratorio necesario, químicos o precursores utilizados..." />
                                </div>

                                <div>
                                    <label className="mac-form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <Activity size={13} color={APPLE_GLASS.cyan} />
                                        <span>Efectos, Apariencia, Empaquetado y Pureza</span>
                                    </label>
                                    <textarea className="mac-form-textarea" rows={2} value={drugForm.effects_notes} onChange={e => setDrugForm({ ...drugForm, effects_notes: e.target.value })} placeholder="Color, textura, tipo de bolsas/sellos, efectos en consumidores..." />
                                </div>

                                <div>
                                    <label className="mac-form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <FileText size={13} color={APPLE_GLASS.secondary} />
                                        <span>Información Adicional / Inteligencia General</span>
                                    </label>
                                    <textarea className="mac-form-textarea" rows={2} value={drugForm.general_info} onChange={e => setDrugForm({ ...drugForm, general_info: e.target.value })} placeholder="Cualquier dato extra de interés para Narcóticos..." />
                                </div>

                                {/* Zones where sold */}
                                <div>
                                    <label className="mac-form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <MapPin size={13} color={APPLE_GLASS.blue} />
                                        <span>Zonas del Mapa donde se vende esta droga</span>
                                    </label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.28)', border: `1px solid ${APPLE_GLASS.border}`, padding: '0.75rem', borderRadius: '12px', maxHeight: '130px', overflowY: 'auto' }}>
                                        {narcoticsZones.length === 0 ? (
                                            <span style={{ fontSize: '0.78rem', color: APPLE_GLASS.muted }}>No hay zonas de narcóticos creadas todavía.</span>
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
                                                            padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                                            background: selected ? 'rgba(10, 132, 255, 0.22)' : 'rgba(255,255,255,0.04)',
                                                            border: selected ? `1px solid ${APPLE_GLASS.blue}` : `1px solid ${APPLE_GLASS.border}`,
                                                            color: selected ? '#FFFFFF' : APPLE_GLASS.muted,
                                                            display: 'inline-flex', alignItems: 'center', gap: '5px'
                                                        }}
                                                    >
                                                        <MapPin size={11} color={selected ? APPLE_GLASS.cyan : APPLE_GLASS.muted} />
                                                        <span>{z.name}</span>
                                                        {selected && <Check size={11} color={APPLE_GLASS.cyan} />}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {/* Photos Gallery */}
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                        <label className="mac-form-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                            <Camera size={13} color={APPLE_GLASS.green} />
                                            <span>Fotos y Evidencias de la Sustancia</span>
                                        </label>
                                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', color: APPLE_GLASS.green, fontWeight: 600, cursor: 'pointer' }}>
                                            <Plus size={12} />
                                            <span>Subir Fotos</span>
                                            <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => handleUploadDrugPhoto(e.target.files)} />
                                        </label>
                                    </div>
                                    {drugForm.photos.length > 0 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                            {drugForm.photos.map((url, idx) => (
                                                <div key={idx} style={{ position: 'relative', width: '88px', height: '88px', borderRadius: '10px', overflow: 'hidden', border: `1px solid ${APPLE_GLASS.borderStrong}` }}>
                                                    <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in' }} onClick={() => setLightboxUrl(url)} />
                                                    <button
                                                        type="button"
                                                        onClick={() => setDrugForm(prev => ({ ...prev, photos: prev.photos.filter((_, i) => i !== idx) }))}
                                                        style={{ position: 'absolute', top: '3px', right: '3px', background: 'rgba(0,0,0,0.75)', color: APPLE_GLASS.red, border: 'none', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                                                    >
                                                        <X size={11} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="mac-modal-actions" style={{ padding: '0.9rem 1.25rem', borderTop: `1px solid ${APPLE_GLASS.border}`, marginTop: 0 }}>
                                <button type="button" className="mac-btn mac-btn-secondary" onClick={() => setShowDrugModal(false)}>Cancelar</button>
                                <button type="submit" className="mac-btn mac-btn-primary" disabled={savingDrug} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#248A3D', border: 'none' }}>
                                    <Save size={14} />
                                    <span>{savingDrug ? 'Guardando...' : 'Guardar Sustancia'}</span>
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
                    <div className="mac-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px', width: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', background: '#141418', borderRadius: '22px' }}>
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <span className="mac-window-dot close" onClick={() => setShowZoneModal(false)} />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <span className="mac-modal-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <MapPin size={15} color={APPLE_GLASS.green} />
                                {editingZoneId ? 'Editar Zona y Enlaces de Narcóticos' : 'Nueva Zona de Narcóticos (Gang Unit)'}
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        <form onSubmit={handleSaveZoneModal} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                            <div className="mac-modal-body custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                                <div>
                                    <label className="mac-form-label">Nombre de la Zona *</label>
                                    <input className="mac-form-input" required disabled={!isGU && Boolean(editingZoneId)} value={zoneForm.name} onChange={e => setZoneForm({ ...zoneForm, name: e.target.value })} placeholder="Ej: Punto de Venta Vespucci Beach" />
                                </div>

                                {isGU && (
                                    <>
                                        <div>
                                            <label className="mac-form-label">Color del Perímetro</label>
                                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                                {ZONE_COLOR_PRESETS.map(c => (
                                                    <button
                                                        key={c.hex}
                                                        type="button"
                                                        onClick={() => setZoneForm({ ...zoneForm, color: c.hex })}
                                                        style={{
                                                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                                                            padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                                            background: zoneForm.color === c.hex ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.04)',
                                                            border: zoneForm.color === c.hex ? `1px solid ${c.hex}` : `1px solid ${APPLE_GLASS.border}`,
                                                            color: '#FFFFFF'
                                                        }}
                                                    >
                                                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: c.hex }} />
                                                        <span>{c.name}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mac-form-label">Descripción / Notas</label>
                                            <textarea className="mac-form-textarea" rows={2} value={zoneForm.description} onChange={e => setZoneForm({ ...zoneForm, description: e.target.value })} placeholder="Horarios, vendedores habituales, vigilantes..." />
                                        </div>

                                        <div>
                                            <label className="mac-form-label">Banda que controla la zona (Opcional)</label>
                                            <select className="mac-form-select" value={zoneForm.gang_id} onChange={e => setZoneForm({ ...zoneForm, gang_id: e.target.value })}>
                                                <option value="">-- Ninguna --</option>
                                                {gangs.map(g => <option key={g.id || g.gang_id} value={g.id || g.gang_id}>{g.name}</option>)}
                                            </select>
                                        </div>
                                    </>
                                )}

                                {/* Link Drugs */}
                                <div>
                                    <label className="mac-form-label" style={{ color: APPLE_GLASS.green, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <FlaskConical size={12} />
                                        <span>Drogas que se venden en esta zona</span>
                                    </label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.28)', border: `1px solid ${APPLE_GLASS.border}`, padding: '0.7rem', borderRadius: '12px', maxHeight: '130px', overflowY: 'auto' }}>
                                        {drugs.length === 0 ? (
                                            <span style={{ fontSize: '0.78rem', color: APPLE_GLASS.muted }}>Registra drogas en la pestaña "Rastreo de Drogas" primero.</span>
                                        ) : (
                                            drugs.map(d => {
                                                const sel = zoneForm.drug_ids.includes(d.id);
                                                return (
                                                    <button
                                                        key={d.id}
                                                        type="button"
                                                        onClick={() => setZoneForm(prev => ({ ...prev, drug_ids: sel ? prev.drug_ids.filter(x => x !== d.id) : [...prev.drug_ids, d.id] }))}
                                                        style={{
                                                            padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                                            background: sel ? 'rgba(48, 209, 88, 0.2)' : 'rgba(255,255,255,0.04)',
                                                            border: sel ? `1px solid ${APPLE_GLASS.green}` : `1px solid ${APPLE_GLASS.border}`,
                                                            color: sel ? '#FFFFFF' : APPLE_GLASS.muted,
                                                            display: 'inline-flex', alignItems: 'center', gap: '5px'
                                                        }}
                                                    >
                                                        <FlaskConical size={11} color={sel ? APPLE_GLASS.green : APPLE_GLASS.muted} />
                                                        <span>{d.name}</span>
                                                        {sel && <Check size={11} color={APPLE_GLASS.green} />}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {/* Link Traffickers */}
                                <div>
                                    <label className="mac-form-label" style={{ color: APPLE_GLASS.purple, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <Users size={12} />
                                        <span>Narcotraficantes que operan / venden aquí</span>
                                    </label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(0,0,0,0.28)', border: `1px solid ${APPLE_GLASS.border}`, padding: '0.7rem', borderRadius: '12px', maxHeight: '140px', overflowY: 'auto' }}>
                                        {traffickers.length === 0 ? (
                                            <span style={{ fontSize: '0.78rem', color: APPLE_GLASS.muted }}>Registra narcotraficantes en la pestaña de Perfiles primero.</span>
                                        ) : (
                                            traffickers.map(t => {
                                                const sel = zoneForm.trafficker_ids.includes(t.id);
                                                return (
                                                    <button
                                                        key={t.id}
                                                        type="button"
                                                        onClick={() => setZoneForm(prev => ({ ...prev, trafficker_ids: sel ? prev.trafficker_ids.filter(x => x !== t.id) : [...prev.trafficker_ids, t.id] }))}
                                                        style={{
                                                            padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                                                            background: sel ? 'rgba(191, 90, 242, 0.2)' : 'rgba(255,255,255,0.04)',
                                                            border: sel ? `1px solid ${APPLE_GLASS.purple}` : `1px solid ${APPLE_GLASS.border}`,
                                                            color: sel ? '#FFFFFF' : APPLE_GLASS.muted,
                                                            display: 'inline-flex', alignItems: 'center', gap: '5px'
                                                        }}
                                                    >
                                                        <User size={11} color={sel ? APPLE_GLASS.purple : APPLE_GLASS.muted} />
                                                        <span>{t.full_name}{t.alias ? ` "${t.alias}"` : ''}</span>
                                                        {sel && <Check size={11} color={APPLE_GLASS.purple} />}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="mac-modal-actions" style={{ padding: '0.9rem 1.15rem', borderTop: `1px solid ${APPLE_GLASS.border}`, marginTop: 0 }}>
                                <button type="button" className="mac-btn mac-btn-secondary" onClick={() => setShowZoneModal(false)}>Cancelar</button>
                                <button type="submit" className="mac-btn mac-btn-primary" disabled={savingZone} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#248A3D', border: 'none' }}>
                                    <Save size={14} />
                                    <span>{savingZone ? 'Guardando...' : 'Guardar Zona'}</span>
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
                        position: 'fixed', inset: 0, zIndex: 999999, background: 'rgba(0,0,0,0.88)',
                        backdropFilter: 'blur(14px)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', cursor: 'zoom-out'
                    }}
                >
                    <img src={lightboxUrl} alt="Vista ampliada" style={{ maxWidth: '92vw', maxHeight: '90vh', borderRadius: '14px', boxShadow: '0 25px 60px rgba(0,0,0,0.8)' }} />
                </div>
            )}
        </div>
    );
}
