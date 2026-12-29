import { supabase } from '../supabaseClient';
import { fetchSanctionDurations, calculateSubjectStatus, DEFAULT_SANCTION_DURATIONS } from '../utils/sanctionConfig';

export const DEFAULT_RANKS = [
    { id: 'rank-1', name: '14. Sheriff', category: 'JEFATURA SHERIFF', order_index: 1, color: '#eab308', badge_image_url: '' },
    { id: 'rank-2', name: '13. Sheriff Adjunto', category: 'JEFATURA SHERIFF', order_index: 2, color: '#eab308', badge_image_url: '' },
    { id: 'rank-3', name: '12. Sheriff Asistente', category: 'JEFATURA SHERIFF', order_index: 3, color: '#ca8a04', badge_image_url: '' },
    { id: 'rank-4', name: '11. Division Chief', category: 'JEFATURA SHERIFF', order_index: 4, color: '#ca8a04', badge_image_url: '' },
    { id: 'rank-5', name: '10. Comandante', category: 'JEFATURA SHERIFF', order_index: 5, color: '#a16207', badge_image_url: '' },
    { id: 'rank-6', name: '09. Capitán', category: 'COMMAND', order_index: 6, color: '#3b82f6', badge_image_url: '' },
    { id: 'rank-7', name: '08. Teniente', category: 'COMMAND', order_index: 7, color: '#60a5fa', badge_image_url: '' },
    { id: 'rank-8', name: '09. Sargento II', category: 'SARGEANTS', order_index: 8, color: '#10b981', badge_image_url: '' },
    { id: 'rank-9', name: '07. Sargento', category: 'SARGEANTS', order_index: 9, color: '#34d399', badge_image_url: '' },
    { id: 'rank-10', name: '10. Detective III', category: 'DETECTIVES', order_index: 10, color: '#8b5cf6', badge_image_url: '' },
    { id: 'rank-11', name: '09. Detective II', category: 'DETECTIVES', order_index: 11, color: '#a78bfa', badge_image_url: '' },
    { id: 'rank-12', name: '08. Detective I', category: 'DETECTIVES', order_index: 12, color: '#c4b5fd', badge_image_url: '' },
    { id: 'rank-13', name: 'Oficial Master FTO', category: 'ESCALA BÁSICA', order_index: 13, color: '#06b6d4', badge_image_url: '' },
    { id: 'rank-14', name: 'Deputy Sheriff Bonus II', category: 'ESCALA BÁSICA', order_index: 14, color: '#0ea5e9', badge_image_url: '' },
    { id: 'rank-15', name: 'Deputy Sheriff Bonus I', category: 'ESCALA BÁSICA', order_index: 15, color: '#38bdf8', badge_image_url: '' },
    { id: 'rank-16', name: 'Deputy Sheriff', category: 'ESCALA BÁSICA', order_index: 16, color: '#93c5fd', badge_image_url: '' },
    { id: 'rank-17', name: 'DS Trainee', category: 'ESCALA BÁSICA', order_index: 17, color: '#94a3b8', badge_image_url: '' }
];


export const DEFAULT_RANK_BAREMOS = {
    '14. Sheriff': '500',
    '13. Sheriff Adjunto': '',
    '12. Sheriff Asistente': '',
    '11. Division Chief': '',
    '10. Comandante': '',
    '09. Capitán': '700',
    '08. Teniente': '701-703',
    '09. Sargento II': '708-710',
    '07. Sargento': '711-718',
    '10. Detective III': '719-720',
    '09. Detective II': '721-723',
    '08. Detective I': '724-729',
    'Oficial Master FTO': '730-739',
    'Master FTO': '730-739',
    'Deputy Sheriff Bonus II': '740-770',
    'Deputy Sheriff Bonus I': '771-801',
    'Deputy Sheriff': '803-850',
    'DS Trainee': '901-910',
    '14. Administrativo/a': '930-932'
};

/**
 * Parses a badge range string like "701-703, 705" into an array of badge strings ["701", "702", "703", "705"].
 */
export function parseBadgeRange(rangeStr) {
    if (!rangeStr || typeof rangeStr !== 'string') return [];
    const tokens = rangeStr.split(/[,;\s]+/).map(t => t.trim()).filter(Boolean);
    const badges = [];

    tokens.forEach(token => {
        if (token.includes('-')) {
            const parts = token.split('-');
            if (parts.length === 2) {
                const start = parseInt(parts[0], 10);
                const end = parseInt(parts[1], 10);
                if (!isNaN(start) && !isNaN(end) && start <= end && (end - start) <= 150) {
                    const padLength = Math.max(parts[0].length, parts[1].length);
                    for (let i = start; i <= end; i++) {
                        badges.push(String(i).padStart(padLength, '0'));
                    }
                    return;
                }
            }
        }
        if (token) {
            badges.push(token);
        }
    });

    return [...new Set(badges)];
}

/**
 * Formats an array of badge strings back to readable range notation (e.g. "701-703, 705").
 */
export function formatBadgeRange(badges) {
    if (!Array.isArray(badges) || badges.length === 0) return '';
    const nums = badges.map(b => ({ raw: b, num: parseInt(b, 10) })).filter(x => !isNaN(x.num)).sort((a, b) => a.num - b.num);
    if (nums.length === 0) return badges.join(', ');
    const ranges = [];
    let start = nums[0];
    let prev = nums[0];
    for (let i = 1; i < nums.length; i++) {
        if (nums[i].num === prev.num + 1) {
            prev = nums[i];
        } else {
            ranges.push(start.num === prev.num ? start.raw : start.raw + '-' + prev.raw);
            start = nums[i];
            prev = nums[i];
        }
    }
    ranges.push(start.num === prev.num ? start.raw : start.raw + '-' + prev.raw);
    return ranges.join(', ');
}

/**
 * Gets configured or default baremo for a rank.
 */
export function getRankBaremo(rank) {
    if (!rank) return '';
    if (rank.badge_range !== undefined && rank.badge_range !== null) {
        return String(rank.badge_range).trim();
    }
    return (DEFAULT_RANK_BAREMOS[rank.name] || '').trim();
}

/**
 * Helper to identify if an item is a reserved slot / placeholder vs a real agent.
 * An item is ONLY a placeholder if it represents an unassigned vacancy.
 * If an item has a real name or username, it is ALWAYS a real agent, NEVER a placeholder!
 */
export function isPlaceholderAgent(a) {
    if (!a || a.is_divider) return false;

    const cleanNombre = (a.nombre || '').trim();
    const cleanApellido = (a.apellido || '').trim();
    const cleanUser = (a.username || '').trim().toLowerCase();

    const isBlankOrDash = (str) => {
        const s = (str || '').toLowerCase();
        return !s || s === '--' || s === '-' || s === '—' || s === 'reserva' || s === 'reservado' || s === 'vacante' || s === '[reserva]' || s === '[reserv.]' || s === '[reservado]' || s === '[libre]' || s === 'libre';
    };
    const isReservationUser = (u) => {
        const s = (u || '').toLowerCase();
        return !s || s === '--' || s.includes('[reserv') || s === 'reserva' || s === 'reservado' || s === 'vacante' || s === 'libre' || s === '[libre]';
    };

    // 1. If it has a real name (first or last) or a real non-reservation username, it CANNOT be a placeholder
    if (!isBlankOrDash(cleanNombre) || !isBlankOrDash(cleanApellido)) {
        return false;
    }
    if (cleanUser && !isReservationUser(cleanUser)) {
        return false;
    }

    // 2. Explicit placeholder flag
    if (a.is_placeholder === true) return true;

    // 3. Username indicates reservation
    if (isReservationUser(cleanUser)) return true;

    // 4. Both names blank/dash
    if (isBlankOrDash(cleanNombre) && isBlankOrDash(cleanApellido)) {
        return true;
    }

    return false;
}

/**
 * Helper to identify real active or registered agents (not dividers, not placeholders).
 */
export function isRealAgent(a) {
    if (!a || a.is_divider) return false;
    return !isPlaceholderAgent(a);
}

/**
 * Normalizes a badge string (removes leading '#' and extra spaces).
 */
export function normalizeBadge(placa) {
    if (placa === null || placa === undefined) return '';
    return String(placa).trim().replace(/^#+/, '').trim();
}

/**
 * Compares two badge strings accurately:
 * - If both are purely numeric, compares numerically ("0701" === "701").
 * - Otherwise compares case-insensitively ("A-701" !== "B-701").
 */
export function badgesMatch(p1, p2) {
    const n1 = normalizeBadge(p1);
    const n2 = normalizeBadge(p2);
    if (!n1 || !n2) return false;
    if (/^\d+$/.test(n1) && /^\d+$/.test(n2)) {
        return parseInt(n1, 10) === parseInt(n2, 10);
    }
    return n1.toLowerCase() === n2.toLowerCase();
}

/**
 * Deduplicates placeholders and removes placeholders whose badge is already occupied by a real agent.
 * Optionally collects removed placeholder IDs into `removedIdsOut`.
 */
export function cleanupDuplicatePlaceholders(agentsList = [], removedIdsOut = []) {
    const occupiedBadges = [];
    agentsList.forEach(a => {
        if (!a || a.is_divider || isPlaceholderAgent(a)) return;
        const b = normalizeBadge(a.no_placa);
        if (b) occupiedBadges.push(b);
    });

    const seenPlaceholderBadges = [];
    const cleaned = [];

    for (const item of agentsList) {
        if (!item) continue;
        if (item.is_divider || !isPlaceholderAgent(item)) {
            cleaned.push(item);
            continue;
        }

        const badge = normalizeBadge(item.no_placa);
        if (!badge) {
            cleaned.push(item);
            continue;
        }

        // Remove if badge is occupied by a real agent OR if we already kept a placeholder for this badge
        const isOccupied = occupiedBadges.some(ob => badgesMatch(ob, badge));
        const isDupPlaceholder = seenPlaceholderBadges.some(sb => badgesMatch(sb, badge));

        if (isOccupied || isDupPlaceholder) {
            if (item.id) removedIdsOut.push(item.id);
            continue;
        }

        seenPlaceholderBadges.push(badge);
        cleaned.push(item);
    }

    return cleaned;
}

/**
 * Finds all vacant badges for a rank (in Modo Reserva de Placas).
 */
export function findVacantBadgesForRank(rankName, ranks = [], agents = []) {
    if (!rankName) return [];
    const rankObj = ranks.find(r => (r.name || '').trim().toLowerCase() === rankName.trim().toLowerCase());
    const baremoStr = getRankBaremo(rankObj);
    const baremoBadges = parseBadgeRange(baremoStr);

    // Badges occupied by real/active agents
    const occupiedBadges = agents
        .filter(isRealAgent)
        .map(a => normalizeBadge(a.no_placa))
        .filter(Boolean);

    // Placeholders already in the roster for this rank (excluding any that collide with occupied real agents)
    const existingPlaceholders = agents
        .filter(a => !a.is_divider && isPlaceholderAgent(a) && (a.rank_name || '').trim().toLowerCase() === rankName.trim().toLowerCase())
        .map(a => normalizeBadge(a.no_placa))
        .filter(b => b && !occupiedBadges.some(ob => badgesMatch(ob, b)));

    const vacantList = [];
    const pushIfUnique = (badge) => {
        const clean = normalizeBadge(badge);
        if (!clean) return;
        if (occupiedBadges.some(ob => badgesMatch(ob, clean))) return;
        if (vacantList.some(vb => badgesMatch(vb, clean))) return;
        vacantList.push(clean);
    };

    baremoBadges.forEach(pushIfUnique);
    existingPlaceholders.forEach(pushIfUnique);

    return vacantList.sort((a, b) => {
        const numA = parseInt(a, 10);
        const numB = parseInt(b, 10);
        if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
        return a.localeCompare(b);
    });
}

/**
 * Matches an agent's rank name to a divider section title.
 */
export function matchesRankToDivider(rankName = '', dividerTitle = '') {
    const r = (rankName || '').toLowerCase().replace(/^\d+\.\s*/, '').trim();
    const d = (dividerTitle || '').toLowerCase().trim();
    if (!r || !d) return false;
    if (r.includes(d) || d.includes(r)) return true;
    if (r.includes('sheriff') && d.includes('jefatura')) return true;
    if ((r.includes('capitan') || r.includes('capitán') || r.includes('teniente')) && d.includes('comisionado')) return true;
    if (r.includes('sargento') && d.includes('sargento')) return true;
    if (r.includes('detective') && d.includes('detective')) return true;
    if (r.includes('fto') && (d.includes('fto') || d.includes('training'))) return true;
    if (r.includes('trainee') && (d.includes('trainee') || d.includes('cadete'))) return true;
    if (r.includes('bonus ii') && d.includes('bonus ii')) return true;
    if (r.includes('bonus i') && d.includes('bonus i')) return true;
    if (r.includes('deputy') && d.includes('deputy') && !r.includes('bonus') && !d.includes('bonus')) return true;
    return false;
}

/**
 * Fetches the active Plantilla mode: 'libre' or 'reservas' (defaults to 'reservas').
 */
export async function fetchPlantillaMode() {
    try {
        const { data } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', 'branding_plantilla_mode')
            .maybeSingle();
        return data?.value || 'reservas';
    } catch {
        return 'reservas';
    }
}

export const DEFAULT_DIVISIONS = [
    { id: 'div-1', name: 'TRT / SEB', short_name: 'TRT', order_index: 1, color: '#15803d', badge_image_url: '' },
    { id: 'div-2', name: 'SCUB', short_name: 'SCUB', order_index: 2, color: '#0284c7', badge_image_url: '' },
    { id: 'div-3', name: 'IAB', short_name: 'IAB', order_index: 3, color: '#b91c1c', badge_image_url: '' },
    { id: 'div-4', name: 'ASD', short_name: 'ASD', order_index: 4, color: '#4338ca', badge_image_url: '' },
    { id: 'div-5', name: 'RTB', short_name: 'RTB', order_index: 5, color: '#d97706', badge_image_url: '' },
    { id: 'div-6', name: 'SAHP', short_name: 'SAHP', order_index: 6, color: '#ea580c', badge_image_url: '' },
    { id: 'div-7', name: 'SIB', short_name: 'SIB', order_index: 7, color: '#7c3aed', badge_image_url: '' },
    { id: 'div-8', name: 'USMS', short_name: 'USMS', order_index: 8, color: '#0369a1', badge_image_url: '' },
    { id: 'div-9', name: 'DOJ', short_name: 'DOJ', order_index: 9, color: '#475569', badge_image_url: '' },
    { id: 'div-10', name: 'K9', short_name: 'K9', order_index: 10, color: '#047857', badge_image_url: '' },
    { id: 'div-11', name: 'RANGER', short_name: 'RANGER', order_index: 11, color: '#166534', badge_image_url: '' },
    { id: 'div-12', name: 'PIA', short_name: 'PIA', order_index: 12, color: '#9333ea', badge_image_url: '' },
    { id: 'div-13', name: 'SMD', short_name: 'SMD', order_index: 13, color: '#be123c', badge_image_url: '' }
];

export const INITIAL_SAMPLE_AGENTS = [];

export const DEFAULT_VALORACIONES = [
    { id: 'val-1', name: 'Ascenso', color: '#10b981', description: 'Listo para ascenso', order_index: 1 },
    { id: 'val-2', name: 'Val. Ascenso', color: '#3b82f6', description: 'En periodo de valoración', order_index: 2 },
    { id: 'val-3', name: 'Observación', color: '#f59e0b', description: 'Bajo seguimiento u observación', order_index: 3 },
    { id: 'val-4', name: 'Degrado / Falta de actividad', color: '#ef4444', description: 'Posible degradación o falta de actividad', order_index: 4 }
];

/**
 * Converts Hex color string to RGBA string with alpha transparency
 */
export function hexToRgba(hex, alpha = 0.2) {
    if (!hex) return `rgba(255, 255, 255, ${alpha})`;
    let clean = String(hex).replace('#', '').trim();
    if (clean.length === 3) {
        clean = clean.split('').map(c => c + c).join('');
    }
    if (clean.length !== 6) return `rgba(255, 255, 255, ${alpha})`;
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Helper to safely parse JSON arrays from app_settings (handles both string and native array)
 */
export function parseSettingsArray(val) {
    if (!val) return null;
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
        try {
            const parsed = JSON.parse(val);
            if (Array.isArray(parsed)) return parsed;
        } catch (e) {
            console.warn('Failed to parse settings JSON string:', e);
        }
    }
    return null;
}

// ==============================================================================
// REALTIME MULTI-USER BROADCAST ENGINE (Sub-50ms sync without database WAL lag)
// ==============================================================================
let activeRealtimeChannel = null;

export function registerRealtimeChannel(channel) {
    activeRealtimeChannel = channel;
}

export async function broadcastPlantillaEvent(event, payload = {}) {
    try {
        if (!activeRealtimeChannel) {
            return;
        }
        // Send broadcast with a safe 600ms timeout race so UI NEVER hangs or blocks
        await Promise.race([
            activeRealtimeChannel.send({
                type: 'broadcast',
                event,
                payload: { ...payload, timestamp: Date.now() }
            }),
            new Promise(resolve => setTimeout(resolve, 600))
        ]);
    } catch (err) {
        console.warn('Realtime broadcastPlantillaEvent warning:', err);
    }
}

/**
 * Helper to test if a string is a valid UUID
 */
function isUUID(id) {
    if (!id || typeof id !== 'string') return false;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/**
 * Calculates days without promotion and assigns color indicator
 * 15 - 29 days: Green
 * 30 - 49 days: Yellow
 * 50+ days: Red
 * < 15 days: Neutral/Gray
 */
export function calculatePromotionDays(lastPromotionDate) {
    if (!lastPromotionDate) {
        return {
            days: 0,
            hasDate: false,
            colorCategory: 'none',
            bg: 'rgba(255, 255, 255, 0.04)',
            color: '#94a3b8',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            text: 'Sin fecha'
        };
    }

    let promoDate;
    if (typeof lastPromotionDate === 'string') {
        const parts = lastPromotionDate.split('T')[0].split('-');
        if (parts.length === 3) {
            promoDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        } else {
            promoDate = new Date(lastPromotionDate);
        }
    } else {
        promoDate = new Date(lastPromotionDate);
    }

    if (isNaN(promoDate.getTime())) {
        return {
            days: 0,
            hasDate: false,
            colorCategory: 'none',
            bg: 'rgba(255, 255, 255, 0.04)',
            color: '#94a3b8',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            text: 'Fecha inválida'
        };
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const promoDay = new Date(promoDate.getFullYear(), promoDate.getMonth(), promoDate.getDate());

    const diffMs = today.getTime() - promoDay.getTime();
    const days = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));

    if (days >= 50) {
        return {
            days,
            hasDate: true,
            colorCategory: 'red',
            bg: 'rgba(239, 68, 68, 0.22)',
            color: '#f87171',
            border: '1px solid rgba(239, 68, 68, 0.5)',
            text: `${days} días (50+)`
        };
    }
    if (days >= 30) {
        return {
            days,
            hasDate: true,
            colorCategory: 'yellow',
            bg: 'rgba(245, 158, 11, 0.22)',
            color: '#fbbf24',
            border: '1px solid rgba(245, 158, 11, 0.5)',
            text: `${days} días (30 - 49)`
        };
    }
    if (days >= 15) {
        return {
            days,
            hasDate: true,
            colorCategory: 'green',
            bg: 'rgba(16, 185, 129, 0.22)',
            color: '#34d399',
            border: '1px solid rgba(16, 185, 129, 0.5)',
            text: `${days} días (15 - 29)`
        };
    }

    return {
        days,
        hasDate: true,
        colorCategory: 'neutral',
        bg: 'rgba(255, 255, 255, 0.05)',
        color: '#e2e8f0',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        text: `${days} días (< 15)`
    };
}

/**
 * Fetches all Ranks (prioritizes app_settings for full custom order and reliable editing)
 */
export async function fetchPlantillaRanks() {
    try {
        // 1. Check app_settings FIRST as primary source of truth
        const { data: appData, error: appError } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', 'plantilla_ranks')
            .maybeSingle();

        if (!appError && appData) {
            const parsed = parseSettingsArray(appData.value);
            if (parsed !== null && parsed.length > 0) {
                return parsed
                    .map(r => ({
                        ...r,
                        badge_range: r.badge_range !== undefined ? r.badge_range : (DEFAULT_RANK_BAREMOS[r.name] || '')
                    }))
                    .sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
            }
        }

        // 2. Fallback to plantilla_ranks table
        const { data, error } = await supabase
            .from('plantilla_ranks')
            .select('*')
            .order('order_index', { ascending: true });

        if (!error && data && data.length > 0) {
            return data;
        }

        return DEFAULT_RANKS;
    } catch (err) {
        console.warn('fetchPlantillaRanks fallback:', err);
        return DEFAULT_RANKS;
    }
}

/**
 * Saves (Insert or Update) a Rank
 */
export async function savePlantillaRank(rankData) {
    try {
        const rankId = rankData.id && isUUID(rankData.id) ? rankData.id : (rankData.id || crypto.randomUUID());
        const payload = {
            id: rankId,
            name: rankData.name.trim(),
            category: rankData.category?.trim() || 'General',
            badge_image_url: rankData.badge_image_url || '',
            badge_range: (rankData.badge_range !== undefined ? rankData.badge_range : (DEFAULT_RANK_BAREMOS[rankData.name] || '')).trim(),
            color: rankData.color || '#3b82f6',
            order_index: Number(rankData.order_index) || 1,
            updated_at: new Date().toISOString()
        };

        const finalRank = { ...rankData, ...payload };
        let updatedList = [];

        // 1. Save directly into app_settings as primary store
        try {
            const currentRanks = await fetchPlantillaRanks();
            const existingIndex = currentRanks.findIndex(r => r.id === finalRank.id || (r.name && r.name.trim().toLowerCase() === finalRank.name.toLowerCase()));
            if (existingIndex >= 0) {
                updatedList = [...currentRanks];
                updatedList[existingIndex] = { ...updatedList[existingIndex], ...finalRank };
            } else {
                updatedList = [...currentRanks, finalRank];
            }

            updatedList = updatedList
                .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
                .map((r, i) => ({ ...r, order_index: i + 1 }));

            const { error: appErr } = await supabase.from('app_settings').upsert({
                key: 'plantilla_ranks',
                value: JSON.stringify(updatedList),
                updated_at: new Date().toISOString()
            }, { onConflict: 'key' });

            if (appErr) {
                console.error('Error saving ranks to app_settings:', appErr);
                throw appErr;
            }
        } catch (e) {
            console.error('app_settings ranks save error:', e);
            throw e;
        }

        // 2. Safe background attempt to mirror to Postgres plantilla_ranks table
        if (isUUID(finalRank.id)) {
            supabase
                .from('plantilla_ranks')
                .upsert({
                    id: finalRank.id,
                    name: finalRank.name,
                    category: finalRank.category,
                    badge_image_url: finalRank.badge_image_url,
                    color: finalRank.color,
                    order_index: finalRank.order_index,
                    updated_at: finalRank.updated_at
                })
                .then(() => {})
                .catch(e => console.warn('DB rank mirror warning:', e));
        }

        // 3. Broadcast Realtime
        await broadcastPlantillaEvent('ranks_changed', { ranks: updatedList });

        // 4. In Modo Reservas, automatically sync vacancies in the roster so newly added/removed baremo badges update immediately
        let syncedAgents = null;
        try {
            const mode = await fetchPlantillaMode();
            if (mode === 'reservas') {
                syncedAgents = await syncAndPersistRankVacancies(updatedList);
            }
        } catch (syncErr) {
            console.warn('Sync rank vacancies warning:', syncErr);
        }

        return Object.assign({ ...finalRank }, { savedRank: finalRank, updatedList, syncedAgents });
    } catch (err) {
        console.error('Error in savePlantillaRank:', err);
        throw err;
    }
}

/**
 * Deletes a Rank
 */
export async function deletePlantillaRank(rankId) {
    try {
        const currentRanks = await fetchPlantillaRanks();
        const updated = currentRanks
            .filter(r => r.id !== rankId)
            .map((r, i) => ({ ...r, order_index: i + 1 }));

        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_ranks',
            value: JSON.stringify(updated),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) {
            console.error('Error deleting rank from app_settings:', appErr);
            throw appErr;
        }

        if (isUUID(rankId)) {
            supabase
                .from('plantilla_ranks')
                .delete()
                .eq('id', rankId)
                .then(() => {})
                .catch(e => console.warn('DB delete rank warning:', e));
        }

        await broadcastPlantillaEvent('ranks_changed', { ranks: updated });

        let syncedAgents = null;
        try {
            const mode = await fetchPlantillaMode();
            if (mode === 'reservas') {
                syncedAgents = await syncAndPersistRankVacancies(updated);
            }
        } catch (syncErr) {
            console.warn('Sync rank vacancies warning:', syncErr);
        }

        return { success: true, updatedList: updated, syncedAgents };
    } catch (err) {
        console.error('Error in deletePlantillaRank:', err);
        throw err;
    }
}

/**
 * Reorders Ranks
 */
export async function updateRanksOrder(reorderedRanks) {
    try {
        const updates = reorderedRanks.map((r, index) => ({
            ...r,
            order_index: index + 1
        }));

        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_ranks',
            value: JSON.stringify(updates),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) {
            console.error('Error updating ranks order in app_settings:', appErr);
            throw appErr;
        }

        // Background update Postgres for rows with UUIDs
        for (const item of updates) {
            if (isUUID(item.id)) {
                supabase
                    .from('plantilla_ranks')
                    .update({ order_index: item.order_index, updated_at: new Date().toISOString() })
                    .eq('id', item.id)
                    .then(() => {})
                    .catch(() => {});
            }
        }

        await broadcastPlantillaEvent('ranks_changed', { ranks: updates });

        return updates;
    } catch (err) {
        console.error('Error in updateRanksOrder:', err);
        throw err;
    }
}

/**
 * Fetches all Divisions (prioritizes app_settings for custom divisions)
 */
export async function fetchPlantillaDivisions() {
    try {
        // 1. Check app_settings FIRST as primary source of truth
        const { data: appData, error: appError } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', 'plantilla_divisions')
            .maybeSingle();

        if (!appError && appData) {
            const parsed = parseSettingsArray(appData.value);
            if (parsed !== null && parsed.length > 0) {
                return parsed.sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
            }
        }

        // 2. Fallback to plantilla_divisions table
        const { data, error } = await supabase
            .from('plantilla_divisions')
            .select('*')
            .order('order_index', { ascending: true });

        if (!error && data && data.length > 0) {
            return data;
        }

        return DEFAULT_DIVISIONS;
    } catch (err) {
        console.warn('fetchPlantillaDivisions fallback:', err);
        return DEFAULT_DIVISIONS;
    }
}

/**
 * Saves (Insert or Update) a Division
 */
export async function savePlantillaDivision(divData) {
    try {
        const divId = divData.id && isUUID(divData.id) ? divData.id : (divData.id || crypto.randomUUID());
        const payload = {
            id: divId,
            name: divData.name.trim(),
            short_name: divData.short_name?.trim() || divData.name.trim().substring(0, 5),
            badge_image_url: divData.badge_image_url || '',
            color: divData.color || '#10b981',
            order_index: Number(divData.order_index) || 1,
            updated_at: new Date().toISOString()
        };

        const finalDiv = { ...divData, ...payload };
        let updatedList = [];

        // 1. Update app_settings first as primary store
        try {
            const currentDivisions = await fetchPlantillaDivisions();
            const existingIndex = currentDivisions.findIndex(d => d.id === finalDiv.id || (d.name && d.name.trim().toLowerCase() === finalDiv.name.toLowerCase()));
            if (existingIndex >= 0) {
                updatedList = [...currentDivisions];
                updatedList[existingIndex] = { ...updatedList[existingIndex], ...finalDiv };
            } else {
                updatedList = [...currentDivisions, finalDiv];
            }

            updatedList = updatedList
                .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
                .map((d, i) => ({ ...d, order_index: i + 1 }));

            const { error: appErr } = await supabase.from('app_settings').upsert({
                key: 'plantilla_divisions',
                value: JSON.stringify(updatedList),
                updated_at: new Date().toISOString()
            }, { onConflict: 'key' });

            if (appErr) {
                console.error('Error saving division to app_settings:', appErr);
                throw appErr;
            }
        } catch (e) {
            console.error('app_settings divisions save error:', e);
            throw e;
        }

        // 2. Background mirror to Postgres
        if (isUUID(finalDiv.id)) {
            supabase
                .from('plantilla_divisions')
                .upsert({
                    id: finalDiv.id,
                    name: finalDiv.name,
                    short_name: finalDiv.short_name,
                    badge_image_url: finalDiv.badge_image_url,
                    color: finalDiv.color,
                    order_index: finalDiv.order_index,
                    updated_at: finalDiv.updated_at
                })
                .then(() => {})
                .catch(e => console.warn('DB division mirror warning:', e));
        }

        // 3. Broadcast Realtime
        await broadcastPlantillaEvent('divisions_changed', { divisions: updatedList });

        return Object.assign({ ...finalDiv }, { savedDivision: finalDiv, updatedList });
    } catch (err) {
        console.error('Error in savePlantillaDivision:', err);
        throw err;
    }
}

/**
 * Deletes a Division
 */
export async function deletePlantillaDivision(divisionId) {
    try {
        const currentDivisions = await fetchPlantillaDivisions();
        const updated = currentDivisions
            .filter(d => d.id !== divisionId)
            .map((d, i) => ({ ...d, order_index: i + 1 }));

        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_divisions',
            value: JSON.stringify(updated),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) throw appErr;

        if (isUUID(divisionId)) {
            supabase
                .from('plantilla_divisions')
                .delete()
                .eq('id', divisionId)
                .then(() => {})
                .catch(e => console.warn('DB delete division warning:', e));
        }

        await broadcastPlantillaEvent('divisions_changed', { divisions: updated });

        return true;
    } catch (err) {
        console.error('Error in deletePlantillaDivision:', err);
        throw err;
    }
}

/**
 * Reorders Divisions
 */
export async function updateDivisionsOrder(reorderedDivisions) {
    try {
        const updates = reorderedDivisions.map((d, index) => ({
            ...d,
            order_index: index + 1
        }));

        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_divisions',
            value: JSON.stringify(updates),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) throw appErr;

        for (const item of updates) {
            if (isUUID(item.id)) {
                supabase
                    .from('plantilla_divisions')
                    .update({ order_index: item.order_index, updated_at: new Date().toISOString() })
                    .eq('id', item.id)
                    .then(() => {})
                    .catch(() => {});
            }
        }

        await broadcastPlantillaEvent('divisions_changed', { divisions: updates });

        return updates;
    } catch (err) {
        console.error('Error in updateDivisionsOrder:', err);
        throw err;
    }
}

/**
 * Fetches all Agents in the Plantilla (prioritizes app_settings for full divider and custom order support)
 */
export async function fetchPlantillaAgents() {
    try {
        // 1. Check app_settings FIRST as primary source of truth for full roster with dividers
        const { data: appData, error: appError } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', 'plantilla_agents')
            .maybeSingle();

        if (!appError && appData) {
            const parsed = parseSettingsArray(appData.value);
            if (parsed !== null && parsed.length > 0) {
                const todayStr = new Date().toISOString().split('T')[0];
                let needsAbsencePersist = false;
                const sanitized = parsed.map(item => {
                    if (item.is_divider) return item;
                    if (item.notes && typeof item.notes === 'string' && item.notes.startsWith('{"is_divider":true')) {
                        try {
                            const meta = JSON.parse(item.notes);
                            return {
                                ...item,
                                is_divider: true,
                                title: meta.title || item.title || item.nombre,
                                color: meta.color || item.color || '#3b82f6',
                                icon: meta.icon || item.icon || '📁'
                            };
                        } catch (e) { /* ignore */ }
                    }
                    let updatedItem = item;
                    // Auto-repair: if flagged as placeholder but has real identity, clear placeholder flag
                    if (updatedItem.is_placeholder && !isPlaceholderAgent(updatedItem)) {
                        updatedItem = { ...updatedItem, is_placeholder: false };
                    }
                    // Auto-sync scheduled/expired absences without touching agent.notes
                    if (updatedItem.absence_until) {
                        const fromDate = updatedItem.absence_from || '';
                        const untilDate = updatedItem.absence_until;
                        if (todayStr > untilDate) {
                            const nextStatus = updatedItem.activity_status === 'Vacaciones' ? 'Activo' : updatedItem.activity_status;
                            const { absence_from, absence_until, absence_note, ...rest } = updatedItem;
                            updatedItem = { ...rest, activity_status: nextStatus };
                            needsAbsencePersist = true;
                        } else if ((!fromDate || todayStr >= fromDate) && todayStr <= untilDate && updatedItem.activity_status !== 'Vacaciones') {
                            updatedItem = { ...updatedItem, activity_status: 'Vacaciones' };
                            needsAbsencePersist = true;
                        }
                    }
                    return updatedItem;
                });

                if (needsAbsencePersist) {
                    supabase
                        .from('app_settings')
                        .upsert({
                            key: 'plantilla_agents',
                            value: JSON.stringify(sanitized),
                            updated_at: new Date().toISOString()
                        })
                        .then(() => {})
                        .catch(() => {});
                }

                return sanitized.sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
            }
        }

        // 2. Fallback to plantilla_agents table if app_settings is empty
        const { data, error } = await supabase
            .from('plantilla_agents')
            .select('*')
            .order('order_index', { ascending: true });

        if (!error && data && data.length > 0) {
            return data.map(item => {
                if (item.is_divider) {
                    return {
                        ...item,
                        is_divider: true,
                        title: item.divider_title || item.title || item.nombre,
                        color: item.divider_color || item.color || '#3b82f6',
                        icon: item.divider_icon || item.icon || '📁'
                    };
                }
                if (item.notes && typeof item.notes === 'string' && item.notes.startsWith('{"is_divider":true')) {
                    try {
                        const meta = JSON.parse(item.notes);
                        return {
                            ...item,
                            is_divider: true,
                            title: meta.title || item.nombre,
                            color: meta.color || '#3b82f6',
                            icon: meta.icon || '📁'
                        };
                    } catch (e) { /* ignore */ }
                }
                // Auto-repair
                if (item.is_placeholder && !isPlaceholderAgent(item)) {
                    return { ...item, is_placeholder: false };
                }
                return item;
            });
        }

        return [];
    } catch (err) {
        console.warn('fetchPlantillaAgents fallback:', err);
        return [];
    }
}

/**
 * Saves (Insert or Update) an Agent in Plantilla atomically:
 * 1. Fetches freshest roster from server (prevents race-condition overwriting).
 * 2. Validates badge uniqueness against fresh server data.
 * 3. Repositions agent by badge or substitutes placeholder if applicable.
 * 4. Atomically persists new complete roster to app_settings & mirrors to plantilla_agents.
 * 5. Broadcasts realtime WebSocket update to all connected users (<50ms sync).
 */
export async function savePlantillaAgent(agentData) {
    try {
        const agentId = agentData.id && isUUID(agentData.id) ? agentData.id : crypto.randomUUID();
        const isDivider = Boolean(agentData.is_divider);
        const isNew = !agentData.id;
        const dividerTitle = (agentData.title || agentData.divider_title || agentData.nombre || '').trim().toUpperCase();
        const dividerColor = agentData.color || agentData.divider_color || '#3b82f6';
        const dividerIcon = agentData.icon || agentData.divider_icon || '📁';
        const cleanPlaca = normalizeBadge(agentData.no_placa);

        const cleanNombre = isDivider ? dividerTitle : (agentData.nombre || '').trim();
        const cleanApellido = isDivider ? '' : (agentData.apellido || '').trim();
        const cleanUser = isDivider ? '' : (agentData.username || '').trim();

        const isBlankOrDash = (str) => {
            const s = (str || '').toLowerCase();
            return !s || s === '--' || s === '-' || s === '—' || s === 'reserva' || s === 'reservado' || s === 'vacante' || s === '[reserva]' || s === '[reserv.]' || s === '[reservado]' || s === '[libre]' || s === 'libre';
        };
        const isReservationUser = (u) => {
            const s = (u || '').toLowerCase();
            return !s || s === '--' || s.includes('[reserv') || s === 'reserva' || s === 'reservado' || s === 'vacante' || s === 'libre' || s === '[libre]';
        };
        const hasRealIdentity = !isBlankOrDash(cleanNombre) || !isBlankOrDash(cleanApellido) || (!isReservationUser(cleanUser) && Boolean(cleanUser));

        const isActuallyPlaceholder = isDivider 
            ? true 
            : (hasRealIdentity ? false : Boolean(agentData.is_placeholder));

        const finalAgent = {
            ...agentData,
            id: agentId,
            username: isDivider ? '' : cleanUser,
            email: isDivider ? '' : (agentData.email || '').trim(),
            nombre: isDivider ? dividerTitle : cleanNombre,
            apellido: isDivider ? '' : cleanApellido,
            no_placa: isDivider ? '' : cleanPlaca,
            rank_id: isDivider ? null : (agentData.rank_id || null),
            rank_name: isDivider ? '' : (agentData.rank_name || '').trim(),
            divisions: isDivider ? [] : (Array.isArray(agentData.divisions) ? agentData.divisions : []),
            activity_status: isDivider ? 'Activo' : (agentData.activity_status || 'Activo'),
            valoracion: isDivider ? '' : (agentData.valoracion || '').trim(),
            last_promotion_date: isDivider ? null : (agentData.last_promotion_date || null),
            notes: isDivider ? JSON.stringify({ is_divider: true, title: dividerTitle, color: dividerColor, icon: dividerIcon }) : (agentData.notes || '').trim(),
            avatar_url: isDivider ? '' : (agentData.avatar_url || ''),
            order_index: Number(agentData.order_index) || 0,
            is_placeholder: isActuallyPlaceholder,
            is_divider: isDivider,
            title: isDivider ? dividerTitle : undefined,
            color: isDivider ? dividerColor : undefined,
            icon: isDivider ? dividerIcon : undefined,
            updated_at: new Date().toISOString()
        };

        // 1. Fetch FRESH server roster to avoid race condition and overwriting concurrent changes
        const currentList = await fetchPlantillaAgents();

        // 2. Validate badge collision against fresh server data (excluding dividers and placeholders)
        if (cleanPlaca && !finalAgent.is_placeholder && !finalAgent.is_divider) {
            const conflict = currentList.find(a => {
                if (a.id === finalAgent.id || a.is_divider || isPlaceholderAgent(a) || a.is_placeholder) return false;
                return badgesMatch(a.no_placa, cleanPlaca);
            });

            if (conflict) {
                const conflictName = `${conflict.nombre || ''} ${conflict.apellido || ''}`.trim() || conflict.username || 'otro agente';
                throw new Error(`⚠️ El número de placa #${cleanPlaca} ya está ocupado por ${conflictName}.\nNo es posible asignar una placa duplicada a otro agente activo.`);
            }
        }

        // 3. Placement & Placeholder substitution based on Plantilla Mode ('reservas' vs 'libre')
        const mode = agentData.plantillaMode || (await fetchPlantillaMode());
        const oldAgent = !isNew ? currentList.find(a => a.id === finalAgent.id) : null;
        const oldWasReal = Boolean(oldAgent && !isPlaceholderAgent(oldAgent));
        const prevPlaca = normalizeBadge(agentData.previousPlaca || oldAgent?.no_placa || '');
        const prevRank = (agentData.previousRank || oldAgent?.rank_name || '').trim();
        const badgeChanged = isNew || !oldAgent || !badgesMatch(prevPlaca, cleanPlaca);
        const isRankChanged = Boolean(
            !isNew && 
            oldAgent && 
            prevRank && 
            finalAgent.rank_name && 
            (prevRank.toLowerCase() !== finalAgent.rank_name.trim().toLowerCase() || agentData.rankChanged) &&
            !finalAgent.is_placeholder
        );

        let workingList = [...currentList];
        let updatedList;
        let removedPlaceholderIds = [];
        let createdVacancyRow = null;

        if (isDivider) {
            const exists = workingList.findIndex(a => a.id === finalAgent.id);
            if (exists >= 0) {
                updatedList = workingList.map(a => a.id === finalAgent.id ? { ...a, ...finalAgent } : a);
            } else {
                updatedList = [...workingList, finalAgent];
            }
        } else if (mode === 'reservas' && oldAgent && prevPlaca && !badgesMatch(prevPlaca, cleanPlaca) && (oldWasReal || !finalAgent.is_placeholder)) {
            // MODO RESERVA DE PLACAS:
            // Al cambiar la placa de un agente activo (con o sin cambio de rango),
            // o al asignar a una nueva placa desde una plaza existente,
            // la placa anterior queda libre como casilla [Reserva] en su rango anterior (si no está duplicada).
            const alreadyHasPrev = workingList.some(a =>
                a.id !== finalAgent.id && !a.is_divider && badgesMatch(a.no_placa, prevPlaca)
            );

            if (!alreadyHasPrev) {
                createdVacancyRow = {
                    id: crypto.randomUUID(),
                    username: '',
                    email: '',
                    nombre: '',
                    apellido: '',
                    no_placa: prevPlaca,
                    rank_name: prevRank,
                    divisions: [],
                    activity_status: 'Activo',
                    valoracion: '',
                    notes: '',
                    avatar_url: '',
                    is_placeholder: true,
                    order_index: oldAgent.order_index || 0,
                    updated_at: new Date().toISOString()
                };

                const oldIdx = workingList.findIndex(a => a.id === finalAgent.id);
                if (oldIdx >= 0) {
                    workingList[oldIdx] = createdVacancyRow;
                } else {
                    workingList.push(createdVacancyRow);
                }
            } else {
                workingList = workingList.filter(a => a.id !== finalAgent.id);
            }

            const placement = placeOrSubstituteAgent(finalAgent, workingList, { mode: 'reservas' });
            updatedList = placement.updatedList;
            if (Array.isArray(placement.removedPlaceholderIds)) {
                removedPlaceholderIds.push(...placement.removedPlaceholderIds);
            } else if (placement.replacedPlaceholderId) {
                removedPlaceholderIds.push(placement.replacedPlaceholderId);
            }
        } else if (mode === 'reservas' && isRankChanged) {
            // Cambio de rango manteniendo la misma placa en Modo Reserva: recolocar en nueva sección
            const placement = placeOrSubstituteAgent(finalAgent, workingList, { mode: 'reservas' });
            updatedList = placement.updatedList;
            if (Array.isArray(placement.removedPlaceholderIds)) {
                removedPlaceholderIds.push(...placement.removedPlaceholderIds);
            } else if (placement.replacedPlaceholderId) {
                removedPlaceholderIds.push(placement.replacedPlaceholderId);
            }
        } else if (mode === 'libre' && isRankChanged) {
            // MODO LIBRE:
            // Al cambiar de rango, mantiene su misma placa y simplemente se recoloca en la sección del nuevo rango.
            const placement = placeOrSubstituteAgent(finalAgent, workingList, { mode: 'libre' });
            updatedList = placement.updatedList;
        } else if (badgeChanged || !oldAgent) {
            const placement = placeOrSubstituteAgent(finalAgent, workingList, { mode });
            updatedList = placement.updatedList;
            if (Array.isArray(placement.removedPlaceholderIds)) {
                removedPlaceholderIds.push(...placement.removedPlaceholderIds);
            } else if (placement.replacedPlaceholderId) {
                removedPlaceholderIds.push(placement.replacedPlaceholderId);
            }
        } else {
            const exists = workingList.some(a => a.id === finalAgent.id);
            if (exists) {
                updatedList = workingList.map(a => a.id === finalAgent.id ? finalAgent : a);
            } else {
                const placement = placeOrSubstituteAgent(finalAgent, workingList, { mode });
                updatedList = placement.updatedList;
                if (Array.isArray(placement.removedPlaceholderIds)) {
                    removedPlaceholderIds.push(...placement.removedPlaceholderIds);
                } else if (placement.replacedPlaceholderId) {
                    removedPlaceholderIds.push(placement.replacedPlaceholderId);
                }
            }
        }

        // Clean up any replaced or duplicate placeholders in Modo Reservas BEFORE persistence
        if (mode === 'reservas' && !isDivider) {
            updatedList = cleanupDuplicatePlaceholders(updatedList, removedPlaceholderIds);
        }

        const uniqueRemovedIds = [...new Set(removedPlaceholderIds)].filter(id => id && id !== finalAgent.id);

        // 4. Normalize order indices
        const finalList = updatedList.map((item, idx) => ({ ...item, order_index: idx + 1 }));

        // 5. ATOMIC PERSISTENCE to app_settings FIRST (primary source of truth)
        // Must complete BEFORE any mirror writes/deletes to plantilla_agents to avoid realtime refetch races!
        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_agents',
            value: JSON.stringify(finalList),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) {
            console.error('app_settings savePlantillaAgent error:', appErr);
            throw appErr;
        }

        // 6. Safe mirror to Postgres plantilla_agents table AFTER app_settings is committed
        for (const rmId of uniqueRemovedIds) {
            if (isUUID(rmId)) {
                supabase.from('plantilla_agents').delete().eq('id', rmId).then(() => {}).catch(() => {});
            }
        }

        if (createdVacancyRow && isUUID(createdVacancyRow.id)) {
            const savedVacancy = finalList.find(a => a.id === createdVacancyRow.id);
            if (savedVacancy) {
                supabase.from('plantilla_agents').upsert({
                    id: savedVacancy.id,
                    username: '',
                    email: '',
                    nombre: '',
                    apellido: '',
                    no_placa: savedVacancy.no_placa,
                    rank_name: savedVacancy.rank_name,
                    divisions: [],
                    activity_status: 'Activo',
                    notes: '',
                    avatar_url: '',
                    order_index: savedVacancy.order_index,
                    is_placeholder: true,
                    updated_at: savedVacancy.updated_at
                }).then(() => {}).catch(() => {});
            }
        }

        if (isUUID(finalAgent.id)) {
            const savedFinal = finalList.find(a => a.id === finalAgent.id) || finalAgent;
            const dbPayload = {
                id: savedFinal.id,
                username: savedFinal.username,
                email: savedFinal.email,
                nombre: savedFinal.nombre,
                apellido: savedFinal.apellido,
                no_placa: savedFinal.no_placa,
                rank_id: savedFinal.rank_id,
                rank_name: savedFinal.rank_name,
                divisions: savedFinal.divisions,
                activity_status: savedFinal.activity_status,
                last_promotion_date: savedFinal.last_promotion_date,
                notes: savedFinal.notes,
                avatar_url: savedFinal.avatar_url,
                order_index: savedFinal.order_index,
                is_placeholder: savedFinal.is_placeholder,
                updated_at: savedFinal.updated_at
            };
            supabase.from('plantilla_agents').upsert(dbPayload).then(() => {}).catch(e => console.warn('DB agent mirror warning:', e));
        }

        // 7. REALTIME BROADCAST: Notify all other connected users instantly (<50ms)
        await broadcastPlantillaEvent('roster_changed', {
            agents: finalList,
            action: isNew ? 'ADD_AGENT' : 'EDIT_AGENT',
            agentId: finalAgent.id
        });

        // Return object compatible with both single agent and updatedList consumers
        return Object.assign({ ...finalAgent }, { savedAgent: finalAgent, updatedList: finalList });
    } catch (err) {
        console.error('Error in savePlantillaAgent:', err);
        throw err;
    }
}

/**
 * Saves (Insert or Update) a Divider row in Plantilla atomically:
 * Inserts at start, specific index, or end, updates app_settings, and broadcasts to all clients.
 */
export async function savePlantillaDivider(dividerData, insertPosition = null) {
    try {
        const dividerId = dividerData.id && isUUID(dividerData.id) ? dividerData.id : crypto.randomUUID();
        const dividerTitle = (dividerData.title || dividerData.divider_title || dividerData.nombre || 'SECCIÓN').trim().toUpperCase();
        const dividerColor = dividerData.color || dividerData.divider_color || '#3b82f6';
        const dividerIcon = dividerData.icon || dividerData.divider_icon || '📁';

        const finalDivider = {
            ...dividerData,
            id: dividerId,
            is_divider: true,
            is_placeholder: true,
            title: dividerTitle,
            nombre: dividerTitle,
            color: dividerColor,
            icon: dividerIcon,
            notes: JSON.stringify({ is_divider: true, title: dividerTitle, color: dividerColor, icon: dividerIcon }),
            activity_status: 'Activo',
            updated_at: new Date().toISOString()
        };

        const currentList = await fetchPlantillaAgents();
        let updatedList;
        const existingIdx = currentList.findIndex(a => a.id === dividerId);

        if (existingIdx >= 0) {
            updatedList = currentList.map(a => a.id === dividerId ? { ...a, ...finalDivider } : a);
        } else {
            updatedList = [...currentList];
            if (insertPosition === 'start') {
                updatedList = [finalDivider, ...updatedList];
            } else if (typeof insertPosition === 'number') {
                const insertAt = Math.min(insertPosition + 1, updatedList.length);
                updatedList.splice(insertAt, 0, finalDivider);
            } else {
                updatedList.push(finalDivider);
            }
        }

        const finalList = updatedList.map((item, idx) => ({ ...item, order_index: idx + 1 }));

        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_agents',
            value: JSON.stringify(finalList),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) throw appErr;

        await broadcastPlantillaEvent('roster_changed', {
            agents: finalList,
            action: 'SAVE_DIVIDER',
            dividerId
        });

        return Object.assign({ ...finalDivider }, { savedDivider: finalDivider, updatedList: finalList });
    } catch (err) {
        console.error('Error in savePlantillaDivider:', err);
        throw err;
    }
}

/**
 * Deletes an Agent or Divider from Plantilla atomically and broadcasts.
 */
export async function deletePlantillaAgent(agentId) {
    try {
        const currentList = await fetchPlantillaAgents();
        const updatedList = currentList.filter(a => a.id !== agentId).map((item, idx) => ({
            ...item,
            order_index: idx + 1
        }));

        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_agents',
            value: JSON.stringify(updatedList),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) throw appErr;

        if (isUUID(agentId)) {
            supabase.from('plantilla_agents').delete().eq('id', agentId).then(() => {}).catch(e => console.warn('DB delete agent warning:', e));
        }

        await broadcastPlantillaEvent('roster_changed', {
            agents: updatedList,
            action: 'DELETE_AGENT',
            agentId
        });

        return updatedList;
    } catch (err) {
        console.error('Error in deletePlantillaAgent:', err);
        throw err;
    }
}

export const deletePlantillaDivider = deletePlantillaAgent;

/**
 * Updates agents order atomically and broadcasts.
 */
export async function updateAgentsOrder(reorderedAgents) {
    try {
        const updates = reorderedAgents.map((agent, index) => ({
            ...agent,
            order_index: index + 1
        }));

        // Always save to app_settings as primary store
        const { error: appErr } = await supabase.from('app_settings').upsert({
            key: 'plantilla_agents',
            value: JSON.stringify(updates),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (appErr) {
            console.warn('app_settings updateAgentsOrder warning:', appErr);
        }

        // Background sync to Postgres table if rows have UUIDs
        for (const item of updates) {
            if (isUUID(item.id)) {
                supabase
                    .from('plantilla_agents')
                    .update({ order_index: item.order_index, updated_at: new Date().toISOString() })
                    .eq('id', item.id)
                    .then(() => {})
                    .catch(() => {});
            }
        }

        await broadcastPlantillaEvent('roster_changed', {
            agents: updates,
            action: 'REORDER_AGENTS'
        });

        return updates;
    } catch (err) {
        console.error('Error in updateAgentsOrder:', err);
        throw err;
    }
}

/**
 * Fetches all Valoraciones / Acotaciones
 */
export async function fetchPlantillaValoraciones() {
    try {
        const { data: appData, error: appError } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', 'plantilla_valoraciones')
            .maybeSingle();

        if (!appError && appData) {
            const parsed = parseSettingsArray(appData.value);
            if (parsed !== null && parsed.length > 0) {
                return parsed.sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
            }
        }

        return DEFAULT_VALORACIONES;
    } catch (err) {
        console.warn('fetchPlantillaValoraciones fallback:', err);
        return DEFAULT_VALORACIONES;
    }
}

/**
 * Saves (Insert or Update) a Valoracion / Acotacion
 */
export async function savePlantillaValoracion(valData) {
    try {
        const valId = valData.id || crypto.randomUUID();
        const payload = {
            id: valId,
            name: valData.name.trim(),
            color: valData.color || '#10b981',
            description: (valData.description || '').trim(),
            order_index: Number(valData.order_index) || 1,
            updated_at: new Date().toISOString()
        };

        const list = await fetchPlantillaValoraciones();
        const existingIndex = list.findIndex(v => v.id === payload.id);
        let updatedList;
        if (existingIndex >= 0) {
            updatedList = [...list];
            updatedList[existingIndex] = payload;
        } else {
            updatedList = [...list, payload];
        }

        await supabase.from('app_settings').upsert({
            key: 'plantilla_valoraciones',
            value: JSON.stringify(updatedList),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        await broadcastPlantillaEvent('valoraciones_changed', { valoraciones: updatedList });

        return payload;
    } catch (err) {
        console.error('Error in savePlantillaValoracion:', err);
        throw err;
    }
}

/**
 * Deletes a Valoracion / Acotacion
 */
export async function deletePlantillaValoracion(valId) {
    try {
        const list = await fetchPlantillaValoraciones();
        const updated = list.filter(v => v.id !== valId);
        await supabase.from('app_settings').upsert({
            key: 'plantilla_valoraciones',
            value: JSON.stringify(updated),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        await broadcastPlantillaEvent('valoraciones_changed', { valoraciones: updated });

        return true;
    } catch (err) {
        console.error('Error in deletePlantillaValoracion:', err);
        throw err;
    }
}

/**
 * Updates order of Valoraciones / Acotaciones
 */
export async function updateValoracionesOrder(reordered) {
    try {
        const updates = reordered.map((item, index) => ({
            ...item,
            order_index: index + 1
        }));

        await supabase.from('app_settings').upsert({
            key: 'plantilla_valoraciones',
            value: JSON.stringify(updates),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        return updates;
    } catch (err) {
        console.error('Error in updateValoracionesOrder:', err);
        throw err;
    }
}

/**
 * Sorts agents hierarchically based on ranks order_index
 */
export function sortAgentsByRankHierarchy(agents, ranks) {
    const rankOrderMap = {};
    ranks.forEach(r => {
        rankOrderMap[r.name.trim().toLowerCase()] = r.order_index;
    });

    const sortSubgroup = (group) => {
        return [...group].sort((a, b) => {
            const rankA = (a.rank_name || '').trim().toLowerCase();
            const rankB = (b.rank_name || '').trim().toLowerCase();
            const orderA = rankOrderMap[rankA] !== undefined ? rankOrderMap[rankA] : 999;
            const orderB = rankOrderMap[rankB] !== undefined ? rankOrderMap[rankB] : 999;

            if (orderA !== orderB) {
                return orderA - orderB;
            }

            // Secondary sort: Placa numerical ascending
            const placaA = parseInt(a.no_placa, 10);
            const placaB = parseInt(b.no_placa, 10);
            if (!isNaN(placaA) && !isNaN(placaB)) {
                return placaA - placaB;
            }

            // Fallback: Apellido, Nombre
            const nameA = `${a.apellido || ''} ${a.nombre || ''}`.trim().toLowerCase();
            const nameB = `${b.apellido || ''} ${b.nombre || ''}`.trim().toLowerCase();
            return nameA.localeCompare(nameB);
        });
    };

    // If there are dividers, sort agents within their respective sections
    const hasDividers = agents.some(a => a.is_divider);
    if (!hasDividers) {
        return sortSubgroup(agents).map((a, index) => ({ ...a, order_index: index + 1 }));
    }

    const result = [];
    let currentSection = [];

    agents.forEach(item => {
        if (item.is_divider) {
            if (currentSection.length > 0) {
                result.push(...sortSubgroup(currentSection));
                currentSection = [];
            }
            result.push(item);
        } else {
            currentSection.push(item);
        }
    });

    if (currentSection.length > 0) {
        result.push(...sortSubgroup(currentSection));
    }

    return result.map((a, index) => ({ ...a, order_index: index + 1 }));
}

/**
 * Sorts agents by badge number (# placa) ascending.
 * Intelligently places agents in their matching section (Jefatura, Comisionado, Sargentos, Deputy, Trainee)
 * and sorts agents within each section by # placa.
 */
/**
 * Helper to parse numerical badge number from placa string
 */
export const parseBadgeNum = (placa) => {
    if (placa === null || placa === undefined) return NaN;
    const clean = String(placa).replace(/\D/g, '');
    return clean.length > 0 ? parseInt(clean, 10) : NaN;
};

/**
 * Helper to sort a subgroup of agents by badge number (numeric first, then string, then name)
 */
export const sortSubgroup = (group) => {
    return [...group].sort((a, b) => {
        const numA = parseBadgeNum(a.no_placa);
        const numB = parseBadgeNum(b.no_placa);
        const hasNumA = !isNaN(numA);
        const hasNumB = !isNaN(numB);

        if (hasNumA && hasNumB) {
            if (numA !== numB) return numA - numB;
        } else if (hasNumA && !hasNumB) {
            return -1;
        } else if (!hasNumA && hasNumB) {
            return 1;
        }

        // Fallback: Placa string
        const strA = (a.no_placa || '').trim();
        const strB = (b.no_placa || '').trim();
        if (strA !== strB) {
            return strA.localeCompare(strB);
        }

        // Fallback: Apellido, Nombre
        const nameA = `${a.apellido || ''} ${a.nombre || ''}`.trim().toLowerCase();
        const nameB = `${b.apellido || ''} ${b.nombre || ''}`.trim().toLowerCase();
        return nameA.localeCompare(nameB);
    });
};

/**
 * Finds the divider section whose established members have the badge number
 * closest to targetPlaca.
 * 
 * Rules:
 * 1. Always groups with the block that has the closest badge number (|target - existing|).
 * 2. Ties are broken "desde arriba" (preferring the established badge <= target, or earlier block).
 * 3. Graceful fallback if divider is empty or badge is non-numeric.
 */
export function findClosestDividerForBadge(targetPlaca, dividers = [], dividerSections = {}, fallbackRank = '') {
    if (isNaN(targetPlaca)) {
        if (fallbackRank) {
            const rankLow = fallbackRank.toLowerCase();
            const matched = dividers.find(d => {
                const title = (d.title || d.nombre || '').toLowerCase();
                return title && (rankLow.includes(title) || title.includes(rankLow));
            });
            if (matched) return matched.id;
        }
        return dividers[0]?.id || null;
    }

    let bestDistance = Infinity;
    let bestDividerId = null;
    let bestRefPlate = null;

    dividers.forEach((div, divIdx) => {
        const sectionAgents = dividerSections[div.id] || [];
        sectionAgents.forEach(agent => {
            const plate = parseBadgeNum(agent.no_placa);
            if (isNaN(plate)) return;

            const dist = Math.abs(targetPlaca - plate);

            if (dist < bestDistance) {
                bestDistance = dist;
                bestDividerId = div.id;
                bestRefPlate = plate;
            } else if (dist === bestDistance && bestDividerId !== null) {
                // Criterio de desempate "desde arriba":
                // 1. Preferir la placa que provenga de arriba (plate <= targetPlaca)
                if (plate <= targetPlaca && bestRefPlate > targetPlaca) {
                    bestDividerId = div.id;
                    bestRefPlate = plate;
                } else if ((plate <= targetPlaca) === (bestRefPlate <= targetPlaca)) {
                    // 2. Si están al mismo lado, preferir el bloque superior en el roster
                    const currentBestIdx = dividers.findIndex(d => d.id === bestDividerId);
                    if (divIdx < currentBestIdx) {
                        bestDividerId = div.id;
                        bestRefPlate = plate;
                    }
                }
            }
        });
    });

    if (bestDividerId) return bestDividerId;

    // Fallback si no hay agentes con placa en los divisores
    if (fallbackRank) {
        const rankLow = fallbackRank.toLowerCase();
        const matched = dividers.find(d => {
            const title = (d.title || d.nombre || '').toLowerCase();
            return title && (rankLow.includes(title) || title.includes(rankLow));
        });
        if (matched) return matched.id;
    }

    return dividers[0]?.id || null;
}

/**
 * Places or substitutes an agent in the roster:
 * 1. If an existing placeholder/casilla reservada with the exact badge number exists:
 *    Automatically replaces that placeholder in-place and marks its ID to be deleted.
 * 2. Otherwise:
 *    Identifies the correct section (based on divider title / rank match, or badge range proximity)
 *    and inserts the agent inside that section, sorted numerically by badge number.
 *    Dividers NEVER move down unexpectedly when new agents are added.
 */
export function placeOrSubstituteAgent(agentToPlace, currentAgents = [], options = {}) {
    const mode = options.mode || 'reservas';
    const targetPlaca = parseBadgeNum(agentToPlace.no_placa);
    const targetPlacaStr = normalizeBadge(agentToPlace.no_placa);
    const targetRank = (agentToPlace.rank_name || '').trim().toLowerCase();

    // 1. IN MODO RESERVAS: Placeholder / Casilla Reservada substitution
    if (mode === 'reservas' && targetPlacaStr && !isPlaceholderAgent(agentToPlace)) {
        const matchingPlaceholders = currentAgents.filter(a =>
            !a.is_divider &&
            isPlaceholderAgent(a) &&
            a.id !== agentToPlace.id &&
            badgesMatch(a.no_placa, targetPlacaStr)
        );

        if (matchingPlaceholders.length > 0) {
            const removedIds = matchingPlaceholders.map(p => p.id).filter(Boolean);
            // Prefer the placeholder whose rank matches the agent's rank
            const bestPlaceholder = matchingPlaceholders.find(p =>
                (p.rank_name || '').trim().toLowerCase() === targetRank
            ) || matchingPlaceholders[0];

            const bestRank = (bestPlaceholder.rank_name || '').trim().toLowerCase();
            const sameRankOrNoConflict = !targetRank || !bestRank || bestRank === targetRank;

            // Remove self and all OTHER duplicate placeholders for this badge
            const otherDupIds = new Set(removedIds.filter(id => id !== bestPlaceholder.id));
            const listWithoutSelfAndDups = currentAgents.filter(a => a.id !== agentToPlace.id && !otherDupIds.has(a.id));

            if (sameRankOrNoConflict) {
                const targetIdx = listWithoutSelfAndDups.findIndex(a => a.id === bestPlaceholder.id);
                if (targetIdx >= 0) {
                    const updated = [...listWithoutSelfAndDups];
                    updated[targetIdx] = { ...agentToPlace };
                    return {
                        updatedList: updated.map((item, idx) => ({ ...item, order_index: idx + 1 })),
                        replacedPlaceholderId: bestPlaceholder.id,
                        removedPlaceholderIds: removedIds
                    };
                }
            } else {
                // If placeholder belonged to a different rank, remove it as well and fall through to place in targetRank's section
                currentAgents = listWithoutSelfAndDups.filter(a => a.id !== bestPlaceholder.id);
                options = { ...options, _extraRemovedIds: removedIds };
            }
        }
    }

    // 2. Build sections
    const cleanList = currentAgents.filter(a => a.id !== agentToPlace.id);
    const sections = [];
    let currentSec = { divider: null, agents: [] };
    sections.push(currentSec);

    cleanList.forEach(item => {
        if (item.is_divider) {
            currentSec = { divider: item, agents: [] };
            sections.push(currentSec);
        } else {
            currentSec.agents.push(item);
        }
    });

    // 3. Section matching
    let bestSecIdx = -1;

    if (mode === 'libre') {
        // IN MODO LIBRE: Placement is strictly based on matching the agent's rank to the divider section title!
        bestSecIdx = sections.findIndex(sec => {
            if (!sec.divider) return false;
            const divTitle = (sec.divider.title || sec.divider.nombre || '').toLowerCase();
            return matchesRankToDivider(targetRank, divTitle);
        });

        if (bestSecIdx === -1) {
            bestSecIdx = sections.length - 1;
        }

        sections[bestSecIdx].agents.push(agentToPlace);

        const result = [];
        sections.forEach(sec => {
            if (sec.divider) result.push(sec.divider);
            result.push(...sec.agents);
        });

        return {
            updatedList: result.map((item, idx) => ({ ...item, order_index: idx + 1 })),
            replacedPlaceholderId: null
        };
    }

    // IN MODO RESERVAS: Score by rank match + badge numerical range proximity
    let bestScore = -Infinity;

    sections.forEach((sec, sIdx) => {
        let score = 0;
        const divTitle = (sec.divider?.title || sec.divider?.nombre || '').toLowerCase();

        // Rank match with divider title
        if (targetRank && divTitle && (targetRank.includes(divTitle) || divTitle.includes(targetRank) || matchesRankToDivider(targetRank, divTitle))) {
            score += 5000;
        }

        const plates = sec.agents.map(a => parseBadgeNum(a.no_placa)).filter(n => !isNaN(n));

        if (plates.length > 0) {
            const minPlate = Math.min(...plates);
            const maxPlate = Math.max(...plates);

            if (!isNaN(targetPlaca)) {
                if (targetPlaca >= minPlate && targetPlaca <= maxPlate) {
                    score += 2000; // Directly in this section's badge range!
                } else {
                    const minDist = Math.min(...plates.map(p => Math.abs(targetPlaca - p)));
                    score += Math.max(0, 1000 - minDist);
                }
            }
        } else if (sec.divider) {
            let prevMax = -Infinity;
            for (let prevIdx = sIdx - 1; prevIdx >= 0; prevIdx--) {
                const prevPlates = sections[prevIdx].agents.map(a => parseBadgeNum(a.no_placa)).filter(n => !isNaN(n));
                if (prevPlates.length > 0) {
                    prevMax = Math.max(...prevPlates);
                    break;
                }
            }

            if (!isNaN(targetPlaca) && prevMax !== -Infinity && targetPlaca > prevMax) {
                score += 1500;
            }
        }

        if (score > bestScore) {
            bestScore = score;
            bestSecIdx = sIdx;
        }
    });

    if (bestSecIdx === -1) {
        bestSecIdx = sections.length - 1;
    }

    sections[bestSecIdx].agents.push(agentToPlace);

    const result = [];
    sections.forEach(sec => {
        if (sec.divider) result.push(sec.divider);
        result.push(...sortSubgroup(sec.agents));
    });

    return {
        updatedList: result.map((item, idx) => ({ ...item, order_index: idx + 1 })),
        replacedPlaceholderId: null,
        removedPlaceholderIds: Array.isArray(options._extraRemovedIds) ? options._extraRemovedIds : []
    };
}

export function insertAgentByClosestBadge(newAgent, currentAgents = []) {
    const res = placeOrSubstituteAgent(newAgent, currentAgents);
    return res.updatedList;
}

/**
 * Groups and sorts the roster by badge number within each section:
 * Preserves the exact positions of all sections and dividers created by the user,
 * and sorts agents within each section numerically by badge number.
 */
export function sortAgentsByBadge(agents) {
    const blocks = [];
    let currentBlock = { divider: null, agents: [] };
    blocks.push(currentBlock);

    agents.forEach(item => {
        if (item.is_divider) {
            currentBlock = { divider: item, agents: [] };
            blocks.push(currentBlock);
        } else {
            currentBlock.agents.push(item);
        }
    });

    const result = [];
    blocks.forEach(block => {
        if (block.divider) {
            result.push(block.divider);
        }
        result.push(...sortSubgroup(block.agents));
    });

    return result.map((a, index) => ({ ...a, order_index: index + 1 }));
}

/**
 * Fetches all IA Subject Profiles and active sanctions map
 * Returns maps to look up active sanction info by:
 * 1) plantilla_agent_id
 * 2) no_placa
 * 3) fullName (lowercase)
 */
export async function fetchActiveIASanctionsMap() {
    try {
        const durations = await fetchSanctionDurations();
        let profiles = [];

        // Try getting full profiles with sanctions
        const { data: directData, error: directError } = await supabase
            .from('ia_subject_profiles')
            .select(`
                id,
                nombre,
                apellido,
                no_placa,
                plantilla_agent_id,
                ia_sanctions (
                    id,
                    sanction_type,
                    sanction_date,
                    description,
                    created_at,
                    is_sargentos
                )
            `);

        if (!directError && directData) {
            profiles = directData.map(p => ({
                ...p,
                sanctions: p.ia_sanctions || []
            }));
        }

        const byAgentId = {};
        const byPlaca = {};
        const byFullName = {};

        profiles.forEach(p => {
            const status = calculateSubjectStatus(p, durations);
            const entry = {
                profileId: p.id,
                nombre: p.nombre,
                apellido: p.apellido,
                no_placa: p.no_placa,
                status,
                hasActive: status.hasActive,
                activeCount: status.activeCount,
                latestExpiryDateFormatted: status.latestExpiryDateFormatted,
                maxDaysRemaining: status.maxDaysRemaining,
                mostSevereActive: status.mostSevereActive,
                activeSanctions: status.activeSanctions || []
            };

            if (p.plantilla_agent_id) {
                byAgentId[p.plantilla_agent_id] = entry;
            }

            if (p.no_placa && p.no_placa.trim()) {
                byPlaca[p.no_placa.trim().toLowerCase()] = entry;
            }

            const fullName = `${p.nombre || ''} ${p.apellido || ''}`.trim().toLowerCase();
            if (fullName) {
                byFullName[fullName] = entry;
            }
        });

        return {
            byAgentId,
            byPlaca,
            byFullName,
            durations,
            getAgentStatus: (agent) => {
                if (!agent) return { hasActive: false, activeCount: 0 };
                // 1. Check by plantilla_agent_id
                if (agent.id && byAgentId[agent.id]) {
                    return byAgentId[agent.id];
                }
                // 2. Check by no_placa
                if (agent.no_placa && byPlaca[agent.no_placa.trim().toLowerCase()]) {
                    return byPlaca[agent.no_placa.trim().toLowerCase()];
                }
                // 3. Check by Name + Surname
                const agentFull = `${agent.nombre || ''} ${agent.apellido || ''}`.trim().toLowerCase();
                if (agentFull && byFullName[agentFull]) {
                    return byFullName[agentFull];
                }
                // Also check surname + name inverted
                const inverted = `${agent.apellido || ''} ${agent.nombre || ''}`.trim().toLowerCase();
                if (inverted && byFullName[inverted]) {
                    return byFullName[inverted];
                }
                return { hasActive: false, activeCount: 0 };
            }
        };
    } catch (err) {
        console.warn('fetchActiveIASanctionsMap warning:', err);
        return {
            byAgentId: {},
            byPlaca: {},
            byFullName: {},
            durations: DEFAULT_SANCTION_DURATIONS,
            getAgentStatus: () => ({ hasActive: false, activeCount: 0 })
        };
    }
}

/**
 * Fetches all archived agents (antiguos miembros)
 */
export async function fetchArchivedAgents() {
    try {
        // 1. Check app_settings first for full resilience
        const { data: appData, error: appError } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', 'plantilla_archived_agents')
            .maybeSingle();

        if (!appError && appData?.value) {
            const parsed = parseSettingsArray(appData.value);
            if (parsed !== null) {
                return parsed.sort((a, b) => new Date(b.archived_at || 0) - new Date(a.archived_at || 0));
            }
        }

        // 2. Fallback to Postgres table if exists
        try {
            const { data, error } = await supabase
                .from('plantilla_archived_agents')
                .select('*')
                .order('archived_at', { ascending: false });

            if (!error && data && data.length > 0) {
                return data;
            }
        } catch (dbErr) {
            // table might not exist yet
        }

        return [];
    } catch (err) {
        console.warn('fetchArchivedAgents fallback:', err);
        return [];
    }
}

/**
 * Archives an agent:
 * - Removes from active plantilla_agents
 * - Saves into plantilla_archived_agents (in app_settings and postgres table)
 */
export async function archivePlantillaAgent(agent, { reason = '', isBanned = false, archivedBy = '' } = {}) {
    try {
        const archivedRecord = {
            id: isUUID(agent.id) ? agent.id : (agent.id || crypto.randomUUID()),
            agent_id: agent.id || null,
            username: (agent.username || '').trim(),
            email: (agent.email || '').trim(),
            nombre: (agent.nombre || '').trim(),
            apellido: (agent.apellido || '').trim(),
            no_placa: (agent.no_placa || '').trim(),
            rank_name: (agent.rank_name || agent.rango || '').trim(),
            avatar_url: agent.avatar_url || '',
            divisions: Array.isArray(agent.divisions) ? agent.divisions : [],
            reason: (reason || '').trim(),
            is_banned: Boolean(isBanned),
            archived_by: (archivedBy || '').trim(),
            archived_at: new Date().toISOString()
        };

        // 1. Remove from active agents (or replace with [Reserva] vacancy in Modo Reserva)
        const mode = await fetchPlantillaMode();
        const placaClean = normalizeBadge(agent.no_placa);
        if (mode === 'reservas' && !isPlaceholderAgent(agent) && placaClean) {
            const currentList = await fetchPlantillaAgents();
            const alreadyHasOther = currentList.some(a =>
                a.id !== agent.id && !a.is_divider && badgesMatch(a.no_placa, placaClean)
            );
            if (!alreadyHasOther) {
                const vacancyRow = {
                    id: crypto.randomUUID(),
                    username: '',
                    email: '',
                    nombre: '',
                    apellido: '',
                    no_placa: placaClean,
                    rank_name: (agent.rank_name || agent.rango || '').trim(),
                    divisions: [],
                    activity_status: 'Activo',
                    valoracion: '',
                    notes: '',
                    avatar_url: '',
                    is_placeholder: true,
                    order_index: agent.order_index || 0,
                    updated_at: new Date().toISOString()
                };
                const updatedList = currentList
                    .map(a => a.id === agent.id ? vacancyRow : a)
                    .map((item, idx) => ({ ...item, order_index: idx + 1 }));

                const { error: appErr } = await supabase.from('app_settings').upsert({
                    key: 'plantilla_agents',
                    value: JSON.stringify(updatedList),
                    updated_at: new Date().toISOString()
                }, { onConflict: 'key' });
                if (appErr) throw appErr;

                if (isUUID(agent.id)) {
                    supabase.from('plantilla_agents').delete().eq('id', agent.id).then(() => {}).catch(() => {});
                }
                await broadcastPlantillaEvent('roster_changed', {
                    agents: updatedList,
                    action: 'ARCHIVE_TO_VACANCY',
                    agentId: agent.id
                });
            } else {
                await deletePlantillaAgent(agent.id);
            }
        } else {
            await deletePlantillaAgent(agent.id);
        }

        // 2. Add to archived list in app_settings
        const currentArchived = await fetchArchivedAgents();
        const existingIdx = currentArchived.findIndex(a => a.id === archivedRecord.id || a.agent_id === archivedRecord.id);
        let updatedArchived;
        if (existingIdx >= 0) {
            updatedArchived = [...currentArchived];
            updatedArchived[existingIdx] = archivedRecord;
        } else {
            updatedArchived = [archivedRecord, ...currentArchived];
        }

        await supabase.from('app_settings').upsert({
            key: 'plantilla_archived_agents',
            value: JSON.stringify(updatedArchived),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        // 3. Mirror to Postgres table if exists
        try {
            await supabase.from('plantilla_archived_agents').upsert({
                id: isUUID(archivedRecord.id) ? archivedRecord.id : crypto.randomUUID(),
                agent_id: isUUID(archivedRecord.agent_id) ? archivedRecord.agent_id : null,
                username: archivedRecord.username,
                email: archivedRecord.email,
                nombre: archivedRecord.nombre,
                apellido: archivedRecord.apellido,
                no_placa: archivedRecord.no_placa,
                rank_name: archivedRecord.rank_name,
                avatar_url: archivedRecord.avatar_url,
                reason: archivedRecord.reason,
                is_banned: archivedRecord.is_banned,
                archived_by: archivedRecord.archived_by,
                archived_at: archivedRecord.archived_at
            });
        } catch (mirrorErr) {
            console.warn('plantilla_archived_agents table mirror warning:', mirrorErr);
        }

        await broadcastPlantillaEvent('archived_changed', { count: updatedArchived.length });

        return archivedRecord;
    } catch (err) {
        console.error('Error in archivePlantillaAgent:', err);
        throw err;
    }
}

/**
 * Updates an archived agent record (note/reason, is_banned status)
 */
export async function updateArchivedAgent(archivedId, updates) {
    try {
        const currentArchived = await fetchArchivedAgents();
        const index = currentArchived.findIndex(a => a.id === archivedId);
        if (index === -1) throw new Error('Archived agent not found');

        const updatedRecord = {
            ...currentArchived[index],
            ...updates,
            updated_at: new Date().toISOString()
        };

        const updatedList = [...currentArchived];
        updatedList[index] = updatedRecord;

        await supabase.from('app_settings').upsert({
            key: 'plantilla_archived_agents',
            value: JSON.stringify(updatedList),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        // Mirror to DB if id is UUID
        if (isUUID(archivedId)) {
            try {
                await supabase.from('plantilla_archived_agents').update({
                    reason: updatedRecord.reason,
                    is_banned: updatedRecord.is_banned,
                    updated_at: updatedRecord.updated_at
                }).eq('id', archivedId);
            } catch (e) {
                console.warn('plantilla_archived_agents update mirror warning:', e);
            }
        }

        return updatedRecord;
    } catch (err) {
        console.error('Error in updateArchivedAgent:', err);
        throw err;
    }
}

/**
 * Permanently deletes an archived agent record
 */
export async function deleteArchivedAgent(archivedId) {
    try {
        const currentArchived = await fetchArchivedAgents();
        const updatedList = currentArchived.filter(a => a.id !== archivedId);

        await supabase.from('app_settings').upsert({
            key: 'plantilla_archived_agents',
            value: JSON.stringify(updatedList),
            updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

        if (isUUID(archivedId)) {
            try {
                await supabase.from('plantilla_archived_agents').delete().eq('id', archivedId);
            } catch (e) {
                console.warn('DB delete archived agent warning:', e);
            }
        }

        return true;
    } catch (err) {
        console.error('Error in deleteArchivedAgent:', err);
        throw err;
    }
}

/**
 * Restores an archived agent back to active plantilla
 */
export async function restoreArchivedAgent(archivedRecord) {
    try {
        // 1. Remove from archived list
        await deleteArchivedAgent(archivedRecord.id);

        // 2. Re-create as active agent in plantilla
        const agentToRestore = {
            id: archivedRecord.agent_id && isUUID(archivedRecord.agent_id) ? archivedRecord.agent_id : crypto.randomUUID(),
            username: archivedRecord.username,
            email: archivedRecord.email,
            nombre: archivedRecord.nombre,
            apellido: archivedRecord.apellido,
            no_placa: archivedRecord.no_placa,
            rank_name: archivedRecord.rank_name,
            divisions: Array.isArray(archivedRecord.divisions) ? archivedRecord.divisions : [],
            activity_status: 'Activo',
            notes: `Restaurado de antiguos miembros el ${new Date().toLocaleDateString('es-ES')}`,
            avatar_url: archivedRecord.avatar_url || '',
            is_placeholder: false
        };

        const restored = await savePlantillaAgent(agentToRestore);
        return restored;
    } catch (err) {
        console.error('Error restoring archived agent:', err);
        throw err;
    }
}



/**
 * Synchronizes reserved rank vacancies in Modo Reserva:
 * - Removes placeholders whose badge is no longer in their rank's baremo
 * - Creates missing placeholders for all badges defined in rank baremos
 * - Places placeholders into their matching rank sections in numerical order
 */
export function syncRankVacancies(currentAgents = [], ranks = []) {
    let list = [...currentAgents];

    // Build map of configured baremos per rank
    const rankBaremoMap = new Map();
    ranks.forEach(rank => {
        const baremoStr = getRankBaremo(rank);
        if (baremoStr) {
            const badges = parseBadgeRange(baremoStr).map(b => normalizeBadge(b)).filter(Boolean);
            rankBaremoMap.set((rank.name || '').trim().toLowerCase(), badges);
        }
    });

    // 1. Clean up unused placeholders for ranks that have configured baremos
    list = list.filter(a => {
        if (a.is_divider || !isPlaceholderAgent(a)) return true; // keep real agents and dividers
        const rName = (a.rank_name || '').trim().toLowerCase();
        if (!rankBaremoMap.has(rName)) return true; // keep if rank has no configured baremo
        const allowedBadges = rankBaremoMap.get(rName);
        const placa = normalizeBadge(a.no_placa);
        return allowedBadges.some(ab => badgesMatch(ab, placa));
    });

    // 2. Deduplicate any existing duplicate placeholders or collisions with real agents
    list = cleanupDuplicatePlaceholders(list);

    // 3. Add missing placeholders for baremo badges
    ranks.forEach(rank => {
        const baremoStr = getRankBaremo(rank);
        if (!baremoStr) return;
        const badges = parseBadgeRange(baremoStr);
        badges.forEach(badge => {
            const clean = normalizeBadge(badge);
            if (!clean) return;
            const exists = list.some(a => !a.is_divider && badgesMatch(a.no_placa, clean));
            if (!exists) {
                const placeholder = {
                    id: crypto.randomUUID(),
                    username: '',
                    email: '',
                    nombre: '',
                    apellido: '',
                    no_placa: clean,
                    rank_name: rank.name,
                    divisions: [],
                    activity_status: 'Activo',
                    valoracion: '',
                    notes: '',
                    avatar_url: '',
                    is_placeholder: true,
                    order_index: 999,
                    updated_at: new Date().toISOString()
                };
                const res = placeOrSubstituteAgent(placeholder, list, { mode: 'reservas' });
                list = res.updatedList;
            }
        });
    });

    list = cleanupDuplicatePlaceholders(list);
    return list.map((item, idx) => ({ ...item, order_index: idx + 1 }));
}

/**
 * Synchronizes rank vacancies and persists the updated roster into app_settings / database.
 */
export async function syncAndPersistRankVacancies(ranks = [], currentAgents = null) {
    try {
        const agentsList = currentAgents || (await fetchPlantillaAgents());
        const synced = syncRankVacancies(agentsList, ranks);
        const updated = await updateAgentsOrder(synced);
        return updated;
    } catch (err) {
        console.error('Error syncing and persisting rank vacancies:', err);
        return currentAgents || [];
    }
}
