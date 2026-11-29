import { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { uploadImageToStorage, uploadDocumentToStorage, processHtmlImages, getProfileImage, filterBucketImages, stripBase64FromHtml } from '../utils/imageStorage';
import IncidentCard from '../components/IncidentCard';
import OutingCard from '../components/OutingCard';
import { useLanguage } from '../contexts/LanguageContext';
import {
    getOtherJurisdictionSubjects,
    saveOtherJurisdictionSubjects,
    parseOtherJurisdictionText,
    matchesOtherJurisdiction,
    getTransferredIncidentIds,
    setIncidentTransferred,
    DEFAULT_OTHER_JURISDICTION_RAW
} from '../utils/otherJurisdiction';
import {
    DEFAULT_WIPE_FOLDER,
    getActiveIncidentsWipeFolder,
    setActiveIncidentsWipeFolder,
    getIncidentsWipeFoldersList,
    createIncidentsWipeFolder,
    deleteIncidentsWipeFolder,
    moveIncidentsToWipeFolder,
    getIncidentsWipeFoldersStats
} from '../services/incidentsWipeService';
import { getActiveGangsWipeFolder } from '../services/gangsWipeService';
import '../index.css';

function Incidents() {
    const [incidents, setIncidents] = useState([]);
    const [outings, setOutings] = useState([]);
    const [loading, setLoading] = useState(true);
    const { t } = useLanguage();
    const [searchParams, setSearchParams] = useSearchParams();
    const highlightedRef = useRef(null);

    // Current logged-in user
    const [currentUser, setCurrentUser] = useState(null);

    // --- WIPE MANAGEMENT STATE ---
    const [activeWipeFolder, setActiveWipeFolderState] = useState(DEFAULT_WIPE_FOLDER);
    const [viewingWipeFolder, setViewingWipeFolder] = useState(DEFAULT_WIPE_FOLDER);
    const [wipeFolders, setWipeFolders] = useState([DEFAULT_WIPE_FOLDER]);
    const [wipeStats, setWipeStats] = useState({});
    const [selectedIncidentIds, setSelectedIncidentIds] = useState([]);
    const [selectedOutingIds, setSelectedOutingIds] = useState([]);
    const [selectionMode, setSelectionMode] = useState(false);
    const [showWipeManagerModal, setShowWipeManagerModal] = useState(false);
    const [showMoveIncidentsModal, setShowMoveIncidentsModal] = useState(false);
    const [moveScope, setMoveScope] = useState('selected'); // 'selected' | 'all'
    const [moveTargetType, setMoveTargetType] = useState('existing'); // 'existing' | 'new'
    const [targetMoveFolder, setTargetMoveFolder] = useState('');
    const [newMoveFolderInput, setNewMoveFolderInput] = useState('');
    const [newFolderInput, setNewFolderInput] = useState('');
    const [wipeActionLoading, setWipeActionLoading] = useState(false);

    // Check if current user is an administrator
    const isAdmin = Boolean(
        currentUser && (
            (currentUser.rol || '').toLowerCase().trim() === 'administrador' ||
            (currentUser.rol || '').toLowerCase().trim() === 'superadmin' ||
            (currentUser.rol || '').toLowerCase().includes('admin')
        )
    );

    const [searchTerm, setSearchTerm] = useState('');
    const [selectedGangName, setSelectedGangName] = useState('');
    const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
    const searchHighlightedRef = useRef(null);

    // --- OTRA JURISDICCIÓN STATE ---
    const [otherJurisdictionRaw, setOtherJurisdictionRaw] = useState(() => {
        try {
            const cached = localStorage.getItem('other_jurisdiction_subjects_v1');
            return cached !== null && cached !== undefined ? cached : DEFAULT_OTHER_JURISDICTION_RAW;
        } catch {
            return DEFAULT_OTHER_JURISDICTION_RAW;
        }
    });
    const [parsedOtherJurisdiction, setParsedOtherJurisdiction] = useState(() => {
        try {
            const cached = localStorage.getItem('other_jurisdiction_subjects_v1');
            const initial = cached !== null && cached !== undefined ? cached : DEFAULT_OTHER_JURISDICTION_RAW;
            return parseOtherJurisdictionText(initial);
        } catch {
            return parseOtherJurisdictionText(DEFAULT_OTHER_JURISDICTION_RAW);
        }
    });
    const [transferredIncidentIds, setTransferredIncidentIds] = useState(new Set());
    const [isOtherJurisdictionFilterActive, setIsOtherJurisdictionFilterActive] = useState(false);
    const [onlyShowOtherJurisdictionMatches, setOnlyShowOtherJurisdictionMatches] = useState(true);
    const [showOtherJurisdictionModal, setShowOtherJurisdictionModal] = useState(false);
    const [tempOtherJurisdictionText, setTempOtherJurisdictionText] = useState(() => {
        try {
            const cached = localStorage.getItem('other_jurisdiction_subjects_v1');
            return cached !== null && cached !== undefined ? cached : DEFAULT_OTHER_JURISDICTION_RAW;
        } catch {
            return DEFAULT_OTHER_JURISDICTION_RAW;
        }
    });
    const [isSavingSubjects, setIsSavingSubjects] = useState(false);

    // Modals
    const [showIncidentModal, setShowIncidentModal] = useState(false);
    const [showEditIncidentModal, setShowEditIncidentModal] = useState(false);
    const [editingIncident, setEditingIncident] = useState(null);
    const [showOutingModal, setShowOutingModal] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [expandedImage, setExpandedImage] = useState(null);
    const [showEditOutingModal, setShowEditOutingModal] = useState(false);
    const [editingOuting, setEditingOuting] = useState(null);

    // Data for Selectors
    const [users, setUsers] = useState([]);
    const [gangs, setGangs] = useState([]); // List of gangs for selection
    const [interrogations, setInterrogations] = useState([]); // List of interrogations for selection

    // --- FORM STATE: INCIDENT ---
    const [incTitle, setIncTitle] = useState('');
    const [incLocation, setIncLocation] = useState('');
    const [incDate, setIncDate] = useState('');
    const [incTablet, setIncTablet] = useState('');
    const [incDesc, setIncDesc] = useState('');
    const [incGangIds, setIncGangIds] = useState([]); // Changed to array for multiple gangs
    const [incInterrogationIds, setIncInterrogationIds] = useState([]); // Array of linked interrogation IDs
    const [incImages, setIncImages] = useState([]);
    const [incTransferred, setIncTransferred] = useState(false);

    // --- FORM STATE: OUTING ---
    const [outTitle, setOutTitle] = useState('');
    const [outDate, setOutDate] = useState('');
    const [outDetectives, setOutDetectives] = useState([]); // Array of IDs
    const [outReason, setOutReason] = useState('');
    const [outInfo, setOutInfo] = useState('');
    const [outGangIds, setOutGangIds] = useState([]); // Changed to array for multiple gangs
    const [outInterrogationIds, setOutInterrogationIds] = useState([]); // Array of linked interrogation IDs
    const [outTag, setOutTag] = useState('');
    const [outImages, setOutImages] = useState([]);
    const [outDocuments, setOutDocuments] = useState([]);
    // --- PAGINATION / LIMITS (20 ITEMS PER SECTION) ---
    const [visibleGeneralCount, setVisibleGeneralCount] = useState(20);
    const [visibleLinkedCount, setVisibleLinkedCount] = useState(20);
    const [visibleOutingsCount, setVisibleOutingsCount] = useState(20);

    useEffect(() => {
        let isMounted = true;
        const loadInitial = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            let uProfile = null;
            if (user) {
                const { data } = await supabase.from('users').select('id, rol, rango, divisions').eq('id', user.id).single();
                uProfile = data;
                if (isMounted) setCurrentUser(data);
            }

            const activeWipe = await getActiveIncidentsWipeFolder();
            const folders = await getIncidentsWipeFoldersList();
            const stats = await getIncidentsWipeFoldersStats();

            if (isMounted) {
                setActiveWipeFolderState(activeWipe);
                setViewingWipeFolder(activeWipe);
                setWipeFolders(folders);
                setWipeStats(stats);
                loadData(activeWipe, uProfile);
                fetchUsers();
                fetchGangs(activeWipe);
                fetchInterrogations();
                loadOtherJurisdictionData();
            }
        };
        loadInitial();
        return () => { isMounted = false; };
    }, []);

    // Re-fetch when viewingWipeFolder changes
    useEffect(() => {
        if (currentUser) {
            loadData(viewingWipeFolder);
            fetchGangs(viewingWipeFolder);
        }
    }, [viewingWipeFolder]);

    const loadOtherJurisdictionData = async () => {
        try {
            const raw = await getOtherJurisdictionSubjects();
            if (raw !== null && raw !== undefined) {
                setOtherJurisdictionRaw(raw);
                setParsedOtherJurisdiction(parseOtherJurisdictionText(raw));
                setTempOtherJurisdictionText(raw);
            }
            const transferred = await getTransferredIncidentIds();
            setTransferredIncidentIds(new Set(transferred || []));
        } catch (e) {
            console.error('Error loading other jurisdiction data:', e);
        }
    };

    const isTransferred = (inc) => {
        if (!inc) return false;
        const id = inc.record_id || inc.id;
        return transferredIncidentIds.has(id);
    };

    const handleToggleTransfer = async (inc) => {
        if (!inc) return;
        const id = inc.record_id || inc.id;
        const currentlyTransferred = isTransferred(inc);
        const nextState = !currentlyTransferred;

        setTransferredIncidentIds(prev => {
            const next = new Set(prev);
            if (nextState) next.add(id);
            else next.delete(id);
            return next;
        });

        await setIncidentTransferred(id, nextState);
    };

    const handleSaveOtherJurisdictionSubjects = async () => {
        setIsSavingSubjects(true);
        try {
            const saved = await saveOtherJurisdictionSubjects(tempOtherJurisdictionText);
            setOtherJurisdictionRaw(saved);
            const parsed = parseOtherJurisdictionText(saved);
            setParsedOtherJurisdiction(parsed);
            setShowOtherJurisdictionModal(false);
            alert('✓ Lista de personas de Otra Jurisdicción guardada exitosamente.');
        } catch (e) {
            alert('Error guardando la lista: ' + e.message);
        } finally {
            setIsSavingSubjects(false);
        }
    };

    const handleRestoreDefaultSubjects = () => {
        if (window.confirm('¿Restablecer la lista a los nombres y códigos oficiales por defecto?')) {
            setTempOtherJurisdictionText(DEFAULT_OTHER_JURISDICTION_RAW);
        }
    };

    const handleToggleOtherJurisdictionFilter = () => {
        const nextState = !isOtherJurisdictionFilterActive;
        setIsOtherJurisdictionFilterActive(nextState);
        if (nextState) {
            setSearchTerm('');
            setSelectedGangName('');
            setCurrentMatchIndex(0);
            setOnlyShowOtherJurisdictionMatches(true);
        } else {
            setOnlyShowOtherJurisdictionMatches(true);
        }
    };

    // Scroll to highlighted element after data loads
    useEffect(() => {
        if (!loading && highlightedRef.current) {
            setTimeout(() => {
                highlightedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 150);
        }
    }, [loading]);

    // Map each incident to its matched subject from Otra Jurisdicción
    const matchedSubjectsMap = useMemo(() => {
        const map = new Map();
        if (!parsedOtherJurisdiction || parsedOtherJurisdiction.length === 0) return map;
        for (const inc of incidents) {
            const res = matchesOtherJurisdiction(inc, parsedOtherJurisdiction);
            if (res.matches) {
                map.set(inc.record_id, res.matchedSubject);
            }
        }
        return map;
    }, [incidents, parsedOtherJurisdiction]);

    // Filter to only Informes Generales (unlinked incidents AND not transferred)
    const generalIncidents = useMemo(() => incidents.filter(i => !i.gang_id && !isTransferred(i)), [incidents, transferredIncidentIds]);
    // Filter to Informes Vinculados (gang-linked OR transferred to other jurisdiction)
    const linkedIncidents = useMemo(() => incidents.filter(i => i.gang_id || isTransferred(i)), [incidents, transferredIncidentIds]);

    // Compute search matches:
    // - If isOtherJurisdictionFilterActive -> Search ONLY in generalIncidents (unlinked/untransferred reports) matching other jurisdiction
    // - If selectedGangName is set -> Search ONLY in generalIncidents (unlinked reports) for gang members
    // - If searchTerm is set -> Search across ALL incidents (General & Linked) for report number/text/author
    const searchMatches = useMemo(() => {
        if (isOtherJurisdictionFilterActive) {
            // Solo buscar y coincidir en la columna de Informes Generales (avisos sin ligar y sin traspasar)
            return generalIncidents
                .filter(inc => matchedSubjectsMap.has(inc.record_id))
                .map(inc => inc.record_id);
        }

        if (selectedGangName && selectedGangName.trim() !== '') {
            const term = selectedGangName.toLowerCase().trim();
            const matchedGang = gangs.find(g => g.name && g.name.toLowerCase() === term);

            const searchTerms = [term];
            if (matchedGang && matchedGang.gang_members) {
                matchedGang.gang_members.forEach(m => {
                    if (m.name) {
                        const nameLower = m.name.toLowerCase().trim();
                        searchTerms.push(nameLower);

                        const bracketMatch = m.name.match(/\[([^\]]+)\]/);
                        if (bracketMatch && bracketMatch[1]) {
                            searchTerms.push(bracketMatch[1].toLowerCase().trim());
                        }
                    }
                });
            }

            return generalIncidents.filter(inc => {
                return searchTerms.some(sTerm => {
                    return (
                        (inc.title && inc.title.toLowerCase().includes(sTerm)) ||
                        (inc.description && inc.description.toLowerCase().includes(sTerm)) ||
                        (inc.location && inc.location.toLowerCase().includes(sTerm)) ||
                        (inc.author_name && inc.author_name.toLowerCase().includes(sTerm))
                    );
                });
            }).map(inc => inc.record_id);
        }

        if (!searchTerm || typeof searchTerm !== 'string' || searchTerm.trim() === '') return [];

        const term = searchTerm.toLowerCase().trim();
        const cleanSTerm = term.replace(/^#/, '');

        return incidents.filter(inc => {
            return (
                (inc.title && inc.title.toLowerCase().includes(term)) ||
                (inc.description && inc.description.toLowerCase().includes(term)) ||
                (inc.tablet_incident_number && inc.tablet_incident_number.toString().toLowerCase().includes(cleanSTerm)) ||
                (inc.location && inc.location.toLowerCase().includes(term)) ||
                (inc.author_name && inc.author_name.toLowerCase().includes(term)) ||
                (inc.gang_names && inc.gang_names.some(gName => gName.toLowerCase().includes(term))) ||
                (inc.record_id && inc.record_id.toLowerCase().includes(term))
            );
        }).map(inc => inc.record_id);
    }, [incidents, generalIncidents, searchTerm, selectedGangName, gangs, isOtherJurisdictionFilterActive, transferredIncidentIds, matchedSubjectsMap]);

    const visibleGeneralIncidents = useMemo(() => {
        let list = generalIncidents;
        if (isOtherJurisdictionFilterActive && onlyShowOtherJurisdictionMatches) {
            list = list.filter(inc => searchMatches.includes(inc.record_id));
        }
        if (searchTerm || selectedGangName || isOtherJurisdictionFilterActive || searchParams.get('incident_id')) {
            return list;
        }
        return list.slice(0, visibleGeneralCount);
    }, [generalIncidents, visibleGeneralCount, searchTerm, selectedGangName, isOtherJurisdictionFilterActive, onlyShowOtherJurisdictionMatches, searchMatches, searchParams]);

    const visibleLinkedIncidents = useMemo(() => {
        // Al filtrar por avisos de otra jurisdicción, solo se muestran avisos de informes generales y no los que ya están ligados
        if (isOtherJurisdictionFilterActive) {
            return [];
        }
        let list = linkedIncidents;
        if (searchTerm || searchParams.get('incident_id')) {
            return list;
        }
        return list.slice(0, visibleLinkedCount);
    }, [linkedIncidents, visibleLinkedCount, searchTerm, isOtherJurisdictionFilterActive, searchParams]);

    const visibleOutings = useMemo(() => {
        if (searchParams.get('outing_id')) return outings;
        return outings.slice(0, visibleOutingsCount);
    }, [outings, visibleOutingsCount, searchParams]);

    const goToNextMatch = () => {
        if (searchMatches.length === 0) return;
        setCurrentMatchIndex(prev => (prev + 1) % searchMatches.length);
    };

    const goToPrevMatch = () => {
        if (searchMatches.length === 0) return;
        setCurrentMatchIndex(prev => (prev - 1 + searchMatches.length) % searchMatches.length);
    };

    // Scroll to search highlighted element
    useEffect(() => {
        if (searchMatches.length > 0 && searchHighlightedRef.current) {
            const el = searchHighlightedRef.current;
            const timer = setTimeout(() => {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 50);
            return () => clearTimeout(timer);
        }
    }, [searchTerm, selectedGangName, currentMatchIndex]);

    const loadData = async (targetWipe = viewingWipeFolder, userProfile = currentUser) => {
        setLoading(true);
        const user = userProfile || currentUser;
        const userIsAdmin = Boolean(
            user && (
                (user.rol || '').toLowerCase().trim() === 'administrador' ||
                (user.rol || '').toLowerCase().trim() === 'superadmin' ||
                (user.rol || '').toLowerCase().includes('admin')
            )
        );

        // Regular users are strictly limited to activeWipeFolder
        const wipeToQuery = userIsAdmin 
            ? (targetWipe || activeWipeFolder || DEFAULT_WIPE_FOLDER) 
            : (activeWipeFolder || DEFAULT_WIPE_FOLDER);

        let incRes = await supabase.rpc('get_incidents_v2', { p_wipe_folder: wipeToQuery });
        if (incRes.error) {
            incRes = await supabase.rpc('get_incidents_v2');
        }
        const outRes = await supabase.rpc('get_outings');

        if (incRes.error) console.error("Incidents Error:", incRes.error);
        if (outRes.error) {
            console.error("Outings Error:", outRes.error);
            alert("Error loading outings: " + outError.message);
        }

        // Direct wipe map from tables to guarantee 100% accurate wipe filtering regardless of RPC signature
        const [incWipesRes, outWipesRes] = await Promise.allSettled([
            supabase.from('incidents').select('id, wipe_folder'),
            supabase.from('outings').select('id, wipe_folder')
        ]);

        const incWipeMap = new Map();
        if (incWipesRes.status === 'fulfilled' && incWipesRes.value?.data) {
            incWipesRes.value.data.forEach(r => {
                incWipeMap.set(r.id, (r.wipe_folder || '').trim() || DEFAULT_WIPE_FOLDER);
            });
        }

        const outWipeMap = new Map();
        if (outWipesRes.status === 'fulfilled' && outWipesRes.value?.data) {
            outWipesRes.value.data.forEach(r => {
                outWipeMap.set(r.id, (r.wipe_folder || '').trim() || DEFAULT_WIPE_FOLDER);
            });
        }

        const rawIncidents = incRes.data || [];
        const rawOutings = outRes.data || [];

        const filteredIncidents = rawIncidents.filter(inc => {
            const incId = inc.record_id || inc.id;
            const itemWipe = (inc.wipe_folder || incWipeMap.get(incId) || DEFAULT_WIPE_FOLDER).trim();
            if (wipeToQuery === DEFAULT_WIPE_FOLDER) {
                return !itemWipe || itemWipe === DEFAULT_WIPE_FOLDER;
            }
            return itemWipe === wipeToQuery;
        });

        const filteredOutings = rawOutings.filter(out => {
            const outId = out.record_id || out.id;
            const itemWipe = (out.wipe_folder || outWipeMap.get(outId) || DEFAULT_WIPE_FOLDER).trim();
            if (wipeToQuery === DEFAULT_WIPE_FOLDER) {
                return !itemWipe || itemWipe === DEFAULT_WIPE_FOLDER;
            }
            return itemWipe === wipeToQuery;
        });

        const sanitizedIncidents = filteredIncidents.map(inc => {
            const incId = inc.record_id || inc.id;
            return {
                ...inc,
                record_id: incId,
                wipe_folder: (inc.wipe_folder || incWipeMap.get(incId) || DEFAULT_WIPE_FOLDER).trim(),
                images: filterBucketImages(inc.images),
                author_avatar: getProfileImage(inc.author_avatar, '/logowebp/anon.webp'),
                description: stripBase64FromHtml(inc.description),
                gang_names: inc.gang_names || []
            };
        });

        const sanitizedOutings = filteredOutings.map(out => {
            const outId = out.record_id || out.id;
            return {
                ...out,
                record_id: outId,
                wipe_folder: (out.wipe_folder || outWipeMap.get(outId) || DEFAULT_WIPE_FOLDER).trim(),
                images: filterBucketImages(out.images),
                documents: Array.isArray(out.documents) ? out.documents : [],
                author_avatar: getProfileImage(out.author_avatar, '/logowebp/anon.webp'),
                info_obtained: stripBase64FromHtml(out.info_obtained),
                detectives: (out.detectives && Array.isArray(out.detectives))
                    ? out.detectives.map(d => ({ ...d, avatar: getProfileImage(d.avatar, '/logowebp/anon.webp') }))
                    : []
            };
        });

        setIncidents(sanitizedIncidents);
        setOutings(sanitizedOutings);
        setLoading(false);
    };

    // -------------------------------------------------------------
    // WIPE MANAGEMENT HANDLERS (ADMIN ONLY)
    // -------------------------------------------------------------

    const handleChangeViewingWipe = (newFolder) => {
        setViewingWipeFolder(newFolder);
        setSelectedIncidentIds([]);
        setSelectedOutingIds([]);
    };

    const handleMakeActiveWipe = async (folder) => {
        if (!isAdmin) return;
        setWipeActionLoading(true);
        try {
            const ok = await setActiveIncidentsWipeFolder(folder);
            if (ok) {
                setActiveWipeFolderState(folder);
                const stats = await getIncidentsWipeFoldersStats();
                setWipeStats(stats);
                alert(`✓ Carpeta "${folder}" establecida como la carpeta activa en la página de incidentes.`);
            }
        } catch (err) {
            alert('Error: ' + err.message);
        } finally {
            setWipeActionLoading(false);
        }
    };

    const handleCreateNewFolder = async (e) => {
        e?.preventDefault?.();
        const trimmed = (newFolderInput || '').trim();
        if (!trimmed) {
            alert('Introduce un nombre para la carpeta de Wipe.');
            return;
        }

        setWipeActionLoading(true);
        try {
            const updated = await createIncidentsWipeFolder(trimmed);
            setWipeFolders(updated);
            setNewFolderInput('');
            const stats = await getIncidentsWipeFoldersStats();
            setWipeStats(stats);
            alert(`✓ Carpeta "${trimmed}" creada correctamente.`);
        } catch (err) {
            alert('Error: ' + err.message);
        } finally {
            setWipeActionLoading(false);
        }
    };

    const handleDeleteFolder = async (folder) => {
        if (!isAdmin) return;
        if (folder === DEFAULT_WIPE_FOLDER) {
            alert('No se puede eliminar la carpeta predeterminada "Actual".');
            return;
        }

        const confirmDelete = window.confirm(
            `¿Estás seguro de que deseas eliminar la carpeta de wipe "${folder}"?\n\n` +
            `Si contiene informes o salidas guardadas, serán transferidos automáticamente a la carpeta "${DEFAULT_WIPE_FOLDER}".`
        );
        if (!confirmDelete) return;

        setWipeActionLoading(true);
        try {
            const updated = await deleteIncidentsWipeFolder(folder, DEFAULT_WIPE_FOLDER);
            setWipeFolders(updated);
            if (viewingWipeFolder === folder) {
                setViewingWipeFolder(DEFAULT_WIPE_FOLDER);
            }
            const active = await getActiveIncidentsWipeFolder();
            setActiveWipeFolderState(active);
            const stats = await getIncidentsWipeFoldersStats();
            setWipeStats(stats);
            await loadData(viewingWipeFolder === folder ? DEFAULT_WIPE_FOLDER : viewingWipeFolder);
            alert(`✓ Carpeta "${folder}" eliminada.`);
        } catch (err) {
            alert('Error eliminando carpeta: ' + err.message);
        } finally {
            setWipeActionLoading(false);
        }
    };

    const handleOpenMoveModal = (scope = null) => {
        const totalSelected = selectedIncidentIds.length + selectedOutingIds.length;
        if (scope === 'selected' || (totalSelected > 0 && scope !== 'all')) {
            setMoveScope('selected');
        } else {
            setMoveScope('all');
        }

        const otherFolder = wipeFolders.find(f => f !== viewingWipeFolder) || '';
        if (otherFolder) {
            setTargetMoveFolder(otherFolder);
            setMoveTargetType('existing');
        } else {
            setTargetMoveFolder('');
            setMoveTargetType('new');
        }
        setNewMoveFolderInput('');
        setShowMoveIncidentsModal(true);
    };

    const handleConfirmMoveIncidents = async () => {
        let destination = targetMoveFolder;
        if (moveTargetType === 'new') {
            destination = (newMoveFolderInput || '').trim();
            if (!destination) {
                alert('Por favor introduce un nombre para la nueva carpeta de Wipe.');
                return;
            }
        }

        if (!destination) {
            alert('Por favor selecciona o crea una carpeta de destino.');
            return;
        }

        if (destination === viewingWipeFolder && moveScope === 'all') {
            alert('La carpeta de destino debe ser diferente a la carpeta actual.');
            return;
        }

        setWipeActionLoading(true);
        try {
            if (moveScope === 'selected') {
                const totalSelected = selectedIncidentIds.length + selectedOutingIds.length;
                if (totalSelected === 0) {
                    alert('No hay informes ni salidas seleccionadas a mano.');
                    return;
                }
                await moveIncidentsToWipeFolder({
                    incidentIds: selectedIncidentIds,
                    outingIds: selectedOutingIds,
                    targetFolder: destination
                });
                alert(`✓ Se han movido ${totalSelected} elemento(s) (${selectedIncidentIds.length} informe(s) y ${selectedOutingIds.length} salida(s)) a la carpeta "${destination}".`);
            } else {
                await moveIncidentsToWipeFolder({
                    incidentIds: 'all',
                    sourceFolder: viewingWipeFolder,
                    targetFolder: destination
                });
                alert(`✓ Todos los informes y salidas de "${viewingWipeFolder}" se han almacenado en la carpeta "${destination}".`);
            }

            setShowMoveIncidentsModal(false);
            setSelectedIncidentIds([]);
            setSelectedOutingIds([]);
            setSelectionMode(false);

            const updatedFolders = await getIncidentsWipeFoldersList();
            setWipeFolders(updatedFolders);
            const stats = await getIncidentsWipeFoldersStats();
            setWipeStats(stats);
            await loadData(viewingWipeFolder);
        } catch (err) {
            alert('Error al mover los registros: ' + err.message);
        } finally {
            setWipeActionLoading(false);
        }
    };

    const toggleIncidentSelection = (id) => {
        setSelectedIncidentIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const toggleOutingSelection = (id) => {
        setSelectedOutingIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const handleSelectAllVisible = () => {
        const visibleIncIds = [...visibleGeneralIncidents, ...visibleLinkedIncidents].map(i => i.record_id);
        const visibleOutIds = visibleOutings.map(o => o.record_id);
        const allVisibleIds = [...visibleIncIds, ...visibleOutIds];

        const allIncsSelected = visibleIncIds.length === 0 || visibleIncIds.every(id => selectedIncidentIds.includes(id));
        const allOutsSelected = visibleOutIds.length === 0 || visibleOutIds.every(id => selectedOutingIds.includes(id));

        if (allIncsSelected && allOutsSelected && allVisibleIds.length > 0) {
            setSelectedIncidentIds(prev => prev.filter(id => !visibleIncIds.includes(id)));
            setSelectedOutingIds(prev => prev.filter(id => !visibleOutIds.includes(id)));
        } else {
            setSelectedIncidentIds(Array.from(new Set([...selectedIncidentIds, ...visibleIncIds])));
            setSelectedOutingIds(Array.from(new Set([...selectedOutingIds, ...visibleOutIds])));
        }
    };

    const fetchUsers = async () => {
        const { data } = await supabase.from('users').select('id, nombre, apellido, rango').order('rango');
        setUsers(data || []);
    };

    const fetchGangs = async (targetWipeFolder = viewingWipeFolder) => {
        try {
            // Fetch gangs and their members along with wipe_folder to only show gangs from current wipe folder
            const [rpcRes, wipesRes, activeGangsRes] = await Promise.allSettled([
                supabase.rpc('get_gangs_data'),
                supabase.from('gangs').select('id, wipe_folder'),
                getActiveGangsWipeFolder()
            ]);

            if (rpcRes.status === 'rejected' || rpcRes.value?.error) {
                console.error("Error fetching gangs for incidents filter:", rpcRes.value?.error || rpcRes.reason);
                return;
            }

            const gangWipeMap = new Map();
            if (wipesRes.status === 'fulfilled' && wipesRes.value?.data) {
                wipesRes.value.data.forEach(r => {
                    gangWipeMap.set(r.id, (r.wipe_folder || '').trim() || DEFAULT_WIPE_FOLDER);
                });
            }

            const rawGangs = rpcRes.value?.data || [];
            const targetFolder = (targetWipeFolder || DEFAULT_WIPE_FOLDER).trim();
            const activeGangsFolder = (activeGangsRes.status === 'fulfilled' && activeGangsRes.value)
                ? activeGangsRes.value
                : DEFAULT_WIPE_FOLDER;

            const filteredGangs = rawGangs.filter(g => {
                const itemWipe = (g.wipe_folder || gangWipeMap.get(g.gang_id) || gangWipeMap.get(g.id) || DEFAULT_WIPE_FOLDER).trim();
                if (targetFolder.toLowerCase() === DEFAULT_WIPE_FOLDER.toLowerCase()) {
                    return !itemWipe ||
                           itemWipe.toLowerCase() === DEFAULT_WIPE_FOLDER.toLowerCase() ||
                           itemWipe.toLowerCase() === activeGangsFolder.toLowerCase();
                }
                return itemWipe.toLowerCase() === targetFolder.toLowerCase();
            });

            const mappedGangs = filteredGangs.map(g => ({
                id: g.gang_id,
                name: g.name,
                gang_members: g.members || [],
                wipe_folder: (g.wipe_folder || gangWipeMap.get(g.gang_id) || gangWipeMap.get(g.id) || DEFAULT_WIPE_FOLDER).trim()
            })).sort((a, b) => (a.name || '').localeCompare(b.name || ''));

            setGangs(mappedGangs);

            // Si la banda seleccionada previamente ya no pertenece a la carpeta actual, limpiar selección
            setSelectedGangName(prev => {
                if (!prev) return '';
                const stillExists = mappedGangs.some(g => g.name && g.name.toLowerCase() === prev.toLowerCase().trim());
                return stillExists ? prev : '';
            });
        } catch (err) {
            console.error("Error fetching gangs for incidents filter:", err);
        }
    };

    const fetchInterrogations = async () => {
        // Fetch available interrogations for linking
        console.log("Fetching interrogations...");
        const { data, error } = await supabase.rpc('get_available_interrogations_to_link');
        if (error) console.error("Error fetching interrogations:", error);
        if (data) {
            console.log("Interrogations fetched:", data);
            setInterrogations(data);
        }
    };

    // --- IMAGE HANDLING ---
    const handleImageUpload = (e, setState) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        files.forEach(file => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const MAX_WIDTH = 800;
                    const scaleSize = img.width > MAX_WIDTH ? (MAX_WIDTH / img.width) : 1;
                    canvas.width = img.width * scaleSize;
                    canvas.height = img.height * scaleSize;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
                    setState(prev => [...prev, dataUrl]);
                };
            };
        });
    };

    const handleDocumentUpload = (e, setState) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        const MAX_SIZE_MB = 50;
        const MAX_BYTES = MAX_SIZE_MB * 1024 * 1024;
        const validDocs = [];
        const oversized = [];

        files.forEach(file => {
            if (file.size > MAX_BYTES) {
                oversized.push(`${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)`);
            } else {
                validDocs.push({
                    file: file,
                    name: file.name,
                    size: file.size,
                    type: file.type || 'application/pdf',
                    isNew: true
                });
            }
        });

        if (oversized.length > 0) {
            alert(`Los siguientes archivos superan el límite máximo de ${MAX_SIZE_MB}MB:\n\n${oversized.join('\n')}\n\nPor favor, comprime el archivo o selecciona uno de menor tamaño.`);
        }

        if (validDocs.length > 0) {
            setState(prev => [...prev, ...validDocs]);
        }
        e.target.value = '';
    };

    // --- SUBMIT HANDLERS ---
    const handleSubmitIncident = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            if (incTablet && incTablet.trim() !== '') {
                const trimmedTablet = incTablet.trim();
                const { data: existing } = await supabase
                    .from('incidents')
                    .select('id, tablet_incident_number')
                    .ilike('tablet_incident_number', trimmedTablet);

                const isDuplicate = (existing && existing.length > 0) || incidents.some(i => i.tablet_incident_number && i.tablet_incident_number.toString().trim().toLowerCase() === trimmedTablet.toLowerCase());

                if (isDuplicate) {
                    const warningMsg = (t('tabletExistsWarning') || "El número de informe tablet '{number}' ya se encuentra en la BBDD, ¿estás seguro de que quieres añadirlo?").replace('{number}', trimmedTablet);
                    if (!window.confirm(warningMsg)) {
                        setSubmitting(false);
                        return;
                    }
                }
            }

            // Format title with tablet number if present
            const finalTitle = incTablet ? `[${incTablet}] ${incTitle}` : incTitle;

            let uploadedImages = [];
            if (incImages && incImages.length > 0) {
                uploadedImages = await Promise.all(
                    incImages.map(img => (img && img.startsWith('data:')) ? uploadImageToStorage(img, 'incidents') : Promise.resolve(img))
                );
            }

            const finalDesc = await processHtmlImages(incDesc, 'incidents');

            const { data: newId, error } = await supabase.rpc('create_incident_v2', {
                p_title: finalTitle,
                p_location: incLocation,
                p_occurred_at: new Date(incDate).toISOString(),
                p_tablet_number: incTablet,
                p_description: finalDesc,
                p_images: uploadedImages
            });
            if (error) throw error;

            // Link to multiple gangs
            if (incGangIds.length > 0) {
                for (const gangId of incGangIds) {
                    await supabase.rpc('link_incident_gang', { p_incident_id: newId, p_gang_id: gangId });
                }
            }

            // Link to Interrogations
            if (incInterrogationIds.length > 0) {
                for (const intId of incInterrogationIds) {
                    await supabase.rpc('link_incident_interrogation', { p_incident_id: newId, p_interrogation_id: intId });
                }
            }

            // If marked as transferred to another jurisdiction, register it
            if (incTransferred && newId) {
                await setIncidentTransferred(newId, true);
                setTransferredIncidentIds(prev => new Set([...prev, newId]));
            }

            // Assign incident to current viewing or active wipe folder
            if (newId) {
                const folderToAssign = viewingWipeFolder || activeWipeFolder || DEFAULT_WIPE_FOLDER;
                await supabase
                    .from('incidents')
                    .update({ wipe_folder: folderToAssign })
                    .eq('id', newId);
            }

            setShowIncidentModal(false);
            resetIncidentForm();
            loadData(viewingWipeFolder);
        } catch (err) {
            alert('Error creating incident: ' + err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmitOuting = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            let uploadedImages = [];
            if (outImages && outImages.length > 0) {
                uploadedImages = await Promise.all(
                    outImages.map(img => (img && img.startsWith('data:')) ? uploadImageToStorage(img, 'incidents') : Promise.resolve(img))
                );
            }

            let uploadedDocuments = [];
            if (outDocuments && outDocuments.length > 0) {
                uploadedDocuments = await Promise.all(
                    outDocuments.map(async (doc) => {
                        if (doc.isNew && doc.file) {
                            return await uploadDocumentToStorage(doc.file, 'documents');
                        }
                        return doc;
                    })
                );
                uploadedDocuments = uploadedDocuments.filter(d => d && d.url);
            }

            const finalInfo = await processHtmlImages(outInfo, 'incidents');

            const { data: newId, error } = await supabase.rpc('create_outing', {
                p_title: outTitle,
                p_occurred_at: new Date(outDate).toISOString(),
                p_reason: outReason,
                p_info_obtained: finalInfo,
                p_images: uploadedImages,
                p_detective_ids: outDetectives,
                p_tag: outTag || null,
                p_documents: uploadedDocuments
            });
            if (error) throw error;

            // Link to multiple gangs
            if (outGangIds.length > 0) {
                for (const gangId of outGangIds) {
                    await supabase.rpc('link_outing_gang', { p_outing_id: newId, p_gang_id: gangId });
                }
            }

            // Link to Interrogations
            if (outInterrogationIds.length > 0) {
                for (const intId of outInterrogationIds) {
                    await supabase.rpc('link_outing_interrogation', { p_incident_id: newId, p_interrogation_id: intId });
                }
            }

            // Assign outing to current viewing or active wipe folder
            if (newId) {
                const folderToAssign = viewingWipeFolder || activeWipeFolder || DEFAULT_WIPE_FOLDER;
                await supabase
                    .from('outings')
                    .update({ wipe_folder: folderToAssign })
                    .eq('id', newId);
            }

            setShowOutingModal(false);
            resetOutingForm();
            loadData(viewingWipeFolder);
        } catch (err) {
            alert('Error creating outing: ' + err.message);
        } finally {
            setSubmitting(false);
        }
    };

    // --- DELETE HANDLERS ---
    const handleDeleteIncident = async (id) => {
        if (!confirm("Are you sure you want to delete this incident?")) return;
        try {
            const { error } = await supabase.rpc('delete_incident', { p_id: id });
            if (error) throw error;
            loadData();
        } catch (err) { alert(err.message); }
    };

    const handleDeleteOuting = async (id) => {
        if (!confirm("Are you sure you want to delete this outing?")) return;
        try {
            const { error } = await supabase.rpc('delete_outing', { p_id: id });
            if (error) throw error;
            loadData();
        } catch (err) { alert(err.message); }
    };

    // --- EDIT HANDLERS ---
    const handleEditIncident = async (incident) => {
        setEditingIncident(incident);

        let titleToEdit = incident.title;
        // If title starts with "[123] ", strip it for editing if it matches the tablet number
        if (incident.tablet_incident_number) {
            const prefix = `[${incident.tablet_incident_number}] `;
            if (titleToEdit.startsWith(prefix)) {
                titleToEdit = titleToEdit.substring(prefix.length);
            }
        }

        setIncTitle(titleToEdit);
        setIncLocation(incident.location || '');
        if (incident.occurred_at) {
            const dt = new Date(incident.occurred_at);
            dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
            setIncDate(dt.toISOString().slice(0, 16));
        } else {
            setIncDate('');
        }
        setIncTablet(incident.tablet_incident_number || '');
        setIncDesc(incident.description || '');
        setIncImages(filterBucketImages(incident.images || [])); // Load existing Bucket images only

        // Load linked gangs
        const { data: linkedGangs, error } = await supabase.rpc('get_incident_gangs', { p_incident_id: incident.record_id });
        if (!error && linkedGangs) {
            setIncGangIds(linkedGangs.map(g => g.gang_id));
        }

        // Load linked interrogations
        const { data: linkedInters, error: intError } = await supabase.rpc('get_incident_interrogations', { p_incident_id: incident.record_id });
        if (!intError && linkedInters) {
            setIncInterrogationIds(linkedInters.map(i => i.id));
        } else {
            setIncInterrogationIds([]);
        }

        setIncTransferred(isTransferred(incident));

        setShowEditIncidentModal(true);
    };

    const handleUpdateIncident = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            if (incTablet && incTablet.trim() !== '') {
                const trimmedTablet = incTablet.trim();
                const currentId = editingIncident?.record_id || editingIncident?.id;

                const { data: existing } = await supabase
                    .from('incidents')
                    .select('id, tablet_incident_number')
                    .ilike('tablet_incident_number', trimmedTablet);

                const duplicateInDb = existing && existing.some(item => item.id !== currentId);
                const duplicateInState = incidents.some(i =>
                    (i.record_id !== currentId && i.id !== currentId) &&
                    i.tablet_incident_number &&
                    i.tablet_incident_number.toString().trim().toLowerCase() === trimmedTablet.toLowerCase()
                );

                if (duplicateInDb || duplicateInState) {
                    const warningMsg = (t('tabletExistsWarning') || "El número de informe tablet '{number}' ya se encuentra en la BBDD, ¿estás seguro de que quieres añadirlo?").replace('{number}', trimmedTablet);
                    if (!window.confirm(warningMsg)) {
                        setSubmitting(false);
                        return;
                    }
                }
            }

            // Format title with tablet number if present
            const finalTitle = incTablet ? `[${incTablet}] ${incTitle}` : incTitle;

            let uploadedImages = [];
            if (incImages && incImages.length > 0) {
                uploadedImages = await Promise.all(
                    incImages.map(img => (img && img.startsWith('data:')) ? uploadImageToStorage(img, 'incidents') : Promise.resolve(img))
                );
            }

            const finalDesc = await processHtmlImages(incDesc, 'incidents');

            // Update incident details
            const { error: updateError } = await supabase.rpc('update_incident', {
                p_incident_id: editingIncident.record_id,
                p_title: finalTitle,
                p_location: incLocation,
                p_occurred_at: new Date(incDate).toISOString(),
                p_tablet_number: incTablet,
                p_description: finalDesc,
                p_images: uploadedImages
            });
            if (updateError) throw updateError;

            // Get current gang links
            const { data: currentGangs } = await supabase.rpc('get_incident_gangs', { p_incident_id: editingIncident.record_id });
            const currentGangIds = currentGangs ? currentGangs.map(g => g.gang_id) : [];

            // Remove unselected gangs
            for (const gangId of currentGangIds) {
                if (!incGangIds.includes(gangId)) {
                    await supabase.rpc('unlink_incident_gang', { p_incident_id: editingIncident.record_id, p_gang_id: gangId });
                }
            }

            // Add newly selected gangs
            for (const gangId of incGangIds) {
                if (!currentGangIds.includes(gangId)) {
                    await supabase.rpc('link_incident_gang', { p_incident_id: editingIncident.record_id, p_gang_id: gangId });
                }
            }

            // --- Update Interrogations ---
            const { data: currentInters } = await supabase.rpc('get_incident_interrogations', { p_incident_id: editingIncident.record_id });
            const currentIntIds = currentInters ? currentInters.map(i => i.id) : [];

            // Unlink removed
            for (const intId of currentIntIds) {
                if (!incInterrogationIds.includes(intId)) {
                    await supabase.rpc('unlink_incident_interrogation', { p_incident_id: editingIncident.record_id, p_interrogation_id: intId });
                }
            }
            // Link new
            for (const intId of incInterrogationIds) {
                if (!currentIntIds.includes(intId)) {
                    await supabase.rpc('link_incident_interrogation', { p_incident_id: editingIncident.record_id, p_interrogation_id: intId });
                }
            }

            // Update transferred status
            const currentId = editingIncident.record_id || editingIncident.id;
            if (currentId) {
                await setIncidentTransferred(currentId, incTransferred);
                setTransferredIncidentIds(prev => {
                    const next = new Set(prev);
                    if (incTransferred) next.add(currentId);
                    else next.delete(currentId);
                    return next;
                });
            }

            setShowEditIncidentModal(false);
            setEditingIncident(null);
            resetIncidentForm();
            loadData();
        } catch (err) {
            alert('Error updating incident: ' + err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleEditOuting = async (outing) => {
        try {
            setEditingOuting(outing);
            setOutTitle(outing.title);
            if (outing.occurred_at) {
                const dt = new Date(outing.occurred_at);
                dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
                setOutDate(dt.toISOString().slice(0, 16));
            } else {
                setOutDate('');
            }
            setOutReason(outing.reason || '');
            setOutInfo(outing.info_obtained || '');
            setOutImages(filterBucketImages(outing.images || []));
            setOutDocuments(Array.isArray(outing.documents) ? outing.documents : []);
            setOutTag(outing.tag || '');

            // Setup detectives
            if (outing.detectives && outing.detectives.length > 0) {
                setOutDetectives(outing.detectives.map(d => d.id).filter(id => id));
            } else {
                setOutDetectives([]);
            }

            // Setup Gangs - fetch linked
            const { data: linkedGangs, error } = await supabase.rpc('get_outing_gangs', { p_outing_id: outing.record_id });
            if (error) {
                console.error("Error fetching outing gangs:", error);
            }
            if (!error && linkedGangs) {
                setOutGangIds(linkedGangs.map(g => g.gang_id));
            } else {
                setOutGangIds([]);
            }

            // Setup Interrogations - fetch linked
            const { data: linkedInters, error: intError } = await supabase.rpc('get_outing_interrogations', { p_outing_id: outing.record_id });
            if (!intError && linkedInters) {
                setOutInterrogationIds(linkedInters.map(i => i.id));
            } else {
                setOutInterrogationIds([]);
            }

            setShowEditOutingModal(true);
        } catch (e) {
            console.error("Error opening outing edit modal:", e);
            alert("Error opening edit menu: " + e.message);
        }
    };

    const handleUpdateOuting = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            let uploadedImages = [];
            if (outImages && outImages.length > 0) {
                uploadedImages = await Promise.all(
                    outImages.map(img => (img && img.startsWith('data:')) ? uploadImageToStorage(img, 'incidents') : Promise.resolve(img))
                );
            }

            let uploadedDocuments = [];
            if (outDocuments && outDocuments.length > 0) {
                uploadedDocuments = await Promise.all(
                    outDocuments.map(async (doc) => {
                        if (doc.isNew && doc.file) {
                            return await uploadDocumentToStorage(doc.file, 'documents');
                        }
                        return doc;
                    })
                );
                uploadedDocuments = uploadedDocuments.filter(d => d && d.url);
            }

            const finalInfo = await processHtmlImages(outInfo, 'incidents');

            const { error: updateError } = await supabase.rpc('update_outing', {
                p_outing_id: editingOuting.record_id,
                p_title: outTitle,
                p_occurred_at: new Date(outDate).toISOString(),
                p_reason: outReason,
                p_info_obtained: finalInfo,
                p_images: uploadedImages,
                p_tag: outTag || null,
                p_documents: uploadedDocuments
            });
            if (updateError) throw updateError;

            // --- Update Gangs ---
            const { data: currentGangs } = await supabase.rpc('get_outing_gangs', { p_outing_id: editingOuting.record_id });
            const currentGangIds = currentGangs ? currentGangs.map(g => g.gang_id) : [];

            // Unlink
            for (const gangId of currentGangIds) {
                if (!outGangIds.includes(gangId)) {
                    await supabase.rpc('unlink_outing_gang', { p_outing_id: editingOuting.record_id, p_gang_id: gangId });
                }
            }
            // Link
            for (const gangId of outGangIds) {
                if (!currentGangIds.includes(gangId)) {
                    await supabase.rpc('link_outing_gang', { p_outing_id: editingOuting.record_id, p_gang_id: gangId });
                }
            }

            // --- Update Detectives ---
            // Fetch current detectives from RPC to be safe, or assume existing state is accurate enough for diffing if we haven't changed anything else.
            // Using get_outing_detectives RPC I added.
            const { data: currentDetectives } = await supabase.rpc('get_outing_detectives', { p_outing_id: editingOuting.record_id });
            // currentDetectives is array of objects { user_id }
            const currentDetIds = currentDetectives ? currentDetectives.map(d => d.user_id) : [];

            // Unlink removed
            for (const uid of currentDetIds) {
                if (!outDetectives.includes(uid)) {
                    await supabase.rpc('unlink_outing_detective', { p_outing_id: editingOuting.record_id, p_user_id: uid });
                }
            }
            // Link new
            for (const uid of outDetectives) {
                if (!currentDetIds.includes(uid)) {
                    await supabase.rpc('link_outing_detective', { p_outing_id: editingOuting.record_id, p_user_id: uid });
                }
            }

            // --- Update Interrogations ---
            const { data: currentInters } = await supabase.rpc('get_outing_interrogations', { p_outing_id: editingOuting.record_id });
            const currentIntIds = currentInters ? currentInters.map(i => i.id) : [];

            // Unlink removed
            for (const intId of currentIntIds) {
                if (!outInterrogationIds.includes(intId)) {
                    await supabase.rpc('unlink_outing_interrogation', { p_outing_id: editingOuting.record_id, p_interrogation_id: intId });
                }
            }
            // Link new
            for (const intId of outInterrogationIds) {
                if (!currentIntIds.includes(intId)) {
                    await supabase.rpc('link_outing_interrogation', { p_outing_id: editingOuting.record_id, p_interrogation_id: intId });
                }
            }

            setShowEditOutingModal(false);
            setEditingOuting(null);
            resetOutingForm();
            loadData();
        } catch (err) {
            alert('Error updating outing: ' + err.message);
        } finally {
            setSubmitting(false);
        }
    };

    // --- HELPERS ---
    const resetIncidentForm = () => {
        setIncTitle(''); setIncLocation(''); setIncDate(''); setIncTablet(''); setIncDesc(''); setIncGangIds([]); setIncInterrogationIds([]); setIncImages([]); setIncTransferred(false);
    };
    const resetOutingForm = () => {
        setOutTitle(''); setOutDate(''); setOutDetectives([]); setOutReason(''); setOutInfo(''); setOutGangIds([]); setOutInterrogationIds([]); setOutImages([]); setOutDocuments([]); setOutTag('');
    };

    const toggleGangIncident = (gangId) => {
        setIncGangIds(prev => prev.includes(gangId) ? prev.filter(id => id !== gangId) : [...prev, gangId]);
    };

    const toggleInterrogationIncident = (intId) => {
        setIncInterrogationIds(prev => prev.includes(intId) ? prev.filter(id => id !== intId) : [...prev, intId]);
    };

    const toggleGangOuting = (gangId) => {
        setOutGangIds(prev => prev.includes(gangId) ? prev.filter(id => id !== gangId) : [...prev, gangId]);
    };

    const toggleInterrogationOuting = (intId) => {
        setOutInterrogationIds(prev => prev.includes(intId) ? prev.filter(id => id !== intId) : [...prev, intId]);
    };

    // Toggle Detective Selection
    const toggleDetective = (id) => {
        setOutDetectives(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    // --- RENDER ---
    return (
        <div id="incidents-page" style={{ width: '100%', height: 'calc(100vh - 80px)', display: 'flex', flexDirection: 'column', backgroundColor: 'transparent', padding: '1rem 1.5rem 0 1.5rem', boxSizing: 'border-box', overflow: 'hidden' }}>

            {/* ── Inner Header Navbar ── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', padding: '0.3rem 0.8rem', gap: '1rem', flexWrap: 'wrap', width: '100%', boxSizing: 'border-box', flexShrink: 0, minHeight: 0 }}>

                {/* Left: Title */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#fff', letterSpacing: '-0.015em' }}>{t('incidentsTitle')}</h2>
                </div>

                {/* Right: Search + Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>

                    {/* General search pill */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        background: 'rgba(0, 0, 0, 0.4)',
                        border: '1px solid rgba(255, 255, 255, 0.14)',
                        borderRadius: '20px',
                        padding: '0.35rem 0.85rem',
                        gap: '8px',
                        minWidth: '240px',
                        transition: 'border-color 0.2s',
                    }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="11" cy="11" r="8" />
                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <input
                            type="text"
                            placeholder="Buscar informe, nº, autor, ubicación…"
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                if (e.target.value) {
                                    setSelectedGangName('');
                                    setIsOtherJurisdictionFilterActive(false);
                                }
                                setCurrentMatchIndex(0);
                            }}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                outline: 'none',
                                color: '#fff',
                                fontSize: '0.82rem',
                                width: '100%',
                            }}
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => { setSearchTerm(''); setCurrentMatchIndex(0); }}
                                style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: '0.85rem', padding: '0 2px', lineHeight: 1 }}
                            >✕</button>
                        )}
                    </div>

                    {/* Gang filter — custom glass select */}
                    <div style={{ position: 'relative', minWidth: '175px' }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                            style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', zIndex: 1 }}>
                            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                        <select
                            value={selectedGangName}
                            onChange={(e) => {
                                setSelectedGangName(e.target.value);
                                if (e.target.value) {
                                    setSearchTerm('');
                                    setIsOtherJurisdictionFilterActive(false);
                                }
                                setCurrentMatchIndex(0);
                            }}
                            style={{
                                width: '100%',
                                padding: '0.38rem 2rem 0.38rem 2.1rem',
                                background: 'rgba(0,0,0,0.4)',
                                border: '1px solid rgba(255,255,255,0.14)',
                                borderRadius: '20px',
                                color: selectedGangName ? '#fff' : '#94a3b8',
                                fontSize: '0.82rem',
                                outline: 'none',
                                appearance: 'none',
                                cursor: 'pointer',
                                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E")`,
                                backgroundRepeat: 'no-repeat',
                                backgroundPosition: 'right 10px center',
                            }}
                        >
                            <option value="" style={{ background: '#0f172a', color: '#94a3b8' }}>Filtrar por banda</option>
                            {gangs.map(g => (
                                <option key={g.id} value={g.name} style={{ background: '#0f172a', color: '#fff' }}>{g.name}</option>
                            ))}
                        </select>
                    </div>

                    {/* Botón Filtrar por Otra Jurisdicción */}
                    <button
                        type="button"
                        onClick={handleToggleOtherJurisdictionFilter}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '7px',
                            padding: '0.38rem 0.95rem',
                            background: isOtherJurisdictionFilterActive ? 'rgba(56, 189, 248, 0.25)' : 'rgba(0, 0, 0, 0.4)',
                            border: isOtherJurisdictionFilterActive ? '1.5px solid #38bdf8' : '1px solid rgba(255, 255, 255, 0.14)',
                            borderRadius: '20px',
                            color: isOtherJurisdictionFilterActive ? '#38bdf8' : '#94a3b8',
                            fontSize: '0.82rem',
                            fontWeight: isOtherJurisdictionFilterActive ? 700 : 500,
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            whiteSpace: 'nowrap',
                            boxShadow: isOtherJurisdictionFilterActive ? '0 0 12px rgba(56, 189, 248, 0.35)' : 'none'
                        }}
                        title="Filtrar y resaltar informes vinculados a sujetos de Otra Jurisdicción"
                    >
                        <span style={{ fontSize: '0.95rem' }}>🌐</span>
                        <span>Otra Jurisdicción</span>
                        {isOtherJurisdictionFilterActive && (
                            <span style={{
                                background: '#38bdf8', color: '#0f172a',
                                borderRadius: '10px', padding: '1px 6px',
                                fontSize: '0.7rem', fontWeight: 800
                            }}>
                                {searchMatches.length}
                            </span>
                        )}
                    </button>

                    {/* Botón Configurar / Gestionar Sujetos de Otra Jurisdicción */}
                    <button
                        type="button"
                        onClick={() => {
                            setTempOtherJurisdictionText(otherJurisdictionRaw);
                            setShowOtherJurisdictionModal(true);
                        }}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '6px',
                            padding: '0.38rem 0.85rem',
                            background: 'rgba(255, 255, 255, 0.05)',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            borderRadius: '20px',
                            color: '#cbd5e1',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            whiteSpace: 'nowrap'
                        }}
                        title="Gestionar lista de personas e identificadores de Otra Jurisdicción"
                    >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        <span>De otra Jurisdicción ({parsedOtherJurisdiction.length})</span>
                    </button>

                    {/* Show-all pill button */}
                    {(searchParams.get('incident_id') || searchParams.get('outing_id')) && (
                        <button
                            type="button"
                            onClick={() => setSearchParams({})}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '6px',
                                padding: '0.38rem 1rem',
                                background: 'rgba(255,255,255,0.07)',
                                border: '1px solid rgba(255,255,255,0.15)',
                                borderRadius: '20px',
                                color: '#cbd5e1',
                                fontSize: '0.8rem',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" />
                                <line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
                            </svg>
                            Mostrar todos
                        </button>
                    )}

                    {/* NEW REPORT button */}
                    <button
                        type="button"
                        onClick={() => setShowIncidentModal(true)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '7px',
                            padding: '0.38rem 1.1rem',
                            background: 'rgba(99,102,241,0.18)',
                            border: '1px solid rgba(99,102,241,0.4)',
                            borderRadius: '20px',
                            color: '#a5b4fc',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="12" y1="5" x2="12" y2="19" />
                            <line x1="5" y1="12" x2="19" y2="12" />
                        </svg>
                        {t('logIncidentBtn')}
                    </button>

                    {/* NEW OUTING button */}
                    <button
                        type="button"
                        onClick={() => setShowOutingModal(true)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '7px',
                            padding: '0.38rem 1.1rem',
                            background: 'rgba(212,175,55,0.15)',
                            border: '1px solid rgba(212,175,55,0.45)',
                            borderRadius: '20px',
                            color: '#d4af37',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <line x1="12" y1="8" x2="12" y2="16" />
                            <line x1="8" y1="12" x2="16" y2="12" />
                        </svg>
                        {t('logOutingBtn')}
                    </button>
                </div>
            </div>

            {/* Admin Wipe Management Bar (ONLY VISIBLE FOR ADMINISTRATORS) */}
            {isAdmin && (
                <div style={{
                    background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.7), rgba(15, 23, 42, 0.85))',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '14px',
                    padding: '0.6rem 1.1rem',
                    marginBottom: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    backdropFilter: 'blur(16px)',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.3)',
                    flexShrink: 0
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f1f5f9', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span style={{ fontSize: '1.05rem' }}>📁</span> Carpeta de Wipe:
                        </span>

                        <select
                            className="mac-form-input"
                            style={{
                                padding: '0.3rem 0.75rem',
                                fontSize: '0.82rem',
                                width: 'auto',
                                minWidth: '190px',
                                background: 'rgba(0, 0, 0, 0.5)',
                                color: '#ffffff',
                                borderColor: viewingWipeFolder !== activeWipeFolder ? '#f59e0b' : 'rgba(255, 255, 255, 0.25)',
                                fontWeight: 600
                            }}
                            value={viewingWipeFolder}
                            onChange={(e) => handleChangeViewingWipe(e.target.value)}
                        >
                            {wipeFolders.map(folder => (
                                <option key={folder} value={folder}>
                                    {folder} {folder === activeWipeFolder ? '★ (Activa en la web)' : ''}
                                </option>
                            ))}
                        </select>

                        {viewingWipeFolder !== activeWipeFolder ? (
                            <span style={{
                                fontSize: '0.74rem',
                                color: '#fbbf24',
                                background: 'rgba(245, 158, 11, 0.18)',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                padding: '0.2rem 0.6rem',
                                borderRadius: '9999px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.3rem'
                            }}>
                                🔒 Vista archivada (Solo Admin)
                            </span>
                        ) : (
                            <span style={{
                                fontSize: '0.74rem',
                                color: '#34d399',
                                background: 'rgba(16, 185, 129, 0.18)',
                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                padding: '0.2rem 0.6rem',
                                borderRadius: '9999px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.3rem'
                            }}>
                                🌐 Activa (Visible para todos)
                            </span>
                        )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            className={`mac-btn ${selectionMode ? 'mac-btn-primary' : 'mac-btn-secondary'}`}
                            style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
                            onClick={() => {
                                setSelectionMode(!selectionMode);
                                if (selectionMode) {
                                    setSelectedIncidentIds([]);
                                    setSelectedOutingIds([]);
                                }
                            }}
                        >
                            {selectionMode ? '✕ Cancelar selección' : '☑️ Seleccionar a dedo'}
                        </button>

                        <button
                            type="button"
                            className="mac-btn mac-btn-secondary"
                            style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
                            onClick={() => handleOpenMoveModal()}
                        >
                            📦 Almacenar en Wipe
                        </button>

                        <button
                            type="button"
                            className="mac-btn mac-btn-secondary"
                            style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
                            onClick={() => setShowWipeManagerModal(true)}
                        >
                            ⚙️ Gestión de Wipes
                        </button>
                    </div>
                </div>
            )}

            {/* Selection Toolbar (When selectionMode is active) */}
            {isAdmin && selectionMode && (
                <div style={{
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    borderRadius: '12px',
                    padding: '0.5rem 1rem',
                    marginBottom: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    flexShrink: 0
                }}>
                    <span style={{ fontSize: '0.84rem', color: '#10b981', fontWeight: 700 }}>
                        ✓ {selectedIncidentIds.length + selectedOutingIds.length} elemento(s) seleccionado(s) a dedo
                        {(selectedIncidentIds.length > 0 || selectedOutingIds.length > 0) && (
                            <span style={{ fontSize: '0.75rem', color: '#cbd5e1', fontWeight: 400, marginLeft: '6px' }}>
                                ({selectedIncidentIds.length} informe{selectedIncidentIds.length !== 1 ? 's' : ''}, {selectedOutingIds.length} salida{selectedOutingIds.length !== 1 ? 's' : ''})
                            </span>
                        )}
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <button
                            type="button"
                            className="mac-btn mac-btn-secondary"
                            style={{ fontSize: '0.74rem', padding: '0.3rem 0.6rem' }}
                            onClick={handleSelectAllVisible}
                        >
                            {([...visibleGeneralIncidents, ...visibleLinkedIncidents].every(c => selectedIncidentIds.includes(c.record_id)) &&
                              visibleOutings.every(o => selectedOutingIds.includes(o.record_id)) &&
                              (visibleGeneralIncidents.length + visibleLinkedIncidents.length + visibleOutings.length > 0))
                                ? 'Deseleccionar visibles'
                                : `Seleccionar todos visibles (${visibleGeneralIncidents.length + visibleLinkedIncidents.length + visibleOutings.length})`}
                        </button>
                        <button
                            type="button"
                            className="mac-btn mac-btn-secondary"
                            style={{ fontSize: '0.74rem', padding: '0.3rem 0.6rem' }}
                            onClick={() => {
                                setSelectedIncidentIds([]);
                                setSelectedOutingIds([]);
                            }}
                            disabled={selectedIncidentIds.length === 0 && selectedOutingIds.length === 0}
                        >
                            Limpiar
                        </button>
                        <button
                            type="button"
                            className="mac-btn mac-btn-primary"
                            style={{ fontSize: '0.74rem', padding: '0.3rem 0.75rem' }}
                            disabled={selectedIncidentIds.length === 0 && selectedOutingIds.length === 0}
                            onClick={() => handleOpenMoveModal('selected')}
                        >
                            Mover {selectedIncidentIds.length + selectedOutingIds.length} seleccionado(s)
                        </button>
                    </div>
                </div>
            )}

            {/* Archived Wipe Warning Banner (Admin Only) */}
            {isAdmin && viewingWipeFolder !== activeWipeFolder && (
                <div style={{
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(217, 119, 6, 0.08))',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    borderRadius: '12px',
                    padding: '0.65rem 1rem',
                    marginBottom: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    flexShrink: 0
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <span style={{ fontSize: '1.25rem' }}>📁</span>
                        <div>
                            <strong style={{ color: '#fbbf24', fontSize: '0.88rem', display: 'block' }}>
                                Viendo carpeta archivada de incidentes: "{viewingWipeFolder}"
                            </strong>
                            <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', color: '#cbd5e1' }}>
                                Esta carpeta es privada y solo visible para administradores. Los usuarios regulares están viendo la carpeta activa "{activeWipeFolder}".
                            </p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.55rem' }}>
                        <button
                            type="button"
                            className="mac-btn mac-btn-secondary"
                            style={{ fontSize: '0.76rem', padding: '0.35rem 0.7rem' }}
                            onClick={() => handleChangeViewingWipe(activeWipeFolder)}
                        >
                            ↩️ Volver a "{activeWipeFolder}"
                        </button>
                        <button
                            type="button"
                            className="mac-btn mac-btn-primary"
                            style={{ fontSize: '0.76rem', padding: '0.35rem 0.8rem', background: '#d97706' }}
                            onClick={() => handleMakeActiveWipe(viewingWipeFolder)}
                            disabled={wipeActionLoading}
                        >
                            ⭐ Hacer activa en la web
                        </button>
                    </div>
                </div>
            )}

            {/* ── Search match navigator ── */}
            {searchMatches.length > 0 && (
                <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '0.4rem 1.2rem', marginBottom: '0.7rem',
                    background: 'rgba(56,189,248,0.08)',
                    border: '1px solid rgba(56,189,248,0.2)',
                    borderRadius: '10px',
                    flexShrink: 0,
                    flexWrap: 'wrap',
                    gap: '8px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <span style={{ fontSize: '0.83rem', color: '#38bdf8', fontWeight: 600 }}>
                            {isOtherJurisdictionFilterActive
                                ? `Coincidencia ${currentMatchIndex + 1} de ${searchMatches.length} — Sujetos de Otra Jurisdicción`
                                : selectedGangName
                                ? `Coincidencia ${currentMatchIndex + 1} de ${searchMatches.length} — banda: ${selectedGangName}`
                                : `Coincidencia ${currentMatchIndex + 1} de ${searchMatches.length}`
                            }
                        </span>
                        {isOtherJurisdictionFilterActive && (
                            <button
                                type="button"
                                onClick={() => setOnlyShowOtherJurisdictionMatches(!onlyShowOtherJurisdictionMatches)}
                                style={{
                                    padding: '0.2rem 0.65rem',
                                    borderRadius: '6px',
                                    fontSize: '0.73rem',
                                    fontWeight: 700,
                                    border: '1px solid rgba(56,189,248,0.4)',
                                    background: onlyShowOtherJurisdictionMatches ? 'rgba(56,189,248,0.3)' : 'rgba(0,0,0,0.35)',
                                    color: '#38bdf8',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s'
                                }}
                            >
                                {onlyShowOtherJurisdictionMatches ? '👁️ Ver todos (resaltando)' : '🔍 Solo coincidencias'}
                            </button>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        {isOtherJurisdictionFilterActive && (
                            <button
                                type="button"
                                onClick={() => { setIsOtherJurisdictionFilterActive(false); setOnlyShowOtherJurisdictionMatches(false); }}
                                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '0.75rem', cursor: 'pointer', marginRight: '6px' }}
                            >
                                Salir del filtro ✕
                            </button>
                        )}
                        <button type="button" onClick={goToPrevMatch} className="mac-doc-tab" style={{ padding: '0.25rem 0.7rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15" /></svg>
                            Anterior
                        </button>
                        <button type="button" onClick={goToNextMatch} className="mac-doc-tab" style={{ padding: '0.25rem 0.7rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            Siguiente
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                        </button>
                    </div>
                </div>
            )}
            {searchMatches.length === 0 && (searchTerm.trim() !== '' || selectedGangName.trim() !== '' || isOtherJurisdictionFilterActive) && (
                <div style={{
                    padding: '0.45rem 1.2rem', marginBottom: '0.7rem',
                    background: 'rgba(239,68,68,0.07)', borderRadius: '10px',
                    border: '1px solid rgba(239,68,68,0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    flexShrink: 0,
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                        <span style={{ fontSize: '0.83rem', color: '#f87171' }}>
                            {isOtherJurisdictionFilterActive
                                ? 'Sin avisos pendientes de Otra Jurisdicción en informes generales.'
                                : selectedGangName ? `Sin resultados para la banda "${selectedGangName}"` : `Sin resultados para "${searchTerm}"`
                            }
                        </span>
                    </div>
                    {isOtherJurisdictionFilterActive && (
                        <button
                            type="button"
                            onClick={() => setIsOtherJurisdictionFilterActive(false)}
                            style={{ background: 'none', border: 'none', color: '#f87171', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                        >
                            Quitar filtro ✕
                        </button>
                    )}
                </div>
            )}

            {/* ── Main Content ── */}
            {loading ? (
                <div className="loading-container">{t('loadingIncidents')}</div>
            ) : (
                <div style={{ flex: '1 1 0%', minHeight: 0, display: 'flex', gap: '1.5rem', overflow: 'hidden', paddingBottom: '0.5rem' }}>

                    {/* COLUMN 1: UNLINKED INCIDENTS */}
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem', height: '100%', overflow: 'hidden' }}>
                        {/* Column Header */}
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '10px',
                            padding: '0.55rem 0.85rem',
                            background: 'rgba(99,102,241,0.1)',
                            border: '1px solid rgba(99,102,241,0.25)',
                            borderRadius: '10px',
                        }}>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                <polyline points="14 2 14 8 20 8" />
                                <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
                                <polyline points="10 9 9 9 8 9" />
                            </svg>
                            <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#a5b4fc', letterSpacing: '-0.01em' }}>{t('generalIncidentsCol')}</span>
                            <span style={{
                                marginLeft: 'auto',
                                fontSize: '0.72rem', fontWeight: 700,
                                color: '#a5b4fc',
                                background: 'rgba(99,102,241,0.2)',
                                border: '1px solid rgba(99,102,241,0.35)',
                                borderRadius: '20px', padding: '0.1rem 0.55rem'
                            }}>
                                {isOtherJurisdictionFilterActive && onlyShowOtherJurisdictionMatches
                                    ? `${visibleGeneralIncidents.length} de ${generalIncidents.length}`
                                    : generalIncidents.length}
                            </span>
                        </div>

                        {/* Cards */}
                        <div className="scroll-feed" style={{ flex: '1 1 0%', minHeight: 0, overflowY: 'auto', paddingRight: '4px', paddingBottom: '1rem' }}>
                            {visibleGeneralIncidents.length === 0 ? (
                                <div className="empty-list">
                                    {isOtherJurisdictionFilterActive
                                        ? 'No hay avisos de Otra Jurisdicción pendientes en informes generales.'
                                        : (selectedGangName ? `Sin resultados para la banda "${selectedGangName}"` : t('noIncidents'))}
                                </div>
                            ) : (
                                visibleGeneralIncidents.map(inc => {
                                    const isUrlHighlighted = searchParams.get('incident_id') === inc.record_id;
                                    const isSearchHighlighted = searchMatches.length > 0 && searchMatches[currentMatchIndex] === inc.record_id;
                                    return (
                                        <div key={inc.record_id} ref={isUrlHighlighted ? highlightedRef : (isSearchHighlighted ? searchHighlightedRef : null)}>
                                            <IncidentCard
                                                data={inc}
                                                onExpand={setExpandedImage}
                                                onDelete={handleDeleteIncident}
                                                onEdit={handleEditIncident}
                                                isHighlighted={isUrlHighlighted || isSearchHighlighted}
                                                isTransferred={isTransferred(inc)}
                                                onToggleTransfer={handleToggleTransfer}
                                                matchedSubject={matchedSubjectsMap.get(inc.record_id) || null}
                                                isAdmin={isAdmin}
                                                isSelected={selectedIncidentIds.includes(inc.record_id)}
                                                onToggleSelect={toggleIncidentSelection}
                                            />
                                        </div>
                                    );
                                })
                            )}
                            {!searchTerm && !searchParams.get('incident_id') && generalIncidents.length > visibleGeneralCount && (
                                <button
                                    type="button"
                                    className="mac-doc-tab"
                                    style={{ width: '100%', justifyContent: 'center', margin: '0.5rem 0', padding: '0.45rem 1rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    onClick={() => setVisibleGeneralCount(prev => prev + 20)}
                                >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                                    Cargar más ({generalIncidents.length - visibleGeneralCount} restantes)
                                </button>
                            )}
                        </div>
                    </div>

                    {/* COLUMN 2: LINKED INCIDENTS */}
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem', height: '100%', overflow: 'hidden' }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '10px',
                            padding: '0.55rem 0.85rem',
                            background: 'rgba(16,185,129,0.1)',
                            border: '1px solid rgba(16,185,129,0.25)',
                            borderRadius: '10px',
                        }}>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                            </svg>
                            <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#6ee7b7', letterSpacing: '-0.01em' }}>{t('linkedIncidentsCol')}</span>
                            {linkedIncidents.filter(isTransferred).length > 0 && (
                                <span style={{
                                    fontSize: '0.68rem', fontWeight: 600,
                                    color: '#c084fc', background: 'rgba(168, 85, 247, 0.15)',
                                    border: '1px solid rgba(168, 85, 247, 0.3)',
                                    borderRadius: '10px', padding: '1px 6px'
                                }}>
                                    🌐 {linkedIncidents.filter(isTransferred).length} traspasados
                                </span>
                            )}
                            <span style={{
                                marginLeft: 'auto',
                                fontSize: '0.72rem', fontWeight: 700,
                                color: '#6ee7b7',
                                background: 'rgba(16,185,129,0.2)',
                                border: '1px solid rgba(16,185,129,0.35)',
                                borderRadius: '20px', padding: '0.1rem 0.55rem'
                            }}>{isOtherJurisdictionFilterActive ? '0 (ocultos)' : linkedIncidents.length}</span>
                        </div>

                        <div className="scroll-feed" style={{ flex: '1 1 0%', minHeight: 0, overflowY: 'auto', paddingRight: '4px', paddingBottom: '1rem' }}>
                            {visibleLinkedIncidents.length === 0 ? (
                                <div className="empty-list">
                                    {isOtherJurisdictionFilterActive
                                        ? 'Informes ligados ocultos durante el filtro de Otra Jurisdicción.'
                                        : t('noLinkedIncidents')}
                                </div>
                            ) : (
                                visibleLinkedIncidents.map(inc => {
                                    const isUrlHighlighted = searchParams.get('incident_id') === inc.record_id;
                                    const isSearchHighlighted = searchMatches.length > 0 && searchMatches[currentMatchIndex] === inc.record_id;
                                    return (
                                        <div key={inc.record_id} ref={isUrlHighlighted ? highlightedRef : (isSearchHighlighted ? searchHighlightedRef : null)}>
                                            <IncidentCard
                                                data={inc}
                                                onExpand={setExpandedImage}
                                                onDelete={handleDeleteIncident}
                                                onEdit={handleEditIncident}
                                                isHighlighted={isUrlHighlighted || isSearchHighlighted}
                                                isTransferred={isTransferred(inc)}
                                                onToggleTransfer={handleToggleTransfer}
                                                matchedSubject={matchedSubjectsMap.get(inc.record_id) || null}
                                                isAdmin={isAdmin}
                                                isSelected={selectedIncidentIds.includes(inc.record_id)}
                                                onToggleSelect={toggleIncidentSelection}
                                            />
                                        </div>
                                    );
                                })
                            )}
                            {!searchTerm && !searchParams.get('incident_id') && linkedIncidents.length > visibleLinkedCount && (
                                <button
                                    type="button"
                                    className="mac-doc-tab"
                                    style={{ width: '100%', justifyContent: 'center', margin: '0.5rem 0', padding: '0.45rem 1rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    onClick={() => setVisibleLinkedCount(prev => prev + 20)}
                                >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                                    Cargar más ({linkedIncidents.length - visibleLinkedCount} restantes)
                                </button>
                            )}
                        </div>
                    </div>

                    {/* COLUMN 3: OUTINGS / VIGILANCIAS */}
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem', height: '100%', overflow: 'hidden' }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '10px',
                            padding: '0.55rem 0.85rem',
                            background: 'rgba(212,175,55,0.1)',
                            border: '1px solid rgba(212,175,55,0.3)',
                            borderRadius: '10px',
                        }}>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#d4af37" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                            </svg>
                            <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#d4af37', letterSpacing: '-0.01em' }}>{t('outingsCol')}</span>
                            <span style={{
                                marginLeft: 'auto',
                                fontSize: '0.72rem', fontWeight: 700,
                                color: '#d4af37',
                                background: 'rgba(212,175,55,0.15)',
                                border: '1px solid rgba(212,175,55,0.35)',
                                borderRadius: '20px', padding: '0.1rem 0.55rem'
                            }}>{outings.length}</span>
                        </div>

                        <div className="scroll-feed" style={{ flex: '1 1 0%', minHeight: 0, overflowY: 'auto', paddingRight: '4px', paddingBottom: '1rem' }}>
                            {outings.length === 0 ? (
                                <div className="empty-list">{t('noOutings')}</div>
                            ) : (
                                visibleOutings.map(out => {
                                    const isHighlighted = searchParams.get('outing_id') === out.record_id;
                                    return (
                                        <div key={out.record_id} ref={isHighlighted ? highlightedRef : null}>
                                            <OutingCard
                                                data={out}
                                                onExpand={setExpandedImage}
                                                onDelete={handleDeleteOuting}
                                                onEdit={handleEditOuting}
                                                isHighlighted={isHighlighted}
                                                isAdmin={isAdmin}
                                                selectionMode={selectionMode}
                                                isSelected={selectedOutingIds.includes(out.record_id)}
                                                onToggleSelect={toggleOutingSelection}
                                            />
                                        </div>
                                    );
                                })
                            )}
                            {!searchParams.get('outing_id') && outings.length > visibleOutingsCount && (
                                <button
                                    type="button"
                                    className="mac-doc-tab"
                                    style={{ width: '100%', justifyContent: 'center', margin: '0.5rem 0', padding: '0.45rem 1rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px', borderColor: 'rgba(212,175,55,0.3)' }}
                                    onClick={() => setVisibleOutingsCount(prev => prev + 20)}
                                >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                                    Cargar más ({outings.length - visibleOutingsCount} restantes)
                                </button>
                            )}
                        </div>
                    </div>

                </div>
            )}

            {/* --- MODAL: NEW INCIDENT --- */}
            {showIncidentModal && (
                <div className="cropper-modal-overlay">
                    <div className="cropper-modal-content" style={{ maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
                        {/* macOS traffic dots */}
                        <div className="mac-window-dots" style={{ marginBottom: '1rem' }}>
                            <span className="mac-window-dot close" onClick={() => setShowIncidentModal(false)} title="Cerrar" />
                            <span className="mac-window-dot min" />
                            <span className="mac-window-dot max" />
                        </div>
                        <h3 className="section-title">{t('logNewIncidentTitle')}</h3>
                        <form onSubmit={handleSubmitIncident}>
                            <div className="form-group"><label>{t('titleLabel')}</label><input className="form-input" required value={incTitle} onChange={e => setIncTitle(e.target.value)} /></div>
                            <div className="form-group">
                                <label>{t('linkSyndicatesLabel')}</label>
                                <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                    {gangs.map(g => (
                                        <div key={g.id} onClick={() => toggleGangIncident(g.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: incGangIds.includes(g.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                            <input type="checkbox" checked={incGangIds.includes(g.id)} readOnly style={{ marginRight: '10px' }} />
                                            <span style={{ fontSize: '0.9rem' }}>{g.name}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>


                            <div className="form-group">
                                <label>{t('linkInterrogationsLabel')}</label>
                                <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                    {interrogations.length === 0 ? <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('noInterrogations')}</div> :
                                        interrogations.map(int => (
                                            <div key={int.id} onClick={() => toggleInterrogationIncident(int.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: incInterrogationIds.includes(int.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                <input type="checkbox" checked={incInterrogationIds.includes(int.id)} readOnly style={{ marginRight: '10px' }} />
                                                <span style={{ fontSize: '0.9rem' }}>{int.title} ({new Date(int.created_at).toLocaleDateString()})</span>
                                            </div>
                                        ))
                                    }
                                </div>
                            </div>

                            <div className="form-group"><label>{t('dateTimeLabel')}</label><input type="datetime-local" className="form-input" required value={incDate} onChange={e => setIncDate(e.target.value)} /></div>
                            <div className="form-group"><label>{t('locationLabel')}</label><input className="form-input" value={incLocation} onChange={e => setIncLocation(e.target.value)} /></div>
                            <div className="form-group"><label>{t('tabletNumberLabel')}</label><input className="form-input" value={incTablet} onChange={e => setIncTablet(e.target.value)} /></div>
                            <div className="form-group"><label>{t('descriptionLabel')}</label><textarea className="eval-textarea" rows="4" value={incDesc} onChange={e => setIncDesc(e.target.value)} /></div>

                            {/* Campo: Traspasado a otra jurisdicción */}
                            <div className="form-group" style={{
                                background: incTransferred ? 'rgba(168, 85, 247, 0.18)' : 'rgba(255, 255, 255, 0.03)',
                                border: incTransferred ? '1.5px solid rgba(168, 85, 247, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)',
                                borderRadius: '10px',
                                padding: '0.75rem',
                                cursor: 'pointer',
                                transition: 'all 0.2s'
                            }} onClick={() => setIncTransferred(!incTransferred)}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0 }}>
                                    <input
                                        type="checkbox"
                                        checked={incTransferred}
                                        onChange={e => setIncTransferred(e.target.checked)}
                                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                    />
                                    <div>
                                        <span style={{ fontWeight: 700, color: incTransferred ? '#d8b4fe' : '#ffffff', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                            <span>🌐</span>
                                            <span>Traspasado a otra jurisdicción</span>
                                        </span>
                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }}>
                                            Se moverá a la columna de <strong>Informes Vinculados</strong> (incluso si no pertenece a ningún grupo/banda).
                                        </div>
                                    </div>
                                </label>
                            </div>

                            <div className="form-group">
                                <label style={{ display: 'block', marginBottom: '0.5rem' }}>{t('imagesLabel')}</label>
                                <label htmlFor="inc-file-upload" className="login-button btn-secondary" style={{ width: 'auto', display: 'inline-block', cursor: 'pointer', textAlign: 'center' }}>
                                    {t('uploadImagesBtn')}
                                </label>
                                <input
                                    id="inc-file-upload"
                                    type="file"
                                    multiple
                                    accept="image/*"
                                    onChange={(e) => handleImageUpload(e, setIncImages)}
                                    style={{ display: 'none' }}
                                />
                                <div style={{ display: 'flex', gap: '5px', marginTop: '10px', flexWrap: 'wrap' }}>
                                    {incImages.map((src, i) => (
                                        <div key={i} style={{ position: 'relative' }}>
                                            <img src={src} style={{ height: '60px', borderRadius: '4px', border: '1px solid #444' }} alt="" />
                                            <button
                                                type="button"
                                                onClick={() => setIncImages(prev => prev.filter((_, idx) => idx !== i))}
                                                style={{ position: 'absolute', top: -5, right: -5, background: 'red', color: 'white', borderRadius: '50%', width: '18px', height: '18px', border: 'none', cursor: 'pointer', fontSize: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            >
                                                ×
                                            </button>
                                        </div>


                                    ))}
                                </div>
                            </div>

                            <div className="cropper-actions" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
                                <button type="button" className="login-button btn-secondary" onClick={() => setShowIncidentModal(false)} style={{ width: 'auto' }}>{t('cancelBtn')}</button>
                                <button type="submit" className="login-button" style={{ width: 'auto' }} disabled={submitting}>{submitting ? '...' : t('createBtn')}</button>
                            </div>
                        </form>
                    </div >
                </div >
            )}

            {/* --- MODAL: EDIT INCIDENT --- */}
            {
                showEditIncidentModal && (
                    <div className="cropper-modal-overlay">
                        <div className="cropper-modal-content" style={{ maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
                            <div className="mac-window-dots" style={{ marginBottom: '1rem' }}>
                                <span className="mac-window-dot close" onClick={() => { setShowEditIncidentModal(false); setEditingIncident(null); resetIncidentForm(); }} title="Cerrar" />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <h3 className="section-title">{t('editIncidentTitle')}</h3>
                            <form onSubmit={handleUpdateIncident}>
                                <div className="form-group"><label>{t('titleLabel')}</label><input className="form-input" required value={incTitle} onChange={e => setIncTitle(e.target.value)} /></div>
                                <div className="form-group">
                                    <label>{t('linkSyndicatesLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {gangs.map(g => (
                                            <div key={g.id} onClick={() => toggleGangIncident(g.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: incGangIds.includes(g.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                <input type="checkbox" checked={incGangIds.includes(g.id)} readOnly style={{ marginRight: '10px' }} />
                                                <span style={{ fontSize: '0.9rem' }}>{g.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>{t('linkInterrogationsLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {interrogations.length === 0 ? <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('noInterrogations')}</div> :
                                            interrogations.map(int => (
                                                <div key={int.id} onClick={() => toggleInterrogationIncident(int.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: incInterrogationIds.includes(int.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                    <input type="checkbox" checked={incInterrogationIds.includes(int.id)} readOnly style={{ marginRight: '10px' }} />
                                                    <span style={{ fontSize: '0.9rem' }}>{int.title} ({new Date(int.created_at).toLocaleDateString()})</span>
                                                </div>
                                            ))
                                        }
                                    </div>
                                </div>

                                <div className="form-group"><label>{t('dateTimeLabel')}</label><input type="datetime-local" className="form-input" required value={incDate} onChange={e => setIncDate(e.target.value)} /></div>
                                <div className="form-group"><label>{t('locationLabel')}</label><input className="form-input" value={incLocation} onChange={e => setIncLocation(e.target.value)} /></div>
                                <div className="form-group"><label>{t('tabletNumberLabel')}</label><input className="form-input" value={incTablet} onChange={e => setIncTablet(e.target.value)} /></div>
                                <div className="form-group"><label>{t('descriptionLabel')}</label><textarea className="eval-textarea" rows="4" value={incDesc} onChange={e => setIncDesc(e.target.value)} /></div>

                                {/* Campo: Traspasado a otra jurisdicción */}
                                <div className="form-group" style={{
                                    background: incTransferred ? 'rgba(168, 85, 247, 0.18)' : 'rgba(255, 255, 255, 0.03)',
                                    border: incTransferred ? '1.5px solid rgba(168, 85, 247, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)',
                                    borderRadius: '10px',
                                    padding: '0.75rem',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s'
                                }} onClick={() => setIncTransferred(!incTransferred)}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0 }}>
                                        <input
                                            type="checkbox"
                                            checked={incTransferred}
                                            onChange={e => setIncTransferred(e.target.checked)}
                                            style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                        />
                                        <div>
                                            <span style={{ fontWeight: 700, color: incTransferred ? '#d8b4fe' : '#ffffff', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                <span>🌐</span>
                                                <span>Traspasado a otra jurisdicción</span>
                                            </span>
                                            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }}>
                                                Se moverá a la columna de <strong>Informes Vinculados</strong> (incluso si no pertenece a ningún grupo/banda).
                                            </div>
                                        </div>
                                    </label>
                                </div>

                                <div className="form-group">
                                    <label style={{ display: 'block', marginBottom: '0.5rem' }}>{t('imagesLabel')}</label>
                                    <label htmlFor="inc-edit-upload" className="login-button btn-secondary" style={{ width: 'auto', display: 'inline-block', cursor: 'pointer', textAlign: 'center' }}>
                                        {t('uploadImagesBtn')}
                                    </label>
                                    <input
                                        id="inc-edit-upload"
                                        type="file"
                                        multiple
                                        accept="image/*"
                                        onChange={(e) => handleImageUpload(e, setIncImages)}
                                        style={{ display: 'none' }}
                                    />
                                    <div style={{ display: 'flex', gap: '5px', marginTop: '10px', flexWrap: 'wrap' }}>
                                        {incImages.map((src, i) => (
                                            <div key={i} style={{ position: 'relative' }}>
                                                <img src={src} style={{ height: '60px', borderRadius: '4px', border: '1px solid #444' }} alt="" />
                                                <button
                                                    type="button"
                                                    onClick={() => setIncImages(prev => prev.filter((_, idx) => idx !== i))}
                                                    style={{ position: 'absolute', top: -5, right: -5, background: 'red', color: 'white', borderRadius: '50%', width: '18px', height: '18px', border: 'none', cursor: 'pointer', fontSize: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="cropper-actions" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
                                    <button type="button" className="login-button btn-secondary" onClick={() => { setShowEditIncidentModal(false); setEditingIncident(null); resetIncidentForm(); }} style={{ width: 'auto' }}>{t('cancelBtn')}</button>
                                    <button type="submit" className="login-button" style={{ width: 'auto' }} disabled={submitting}>{submitting ? '...' : t('updateBtn')}</button>
                                </div>
                            </form >
                        </div >
                    </div>
                )
            }

            {/* --- MODAL: DE OTRA JURISDICCIÓN --- */}
            {
                showOtherJurisdictionModal && (
                    <div className="cropper-modal-overlay">
                        <div className="cropper-modal-content" style={{ maxWidth: '680px', maxHeight: '92vh', overflowY: 'auto' }}>
                            <div className="mac-window-dots" style={{ marginBottom: '1rem' }}>
                                <span className="mac-window-dot close" onClick={() => setShowOtherJurisdictionModal(false)} title="Cerrar" />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <span style={{ fontSize: '1.5rem' }}>🌐</span>
                                    <div>
                                        <h3 className="section-title" style={{ margin: 0, color: '#38bdf8' }}>De Otra Jurisdicción</h3>
                                        <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                                            Lista de personas e identificadores de otras agencias para filtrado y resalte.
                                        </p>
                                    </div>
                                </div>
                                <span style={{
                                    fontSize: '0.75rem', fontWeight: 700,
                                    color: '#38bdf8', background: 'rgba(56, 189, 248, 0.15)',
                                    border: '1px solid rgba(56, 189, 248, 0.35)',
                                    borderRadius: '12px', padding: '3px 10px'
                                }}>
                                    {parseOtherJurisdictionText(tempOtherJurisdictionText).length} Sujetos reconocidos
                                </span>
                            </div>

                            <div style={{
                                background: 'rgba(56, 189, 248, 0.08)',
                                border: '1px solid rgba(56, 189, 248, 0.25)',
                                borderRadius: '8px',
                                padding: '0.75rem 1rem',
                                marginBottom: '1rem',
                                fontSize: '0.78rem',
                                color: '#cbd5e1',
                                lineHeight: 1.5
                            }}>
                                💡 <strong>Formatos aceptados (uno por línea):</strong><br />
                                • <code>Nombre Apellido | ID</code> — ej: <code>Alana Knox | L175B97K</code> o <code>John Doe | 12345</code><br />
                                • <code>Nombre Apellido [CODIGO]</code> — ej: <code>Alana Knox [L175B97K]</code><br />
                                • <code>Nombre Apellido CODIGO</code> — ej: <code>Andre Coleman B8255GVK</code><br />
                                • <code>Nombre Apellido - CODIGO</code> — ej: <code>John Doe - AK8AJT62</code><br />
                                • <code>Nombre Apellido (CODIGO)</code> o solo <code>Nombre Apellido</code>
                            </div>

                            <div className="form-group">
                                <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f8fafc', marginBottom: '0.4rem', display: 'block' }}>
                                    Lista de Nombres e Identificadores (puedes copiar y pegar directamente):
                                </label>
                                <textarea
                                    className="eval-textarea"
                                    rows={11}
                                    value={tempOtherJurisdictionText}
                                    onChange={e => setTempOtherJurisdictionText(e.target.value)}
                                    placeholder="Pega aquí la lista de nombres y códigos (ej: Nombre Apellido | ID)..."
                                    style={{
                                        fontFamily: 'Consolas, Monaco, "Courier New", monospace',
                                        fontSize: '0.85rem',
                                        lineHeight: 1.6,
                                        background: 'rgba(15, 23, 42, 0.85)',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        borderRadius: '8px',
                                        padding: '0.75rem',
                                        color: '#f1f5f9'
                                    }}
                                />
                            </div>

                            {/* Vista previa en vivo de las personas reconocidas */}
                            <div style={{ marginTop: '0.75rem', marginBottom: '1.25rem' }}>
                                <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '0.4rem' }}>
                                    Vista previa de sujetos reconocidos:
                                </span>
                                <div style={{
                                    display: 'flex', flexWrap: 'wrap', gap: '6px',
                                    maxHeight: '130px', overflowY: 'auto',
                                    background: 'rgba(0,0,0,0.35)', padding: '0.55rem',
                                    borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)'
                                }}>
                                    {parseOtherJurisdictionText(tempOtherJurisdictionText).length === 0 ? (
                                        <span style={{ fontSize: '0.75rem', color: '#64748b', fontStyle: 'italic' }}>
                                            No hay sujetos reconocidos todavía. Escribe o pega nombres arriba.
                                        </span>
                                    ) : (
                                        parseOtherJurisdictionText(tempOtherJurisdictionText).map(item => (
                                            <span key={item.id} style={{
                                                display: 'inline-flex', alignItems: 'center', gap: '5px',
                                                padding: '2px 8px', borderRadius: '6px',
                                                background: 'rgba(56, 189, 248, 0.15)',
                                                border: '1px solid rgba(56, 189, 248, 0.3)',
                                                color: '#e0f2fe', fontSize: '0.72rem', fontWeight: 600
                                            }}>
                                                <span>👤 {item.name}</span>
                                                {item.code && (
                                                    <span style={{ color: '#38bdf8', fontWeight: 700 }}>[{item.code}]</span>
                                                )}
                                            </span>
                                        ))
                                    )}
                                </div>
                            </div>

                            <div className="cropper-actions" style={{ justifyContent: 'space-between', marginTop: '1.25rem', flexWrap: 'wrap', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="login-button btn-secondary"
                                    onClick={handleRestoreDefaultSubjects}
                                    style={{ width: 'auto', fontSize: '0.78rem', padding: '0.4rem 0.9rem' }}
                                    title="Restablecer a la lista de ejemplo por defecto"
                                >
                                    🔄 Restablecer Ejemplo
                                </button>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button
                                        type="button"
                                        className="login-button btn-secondary"
                                        onClick={() => {
                                            setTempOtherJurisdictionText(otherJurisdictionRaw);
                                            setShowOtherJurisdictionModal(false);
                                        }}
                                        style={{ width: 'auto' }}
                                    >
                                        {t('cancelBtn')}
                                    </button>
                                    <button
                                        type="button"
                                        className="login-button"
                                        onClick={handleSaveOtherJurisdictionSubjects}
                                        disabled={isSavingSubjects}
                                        style={{ width: 'auto', fontWeight: 700 }}
                                    >
                                        {isSavingSubjects ? 'Guardando...' : 'Guardar Lista'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* --- MODAL: NEW OUTING --- */}
            {
                showOutingModal && (
                    <div className="cropper-modal-overlay">
                        <div className="cropper-modal-content" style={{ maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
                            <div className="mac-window-dots" style={{ marginBottom: '1rem' }}>
                                <span className="mac-window-dot close" onClick={() => setShowOutingModal(false)} title="Cerrar" />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <h3 className="section-title" style={{ color: 'var(--accent-gold)' }}>{t('logNewOutingTitle')}</h3>
                            <form onSubmit={handleSubmitOuting}>
                                <div className="form-group"><label>{t('titleLabel')}</label><input className="form-input" required value={outTitle} onChange={e => setOutTitle(e.target.value)} /></div>

                                {/* User Selector */}
                                <div className="form-group">
                                    <label>{t('detectivesPresentLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {users.map(u => (
                                            <div key={u.id} onClick={() => toggleDetective(u.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: outDetectives.includes(u.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                <input type="checkbox" checked={outDetectives.includes(u.id)} readOnly style={{ marginRight: '10px' }} />
                                                <span style={{ fontSize: '0.9rem' }}>{u.rango} {u.nombre} {u.apellido}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>{t('linkSyndicatesLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {gangs.map(g => (
                                            <div key={g.id} onClick={() => toggleGangOuting(g.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: outGangIds.includes(g.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                <input type="checkbox" checked={outGangIds.includes(g.id)} readOnly style={{ marginRight: '10px' }} />
                                                <span style={{ fontSize: '0.9rem' }}>{g.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>{t('linkInterrogationsLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {interrogations.length === 0 ? <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('noInterrogations')}</div> :
                                            interrogations.map(int => (
                                                <div key={int.id} onClick={() => toggleInterrogationOuting(int.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: outInterrogationIds.includes(int.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                    <input type="checkbox" checked={outInterrogationIds.includes(int.id)} readOnly style={{ marginRight: '10px' }} />
                                                    <span style={{ fontSize: '0.9rem' }}>{int.title} ({new Date(int.created_at).toLocaleDateString()})</span>
                                                </div>
                                            ))
                                        }
                                    </div>
                                </div>

                                <div className="form-group"><label>{t('dateTimeLabel')}</label><input type="datetime-local" className="form-input" required value={outDate} onChange={e => setOutDate(e.target.value)} /></div>
                                <div className="form-group"><label>{t('reasonForOutingLabel')}</label><input className="form-input" value={outReason} onChange={e => setOutReason(e.target.value)} /></div>
                                <div className="form-group"><label>{t('infoObtainedLabel')}</label><textarea className="eval-textarea" rows="4" value={outInfo} onChange={e => setOutInfo(e.target.value)} /></div>
                                <div className="form-group">
                                    <label>{t('tagLabel')}</label>
                                    <select className="form-input" value={outTag} onChange={e => setOutTag(e.target.value)}>
                                        <option value="">-- {t('noneOption') || 'Ninguno'} --</option>
                                        <option value="ORDINARIA">{t('tagOrdinaria')}</option>
                                        <option value="FOXTROT">{t('tagFoxtrot')}</option>
                                        <option value="MIKE">{t('tagMike')}</option>
                                        <option value="FUERA DE SERVICIO">{t('tagFueraDeServicio')}</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label style={{ display: 'block', marginBottom: '0.5rem' }}>{t('imagesLabel')}</label>
                                    <label htmlFor="out-file-upload" className="login-button btn-secondary" style={{ width: 'auto', display: 'inline-block', cursor: 'pointer', textAlign: 'center' }}>
                                        {t('uploadImagesBtn')}
                                    </label>
                                    <input
                                        id="out-file-upload"
                                        type="file"
                                        multiple
                                        accept="image/*"
                                        onChange={(e) => handleImageUpload(e, setOutImages)}
                                        style={{ display: 'none' }}
                                    />
                                    <div style={{ display: 'flex', gap: '5px', marginTop: '10px', flexWrap: 'wrap' }}>
                                        {outImages.map((src, i) => (
                                            <div key={i} style={{ position: 'relative' }}>
                                                <img src={src} style={{ height: '60px', borderRadius: '4px', border: '1px solid #444' }} alt="" />
                                                <button
                                                    type="button"
                                                    onClick={() => setOutImages(prev => prev.filter((_, idx) => idx !== i))}
                                                    style={{ position: 'absolute', top: -5, right: -5, background: 'red', color: 'white', borderRadius: '50%', width: '18px', height: '18px', border: 'none', cursor: 'pointer', fontSize: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Documents / PDFs Section */}
                                <div className="form-group" style={{ marginTop: '0.75rem', padding: '0.85rem', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', fontWeight: 600 }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span>📄</span> {t('documentsLabel') || 'Documentos / Archivos PDF (Opcional)'}
                                        </span>
                                        {outDocuments.length > 0 && (
                                            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{outDocuments.length} adjunto(s)</span>
                                        )}
                                    </label>

                                    <label htmlFor="out-doc-upload" className="login-button btn-secondary" style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', textAlign: 'center', padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}>
                                        <span>📎</span> {t('uploadDocumentsBtn') || '+ Adjuntar PDF / Documento'}
                                    </label>
                                    <input
                                        id="out-doc-upload"
                                        type="file"
                                        multiple
                                        accept=".pdf,application/pdf,.doc,.docx,.txt"
                                        onChange={(e) => handleDocumentUpload(e, setOutDocuments)}
                                        style={{ display: 'none' }}
                                    />

                                    {outDocuments.length > 0 && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
                                            {outDocuments.map((doc, i) => {
                                                const isPdf = (doc.name && doc.name.toLowerCase().endsWith('.pdf')) || (doc.type && doc.type.includes('pdf'));
                                                const sizeText = doc.size ? (doc.size < 1024 * 1024 ? `${(doc.size / 1024).toFixed(0)} KB` : `${(doc.size / (1024 * 1024)).toFixed(1)} MB`) : '';
                                                return (
                                                    <div
                                                        key={i}
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between',
                                                            padding: '6px 10px',
                                                            background: 'rgba(0,0,0,0.35)',
                                                            borderRadius: '6px',
                                                            border: isPdf ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(255,255,255,0.1)',
                                                            fontSize: '0.82rem'
                                                        }}
                                                    >
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1, marginRight: '10px' }}>
                                                            <span style={{ fontSize: '1rem' }}>{isPdf ? '📕' : '📄'}</span>
                                                            <span style={{ color: '#e2e8f0', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={doc.name}>
                                                                {doc.name || `Documento ${i + 1}`}
                                                            </span>
                                                            {sizeText && (
                                                                <span style={{ fontSize: '0.72rem', color: '#94a3b8', flexShrink: 0 }}>
                                                                    ({sizeText})
                                                                </span>
                                                            )}
                                                            {doc.url && (
                                                                <a
                                                                    href={doc.url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    style={{ fontSize: '0.72rem', color: '#38bdf8', marginLeft: '4px', textDecoration: 'underline' }}
                                                                    title="Abrir en nueva pestaña"
                                                                >
                                                                    Ver ↗
                                                                </a>
                                                            )}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setOutDocuments(prev => prev.filter((_, idx) => idx !== i))}
                                                            style={{
                                                                background: 'rgba(239, 68, 68, 0.15)',
                                                                color: '#f87171',
                                                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                                                borderRadius: '4px',
                                                                width: '22px',
                                                                height: '22px',
                                                                cursor: 'pointer',
                                                                fontSize: '12px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                flexShrink: 0
                                                            }}
                                                            title="Eliminar archivo"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className="cropper-actions" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
                                    <button type="button" className="login-button btn-secondary" onClick={() => setShowOutingModal(false)} style={{ width: 'auto' }}>{t('cancelBtn')}</button>
                                    <button type="submit" className="login-button" style={{ width: 'auto' }} disabled={submitting}>{submitting ? '...' : t('createBtn')}</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )
            }

            {/* --- MODAL: EDIT OUTING --- */}
            {
                showEditOutingModal && (
                    <div className="cropper-modal-overlay">
                        <div className="cropper-modal-content" style={{ maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
                            <div className="mac-window-dots" style={{ marginBottom: '1rem' }}>
                                <span className="mac-window-dot close" onClick={() => { setShowEditOutingModal(false); setEditingOuting(null); resetOutingForm(); }} title="Cerrar" />
                                <span className="mac-window-dot min" />
                                <span className="mac-window-dot max" />
                            </div>
                            <h3 className="section-title" style={{ color: 'var(--accent-gold)' }}>{t('editOutingTitle')}</h3>
                            <form onSubmit={handleUpdateOuting}>
                                <div className="form-group"><label>{t('titleLabel')}</label><input className="form-input" required value={outTitle} onChange={e => setOutTitle(e.target.value)} /></div>

                                {/* User Selector */}
                                <div className="form-group">
                                    <label>{t('detectivesPresentLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {users.map(u => (
                                            <div key={u.id} onClick={() => toggleDetective(u.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: outDetectives.includes(u.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                <input type="checkbox" checked={outDetectives.includes(u.id)} readOnly style={{ marginRight: '10px' }} />
                                                <span style={{ fontSize: '0.9rem' }}>{u.rango} {u.nombre} {u.apellido}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>{t('linkSyndicatesLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {gangs.map(g => (
                                            <div key={g.id} onClick={() => toggleGangOuting(g.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: outGangIds.includes(g.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                <input type="checkbox" checked={outGangIds.includes(g.id)} readOnly style={{ marginRight: '10px' }} />
                                                <span style={{ fontSize: '0.9rem' }}>{g.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>{t('linkInterrogationsLabel')}</label>
                                    <div style={{ maxHeight: '150px', overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '0.5rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                        {interrogations.length === 0 ? <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('noInterrogations')}</div> :
                                            interrogations.map(int => (
                                                <div key={int.id} onClick={() => toggleInterrogationOuting(int.id)} style={{ display: 'flex', alignItems: 'center', padding: '0.3rem', cursor: 'pointer', background: outInterrogationIds.includes(int.id) ? 'rgba(212, 175, 55, 0.2)' : 'transparent' }}>
                                                    <input type="checkbox" checked={outInterrogationIds.includes(int.id)} readOnly style={{ marginRight: '10px' }} />
                                                    <span style={{ fontSize: '0.9rem' }}>{int.title} ({new Date(int.created_at).toLocaleDateString()})</span>
                                                </div>
                                            ))
                                        }
                                    </div>
                                </div>

                                <div className="form-group"><label>{t('dateTimeLabel')}</label><input type="datetime-local" className="form-input" required value={outDate} onChange={e => setOutDate(e.target.value)} /></div>
                                <div className="form-group"><label>{t('reasonForOutingLabel')}</label><input className="form-input" value={outReason} onChange={e => setOutReason(e.target.value)} /></div>
                                <div className="form-group"><label>{t('infoObtainedLabel')}</label><textarea className="eval-textarea" rows="4" value={outInfo} onChange={e => setOutInfo(e.target.value)} /></div>
                                <div className="form-group">
                                    <label>{t('tagLabel')}</label>
                                    <select className="form-input" value={outTag} onChange={e => setOutTag(e.target.value)}>
                                        <option value="">-- {t('noneOption') || 'Ninguno'} --</option>
                                        <option value="ORDINARIA">{t('tagOrdinaria')}</option>
                                        <option value="FOXTROT">{t('tagFoxtrot')}</option>
                                        <option value="MIKE">{t('tagMike')}</option>
                                        <option value="FUERA DE SERVICIO">{t('tagFueraDeServicio')}</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label style={{ display: 'block', marginBottom: '0.5rem' }}>{t('imagesLabel')}</label>
                                    <label htmlFor="out-edit-upload" className="login-button btn-secondary" style={{ width: 'auto', display: 'inline-block', cursor: 'pointer', textAlign: 'center' }}>
                                        {t('uploadImagesBtn')}
                                    </label>
                                    <input
                                        id="out-edit-upload"
                                        type="file"
                                        multiple
                                        accept="image/*"
                                        onChange={(e) => handleImageUpload(e, setOutImages)}
                                        style={{ display: 'none' }}
                                    />
                                    <div style={{ display: 'flex', gap: '5px', marginTop: '10px', flexWrap: 'wrap' }}>
                                        {outImages.map((src, i) => (
                                            <div key={i} style={{ position: 'relative' }}>
                                                <img src={src} style={{ height: '60px', borderRadius: '4px', border: '1px solid #444' }} alt="" />
                                                <button
                                                    type="button"
                                                    onClick={() => setOutImages(prev => prev.filter((_, idx) => idx !== i))}
                                                    style={{ position: 'absolute', top: -5, right: -5, background: 'red', color: 'white', borderRadius: '50%', width: '18px', height: '18px', border: 'none', cursor: 'pointer', fontSize: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Documents / PDFs Section (Edit) */}
                                <div className="form-group" style={{ marginTop: '0.75rem', padding: '0.85rem', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', fontWeight: 600 }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span>📄</span> {t('documentsLabel') || 'Documentos / Archivos PDF (Opcional)'}
                                        </span>
                                        {outDocuments.length > 0 && (
                                            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{outDocuments.length} adjunto(s)</span>
                                        )}
                                    </label>

                                    <label htmlFor="out-edit-doc-upload" className="login-button btn-secondary" style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', textAlign: 'center', padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}>
                                        <span>📎</span> {t('uploadDocumentsBtn') || '+ Adjuntar PDF / Documento'}
                                    </label>
                                    <input
                                        id="out-edit-doc-upload"
                                        type="file"
                                        multiple
                                        accept=".pdf,application/pdf,.doc,.docx,.txt"
                                        onChange={(e) => handleDocumentUpload(e, setOutDocuments)}
                                        style={{ display: 'none' }}
                                    />

                                    {outDocuments.length > 0 && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
                                            {outDocuments.map((doc, i) => {
                                                const isPdf = (doc.name && doc.name.toLowerCase().endsWith('.pdf')) || (doc.type && doc.type.includes('pdf'));
                                                const sizeText = doc.size ? (doc.size < 1024 * 1024 ? `${(doc.size / 1024).toFixed(0)} KB` : `${(doc.size / (1024 * 1024)).toFixed(1)} MB`) : '';
                                                return (
                                                    <div
                                                        key={i}
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between',
                                                            padding: '6px 10px',
                                                            background: 'rgba(0,0,0,0.35)',
                                                            borderRadius: '6px',
                                                            border: isPdf ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(255,255,255,0.1)',
                                                            fontSize: '0.82rem'
                                                        }}
                                                    >
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1, marginRight: '10px' }}>
                                                            <span style={{ fontSize: '1rem' }}>{isPdf ? '📕' : '📄'}</span>
                                                            <span style={{ color: '#e2e8f0', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={doc.name}>
                                                                {doc.name || `Documento ${i + 1}`}
                                                            </span>
                                                            {sizeText && (
                                                                <span style={{ fontSize: '0.72rem', color: '#94a3b8', flexShrink: 0 }}>
                                                                    ({sizeText})
                                                                </span>
                                                            )}
                                                            {doc.url && (
                                                                <a
                                                                    href={doc.url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    style={{ fontSize: '0.72rem', color: '#38bdf8', marginLeft: '4px', textDecoration: 'underline' }}
                                                                    title="Abrir en nueva pestaña"
                                                                >
                                                                    Ver ↗
                                                                </a>
                                                            )}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setOutDocuments(prev => prev.filter((_, idx) => idx !== i))}
                                                            style={{
                                                                background: 'rgba(239, 68, 68, 0.15)',
                                                                color: '#f87171',
                                                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                                                borderRadius: '4px',
                                                                width: '22px',
                                                                height: '22px',
                                                                cursor: 'pointer',
                                                                fontSize: '12px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                flexShrink: 0
                                                            }}
                                                            title="Eliminar archivo"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className="cropper-actions" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
                                    <button type="button" className="login-button btn-secondary" onClick={() => { setShowEditOutingModal(false); setEditingOuting(null); resetOutingForm(); }} style={{ width: 'auto' }}>{t('cancelBtn')}</button>
                                    <button type="submit" className="login-button" style={{ width: 'auto' }} disabled={submitting}>{submitting ? '...' : t('updateBtn')}</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )
            }

            {/* Modal: Wipe Manager Modal (ADMIN ONLY) */}
            {isAdmin && showWipeManagerModal && (
                <div className="mac-modal-overlay">
                    <div className="mac-modal-card" style={{ maxWidth: '680px' }}>
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <div className="mac-window-dot close" onClick={() => setShowWipeManagerModal(false)} title="Cerrar"></div>
                                <div className="mac-window-dot min"></div>
                                <div className="mac-window-dot max"></div>
                            </div>
                            <span className="mac-modal-title">
                                ⚙️ Gestión de Carpetas de Wipe - Incidentes (Solo Administradores)
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        <div className="mac-modal-body" style={{ maxHeight: '75vh', overflowY: 'auto' }}>
                            {/* Explanatory Banner */}
                            <div style={{
                                background: 'rgba(59, 130, 246, 0.1)',
                                border: '1px solid rgba(59, 130, 246, 0.3)',
                                borderRadius: '10px',
                                padding: '0.85rem 1rem',
                                marginBottom: '1.25rem',
                                fontSize: '0.82rem',
                                color: '#bfdbfe'
                            }}>
                                💡 <strong>¿Cómo funcionan las carpetas de Wipe en Incidentes?</strong>
                                <ul style={{ margin: '0.4rem 0 0 1.2rem', padding: 0, lineHeight: 1.5 }}>
                                    <li>La carpeta marcada como <strong>⭐ ACTIVA EN LA WEB</strong> es la única visible para los usuarios regulares.</li>
                                    <li>Las demás carpetas permanecen archivadas de forma segura y solo los administradores pueden verlas y gestionarlas.</li>
                                    <li>Cada carpeta guarda todos los informes (generales, vinculados y salidas de campo).</li>
                                </ul>
                            </div>

                            {/* Create New Folder Section */}
                            <div style={{
                                background: 'rgba(0, 0, 0, 0.25)',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                borderRadius: '10px',
                                padding: '1rem',
                                marginBottom: '1.25rem'
                            }}>
                                <label className="mac-form-label" style={{ fontSize: '0.84rem', marginBottom: '0.5rem' }}>
                                    ➕ Crear Nueva Carpeta de Wipe
                                </label>
                                <div style={{ display: 'flex', gap: '0.6rem' }}>
                                    <input
                                        type="text"
                                        className="mac-form-input"
                                        style={{ flex: 1 }}
                                        placeholder="Ej: Wipe 2026, Temporada 3, Wipe Invierno..."
                                        value={newFolderInput}
                                        onChange={(e) => setNewFolderInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleCreateNewFolder();
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="mac-btn mac-btn-primary"
                                        style={{ padding: '0.5rem 1rem', whiteSpace: 'nowrap' }}
                                        disabled={wipeActionLoading || !newFolderInput.trim()}
                                        onClick={handleCreateNewFolder}
                                    >
                                        Crear Carpeta
                                    </button>
                                </div>
                            </div>

                            {/* Existing Folders List */}
                            <label className="mac-form-label" style={{ fontSize: '0.84rem', marginBottom: '0.6rem', display: 'block' }}>
                                📁 Carpetas Registradas ({wipeFolders.length})
                            </label>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {wipeFolders.map(folder => {
                                    const isActive = folder === activeWipeFolder;
                                    const isViewing = folder === viewingWipeFolder;
                                    const stats = wipeStats[folder] || { totalIncidents: 0, general: 0, linked: 0, outings: 0, totalAll: 0 };

                                    return (
                                        <div
                                            key={folder}
                                            style={{
                                                background: isActive 
                                                    ? 'rgba(16, 185, 129, 0.08)' 
                                                    : 'rgba(0, 0, 0, 0.3)',
                                                border: isActive 
                                                    ? '1.5px solid rgba(16, 185, 129, 0.4)' 
                                                    : '1px solid rgba(255, 255, 255, 0.08)',
                                                borderRadius: '12px',
                                                padding: '0.9rem 1.1rem',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '0.65rem'
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                                    <span style={{ fontSize: '1.2rem' }}>📁</span>
                                                    <span style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff' }}>
                                                        {folder}
                                                    </span>

                                                    {isActive && (
                                                        <span style={{
                                                            fontSize: '0.7rem',
                                                            fontWeight: 800,
                                                            color: '#34d399',
                                                            background: 'rgba(16, 185, 129, 0.2)',
                                                            border: '1px solid rgba(16, 185, 129, 0.4)',
                                                            padding: '0.15rem 0.55rem',
                                                            borderRadius: '9999px',
                                                            letterSpacing: '0.04em'
                                                        }}>
                                                            ★ ACTIVA EN LA WEB
                                                        </span>
                                                    )}

                                                    {isViewing && (
                                                        <span style={{
                                                            fontSize: '0.7rem',
                                                            fontWeight: 700,
                                                            color: '#60a5fa',
                                                            background: 'rgba(59, 130, 246, 0.18)',
                                                            border: '1px solid rgba(59, 130, 246, 0.35)',
                                                            padding: '0.15rem 0.55rem',
                                                            borderRadius: '9999px'
                                                        }}>
                                                            👁️ Viendo ahora
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Action Buttons */}
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                                    {!isViewing && (
                                                        <button
                                                            type="button"
                                                            className="mac-btn mac-btn-secondary"
                                                            style={{ fontSize: '0.76rem', padding: '0.35rem 0.65rem' }}
                                                            onClick={() => {
                                                                handleChangeViewingWipe(folder);
                                                                setShowWipeManagerModal(false);
                                                            }}
                                                        >
                                                            👁️ Ver informes
                                                        </button>
                                                    )}

                                                    {!isActive && (
                                                        <button
                                                            type="button"
                                                            className="mac-btn mac-btn-primary"
                                                            style={{ fontSize: '0.76rem', padding: '0.35rem 0.65rem', background: '#059669' }}
                                                            disabled={wipeActionLoading}
                                                            onClick={() => handleMakeActiveWipe(folder)}
                                                        >
                                                            ⭐ Hacer Activa
                                                        </button>
                                                    )}

                                                    {folder !== DEFAULT_WIPE_FOLDER && (
                                                        <button
                                                            type="button"
                                                            className="mac-btn mac-btn-secondary"
                                                            style={{ fontSize: '0.76rem', padding: '0.35rem 0.65rem', color: '#f87171' }}
                                                            disabled={wipeActionLoading}
                                                            onClick={() => handleDeleteFolder(folder)}
                                                            title="Eliminar carpeta de wipe"
                                                        >
                                                            🗑️ Borrar
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Folder Statistics */}
                                            <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '1rem',
                                                fontSize: '0.78rem',
                                                color: '#94a3b8',
                                                borderTop: '1px solid rgba(255, 255, 255, 0.05)',
                                                paddingTop: '0.45rem',
                                                flexWrap: 'wrap'
                                            }}>
                                                <span><strong>Total:</strong> {stats.totalAll} registros</span>
                                                <span style={{ color: '#60a5fa' }}>📄 Generales: {stats.general}</span>
                                                <span style={{ color: '#34d399' }}>🔗 Vinculados: {stats.linked}</span>
                                                <span style={{ color: '#fbbf24' }}>🚗 Salidas: {stats.outings}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="mac-modal-actions">
                            <button
                                type="button"
                                className="mac-btn mac-btn-primary"
                                onClick={() => setShowWipeManagerModal(false)}
                            >
                                Listo
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Move Incidents into Wipe Folder Modal (ADMIN ONLY) */}
            {isAdmin && showMoveIncidentsModal && (
                <div className="mac-modal-overlay">
                    <div className="mac-modal-card" style={{ maxWidth: '560px' }}>
                        <div className="mac-modal-header">
                            <div className="mac-window-dots">
                                <div className="mac-window-dot close" onClick={() => setShowMoveIncidentsModal(false)} title="Cerrar"></div>
                                <div className="mac-window-dot min"></div>
                                <div className="mac-window-dot max"></div>
                            </div>
                            <span className="mac-modal-title">
                                📦 Almacenar Incidentes y Salidas en Carpeta de Wipe
                            </span>
                            <div style={{ width: 52 }} />
                        </div>

                        <div className="mac-modal-body">
                            {/* Scope Selector */}
                            <div className="mac-form-group">
                                <label className="mac-form-label">¿Qué registros deseas trasladar?</label>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                    {(selectedIncidentIds.length > 0 || selectedOutingIds.length > 0) && (
                                        <label style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.6rem',
                                            background: moveScope === 'selected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(0, 0, 0, 0.3)',
                                            border: moveScope === 'selected' ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.1)',
                                            borderRadius: '8px',
                                            padding: '0.65rem 0.85rem',
                                            cursor: 'pointer',
                                            color: '#ffffff',
                                            fontSize: '0.85rem'
                                        }}>
                                            <input
                                                type="radio"
                                                name="moveScope"
                                                value="selected"
                                                checked={moveScope === 'selected'}
                                                onChange={() => setMoveScope('selected')}
                                            />
                                            <span>
                                                Mover los <strong>{selectedIncidentIds.length + selectedOutingIds.length}</strong> registros seleccionados a mano ({selectedIncidentIds.length} informe{selectedIncidentIds.length !== 1 ? 's' : ''}, {selectedOutingIds.length} salida{selectedOutingIds.length !== 1 ? 's' : ''})
                                            </span>
                                        </label>
                                    )}

                                    <label style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.6rem',
                                        background: moveScope === 'all' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(0, 0, 0, 0.3)',
                                        border: moveScope === 'all' ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.1)',
                                        borderRadius: '8px',
                                        padding: '0.65rem 0.85rem',
                                        cursor: 'pointer',
                                        color: '#ffffff',
                                        fontSize: '0.85rem'
                                    }}>
                                        <input
                                            type="radio"
                                            name="moveScope"
                                            value="all"
                                            checked={moveScope === 'all'}
                                            onChange={() => setMoveScope('all')}
                                        />
                                        <span>
                                            Mover <strong>TODOS</strong> los informes y salidas de "{viewingWipeFolder}" (Total: {wipeStats[viewingWipeFolder]?.totalAll || (incidents.length + outings.length)} registros)
                                        </span>
                                    </label>
                                </div>
                            </div>

                            {/* Destination Selector */}
                            <div className="mac-form-group">
                                <label className="mac-form-label">Carpeta de Wipe de Destino</label>
                                
                                <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.6rem' }}>
                                    <button
                                        type="button"
                                        className={`mac-btn ${moveTargetType === 'existing' ? 'mac-btn-primary' : 'mac-btn-secondary'}`}
                                        style={{ flex: 1, fontSize: '0.8rem', padding: '0.45rem' }}
                                        onClick={() => setMoveTargetType('existing')}
                                    >
                                        Elegir existente
                                    </button>
                                    <button
                                        type="button"
                                        className={`mac-btn ${moveTargetType === 'new' ? 'mac-btn-primary' : 'mac-btn-secondary'}`}
                                        style={{ flex: 1, fontSize: '0.8rem', padding: '0.45rem' }}
                                        onClick={() => setMoveTargetType('new')}
                                    >
                                        ➕ Crear nueva carpeta
                                    </button>
                                </div>

                                {moveTargetType === 'existing' ? (
                                    <select
                                        className="mac-form-input"
                                        value={targetMoveFolder}
                                        onChange={(e) => setTargetMoveFolder(e.target.value)}
                                    >
                                        <option value="">-- Selecciona una carpeta existente --</option>
                                        {wipeFolders.map(folder => (
                                            <option key={folder} value={folder} disabled={folder === viewingWipeFolder && moveScope === 'all'}>
                                                {folder} {folder === viewingWipeFolder ? '(Carpeta actual)' : ''} {folder === activeWipeFolder ? '★ (Activa en la web)' : ''}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        type="text"
                                        className="mac-form-input"
                                        placeholder="Nombre de la nueva carpeta (ej: Wipe 2026, Wipe 2025...)"
                                        value={newMoveFolderInput}
                                        onChange={(e) => setNewMoveFolderInput(e.target.value)}
                                        autoFocus
                                    />
                                )}
                            </div>

                            {/* Info note */}
                            <div style={{
                                background: 'rgba(255, 255, 255, 0.04)',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                borderRadius: '8px',
                                padding: '0.75rem',
                                fontSize: '0.78rem',
                                color: '#94a3b8'
                            }}>
                                ℹ️ Los informes mantendrán todas sus descripciones, fotografías de pruebas, vinculaciones a bandas e interrogatorios.
                            </div>
                        </div>

                        <div className="mac-modal-actions">
                            <button
                                type="button"
                                className="mac-btn mac-btn-secondary"
                                onClick={() => setShowMoveIncidentsModal(false)}
                                disabled={wipeActionLoading}
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="mac-btn mac-btn-primary"
                                onClick={handleConfirmMoveIncidents}
                                disabled={wipeActionLoading}
                            >
                                {wipeActionLoading ? 'Almacenando informes...' : 'Confirmar y Almacenar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* FULL SCREEN IMAGE VIEWER */}
            {
                expandedImage && (
                    <div onClick={() => setExpandedImage(null)} style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.95)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img src={expandedImage} alt="" style={{ maxWidth: '95vw', maxHeight: '95vh', objectFit: 'contain' }} />
                    </div>
                )
            }
        </div>
    );
}

export default Incidents;
