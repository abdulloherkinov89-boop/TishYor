import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Easing,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  Briefcase,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Home,
  Phone,
  Plus,
  Search,
  Stethoscope,
  User,
  X,
} from 'lucide-react-native';
import { apiFetch } from '../../utils/api';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const COLORS = {
  background: '#F2F6F8',
  surface: '#FFFFFF',
  ink: '#0C1F2C',
  muted: '#5F7280',
  line: '#E8EEF2',
  teal: '#0083CA',
  primary: '#2862ED',
  primarySoft: '#EAF0FF',
  success: '#0E8F5A',
  successBg: '#E3F5EC',
  warning: '#B4690E',
  warningBg: '#FBEFD5',
  danger: '#C8342B',
  dangerBg: '#FCE7E5',
};

const TAB_KEYS = ['Bosh', 'Qabullar', 'Shifokor', 'Xizmat', 'Profil'];

const FILTERS = [
  { key: 'new', label: 'Yangi', title: 'Yangi so‘rovlar' },
  { key: 'confirmed', label: 'Tasdiqlangan', title: 'Tasdiqlangan qabullar' },
  { key: 'done', label: 'Tugallangan', title: 'Tugallangan qabullar' },
  { key: 'cancelled', label: 'Bekor qilingan', title: 'Bekor qilingan qabullar' },
];

const STATUS_STYLE = {
  new: { label: 'Yangi', bg: COLORS.warningBg, fg: COLORS.warning },
  confirmed: { label: 'Tasdiqlangan', bg: COLORS.primarySoft, fg: COLORS.primary },
  done: { label: 'Tugallangan', bg: COLORS.successBg, fg: COLORS.success },
  cancelled: { label: 'Bekor', bg: COLORS.dangerBg, fg: COLORS.danger },
};

// Backend tayyor bo'lguncha namunaviy ma'lumotlar
const MOCK_APPOINTMENTS = [
  { id: '1', patient: 'Madina Karimova', phone: '+998 90 123 45 67', service: 'Tish tozalash', when: 'Bugun, 14:30', status: 'new' },
  { id: '2', patient: 'Azizbek Rasulov', phone: '+998 93 456 78 90', service: 'Kariesni davolash', when: 'Bugun, 15:00', status: 'new' },
  { id: '3', patient: 'Dilnoza Saidova', phone: '+998 91 234 56 78', service: 'Stomatolog maslahati', when: 'Ertaga, 09:30', status: 'new' },
  { id: '4', patient: 'Jasur Toshmatov', phone: '+998 97 765 43 21', service: 'Tish olish', when: 'Bugun, 11:00', status: 'confirmed' },
  { id: '5', patient: 'Nilufar Yusupova', phone: '+998 94 111 22 33', service: 'Breket o‘rnatish', when: 'Ertaga, 16:00', status: 'confirmed' },
  { id: '6', patient: 'Sardor Aliyev', phone: '+998 90 888 77 66', service: 'Tish oqartirish', when: 'Kecha, 10:00', status: 'done' },
  { id: '7', patient: 'Malika Qodirova', phone: '+998 99 555 44 33', service: 'Plomba qo‘yish', when: 'Kecha, 13:30', status: 'cancelled' },
];

// ---------------------------------------------------------------------------
// Helpers & animation
// ---------------------------------------------------------------------------
const normalizePhone = (s) => String(s || '').replace(/[^\d]/g, '');

// Backend'dan kelgan qabulni ekran formatiga o'tkazadi
function mapAppointment(a, i) {
  return {
    id: String(a?.id ?? i),
    patient: String(a?.patient_name || a?.patient || a?.name || 'Noma’lum bemor'),
    phone: String(a?.phone || a?.telefon || ''),
    service: String(a?.service_name || a?.service || 'Xizmat ko‘rsatilmagan'),
    when: String(a?.when || a?.time || a?.appointment_time || ''),
    status: ['new', 'confirmed', 'done', 'cancelled'].includes(a?.status) ? a.status : 'new',
  };
}

function FadeInUp({ delay = 0, distance = 16, style, children }) {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.()).then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        v.setValue(1);
        return;
      }
      Animated.timing(v, {
        toValue: 1,
        duration: 420,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [v, delay]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function PressableScale({ onPress, style, wrapperStyle, to = 0.97, children }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animateTo = (toValue) =>
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 50, bounciness: 6 }).start();

  return (
    <Animated.View style={[wrapperStyle, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => animateTo(to)}
        onPressOut={() => animateTo(1)}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

// Tish ikonkasi (lucide'da yo'q, shuning uchun SVG)
function ToothIcon({ size = 20, color = COLORS.primary }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7.5 3C5.2 3 3.5 4.9 3.5 7.1c0 1.7.6 3 1.2 4.6.6 1.7.9 4.7 1.7 7.2.4 1.2 1.8 1.2 2.2.1.5-1.5.8-3.2 1.4-4 .4-.5 1.6-.5 2 0 .6.8.9 2.5 1.4 4 .4 1.1 1.8 1.1 2.2-.1.8-2.5 1.1-5.5 1.7-7.2.6-1.6 1.2-2.9 1.2-4.6C20.5 4.9 18.8 3 16.5 3c-1.7 0-2.8.9-4.5.9S9.2 3 7.5 3z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------
function StatusBadge({ status }) {
  const st = STATUS_STYLE[status] || STATUS_STYLE.new;
  return (
    <View style={[styles.badge, { backgroundColor: st.bg }]}>
      <Text style={[styles.badgeText, { color: st.fg }]}>{st.label}</Text>
    </View>
  );
}

function SegmentedFilter({ value, counts, onChange }) {
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const segW = Math.max((w - 8) / FILTERS.length, 0);
  const index = FILTERS.findIndex((f) => f.key === value);

  useEffect(() => {
    if (!w) return;
    Animated.spring(x, {
      toValue: index * segW,
      useNativeDriver: true,
      speed: 16,
      bounciness: 7,
    }).start();
  }, [index, w, segW, x]);

  return (
    <View style={styles.segmented} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.segmentIndicator, { width: segW, transform: [{ translateX: x }] }]}
        />
      )}
      {FILTERS.map((f) => {
        const active = f.key === value;
        return (
          <Pressable
            key={f.key}
            style={styles.segmentItem}
            onPress={() => onChange(f.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text
              style={[styles.segmentText, active && styles.segmentTextActive]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {f.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function AppointmentCard({ item, index, onPress }) {
  return (
    <FadeInUp delay={Math.min(index, 6) * 70} style={styles.cardWrap}>
      <PressableScale onPress={() => onPress(item)} style={styles.card} to={0.975}>
        <View style={styles.cardTop}>
          <Text style={styles.patientName} numberOfLines={1}>{item.patient}</Text>
          <StatusBadge status={item.status} />
        </View>
        <Text style={styles.patientPhone}>{item.phone || '—'}</Text>

        <View style={styles.divider} />

        <View style={styles.serviceRow}>
          <ToothIcon size={20} />
          <Text style={styles.serviceText} numberOfLines={1}>{item.service}</Text>
          <ChevronRight size={20} color={COLORS.muted} />
        </View>
        <View style={styles.whenRow}>
          <CalendarDays size={16} color={COLORS.muted} />
          <Text style={styles.whenText}>{item.when || 'Vaqt belgilanmagan'}</Text>
        </View>
      </PressableScale>
    </FadeInUp>
  );
}

function EmptyState({ query }) {
  return (
    <FadeInUp style={styles.empty}>
      <View style={styles.emptyIcon}>
        <CalendarCheck size={28} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>{query ? 'Hech narsa topilmadi' : 'Hozircha qabullar yo‘q'}</Text>
      <Text style={styles.emptyText}>
        {query ? 'Boshqa ism yoki raqam bilan urinib ko‘ring.' : 'Yangi qabullar shu yerda ko‘rinadi.'}
      </Text>
    </FadeInUp>
  );
}

// Qabul tafsilotlari (pastdan chiqadigan oyna)
function DetailSheet({ item, onClose, onChangeStatus }) {
  const [shown, setShown] = useState(item);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (item) {
      setShown(item);
      Animated.spring(progress, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 5 }).start();
    } else {
      Animated.timing(progress, { toValue: 0, duration: 200, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setShown(null);
      });
    }
  }, [item, progress]);

  if (!shown) return null;

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [420, 0] });
  const status = shown.status;

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.sheetRoot}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetName} numberOfLines={1}>{shown.patient}</Text>
              <View style={styles.sheetPhoneRow}>
                <Phone size={14} color={COLORS.muted} />
                <Text style={styles.sheetPhone}>{shown.phone || '—'}</Text>
              </View>
            </View>
            <StatusBadge status={status} />
            <Pressable onPress={onClose} hitSlop={10} style={styles.sheetClose}>
              <X size={18} color={COLORS.ink} />
            </Pressable>
          </View>

          <View style={styles.sheetInfo}>
            <View style={styles.sheetInfoRow}>
              <ToothIcon size={20} />
              <Text style={styles.sheetInfoText}>{shown.service}</Text>
            </View>
            <View style={styles.sheetInfoRow}>
              <CalendarDays size={18} color={COLORS.muted} />
              <Text style={styles.sheetInfoText}>{shown.when || 'Vaqt belgilanmagan'}</Text>
            </View>
          </View>

          {status === 'new' && (
            <View style={styles.sheetActions}>
              <PressableScale
                wrapperStyle={styles.sheetActionWrap}
                style={[styles.sheetBtn, styles.sheetBtnGhost]}
                onPress={() => onChangeStatus(shown.id, 'cancelled', 'Qabul rad etildi')}
              >
                <Text style={[styles.sheetBtnText, { color: COLORS.danger }]}>Rad etish</Text>
              </PressableScale>
              <PressableScale
                wrapperStyle={styles.sheetActionWrap}
                style={[styles.sheetBtn, styles.sheetBtnPrimary]}
                onPress={() => onChangeStatus(shown.id, 'confirmed', 'Qabul tasdiqlandi')}
              >
                <Text style={[styles.sheetBtnText, { color: COLORS.white || '#FFFFFF' }]}>Tasdiqlash</Text>
              </PressableScale>
            </View>
          )}

          {status === 'confirmed' && (
            <View style={styles.sheetActions}>
              <PressableScale
                wrapperStyle={styles.sheetActionWrap}
                style={[styles.sheetBtn, styles.sheetBtnGhost]}
                onPress={() => onChangeStatus(shown.id, 'cancelled', 'Qabul bekor qilindi')}
              >
                <Text style={[styles.sheetBtnText, { color: COLORS.danger }]}>Bekor qilish</Text>
              </PressableScale>
              <PressableScale
                wrapperStyle={styles.sheetActionWrap}
                style={[styles.sheetBtn, styles.sheetBtnPrimary]}
                onPress={() => onChangeStatus(shown.id, 'done', 'Qabul yakunlandi')}
              >
                <Text style={[styles.sheetBtnText, { color: '#FFFFFF' }]}>Yakunlash</Text>
              </PressableScale>
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

// Kichik xabar (toast)
function Toast({ message, topOffset }) {
  const v = useRef(new Animated.Value(0)).current;
  const [text, setText] = useState('');

  useEffect(() => {
    if (!message) return undefined;
    setText(message);
    v.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.delay(1600),
      Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [message, v]);

  if (!text) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.toast,
        {
          top: topOffset,
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }],
        },
      ]}
    >
      <Text style={styles.toastText}>{text}</Text>
    </Animated.View>
  );
}

function BottomTab({ icon: Icon, label, active, onPress }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (toValue) =>
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 45, bounciness: 5 }).start();

  return (
    <Animated.View style={[styles.tabItem, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => animate(0.94)}
        onPressOut={() => animate(1)}
        style={styles.tabContent}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
      >
        <Icon size={19} color={active ? COLORS.teal : '#7B7B86'} strokeWidth={2} />
        <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------
export default function Qabullar({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const contentMaxWidth = width >= 760 ? 820 : 680;

  const [appointments, setAppointments] = useState(MOCK_APPOINTMENTS);
  const [filter, setFilter] = useState('new');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selected, setSelected] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState('');

  // Pastki menyu indikatori (ClinicHome'dagidek)
  const [navWidth, setNavWidth] = useState(0);
  const indicatorX = useRef(new Animated.Value(0)).current;
  const tabWidth = Math.max((navWidth - 12) / TAB_KEYS.length, 0);
  const activeNav = 'Qabullar';

  useEffect(() => {
    if (!navWidth) return;
    Animated.spring(indicatorX, {
      toValue: TAB_KEYS.indexOf(activeNav) * tabWidth,
      useNativeDriver: true,
      speed: 14,
      bounciness: 8,
    }).start();
  }, [navWidth, tabWidth, indicatorX]);

  // Qabullarni backend'dan olish. Endpoint hali bo'lmasa, namunaviy ma'lumotlar qoladi.
  const loadAppointments = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await apiFetch('/clinics/me/appointments');
      if (res?.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.appointments) ? data.appointments : [];
        setAppointments(list.map(mapAppointment));
      }
    } catch (err) {
      console.warn('QABULLAR: yuklashda xatolik:', err?.message || err);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAppointments();
    }, [loadAppointments])
  );

  const counts = useMemo(() => {
    const c = { new: 0, confirmed: 0, done: 0, cancelled: 0 };
    appointments.forEach((a) => {
      c[a.status] = (c[a.status] || 0) + 1;
    });
    return c;
  }, [appointments]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = normalizePhone(q);
    return appointments.filter((a) => {
      if (a.status !== filter) return false;
      if (!q) return true;
      const byName = a.patient.toLowerCase().includes(q);
      const byPhone = qDigits.length > 0 && normalizePhone(a.phone).includes(qDigits);
      return byName || byPhone;
    });
  }, [appointments, filter, query]);

  const currentFilter = FILTERS.find((f) => f.key === filter) || FILTERS[0];

  const changeStatus = (id, status, message) => {
    // TODO: backend tayyor bo'lganda shu yerda PATCH so'rovi yuboriladi
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    setSelected(null);
    setToast('');
    setTimeout(() => setToast(message), 30);
  };

  const handleAdd = () => {
    const names = navigation?.getState?.()?.routeNames ?? [];
    if (names.includes('AddAppointment')) {
      navigation.navigate('AddAppointment');
    } else {
      Alert.alert('Qabul qo‘shish', 'Bu bo‘lim tez orada qo‘shiladi.');
    }
  };

  const handleTabPress = (tab) => {
    if (tab === 'Qabullar') return;
    const names = navigation?.getState?.()?.routeNames ?? [];
    const home = ['ClinicHome', 'Home'].find((n) => names.includes(n));

    if (tab === 'Xizmat') {
      navigation.navigate('XizmatQosh');
      return;
    }
    // Bosh sahifa, Shifokorlar va Profil ClinicHome orqali ochiladi
    if (home) {
      navigation.navigate(home, tab === 'Bosh' ? undefined : { openTab: tab });
    } else {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          {
            maxWidth: contentMaxWidth,
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingBottom: 118 + Math.max(insets.bottom, 8),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadAppointments(true)}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <FadeInUp style={styles.header} distance={-10}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.title}>Qabullar</Text>
            <Text style={styles.subtitle}>Qabul so‘rovlarini boshqaring</Text>
          </View>
          <PressableScale onPress={handleAdd} style={styles.addButton} to={0.9}>
            <Plus size={24} color="#FFFFFF" strokeWidth={2.4} />
          </PressableScale>
        </FadeInUp>

        <FadeInUp delay={70}>
          <SegmentedFilter value={filter} counts={counts} onChange={setFilter} />
        </FadeInUp>

        <FadeInUp delay={130}>
          <View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
            <Search size={19} color={searchFocused ? COLORS.primary : COLORS.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="Ism yoki telefon bo‘yicha qidirish"
              placeholderTextColor="#8A99A6"
              style={styles.searchInput}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={10}>
                <X size={17} color={COLORS.muted} />
              </Pressable>
            )}
          </View>
        </FadeInUp>

        <FadeInUp delay={180} style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>{currentFilter.title}</Text>
          <Text style={styles.sectionCount}>{list.length} ta</Text>
        </FadeInUp>

        {/* key o'zgarganda kartalar qayta animatsiya bilan chiqadi */}
        <View key={`${filter}-${query ? 'q' : 'all'}`}>
          {list.length === 0 ? (
            <EmptyState query={query.trim()} />
          ) : (
            list.map((item, i) => (
              <AppointmentCard key={item.id} item={item} index={i} onPress={setSelected} />
            ))
          )}
        </View>
      </ScrollView>

      {/* Pastki navbar: ClinicHome'dagi bilan bir xil */}
      <View
        style={[styles.navbar, { bottom: Math.max(insets.bottom, 8) }]}
        onLayout={(e) => setNavWidth(e.nativeEvent.layout.width)}
      >
        {navWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.tabIndicator, { width: tabWidth, transform: [{ translateX: indicatorX }] }]}
          />
        )}
        <BottomTab icon={Home} label="Bosh sahifa" active={activeNav === 'Bosh'} onPress={() => handleTabPress('Bosh')} />
        <BottomTab icon={CalendarCheck} label="Qabullar" active={activeNav === 'Qabullar'} onPress={() => handleTabPress('Qabullar')} />
        <BottomTab icon={Stethoscope} label="Shifokorlar" active={activeNav === 'Shifokor'} onPress={() => handleTabPress('Shifokor')} />
        <BottomTab icon={Briefcase} label="Xizmatlar" active={activeNav === 'Xizmat'} onPress={() => handleTabPress('Xizmat')} />
        <BottomTab icon={User} label="Profil" active={activeNav === 'Profil'} onPress={() => handleTabPress('Profil')} />
      </View>

      <DetailSheet item={selected} onClose={() => setSelected(null)} onChangeStatus={changeStatus} />
      <Toast message={toast} topOffset={Math.max(insets.top, 12) + 8} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: 20 },

  // Header
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  title: { color: COLORS.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: COLORS.muted, fontSize: 14, marginTop: 4 },
  addButton: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },

  // Segmented filter
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#E4ECF9',
    borderRadius: 18,
    padding: 4,
    marginBottom: 14,
  },
  segmentIndicator: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  segmentItem: { flex: 1, height: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentText: { color: COLORS.muted, fontSize: 12.5, fontWeight: '600' },
  segmentTextActive: { color: COLORS.primary, fontWeight: '800' },

  // Search
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    paddingHorizontal: 14,
    height: 52,
    marginBottom: 20,
  },
  searchBoxFocused: { borderColor: COLORS.primary },
  searchInput: { flex: 1, color: COLORS.ink, fontSize: 14.5, paddingVertical: 0 },

  // Section heading
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: COLORS.ink, fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  sectionCount: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },

  // Card
  cardWrap: { marginBottom: 14 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 16,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 9,
    elevation: 1,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  patientName: { flex: 1, color: COLORS.ink, fontSize: 17, fontWeight: '800', marginRight: 10 },
  patientPhone: { color: COLORS.muted, fontSize: 14, marginTop: 8 },
  divider: { height: 1, backgroundColor: COLORS.line, marginVertical: 14 },
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceText: { flex: 1, color: COLORS.ink, fontSize: 15.5, fontWeight: '600' },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  whenText: { color: COLORS.muted, fontSize: 14 },

  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  badgeText: { fontSize: 12.5, fontWeight: '700' },

  // Empty
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { color: COLORS.ink, fontSize: 17, fontWeight: '800' },
  emptyText: { color: COLORS.muted, fontSize: 14, marginTop: 6, textAlign: 'center' },

  // Detail sheet
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,31,44,0.45)' },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#D5DEE5', marginBottom: 16 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sheetName: { color: COLORS.ink, fontSize: 20, fontWeight: '800' },
  sheetPhoneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  sheetPhone: { color: COLORS.muted, fontSize: 14 },
  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#F1F4F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetInfo: {
    backgroundColor: '#F6F9FC',
    borderRadius: 18,
    padding: 16,
    marginTop: 18,
    gap: 14,
  },
  sheetInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetInfoText: { color: COLORS.ink, fontSize: 15.5, fontWeight: '600', flex: 1 },
  sheetActions: { flexDirection: 'row', gap: 12, marginTop: 18 },
  sheetActionWrap: { flex: 1 },
  sheetBtn: { height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sheetBtnGhost: { backgroundColor: COLORS.dangerBg },
  sheetBtnPrimary: { backgroundColor: COLORS.primary },
  sheetBtnText: { fontSize: 15.5, fontWeight: '800' },

  // Toast
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: COLORS.ink,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 10,
  },
  toastText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  // Bottom navbar (ClinicHome'dagi bilan bir xil)
  navbar: {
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
  tabItem: { flex: 1, minWidth: 0 },
  tabContent: {
    minHeight: 52,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  tabText: { color: '#7B7B86', fontSize: 7, fontWeight: '600' },
  tabTextActive: { color: COLORS.teal, fontWeight: '800' },
});