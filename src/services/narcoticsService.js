import { supabase } from '../supabaseClient';
import { getActiveGangsWipeFolder, DEFAULT_WIPE_FOLDER } from './gangsWipeService';
import { getActiveIncidentsWipeFolder } from './incidentsWipeService';
import { getActiveInterrogationsWipeFolder } from './interrogationsWipeService';

/**
 * Fetch all tracked drugs along with the map zones where they are sold.
 */
export async function fetchNarcoticsDrugs() {
    const { data: drugs, error } = await supabase
        .from('narcotics_drugs')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) throw error;

    // Fetch zone links for each drug
    const { data: zoneLinks } = await supabase
        .from('narcotics_zone_drugs')
        .select('drug_id, zone_id');

    const linksByDrug = new Map();
    (zoneLinks || []).forEach(l => {
        if (!linksByDrug.has(l.drug_id)) linksByDrug.set(l.drug_id, []);
        linksByDrug.get(l.drug_id).push(l.zone_id);
    });

    return (drugs || []).map(d => ({
        ...d,
        photos: Array.isArray(d.photos) ? d.photos : [],
        zone_ids: linksByDrug.get(d.id) || []
    }));
}

/**
 * Create or update a drug record in Rastreo de Drogas.
 */
export async function saveNarcoticsDrug(drugData, linkedZoneIds = null) {
    const { data: { user } } = await supabase.auth.getUser();

    const payload = {
        name: (drugData.name || '').trim(),
        street_name: (drugData.street_name || '').trim(),
        category: drugData.category || 'Estimulante',
        street_price: (drugData.street_price || '').trim(),
        wholesale_price: (drugData.wholesale_price || '').trim(),
        cultivation_cost: (drugData.cultivation_cost || '').trim(),
        cultivation_method: (drugData.cultivation_method || '').trim(),
        effects_notes: (drugData.effects_notes || '').trim(),
        general_info: (drugData.general_info || '').trim(),
        photos: Array.isArray(drugData.photos) ? drugData.photos : [],
        danger_level: drugData.danger_level || 'Medio',
        status: drugData.status || 'Activa',
        updated_at: new Date().toISOString()
    };

    let savedRecord = null;
    if (drugData.id) {
        const { data, error } = await supabase
            .from('narcotics_drugs')
            .update(payload)
            .eq('id', drugData.id)
            .select()
            .single();
        if (error) throw error;
        savedRecord = data;
    } else {
        const { data, error } = await supabase
            .from('narcotics_drugs')
            .insert({ ...payload, created_by: user?.id || null })
            .select()
            .single();
        if (error) throw error;
        savedRecord = data;
    }

    if (Array.isArray(linkedZoneIds) && savedRecord?.id) {
        await supabase.from('narcotics_zone_drugs').delete().eq('drug_id', savedRecord.id);
        if (linkedZoneIds.length > 0) {
            const rows = linkedZoneIds.map(zId => ({ zone_id: zId, drug_id: savedRecord.id }));
            await supabase.from('narcotics_zone_drugs').insert(rows);
        }
    }

    return savedRecord;
}

/**
 * Delete a drug record.
 */
export async function deleteNarcoticsDrug(drugId) {
    const { error } = await supabase.from('narcotics_drugs').delete().eq('id', drugId);
    if (error) throw error;
    return true;
}

/**
 * Fetch all trafficker profiles with their gangs, incidents, interrogations, and map zones.
 */
export async function fetchNarcoticsTraffickers() {
    const [traffickersRes, gangsRes, incidentsRes, interrRes, zonesRes] = await Promise.allSettled([
        supabase.from('narcotics_traffickers').select('*').order('created_at', { ascending: false }),
        supabase.from('narcotics_trafficker_gangs').select('trafficker_id, gang_id, role_in_gang'),
        supabase.from('narcotics_trafficker_incidents').select('trafficker_id, incident_id'),
        supabase.from('narcotics_trafficker_interrogations').select('trafficker_id, interrogation_id'),
        supabase.from('narcotics_zone_traffickers').select('trafficker_id, zone_id')
    ]);

    if (traffickersRes.status === 'rejected' || traffickersRes.value?.error) {
        throw traffickersRes.value?.error || new Error('Error fetching traffickers');
    }

    const traffickers = traffickersRes.value.data || [];
    const gangLinks = gangsRes.status === 'fulfilled' ? (gangsRes.value.data || []) : [];
    const incidentLinks = incidentsRes.status === 'fulfilled' ? (incidentsRes.value.data || []) : [];
    const interrLinks = interrRes.status === 'fulfilled' ? (interrRes.value.data || []) : [];
    const zoneLinks = zonesRes.status === 'fulfilled' ? (zonesRes.value.data || []) : [];

    return traffickers.map(t => ({
        ...t,
        vehicles: Array.isArray(t.vehicles) ? t.vehicles : [],
        seized_drugs: Array.isArray(t.seized_drugs) ? t.seized_drugs : [],
        gallery_photos: Array.isArray(t.gallery_photos) ? t.gallery_photos : [],
        gang_ids: gangLinks.filter(l => l.trafficker_id === t.id).map(l => l.gang_id),
        incident_ids: incidentLinks.filter(l => l.trafficker_id === t.id).map(l => l.incident_id),
        interrogation_ids: interrLinks.filter(l => l.trafficker_id === t.id).map(l => l.interrogation_id),
        zone_ids: zoneLinks.filter(l => l.trafficker_id === t.id).map(l => l.zone_id)
    }));
}

/**
 * Save or update a trafficker profile and sync all relational links.
 */
export async function saveNarcoticsTrafficker(traffickerData, links = {}) {
    const { data: { user } } = await supabase.auth.getUser();

    const payload = {
        full_name: (traffickerData.full_name || '').trim(),
        alias: (traffickerData.alias || '').trim(),
        citizen_id: (traffickerData.citizen_id || '').trim(),
        phone: (traffickerData.phone || '').trim(),
        photo_url: (traffickerData.photo_url || '').trim(),
        gallery_photos: Array.isArray(traffickerData.gallery_photos) ? traffickerData.gallery_photos : [],
        status: traffickerData.status || 'Activo',
        threat_level: traffickerData.threat_level || 'Medio',
        vehicles: Array.isArray(traffickerData.vehicles) ? traffickerData.vehicles : [],
        seized_drugs: Array.isArray(traffickerData.seized_drugs) ? traffickerData.seized_drugs : [],
        notes: (traffickerData.notes || '').trim(),
        updated_at: new Date().toISOString()
    };

    let savedRecord = null;
    if (traffickerData.id) {
        const { data, error } = await supabase
            .from('narcotics_traffickers')
            .update(payload)
            .eq('id', traffickerData.id)
            .select()
            .single();
        if (error) throw error;
        savedRecord = data;
    } else {
        const { data, error } = await supabase
            .from('narcotics_traffickers')
            .insert({ ...payload, created_by: user?.id || null })
            .select()
            .single();
        if (error) throw error;
        savedRecord = data;
    }

    const tId = savedRecord.id;

    // Sync Gangs
    if (Array.isArray(links.gangIds)) {
        await supabase.from('narcotics_trafficker_gangs').delete().eq('trafficker_id', tId);
        if (links.gangIds.length > 0) {
            await supabase.from('narcotics_trafficker_gangs').insert(
                links.gangIds.map(gId => ({ trafficker_id: tId, gang_id: gId }))
            );
        }
    }

    // Sync Incidents
    if (Array.isArray(links.incidentIds)) {
        await supabase.from('narcotics_trafficker_incidents').delete().eq('trafficker_id', tId);
        if (links.incidentIds.length > 0) {
            await supabase.from('narcotics_trafficker_incidents').insert(
                links.incidentIds.map(incId => ({ trafficker_id: tId, incident_id: incId }))
            );
        }
    }

    // Sync Interrogations
    if (Array.isArray(links.interrogationIds)) {
        await supabase.from('narcotics_trafficker_interrogations').delete().eq('trafficker_id', tId);
        if (links.interrogationIds.length > 0) {
            await supabase.from('narcotics_trafficker_interrogations').insert(
                links.interrogationIds.map(intId => ({ trafficker_id: tId, interrogation_id: intId }))
            );
        }
    }

    // Sync Map Zones
    if (Array.isArray(links.zoneIds)) {
        await supabase.from('narcotics_zone_traffickers').delete().eq('trafficker_id', tId);
        if (links.zoneIds.length > 0) {
            await supabase.from('narcotics_zone_traffickers').insert(
                links.zoneIds.map(zId => ({ zone_id: zId, trafficker_id: tId }))
            );
        }
    }

    return savedRecord;
}

/**
 * Delete a trafficker profile.
 */
export async function deleteNarcoticsTrafficker(traffickerId) {
    const { error } = await supabase.from('narcotics_traffickers').delete().eq('id', traffickerId);
    if (error) throw error;
    return true;
}

/**
 * Save traffickers and drugs linked to a map zone.
 */
export async function saveNarcoticsZoneLinks(zoneId, traffickerIds = [], drugIds = []) {
    if (!zoneId) return;
    try {
        const { error: rpcErr } = await supabase.rpc('save_narcotics_zone_links', {
            p_zone_id: zoneId,
            p_trafficker_ids: traffickerIds,
            p_drug_ids: drugIds
        });
        if (!rpcErr) return true;
    } catch {
        // Fallback to direct operations
    }

    await supabase.from('narcotics_zone_traffickers').delete().eq('zone_id', zoneId);
    if (traffickerIds.length > 0) {
        await supabase.from('narcotics_zone_traffickers').insert(
            traffickerIds.map(tid => ({ zone_id: zoneId, trafficker_id: tid }))
        );
    }

    await supabase.from('narcotics_zone_drugs').delete().eq('zone_id', zoneId);
    if (drugIds.length > 0) {
        await supabase.from('narcotics_zone_drugs').insert(
            drugIds.map(did => ({ zone_id: zoneId, drug_id: did }))
        );
    }
    return true;
}

/**
 * Link an interrogation with one or more traffickers (used by Interrogations.jsx).
 */
export async function saveInterrogationTraffickers(interrogationId, traffickerIds = []) {
    if (!interrogationId) return;
    try {
        const { error: rpcErr } = await supabase.rpc('save_interrogation_traffickers', {
            p_interrogation_id: interrogationId,
            p_trafficker_ids: traffickerIds
        });
        if (!rpcErr) return true;
    } catch {
        // Fallback to direct operations
    }

    await supabase.from('narcotics_trafficker_interrogations').delete().eq('interrogation_id', interrogationId);
    if (traffickerIds.length > 0) {
        await supabase.from('narcotics_trafficker_interrogations').insert(
            traffickerIds.map(tid => ({ trafficker_id: tid, interrogation_id: interrogationId }))
        );
    }
    return true;
}

/**
 * Fetch map of interrogationId -> array of linked trafficker objects { id, full_name, alias, photo_url }.
 */
export async function fetchInterrogationTraffickersMap() {
    try {
        const [linksRes, traffickersRes] = await Promise.allSettled([
            supabase.from('narcotics_trafficker_interrogations').select('interrogation_id, trafficker_id'),
            supabase.from('narcotics_traffickers').select('id, full_name, alias, photo_url, status')
        ]);

        const links = linksRes.status === 'fulfilled' ? (linksRes.value.data || []) : [];
        const traffickers = traffickersRes.status === 'fulfilled' ? (traffickersRes.value.data || []) : [];
        const traffickerById = new Map(traffickers.map(t => [t.id, t]));

        const map = {};
        links.forEach(l => {
            const t = traffickerById.get(l.trafficker_id);
            if (!t) return;
            if (!map[l.interrogation_id]) map[l.interrogation_id] = [];
            map[l.interrogation_id].push(t);
        });
        return { map, allTraffickers: traffickers };
    } catch (err) {
        console.warn('Error fetching interrogation traffickers map:', err);
        return { map: {}, allTraffickers: [] };
    }
}

/**
 * Fetch options for linking: gangs (active wipe), incidents (active wipe), interrogations (active wipe), and map zones.
 */
export async function fetchNarcoticsLinkOptions() {
    const [activeGangWipe, activeIncWipe, activeIntWipe] = await Promise.all([
        getActiveGangsWipeFolder().catch(() => DEFAULT_WIPE_FOLDER),
        getActiveIncidentsWipeFolder().catch(() => DEFAULT_WIPE_FOLDER),
        getActiveInterrogationsWipeFolder().catch(() => DEFAULT_WIPE_FOLDER)
    ]);

    const [gangsRpc, gangWipesRes, incRpc, incWipesRes, intRpc, intWipesRes, zonesRpc] = await Promise.allSettled([
        supabase.rpc('get_gangs_data'),
        supabase.from('gangs').select('id, wipe_folder'),
        supabase.rpc('get_incidents_v2'),
        supabase.from('incidents').select('id, wipe_folder'),
        supabase.rpc('get_interrogations', {}),
        supabase.from('interrogations').select('id, wipe_folder'),
        supabase.rpc('get_map_zones')
    ]);

    // Filter gangs by active wipe
    const gangWipeMap = new Map();
    if (gangWipesRes.status === 'fulfilled' && gangWipesRes.value?.data) {
        gangWipesRes.value.data.forEach(r => gangWipeMap.set(r.id, (r.wipe_folder || '').trim() || DEFAULT_WIPE_FOLDER));
    }
    const rawGangs = gangsRpc.status === 'fulfilled' && gangsRpc.value?.data ? gangsRpc.value.data : [];
    const gangs = rawGangs
        .map(g => ({ ...g, id: g.id || g.gang_id, wipe_folder: (g.wipe_folder || gangWipeMap.get(g.id || g.gang_id) || DEFAULT_WIPE_FOLDER).trim() }))
        .filter(g => activeGangWipe === DEFAULT_WIPE_FOLDER ? (!g.wipe_folder || g.wipe_folder === DEFAULT_WIPE_FOLDER) : g.wipe_folder === activeGangWipe);

    // Filter incidents by active wipe
    const incWipeMap = new Map();
    if (incWipesRes.status === 'fulfilled' && incWipesRes.value?.data) {
        incWipesRes.value.data.forEach(r => incWipeMap.set(r.id, (r.wipe_folder || '').trim() || DEFAULT_WIPE_FOLDER));
    }
    const rawIncidents = incRpc.status === 'fulfilled' && incRpc.value?.data ? incRpc.value.data : [];
    const incidents = rawIncidents
        .map(inc => {
            const incId = inc.record_id || inc.id;
            return { ...inc, id: incId, wipe_folder: (inc.wipe_folder || incWipeMap.get(incId) || DEFAULT_WIPE_FOLDER).trim() };
        })
        .filter(inc => activeIncWipe === DEFAULT_WIPE_FOLDER ? (!inc.wipe_folder || inc.wipe_folder === DEFAULT_WIPE_FOLDER) : inc.wipe_folder === activeIncWipe);

    // Filter interrogations by active wipe
    const intWipeMap = new Map();
    if (intWipesRes.status === 'fulfilled' && intWipesRes.value?.data) {
        intWipesRes.value.data.forEach(r => intWipeMap.set(r.id, (r.wipe_folder || '').trim() || DEFAULT_WIPE_FOLDER));
    }
    const rawInterrogations = intRpc.status === 'fulfilled' && intRpc.value?.data ? intRpc.value.data : [];
    const interrogations = rawInterrogations
        .map(item => ({ ...item, wipe_folder: (item.wipe_folder || intWipeMap.get(item.id) || DEFAULT_WIPE_FOLDER).trim() }))
        .filter(item => activeIntWipe === DEFAULT_WIPE_FOLDER ? (!item.wipe_folder || item.wipe_folder.toLowerCase() === DEFAULT_WIPE_FOLDER.toLowerCase()) : item.wipe_folder.toLowerCase() === activeIntWipe.toLowerCase());

    // Zones (fallback to direct map_zones select if RPC not yet updated)
    let zones = zonesRpc.status === 'fulfilled' && zonesRpc.value?.data ? zonesRpc.value.data : null;
    if (!zones) {
        const { data: fallbackZones } = await supabase.from('map_zones').select('*').order('created_at', { ascending: false });
        zones = fallbackZones || [];
    }

    return { gangs, incidents, interrogations, zones };
}
