import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Briefcase,
  CalendarCheck,
  Clock,
  Home,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  User,
} from 'lucide-react-native';
import { apiFetch } from '../../utils/api';

// ---------------------------------------------------------------------------
// Backend manzili — shifokorni faol / nofaol qilish (PATCH).
// O'zingizning API ga moslab o'zgartiring.
// ---------------------------------------------------------------------------
const DOCTOR_ENDPOINT = '/clinics/doctors';

// ---------------------------------------------------------------------------
// Ranglar (ClinicHome.js dagi bilan bir xil)
// ---------------------------------------------------------------------------
const COLORS = {
  background: '#F2F6F8',
  surface: '#FFFFFF',
  ink: '#0C1F2C',
  muted: '#5F7280',
  line: '#E1E9EE',
  teal: '#0083CA',
  primary: '#2862ED',
  primarySoft: '#EAF0FF',
  success: '#0E8F5A',
  successBg: '#E3F5EC',
  star: '#F5A524',
};

const TAB_KEYS = ['Bosh', 'Qabullar', 'Shifokor', 'Xizmat', 'Profil'];
const ACTIVE_TAB = 'Shifokor';

// ---------------------------------------------------------------------------
// Yordamchi funksiyalar
// ---------------------------------------------------------------------------
const hhmm = (v) => (v ? String(v).slice(0, 5) : '');

const formatRating = (r) => {
  const n = Number(r);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1).replace('.', ',') : '—';
};

const getInitials = (name) =>
  String(name || '')
    .replace(/^dr\.?\s*/i, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';

const displayName = (name) => {
  const n = String(name || '').trim();
  return /^dr\.?\s/i.test(n) ? n : `Dr. ${n}`;
};

// ---------------------------------------------------------------------------
// Pastki navbar tugmasi — ClinicHome.js dagi DashboardTab bilan bir xil
// ---------------------------------------------------------------------------
function DashboardTab({ icon: Icon, label, active, onPress }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (toValue) =>
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 45, bounciness: 5 }).start();

  return (
    <Animated.View style={[styles.dashboardTabItem, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => animate(0.94)}
        onPressOut={() => animate(1)}
        style={styles.dashboardTabContent}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
      >
        <Icon size={19} color={active ? COLORS.teal : '#7B7B86'} strokeWidth={2} />
        <Text style={[styles.dashboardTabText, active && styles.dashboardTabTextActive]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Shifokor kartasi
// ---------------------------------------------------------------------------
function DoctorCard({ doctor, onToggle }) {
  const workDaysLabel =
    Array.isArray(doctor.workDays) && doctor.workDays.length > 0
      ? doctor.workDays.join(', ')
      : null;
  const time =
    workDaysLabel ||
    (doctor.startTime && doctor.endTime ? `${hhmm(doctor.startTime)} – ${hhmm(doctor.endTime)}` : '—');

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        {doctor.photo ? (
          <Image source={{ uri: doctor.photo }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarText}>{getInitials(doctor.name)}</Text>
          </View>
        )}
        <View style={styles.cardCopy}>
          <Text style={styles.docName} numberOfLines={1}>{displayName(doctor.name)}</Text>
          <Text style={styles.docSpecialty} numberOfLines={1}>{doctor.specialty || 'Mutaxassislik ko‘rsatilmagan'}</Text>
        </View>
        <Switch
          value={doctor.isActive}
          onValueChange={() => onToggle(doctor)}
          trackColor={{ false: '#D5DEE5', true: COLORS.primary }}
          thumbColor="#FFFFFF"
          ios_backgroundColor="#D5DEE5"
        />
      </View>

      <View style={styles.cardDivider} />

      <View style={styles.cardBottom}>
        <View style={styles.metaRow}>
          <Star size={15} color={COLORS.star} fill={COLORS.star} />
          <Text style={styles.rating}>{formatRating(doctor.rating)}</Text>
          <Text style={styles.reviews}>({doctor.reviews || 0} ta baho)</Text>
        </View>
        <View style={styles.metaRow}>
          <Clock size={15} color={COLORS.muted} />
          <Text style={styles.time}>{time}</Text>
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Ekran (Modal)
// ---------------------------------------------------------------------------
export default function DoctorsModal({ visible, onClose, doctors = [], onAddDoctor, onTabPress }) {
  const insets = useSafeAreaInsets();
  const [list, setList] = useState([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all'); // all | active | inactive

  // ClinicHome dan kelgan ro'yxatni mahalliy holatga olamiz (toggle uchun)
  useEffect(() => {
    setList(
      (doctors || []).map((d) => ({
        ...d,
        isActive: d.isActive !== false,
      }))
    );
  }, [doctors]);

  // ----- Navbar -----
  const navBottom = Math.max(insets.bottom, 8);
  const [navWidth, setNavWidth] = useState(0);
  const indicatorX = useRef(new Animated.Value(0)).current;
  const tabWidth = Math.max((navWidth - 12) / TAB_KEYS.length, 0);

  useEffect(() => {
    if (!navWidth) return;
    Animated.spring(indicatorX, {
      toValue: TAB_KEYS.indexOf(ACTIVE_TAB) * tabWidth,
      useNativeDriver: true,
      speed: 14,
      bounciness: 8,
    }).start();
  }, [navWidth, tabWidth, indicatorX, visible]);

  const pressTab = (tab) => onTabPress?.(tab);

  // ----- Hisob-kitob -----
  const counts = useMemo(() => {
    const active = list.filter((d) => d.isActive).length;
    return { all: list.length, active, inactive: list.length - active };
  }, [list]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((d) => {
      if (filter === 'active' && !d.isActive) return false;
      if (filter === 'inactive' && d.isActive) return false;
      if (!q) return true;
      return `${d.name} ${d.specialty}`.toLowerCase().includes(q);
    });
  }, [list, query, filter]);

  // ----- Faol / nofaol -----
  const toggleActive = async (doctor) => {
    const next = !doctor.isActive;
    const apply = (value) =>
      setList((prev) => prev.map((d) => (d.id === doctor.id ? { ...d, isActive: value } : d)));

    apply(next); // darrov ko'rsatamiz, xato bo'lsa qaytaramiz
    try {
      const res = await apiFetch(`${DOCTOR_ENDPOINT}/${doctor.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: next }),
      });
      if (!res?.ok) throw new Error(`status ${res?.status}`);
    } catch (error) {
      apply(!next);
      Alert.alert('Xatolik', 'Shifokor holatini o‘zgartirib bo‘lmadi.');
    }
  };

  const chips = [
    { key: 'all', label: `Barchasi · ${counts.all}`, bg: COLORS.primarySoft, fg: COLORS.primary },
    { key: 'active', label: `Faol · ${counts.active}`, bg: COLORS.successBg, fg: COLORS.success },
    { key: 'inactive', label: `Nofaol · ${counts.inactive}`, bg: '#E9EEF2', fg: COLORS.muted },
  ];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <StatusBar barStyle="dark-content" />

        <ScrollView
          style={styles.flex}
          contentContainerStyle={{
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingHorizontal: 18,
            paddingBottom: navBottom + 62 + 12 + 52 + 20,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Sarlavha */}
          <View style={styles.header}>
            <View style={styles.flex}>
              <Text style={styles.title}>Shifokorlar</Text>
              <Text style={styles.subtitle}>Jamoangizni boshqaring</Text>
            </View>
            <Pressable
              onPress={onAddDoctor}
              accessibilityRole="button"
              accessibilityLabel="Yangi shifokor qo‘shish"
              style={({ pressed }) => [styles.addIcon, pressed && styles.pressed]}
            >
              <Plus size={22} color="#FFFFFF" strokeWidth={2.4} />
            </Pressable>
          </View>

          {/* Qidiruv */}
          <View style={styles.search}>
            <Search size={18} color="#6B7B85" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Ism yoki mutaxassis"
              placeholderTextColor="#9AA8B0"
              style={styles.searchInput}
            />
          </View>

          {/* Filtrlar */}
          <View style={styles.chipsRow}>
            {chips.map((c) => {
              const selected = filter === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => setFilter(c.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.chip,
                    c.key !== 'inactive' && { backgroundColor: c.bg },
                    selected && { backgroundColor: c.bg, borderColor: c.fg },
                  ]}
                >
                  <Text style={[styles.chipText, { color: c.fg }]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Ro'yxat */}
          {filtered.length === 0 ? (
            <View style={styles.empty}>
              <Stethoscope size={34} color="#9AA8B0" />
              <Text style={styles.emptyText}>
                {list.length === 0 ? 'Hozircha shifokorlar yo‘q' : 'Hech narsa topilmadi'}
              </Text>
            </View>
          ) : (
            filtered.map((d) => <DoctorCard key={d.id} doctor={d} onToggle={toggleActive} />)
          )}

          <View style={styles.banner}>
            <ShieldCheck size={18} color={COLORS.primary} />
            <Text style={styles.bannerText}>Faqat faol shifokorlarga qabul biriktiriladi.</Text>
          </View>
        </ScrollView>

        {/* Yangi shifokor qo'shish (navbar ustida) */}
        <View style={[styles.submitWrap, { bottom: navBottom + 62 + 12 }]} pointerEvents="box-none">
          <Pressable
            onPress={onAddDoctor}
            accessibilityRole="button"
            style={({ pressed }) => [styles.submitButton, pressed && styles.pressed]}
          >
            <Plus size={20} color="#FFFFFF" />
            <Text style={styles.submitText}>Yangi shifokor qo‘shish</Text>
          </Pressable>
        </View>

        {/* Pastki navbar — ClinicHome.js dagi bilan bir xil */}
        <View
          style={[styles.dashboardNavbar, { bottom: navBottom }]}
          onLayout={(e) => setNavWidth(e.nativeEvent.layout.width)}
        >
          {navWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[styles.tabIndicator, { width: tabWidth, transform: [{ translateX: indicatorX }] }]}
            />
          )}
          <DashboardTab icon={Home} label="Bosh sahifa" active={false} onPress={() => pressTab('Bosh')} />
          <DashboardTab icon={CalendarCheck} label="Qabullar" active={false} onPress={() => pressTab('Qabullar')} />
          <DashboardTab icon={Stethoscope} label="Shifokorlar" active onPress={() => pressTab('Shifokor')} />
          <DashboardTab icon={Briefcase} label="Xizmatlar" active={false} onPress={() => pressTab('Xizmat')} />
          <DashboardTab icon={User} label="Profil" active={false} onPress={() => pressTab('Profil')} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  pressed: { opacity: 0.88 },

  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  title: { color: COLORS.ink, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: COLORS.muted, fontSize: 12.5, marginTop: 2 },
  addIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },

  search: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  searchInput: { flex: 1, color: COLORS.ink, fontSize: 14, paddingVertical: 0 },

  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 14 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chipText: { fontSize: 11.5, fontWeight: '700' },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    marginBottom: 12,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.primarySoft },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: COLORS.primary, fontSize: 17, fontWeight: '800' },
  cardCopy: { flex: 1, marginLeft: 12, marginRight: 8 },
  docName: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  docSpecialty: { color: COLORS.muted, fontSize: 12.5, marginTop: 3 },
  cardDivider: { height: 1, backgroundColor: COLORS.line, marginTop: 12, marginBottom: 10 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rating: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
  reviews: { color: '#8795A0', fontSize: 11 },
  time: { color: COLORS.muted, fontSize: 12.5, fontWeight: '600' },

  empty: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  emptyText: { color: COLORS.muted, fontSize: 14 },

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginTop: 4,
  },
  bannerText: { flex: 1, color: COLORS.primary, fontSize: 12.5, fontWeight: '500' },

  submitWrap: { position: 'absolute', left: 18, right: 18 },
  submitButton: {
    minHeight: 52,
    borderRadius: 15,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },

  // Bottom navbar (ClinicHome.js bilan bir xil)
  dashboardNavbar: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
    padding: 5,
    borderRadius: 25,
    shadowColor: '#1F2937',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 8,
  },
  tabIndicator: {
    position: 'absolute',
    left: 6,
    top: 6,
    height: 52,
    borderRadius: 19,
    backgroundColor: 'rgba(0,131,202,0.12)',
  },
  dashboardTabItem: { flex: 1, minWidth: 0 },
  dashboardTabContent: {
    minHeight: 52,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  dashboardTabText: { color: '#7B7B86', fontSize: 7, fontWeight: '600' },
  dashboardTabTextActive: { color: COLORS.teal, fontWeight: '800' },
});