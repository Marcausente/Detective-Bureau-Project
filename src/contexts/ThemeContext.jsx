import { createContext, useState, useEffect, useContext } from 'react';
import { supabase } from '../supabaseClient';

const ThemeContext = createContext();

export const BRANDING_PRESETS = {
    SCUB: {
        topbar_name: 'SCUB',
        topbar_logo: '/logowebp/SCUB.webp',
        app_title: 'Sheriff Criminal Unit Bureau',
        app_favicon: '/logowebp/SCUB.webp',
        dashboard_title: 'SHERIFF CRIMINAL UNIT',
        dashboard_subtitle: 'Sheriff Criminal Unit Bureau',
        cases_title: 'GENERAL CRIMES DIVISION',
        cases_subtitle: 'Sheriff Criminal Unit Bureau',
        cases_logo: '/logowebp/Generalcrimes.webp',
        complaints_title: 'Registro de Denuncias',
        complaints_logo: '/logowebp/Generalcrimes.webp',
        login_dept: "Los Santos Sheriff's Department",
        login_bureau: 'Sheriff Criminal Unit Bureau',
        login_header_logo_left: '/logowebp/LSSDlogo.webp',
        login_header_logo_right: '/logowebp/SCUB.webp',
        login_logo: '/logowebp/SCUB.webp',
        login_card_logo: '/logowebp/SCUB.webp',
        login_window_title: 'Terminal de Autenticación Rápida',
        login_card_title: 'Autenticación de Agente',
        login_card_subtitle: 'Identifícate con tus credenciales asignadas',
        login_email_placeholder: 'matthewrosenberg@lssd.com',
        login_button_text: 'Acceder al Sistema',
        login_bg: '/logowebp/fondolssd.webp',
        login_footer: 'Sheriff Criminal Unit Bureau • Sistema Encifrado y Monitoreado',
        gangs_nav_label: 'Bandas',
        gangs_title: 'Gangs & Narcotics Division',
        seb_nav_label: 'SEB',
        seb_badge: 'Special Enforcement Bureau',
        seb_title: 'División Operativa de Alto Riesgo',
        seb_subtitle: 'Tablón de operaciones y planificación táctica interactiva.',
        seb_logo: '',
        training_nav_label: 'Formación',
        training_title: 'Detective Training Program',
        training_subtitle: 'Departamento de Instrucción y Capacitación Continua',
        training_logo: '/logowebp/DTP logo.webp',
        ia_nav_label: 'Asuntos Internos',
        ia_badge: 'Sheriff Internal Affairs Division',
        ia_title: 'ASUNTOS INTERNOS',
        ia_logo: '/logowebp/IALSSD.webp',
        asd_nav_label: 'Air Support',
        asd_badge: 'ASD • S.C.U.B. / SAPD',
        asd_title: 'AIR SUPPORT DIVISION',
        asd_subtitle: 'Cuadrilla y Gestión Jerárquica de Vuelo, Habilitaciones e Infracciones de la División',
        asd_logo: '',
        undercover_nav_label: 'Undercover',
        undercover_title: 'SCUB Undercover Division',
        undercover_subtitle: 'Gestión de identidades encubiertas, leyendas de infiltración y aportes a Gang Unit',
        undercover_logo: '',
        ia_form_dept: 'LOS SANTOS COUNTY SHERIFF',
        ia_form_title: 'Registro de Denuncia Ciudadana',
        ia_form_badge: 'OFICIAL',
        ia_form_subtitle: 'Buzón Ciudadano de Quejas y Denuncias',
        ia_form_desc: 'Rellene los campos con los datos precisos sobre los hechos ocurridos. Todos los envíos son procesados de forma reservada.',
        ia_form_logo: '/logowebp/IALSSD.webp',
        map_title: 'SATÉLITE INTEL SAN ANDREAS',
        map_badge: 'SATÉLITE INTEL SAN ANDREAS',
        map_logo: '',
        public_map_title: 'MAPA DE ADVERTENCIA DE RIESGO',
        public_map_dept: "Los Santos County Sheriff's Department • Seguridad Pública",
        public_map_logo: '',
        coordination_nav_label: 'Coordinación',
        coordination_badge: 'SCUB • Executive Command',
        coordination_title: 'PANEL DE COORDINACIÓN Y JEFATURA',
        coordination_subtitle: 'Gestión interna de tareas semanales, planificación de departamento y registro disciplinario.',
        coordination_logo: '/logowebp/SCUB.webp',
        orders_nav_label: 'Órdenes',
        orders_web_title: 'ÓRDENES Y SENTENCIAS JUDICIALES',
        orders_web_subtitle: 'SHERIFF CRIMINAL UNIT BUREAU • Registro y consulta de expedientes',
        orders_pdf_header: 'SHERIFF CRIMINAL UNIT BUREAU',
        orders_pdf_subtitle: 'SHERIFF CRIMINAL UNIT BUREAU • SOLICITUD Y EXPEDIENTE',
        orders_pdf_doj_line: 'DEPARTMENT OF JUSTICE • ESTADO DE SAN ANDREAS',
        orders_unit_name: 'Sheriff Criminal Unit Bureau',
        orders_pdf_signature_dept: 'Sheriff Criminal Unit Bureau, LSSD',
        orders_pdf_judge_name: 'FISCAL JOHN ROXTON',
        orders_pdf_judge_title: 'Fiscalía General • Corte Superior de Justicia',
        orders_pdf_footer_legal: 'VALIDADO POR LA CORTE SUPERIOR Y DEPARTAMENTO DE JUSTICIA',
        orders_pdf_left_logo: '/logowebp/dojlogo.webp',
        orders_pdf_right_logo: '/logowebp/sanandreas.webp',
        plantilla_dept_tag: 'SCUB',
        plantilla_title: 'Plantilla SCUB • Comandancia',
        plantilla_subtitle: '(Roster Jerárquico)',
        plantilla_tab_name: 'Plantilla de Agentes',
        plantilla_logo: '/logowebp/SCUB.webp',
        plantilla_mode: 'reservas'
    },
    DB: {
        topbar_name: 'DB',
        topbar_logo: '/logowebp/dblogo.webp',
        app_title: 'Detective Bureau',
        app_favicon: '/logowebp/dblogo.webp',
        dashboard_title: 'DETECTIVE BUREAU',
        dashboard_subtitle: 'Detective Bureau Division',
        cases_title: 'MAJOR CRIMES DIVISION',
        cases_subtitle: 'Detective Bureau Division',
        cases_logo: '/logowebp/mcd.webp',
        complaints_title: 'Registro de Denuncias',
        complaints_logo: '/logowebp/mcd.webp',
        login_dept: 'Los Santos Police Department',
        login_bureau: 'Detective Bureau',
        login_header_logo_left: '/logowebp/dblogo.webp',
        login_header_logo_right: '/logowebp/dblogo.webp',
        login_logo: '/logowebp/dblogo.webp',
        login_card_logo: '/logowebp/dblogo.webp',
        login_window_title: 'Terminal de Autenticación Rápida',
        login_card_title: 'Autenticación de Agente',
        login_card_subtitle: 'Identifícate con tus credenciales asignadas',
        login_email_placeholder: 'matthewrosenberg@lspd.com',
        login_button_text: 'Acceder al Sistema',
        login_bg: '/logowebp/indeximage.webp',
        login_footer: 'Detective Bureau Division • Sistema Encifrado y Monitoreado',
        gangs_nav_label: 'Bandas',
        gangs_title: 'Gang Intelligence Unit',
        seb_nav_label: 'SWAT',
        seb_badge: 'Special Weapons and Tactics (SWAT)',
        seb_title: 'Unidad Táctica de Asalto & Operaciones',
        seb_subtitle: 'Tablón de despliegue operativo e intervenciones de alto riesgo.',
        seb_logo: '',
        training_nav_label: 'Academia',
        training_title: 'Detective Training Program',
        training_subtitle: 'Academia Central de Formación y Calificación Policial',
        training_logo: '/logowebp/DTP logo.webp',
        ia_nav_label: 'Asuntos Internos',
        ia_badge: 'Internal Affairs Bureau',
        ia_title: 'INTERNAL AFFAIRS BUREAU',
        ia_logo: '/logowebp/ialogo.webp',
        asd_nav_label: 'Air Support',
        asd_badge: 'ASD • LSPD / SAPD',
        asd_title: 'AIR SUPPORT DIVISION',
        asd_subtitle: 'Centro de Operaciones Aéreas y Gestión de Vuelo Policial',
        asd_logo: '',
        undercover_nav_label: 'Undercover',
        undercover_title: 'Undercover Division (UD)',
        undercover_subtitle: 'Operaciones de infiltración y recolección de inteligencia confidencial',
        undercover_logo: '',
        ia_form_dept: 'LOS SANTOS POLICE DEPARTMENT',
        ia_form_title: 'Registro de Denuncia Disciplinaria',
        ia_form_badge: 'OFICIAL',
        ia_form_subtitle: 'Buzón de Asuntos Internos (IAB)',
        ia_form_desc: 'Rellene los campos con los datos precisos sobre los hechos ocurridos. Todos los envíos son procesados de forma reservada.',
        ia_form_logo: '/logowebp/ialogo.webp',
        map_title: 'SISTEMA DE MAPEO DE INTELIGENCIA',
        map_badge: 'LSPD INTEL SATELLITE',
        map_logo: '',
        public_map_title: 'MAPA DE ADVERTENCIA DE RIESGO',
        public_map_dept: 'Los Santos Police Department • Seguridad Pública',
        public_map_logo: '',
        coordination_nav_label: 'Coordinación',
        coordination_badge: 'DB • Executive Leadership',
        coordination_title: 'COMANDO CENTRAL DETECTIVE BUREAU',
        coordination_subtitle: 'Jefatura y supervisión operativa de la división de detectives.',
        coordination_logo: '/logowebp/dblogo.webp',
        orders_nav_label: 'Órdenes',
        orders_web_title: 'ÓRDENES Y SENTENCIAS JUDICIALES',
        orders_web_subtitle: 'DETECTIVE BUREAU • Registro y consulta de expedientes',
        orders_pdf_header: 'DETECTIVE BUREAU',
        orders_pdf_subtitle: 'DETECTIVE BUREAU • DIVISION DE ORDENES JUDICIALES',
        orders_pdf_doj_line: 'DEPARTMENT OF JUSTICE • ESTADO DE SAN ANDREAS',
        orders_unit_name: 'Detective Bureau',
        orders_pdf_signature_dept: 'Detective Bureau, LSPD',
        orders_pdf_judge_name: 'FISCAL JOHN ROXTON',
        orders_pdf_judge_title: 'Fiscalía General • Corte Superior de Justicia',
        orders_pdf_footer_legal: 'VALIDADO POR LA CORTE SUPERIOR Y DEPARTAMENTO DE JUSTICIA',
        orders_pdf_left_logo: '/logowebp/dojlogo.webp',
        orders_pdf_right_logo: '/logowebp/sanandreas.webp',
        plantilla_dept_tag: 'DB',
        plantilla_title: 'Plantilla Detective Bureau • Comandancia',
        plantilla_subtitle: '(Roster Jerárquico)',
        plantilla_tab_name: 'Plantilla de Agentes',
        plantilla_logo: '/logowebp/dblogo.webp',
        plantilla_mode: 'reservas'
    },
    LSSD: {
        topbar_name: 'LSSD',
        topbar_logo: '/logowebp/LSSDlogo.webp',
        app_title: "Los Santos County Sheriff's Department",
        app_favicon: '/logowebp/LSSDlogo.webp',
        dashboard_title: "LOS SANTOS COUNTY SHERIFF'S DEPT",
        dashboard_subtitle: "Los Santos Sheriff's Department",
        cases_title: 'INVESTIGATION DIVISION',
        cases_subtitle: "Los Santos Sheriff's Department",
        cases_logo: '/logowebp/LSSDlogo.webp',
        complaints_title: 'Registro de Denuncias y Quejas',
        complaints_logo: '/logowebp/LSSDlogo.webp',
        login_dept: "Los Santos County Sheriff's Department",
        login_bureau: 'División Central de Investigaciones',
        login_header_logo_left: '/logowebp/LSSDlogo.webp',
        login_header_logo_right: '/logowebp/LSSDlogo.webp',
        login_logo: '/logowebp/LSSDlogo.webp',
        login_card_logo: '/logowebp/LSSDlogo.webp',
        login_window_title: 'Terminal de Autenticación Rápida',
        login_card_title: 'Autenticación de Agente',
        login_card_subtitle: 'Identifícate con tus credenciales asignadas',
        login_email_placeholder: 'agente@lssd.com',
        login_button_text: 'Acceder al Sistema',
        login_bg: '/logowebp/fondolssd.webp',
        login_footer: "Los Santos County Sheriff's Department • Sistema Encifrado y Monitoreado",
        gangs_nav_label: 'Gang Unit',
        gangs_title: 'Gangs & Narcotics Division (GND)',
        seb_nav_label: 'SEB',
        seb_badge: 'Special Enforcement Bureau',
        seb_title: 'División Operativa de Alto Riesgo',
        seb_subtitle: 'Tablón de operaciones y planificación táctica interactiva.',
        seb_logo: '',
        training_nav_label: 'Formación',
        training_title: 'Sheriff Training Bureau',
        training_subtitle: 'Departamento de Instrucción y Capacitación del Sheriff',
        training_logo: '/logowebp/DTP logo.webp',
        ia_nav_label: 'Asuntos Internos',
        ia_badge: 'Sheriff Internal Affairs Division',
        ia_title: 'ASUNTOS INTERNOS',
        ia_logo: '/logowebp/IALSSD.webp',
        asd_nav_label: 'Air Support',
        asd_badge: 'ASD • Sheriff Aero Squadron',
        asd_title: 'SHERIFF AERO BUREAU (ASD)',
        asd_subtitle: 'Patrullaje aéreo y apoyo táctico del Sheriff',
        asd_logo: '/logowebp/LSSDlogo.webp',
        undercover_nav_label: 'Infiltraciones',
        undercover_title: 'Sheriff Undercover Unit',
        undercover_subtitle: 'Gestión de identidades encubiertas y operaciones especiales del Sheriff',
        undercover_logo: '',
        ia_form_dept: 'LOS SANTOS COUNTY SHERIFF',
        ia_form_title: 'Registro de Denuncia Ciudadana',
        ia_form_badge: 'OFICIAL',
        ia_form_subtitle: 'Buzón Ciudadano de Quejas y Denuncias',
        ia_form_desc: 'Rellene los campos con los datos precisos sobre los hechos ocurridos. Todos los envíos son procesados de forma reservada.',
        ia_form_logo: '/logowebp/IALSSD.webp',
        map_title: 'SHERIFF AERO & SATELITE INTEL',
        map_badge: 'LSSD INTEL MAPPING',
        map_logo: '/logowebp/LSSDlogo.webp',
        public_map_title: 'MAPA DE ADVERTENCIA DE RIESGO',
        public_map_dept: "Los Santos County Sheriff's Department • Seguridad Pública",
        public_map_logo: '/logowebp/LSSDlogo.webp',
        coordination_nav_label: 'Jefatura',
        coordination_badge: 'LSSD • High Command',
        coordination_title: 'JEFATURA Y COORDINACIÓN LSSD',
        coordination_subtitle: "Mando y supervisión general del Los Santos County Sheriff's Department.",
        coordination_logo: '/logowebp/LSSDlogo.webp',
        orders_nav_label: 'Órdenes',
        orders_web_title: 'ÓRDENES Y SENTENCIAS JUDICIALES',
        orders_web_subtitle: "LOS SANTOS COUNTY SHERIFF'S DEPARTMENT • Registro y consulta de expedientes",
        orders_pdf_header: "LOS SANTOS COUNTY SHERIFF'S DEPARTMENT",
        orders_pdf_subtitle: "LSSD • INVESTIGATION & WARRANT DIVISION",
        orders_pdf_doj_line: 'DEPARTMENT OF JUSTICE • ESTADO DE SAN ANDREAS',
        orders_unit_name: "Los Santos County Sheriff's Department",
        orders_pdf_signature_dept: "Los Santos County Sheriff's Department",
        orders_pdf_judge_name: 'FISCAL JOHN ROXTON',
        orders_pdf_judge_title: 'Fiscalía General • Corte Superior de Justicia',
        orders_pdf_footer_legal: 'VALIDADO POR LA CORTE SUPERIOR Y DEPARTAMENTO DE JUSTICIA',
        orders_pdf_left_logo: '/logowebp/dojlogo.webp',
        orders_pdf_right_logo: '/logowebp/sanandreas.webp',
        plantilla_dept_tag: 'LSSD',
        plantilla_title: 'Plantilla LSSD • Comandancia',
        plantilla_subtitle: '(Roster Jerárquico)',
        plantilla_tab_name: 'Plantilla de Agentes',
        plantilla_logo: '/logowebp/LSSDlogo.webp',
        plantilla_mode: 'reservas'
    },
    SAPD: {
        topbar_name: 'SAPD',
        topbar_logo: '/logowebp/sanandreas.webp',
        app_title: 'San Andreas Police Department',
        app_favicon: '/logowebp/sanandreas.webp',
        dashboard_title: 'SAN ANDREAS POLICE DEPARTMENT',
        dashboard_subtitle: 'State Police Department',
        cases_title: 'CRIMINAL INVESTIGATION DIVISION',
        cases_subtitle: 'San Andreas Police Department',
        cases_logo: '/logowebp/sanandreas.webp',
        complaints_title: 'Registro de Denuncias y Querellas',
        complaints_logo: '/logowebp/sanandreas.webp',
        login_dept: 'San Andreas Police Department',
        login_bureau: 'Investigation Headquarters',
        login_header_logo_left: '/logowebp/sanandreas.webp',
        login_header_logo_right: '/logowebp/sanandreas.webp',
        login_logo: '/logowebp/sanandreas.webp',
        login_card_logo: '/logowebp/sanandreas.webp',
        login_window_title: 'Terminal de Autenticación Rápida',
        login_card_title: 'Autenticación de Agente',
        login_card_subtitle: 'Identifícate con tus credenciales asignadas',
        login_email_placeholder: 'agente@sapd.gov',
        login_button_text: 'Acceder al Sistema',
        login_bg: '/logowebp/indeximage.webp',
        login_footer: 'San Andreas Police Department • Sistema Encifrado y Monitoreado',
        gangs_nav_label: 'Bandas',
        gangs_title: 'State Gang Task Force',
        seb_nav_label: 'SWAT',
        seb_badge: 'State Tactical Operations (SWAT)',
        seb_title: 'División de Respuesta Inmediata & Asalto',
        seb_subtitle: 'Planificación de operativos estatales de máxima seguridad.',
        seb_logo: '',
        training_nav_label: 'Academia',
        training_title: 'State Police Academy',
        training_subtitle: 'Centro de Instrucción y Capacitación Estatal',
        training_logo: '/logowebp/sanandreas.webp',
        ia_nav_label: 'Asuntos Internos',
        ia_badge: 'State Internal Affairs Office',
        ia_title: 'OFICINA DE ASUNTOS INTERNOS',
        ia_logo: '/logowebp/sanandreas.webp',
        asd_nav_label: 'Air Support',
        asd_badge: 'SAPD • State Air Division',
        asd_title: 'STATE AIR SUPPORT DIVISION',
        asd_subtitle: 'Gestión de aeronaves y vigilancia aérea estatal',
        asd_logo: '/logowebp/sanandreas.webp',
        undercover_nav_label: 'Infiltrados',
        undercover_title: 'State Undercover Operations',
        undercover_subtitle: 'Inteligencia de infiltración estatal y operaciones secretas',
        undercover_logo: '/logowebp/sanandreas.webp',
        ia_form_dept: 'SAN ANDREAS POLICE DEPARTMENT',
        ia_form_title: 'Registro Estatal de Denuncias',
        ia_form_badge: 'ESTATAL',
        ia_form_subtitle: 'Oficina de Asuntos Internos Estatal',
        ia_form_desc: 'Rellene los campos con los datos precisos sobre los hechos ocurridos. Todos los envíos son procesados de forma reservada.',
        ia_form_logo: '/logowebp/sanandreas.webp',
        map_title: 'SISTEMA SATELITAL ESTATAL',
        map_badge: 'STATE POLICE INTEL',
        map_logo: '/logowebp/sanandreas.webp',
        public_map_title: 'MAPA DE SEGURIDAD PÚBLICA ESTATAL',
        public_map_dept: 'San Andreas Police Department • Seguridad Pública',
        public_map_logo: '/logowebp/sanandreas.webp',
        coordination_nav_label: 'Coordinación',
        coordination_badge: 'SAPD • State Command',
        coordination_title: 'MANDO Y COORDINACIÓN ESTATAL',
        coordination_subtitle: 'Dirección general y coordinación de divisiones del SAPD.',
        coordination_logo: '/logowebp/sanandreas.webp',
        orders_nav_label: 'Órdenes',
        orders_web_title: 'ÓRDENES Y SENTENCIAS JUDICIALES',
        orders_web_subtitle: 'SAN ANDREAS POLICE DEPARTMENT • Registro y consulta de expedientes',
        orders_pdf_header: 'SAN ANDREAS POLICE DEPARTMENT',
        orders_pdf_subtitle: 'SAPD • STATE JUDICIAL WARRANT DIVISION',
        orders_pdf_doj_line: 'DEPARTMENT OF JUSTICE • ESTADO DE SAN ANDREAS',
        orders_unit_name: 'San Andreas Police Department',
        orders_pdf_signature_dept: 'San Andreas Police Department',
        orders_pdf_judge_name: 'FISCAL JOHN ROXTON',
        orders_pdf_judge_title: 'Fiscalía General • Corte Superior de Justicia',
        orders_pdf_footer_legal: 'VALIDADO POR LA CORTE SUPERIOR Y DEPARTAMENTO DE JUSTICIA',
        orders_pdf_left_logo: '/logowebp/dojlogo.webp',
        orders_pdf_right_logo: '/logowebp/sanandreas.webp',
        plantilla_dept_tag: 'SAPD',
        plantilla_title: 'Plantilla SAPD • Comandancia',
        plantilla_subtitle: '(Roster Jerárquico)',
        plantilla_tab_name: 'Plantilla de Agentes',
        plantilla_logo: '/logowebp/sanandreas.webp',
        plantilla_mode: 'reservas'
    }
};

const DEFAULT_BRANDING = BRANDING_PRESETS.SCUB;
const LOCAL_STORAGE_BRANDING_KEY = 'app_custom_branding_v1';

export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState('LSPD'); // Global department theme
    const [userTheme, setUserThemeState] = useState(() => {
        return localStorage.getItem('user_selected_theme') || 'verde';
    });
    const [loadingTheme, setLoadingTheme] = useState(true);

    // Dynamic Branding State
    const [branding, setBrandingState] = useState(() => {
        try {
            const saved = localStorage.getItem(LOCAL_STORAGE_BRANDING_KEY);
            if (saved) return { ...DEFAULT_BRANDING, ...JSON.parse(saved) };
        } catch (e) {}
        return DEFAULT_BRANDING;
    });

    // Fetch department global theme, branding settings, and sync user preference
    useEffect(() => {
        let mounted = true;

        const fetchInitialThemesAndBranding = async () => {
            try {
                // 1. Fetch global department theme & branding settings from app_settings
                const { data: appData } = await supabase
                    .from('app_settings')
                    .select('key, value');

                if (appData && mounted) {
                    const settingsMap = {};
                    appData.forEach(item => {
                        settingsMap[item.key] = item.value;
                    });

                    if (settingsMap['theme']) {
                        setTheme(settingsMap['theme']);
                    }

                    // Extract branding settings
                    const loadedBranding = { ...DEFAULT_BRANDING };
                    Object.entries(settingsMap).forEach(([key, val]) => {
                        if (key.startsWith('branding_') && val !== undefined && val !== '') {
                            const k = key.replace('branding_', '');
                            loadedBranding[k] = val;
                        }
                    });

                    setBrandingState(loadedBranding);
                    try {
                        localStorage.setItem(LOCAL_STORAGE_BRANDING_KEY, JSON.stringify(loadedBranding));
                    } catch (e) {}
                }

                // 2. Fetch logged in user's individual saved theme preference ONLY if not present in localStorage
                const savedLocal = localStorage.getItem('user_selected_theme');
                if (!savedLocal) {
                    const { data: { user } } = await supabase.auth.getUser();
                    if (user && mounted) {
                        const { data: userData } = await supabase
                            .from('users')
                            .select('user_theme')
                            .eq('id', user.id)
                            .single();

                        if (userData?.user_theme && mounted) {
                            setUserThemeState(userData.user_theme);
                            localStorage.setItem('user_selected_theme', userData.user_theme);
                        }
                    }
                }
            } catch (err) {
                console.error("Error fetching themes and branding:", err);
            } finally {
                if (mounted) setLoadingTheme(false);
            }
        };

        fetchInitialThemesAndBranding();

        // Subscribe to real-time app setting changes (theme and branding_*)
        const subscription = supabase
            .channel('public:app_settings_branding')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'app_settings' },
                (payload) => {
                    const newRow = payload.new;
                    if (!newRow) return;

                    if (newRow.key === 'theme' && newRow.value) {
                        setTheme(newRow.value);
                    } else if (newRow.key && newRow.key.startsWith('branding_')) {
                        const field = newRow.key.replace('branding_', '');
                        setBrandingState(prev => {
                            const updated = { ...prev, [field]: newRow.value };
                            try {
                                localStorage.setItem(LOCAL_STORAGE_BRANDING_KEY, JSON.stringify(updated));
                            } catch (e) {}
                            return updated;
                        });
                    }
                }
            )
            .subscribe();

        return () => {
            mounted = false;
            supabase.removeChannel(subscription);
        };
    }, []);

    // Set user theme locally and persist to Supabase & localStorage
    const setUserTheme = async (newTheme) => {
        setUserThemeState(newTheme);
        localStorage.setItem('user_selected_theme', newTheme);

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                await supabase.from('users').update({ user_theme: newTheme }).eq('id', user.id);
            }
        } catch (e) {
            // Non-blocking fallback
        }
    };

    // Save and apply branding updates
    const updateBranding = async (updates) => {
        const nextBranding = { ...branding, ...updates };
        setBrandingState(nextBranding);
        try {
            localStorage.setItem(LOCAL_STORAGE_BRANDING_KEY, JSON.stringify(nextBranding));
        } catch (e) {}

        // Persist to Supabase
        try {
            // 1. Try RPC save_app_branding
            const { error: rpcError } = await supabase.rpc('save_app_branding', { p_config: updates });
            if (rpcError) {
                console.warn('save_app_branding RPC fallback to direct upsert:', rpcError);
                // 2. Direct upsert fallback
                const upsertEntries = Object.entries(updates).map(([k, v]) => ({
                    key: `branding_${k}`,
                    value: String(v || ''),
                    updated_at: new Date().toISOString()
                }));
                for (const entry of upsertEntries) {
                    await supabase.from('app_settings').upsert(entry);
                }
            }
            return { success: true };
        } catch (err) {
            console.error('Error saving branding to supabase:', err);
            return { success: false, error: err.message };
        }
    };

    // Apply a quick preset
    const applyBrandingPreset = async (presetKey) => {
        const preset = BRANDING_PRESETS[presetKey];
        if (!preset) return;
        return await updateBranding(preset);
    };

    // Apply document title, favicon and CSS classes dynamically
    useEffect(() => {
        const favicon = document.querySelector("link[rel~='icon']");
        
        // Document Title
        if (branding.app_title) {
            document.title = branding.app_title;
        } else if (theme === 'LSSD' || userTheme === 'verde') {
            document.title = "Sheriff Criminal Unit Bureau";
        } else {
            document.title = "Detective Bureau";
        }

        // Favicon dynamic update
        const targetFavicon = branding.app_favicon || (theme === 'LSSD' || userTheme === 'verde' ? '/logowebp/SCUB.webp' : '/logowebp/dblogo.webp');
        if (targetFavicon) {
            let favicon = document.querySelector("link[rel~='icon']");
            if (!favicon) {
                favicon = document.createElement('link');
                favicon.rel = 'icon';
                document.head.appendChild(favicon);
            }
            const newFavicon = favicon.cloneNode(true);
            newFavicon.rel = 'icon';
            newFavicon.href = targetFavicon;
            if (targetFavicon.endsWith('.png')) {
                newFavicon.type = 'image/png';
            } else if (targetFavicon.endsWith('.webp')) {
                newFavicon.type = 'image/webp';
            } else if (targetFavicon.endsWith('.svg')) {
                newFavicon.type = 'image/svg+xml';
            } else if (targetFavicon.endsWith('.ico')) {
                newFavicon.type = 'image/x-icon';
            } else {
                newFavicon.removeAttribute('type');
            }
            if (favicon.parentNode) {
                favicon.parentNode.replaceChild(newFavicon, favicon);
            }
        }

        // Set data attribute for global theme identification across non-react modules (e.g. PDF generator)
        document.body.setAttribute('data-dept-theme', theme);
        if (theme === 'LSSD' || userTheme === 'verde') {
            document.body.setAttribute('data-is-lssd', 'true');
        } else {
            document.body.removeAttribute('data-is-lssd');
        }

        // Remove all previous theme classes
        document.body.classList.remove('theme-gris', 'theme-lssd', 'theme-verde', 'theme-negro', 'theme-azul', 'theme-claro', 'theme-marron');
        
        if (userTheme === 'gris') {
            document.body.classList.add('theme-gris');
        } else if (userTheme && userTheme !== 'verde') {
            document.body.classList.add(`theme-${userTheme}`);
        } else {
            document.body.classList.add('theme-lssd');
        }
    }, [theme, userTheme, branding]);

    const changeTheme = async (newTheme) => {
        try {
            const { error } = await supabase.rpc('update_app_theme', { p_theme: newTheme });
            if (error) throw error;
        } catch (err) {
            console.error("Error updating theme:", err);
            throw err;
        }
    };

    return (
        <ThemeContext.Provider value={{
            theme,
            changeTheme,
            loadingTheme,
            isLSSD: theme === 'LSSD' || userTheme === 'verde',
            userTheme,
            setUserTheme,
            branding,
            updateBranding,
            applyBrandingPreset,
            BRANDING_PRESETS
        }}>
            {children}
        </ThemeContext.Provider>
    );
}

export const useTheme = () => useContext(ThemeContext);
