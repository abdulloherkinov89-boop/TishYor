import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, Animated, Easing, Modal, Pressable,
  RefreshControl, ScrollView, StatusBar, StyleSheet, Text,
  TextInput, View, useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  Briefcase, CalendarCheck, CalendarDays, ChevronRight, Check,
  Clock, Home, Phone, Plus, Search, Stethoscope, User, X,
} from 'lucide-react-native';
import { apiFetch } from '../../utils/api';

// COLORS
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

const MOCK_APPOINTMENTS = [
  {
    id: '1',
    patient: 'Madina Karimova',
    phone: '+998 90 123 45 67',
    service: 'Professional tish tozalash',
    when: 'Bugun, 14:30',
    date: '3-dekabr, 2026',
    time: '14:30',
    price: 250000,
    note: 'Tushlikdan keyin kelishim qulay.',
    status: 'new',
    doctor: null,
  },
  { id: '2', patient: 'Azizbek Rasulov', phone: '+998 93 456 78 90', service: 'Kariesni davolash', when: 'Bugun, 15:00', status: 'new' },
  { id: '3', patient: 'Dilnoza Saidova', phone: '+998 91 234 56 78', service: 'Stomatolog maslahati', when: 'Ertaga, 09:30', status: 'new' },
  { id: '4', patient: 'Jasur Toshmatov', phone: '+998 97 765 43 21', service: 'Tish olish', when: 'Bugun, 11:00', status: 'confirmed' },
  { id: '5', patient: 'Nilufar Yusupova', phone: '+998 94 111 22 33', service: 'Breket o‘rnatish', when: 'Ertaga, 16:00', status: 'confirmed' },
  { id: '6', patient: 'Sardor Aliyev', phone: '+998 90 888 77 66', service: 'Tish oqartirish', when: 'Kecha, 10:00', status: 'done' },
  { id: '7', patient: 'Malika Qodirova', phone: '+998 99 555 44 33', service: 'Plomba qo‘yish', when: 'Kecha, 13:30', status: 'cancelled' },
];

const DOCTORS = [
  { id: '1', name: 'Dr. Sardor Aliyev', role: 'Terapevt', initials: 'SA', color: '#DCE9F3', available: '14:30 da bo‘sh' },
  { id: '2', name: 'Dr. Malika Usmonova', role: 'Terapevt', initials: 'MU', color: '#E5F0E8', available: '14:30 da bo‘sh' },
  { id: '3', name: 'Dr. Jasur Akbarov', role: 'Terapevt', initials: 'JA', color: '#F2E8DF', available: '15:30 dan bo‘sh' },
];

const normalizePhone = s => String(s || '').replace(/[^\d]/g, '');

function mapAppointment(a, i) {
  const statusMap = { pending: 'new', new: 'new', approved: 'confirmed', confirmed: 'confirmed', completed: 'done', done: 'done', cancelled: 'cancelled' };
  return {
    id: String(a?.id ?? i),
    service_id: a?.service_id ?? null,
    patient: String(a?.patient_name || a?.patient || a?.name || 'Noma’lum bemor'),
    phone: String(a?.patient_phone || a?.phone || a?.telefon || ''),
    service: String(a?.service_name || a?.service || 'Xizmat ko‘rsatilmagan'),
    when: String(a?.when || (a?.date && a?.time ? `${a.date}, ${a.time}` : '') || ''),
    date: String(a?.date || ''),
    time: String(a?.time_only || a?.time || a?.appointment_time || ''),
    price: Number(a?.price ?? a?.total_price ?? a?.amount ?? 0),
    note: String(a?.note || a?.comment || a?.patient_note || ''),
    doctor: a?.doctor_name || a?.doctor || null,
    doctor_id: a?.doctor_id ?? null,
    status: statusMap[a?.status] || 'new',
  };
}

// ANIMATION
function FadeInUp({ delay = 0, style, children }) {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.()).then(reduce => {
      if (cancelled) return;
      if (reduce) return v.setValue(1);
      Animated.timing(v, {
        toValue: 1,
        duration: 420,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
    return () => { cancelled = true; };
  }, [v, delay]);

  return (
    <Animated.View style={[
      style,
      {
        opacity: v,
        transform: [{ translateY: v.interpolate({
          inputRange: [0, 1], outputRange: [16, 0],
        }) }],
      },
    ]}>
      {children}
    </Animated.View>
  );
}

function PressableScale({ onPress, style, children, wrapperStyle, to = 0.97 }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = value => Animated.spring(scale, {
    toValue: value, useNativeDriver: true, speed: 50, bounciness: 6,
  }).start();

  return (
    <Animated.View style={[wrapperStyle, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => animate(to)}
        onPressOut={() => animate(1)}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function ToothIcon({ size = 20, color = COLORS.primary }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7.5 3C5.2 3 3.5 4.9 3.5 7.1c0 1.7.6 3 1.2 4.6.6 1.7.9 4.7 1.7 7.2.4 1.2 1.8 1.2 2.2.1.5-1.5.8-3.2 1.4-4 .4-.5 1.6-.5 2 0 .6.8.9 2.5 1.4 4 .4 1.1 1.8 1.1 2.2-.1.8-2.5 1.1-5.5 1.7-7.2.6-1.6 1.2-2.9 1.2-4.6C20.5 4.9 18.8 3 16.5 3c-1.7 0-2.8.9-4.5.9S9.2 3 7.5 3z"
        stroke={color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round"
      />
    </Svg>
  );
}

// STATUS
function StatusBadge({ status }) {
  const st = STATUS_STYLE[status] || STATUS_STYLE.new;
  return (
    <View style={[styles.badge, { backgroundColor: st.bg }]}>
      <Text style={[styles.badgeText, { color: st.fg }]}>{st.label}</Text>
    </View>
  );
}

// FILTER
function SegmentedFilter({ value, onChange }) {
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const segW = Math.max((w - 8) / FILTERS.length, 0);
  const index = FILTERS.findIndex(f => f.key === value);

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
    <View style={styles.segmented} onLayout={e => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.segmentIndicator, {
            width: segW,
            transform: [{ translateX: x }],
          }]}
        />
      )}
      {FILTERS.map(f => {
        const active = f.key === value;
        return (
          <Pressable key={f.key} style={styles.segmentItem} onPress={() => onChange(f.key)}>
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}
              numberOfLines={1} adjustsFontSizeToFit>
              {f.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// APPOINTMENT CARD
function AppointmentCard({ item, index, onPress }) {
  return (
    <FadeInUp delay={Math.min(index, 6) * 70} style={styles.cardWrap}>
      <PressableScale onPress={() => onPress(item)} style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.patientName} numberOfLines={1}>{item.patient}</Text>
          <StatusBadge status={item.status} />
        </View>
        <Text style={styles.patientPhone}>{item.phone || '—'}</Text>
        <View style={styles.divider} />
        <View style={styles.serviceRow}>
          <ToothIcon />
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
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <CalendarCheck size={28} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>
        {query ? 'Hech narsa topilmadi' : 'Hozircha qabullar yo‘q'}
      </Text>
      <Text style={styles.emptyText}>
        {query ? 'Boshqa ism yoki raqam bilan urinib ko‘ring.' : 'Yangi qabullar shu yerda ko‘rinadi.'}
      </Text>
    </View>
  );
}

// DOCTOR PICKER
function DoctorSheet({ visible, item, currentDoctor, doctors = DOCTORS, onClose, onConfirm }) {
  const [chosen, setChosen] = useState(currentDoctor || doctors[0] || null);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setChosen(currentDoctor || doctors[0] || null);
      Animated.spring(progress, {
        toValue: 1, useNativeDriver: true, speed: 14, bounciness: 4,
      }).start();
    } else {
      progress.setValue(0);
    }
  }, [visible, currentDoctor, progress]);

  if (!visible) return null;

  const translateY = progress.interpolate({
    inputRange: [0, 1], outputRange: [500, 0],
  });

  return (
    <Modal transparent visible={visible} animationType="none"
      onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.doctorModalRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
          <View style={styles.doctorBackdrop} />
        </Pressable>

        <Animated.View style={[
          styles.doctorSheet,
          { transform: [{ translateY }] },
        ]}>
          <View style={styles.sheetHandle} />
          <Text style={styles.doctorSheetTitle}>Shifokorni tanlash</Text>
          <Text style={styles.doctorSheetSubtitle}>
            {item?.service || 'Xizmat'} · {item?.when || 'Bugun, 14:30'}
          </Text>

          {doctors.filter(d => d.service_id == null || String(d.service_id) === String(item?.service_id)).map(doctor => {
            const active = String(chosen?.id) === String(doctor.id);
            return (
              <Pressable
                key={doctor.id}
                onPress={() => setChosen(doctor)}
                style={[
                  styles.doctorOption,
                  active && styles.doctorOptionActive,
                ]}
              >
                <View style={[styles.doctorAvatar, { backgroundColor: doctor.color || '#DCE9F3' }]}> 
                  <Text style={styles.doctorAvatarText}>{doctor.initials || String(doctor.name || '?').split(' ').map(n => n[0]).join('').slice(0, 2)}</Text>
                </View>

                <View style={styles.doctorDetails}>
                  <Text style={styles.doctorName}>{doctor.name}</Text>
                  <Text style={styles.doctorRole}>{doctor.specialty || doctor.role || 'Shifokor'}</Text>
                  <Text style={styles.doctorAvailability}>{doctor.available || 'Tanlash uchun mavjud'}</Text>
                </View>

                {active
                  ? <Check size={20} color={COLORS.primary} strokeWidth={2.5} />
                  : <Plus size={20} color={COLORS.muted} />}
              </Pressable>
            );
          })}

          {doctors.filter(d => d.service_id == null || String(d.service_id) === String(item?.service_id)).length === 0 && (
            <Text style={styles.doctorSheetSubtitle}>Bu xizmatga mos shifokor topilmadi.</Text>
          )}

          <Pressable
            style={styles.doctorConfirm}
            disabled={!chosen}
            onPress={() => onConfirm(chosen)}
          >
            <Check size={18} color="#FFFFFF" />
            <Text style={styles.doctorConfirmText}>Biriktirish</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

// APPOINTMENT DETAILS
function DetailSheet({ item, doctors = [], onClose, onChangeStatus, onAssignDoctor }) {
  const [doctorVisible, setDoctorVisible] = useState(false);
  const insets = useSafeAreaInsets();

  if (!item) return null;

  const status = STATUS_STYLE[item.status] || STATUS_STYLE.new;
  const price = Number(item.price || 250000).toLocaleString('uz-UZ').replace(/,/g, ' ');
  const doctor = item.doctor || null;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.detailScreen, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.detailHeader}>
          <Pressable onPress={onClose} hitSlop={12}>
            <ChevronRight size={23} color={COLORS.ink}
              style={{ transform: [{ rotate: '180deg' }] }} />
          </Pressable>
          <Text style={styles.detailHeaderTitle}>Qabul tafsilotlari</Text>
        </View>

        <ScrollView showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.detailContent}>

          <View style={styles.detailMetaRow}>
            <Text style={styles.detailCode}>
              Qabul #TY-{String(item.id).padStart(4, '0')}
            </Text>
            <View style={[styles.detailStatus, { backgroundColor: status.bg }]}>
              <Text style={[styles.detailStatusText, { color: status.fg }]}>
                {item.status === 'new' ? 'Yangi so‘rov' : status.label}
              </Text>
            </View>
          </View>

          {/* BEMOR MA'LUMOTLARI */}
          <View style={styles.detailCard}>
            <Text style={styles.detailCardTitle}>Bemor ma’lumotlari</Text>

            <View style={styles.detailInfoRow}>
              <User size={19} color={COLORS.primary} />
              <View style={styles.detailInfoTextWrap}>
                <Text style={styles.detailLabel}>Ism va familiya</Text>
                <Text style={styles.detailValue}>{item.patient}</Text>
              </View>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailInfoRow}>
              <Phone size={19} color={COLORS.primary} />
              <View style={styles.detailInfoTextWrap}>
                <Text style={styles.detailLabel}>Telefon raqami</Text>
                <Text style={styles.detailValue}>{item.phone || '—'}</Text>
              </View>
            </View>
          </View>

          {/* QABUL MA'LUMOTLARI */}
          <View style={styles.detailCard}>
            <Text style={styles.detailCardTitle}>Qabul ma’lumotlari</Text>

            <View style={styles.detailInfoRow}>
              <ToothIcon size={19} />
              <View style={styles.detailInfoTextWrap}>
                <Text style={styles.detailLabel}>Xizmat</Text>
                <Text style={styles.detailValue}>{item.service}</Text>
              </View>
            </View>

            <View style={styles.detailDateTimeRow}>
              <View style={styles.detailInfoRow}>
                <CalendarDays size={18} color={COLORS.primary} />
                <View style={styles.detailInfoTextWrap}>
                  <Text style={styles.detailLabel}>Sana</Text>
                  <Text style={styles.detailValue}>
                    {item.date || item.when?.split(',')[0] || '3-dekabr, 2026'}
                  </Text>
                </View>
              </View>

              <View style={styles.detailInfoRow}>
                <Clock size={18} color={COLORS.primary} />
                <View style={styles.detailInfoTextWrap}>
                  <Text style={styles.detailLabel}>Vaqt</Text>
                  <Text style={styles.detailValue}>
                    {item.time || item.when?.split(',')[1]?.trim() || '14:30'}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailPriceRow}>
              <Text style={styles.detailLabel}>Jami narx</Text>
              <Text style={styles.detailPrice}>{price} so‘m</Text>
            </View>
          </View>

          {/* BEMOR IZOHI */}
          <View style={styles.detailNote}>
            <Text style={styles.detailLabel}>Bemor izohi</Text>
            <Text style={styles.detailNoteText}>
              «{item.note || 'Izoh qoldirilmagan'}»
            </Text>
          </View>

          {/* SHIFOKOR HOLATI */}
          <View style={[
            styles.doctorStatusBanner,
            doctor && styles.doctorAssignedBanner,
          ]}>
            <Clock size={16} color={doctor ? COLORS.success : COLORS.warning} />
            <Text style={[
              styles.doctorStatusText,
              doctor && { color: COLORS.success },
            ]}>
              {doctor
                ? `${typeof doctor === 'string' ? doctor : doctor.name} biriktirilgan`
                : 'Shifokor biriktirilishi kutilmoqda'}
            </Text>
          </View>
        </ScrollView>

        {/* PASTKI TUGMALAR */}
        <View style={[
          styles.detailActions,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}>
          {item.status === 'new' ? (
            <Pressable
              style={[styles.detailActionButton, styles.detailRejectButton]}
              onPress={() => onChangeStatus(item.id, 'cancelled', 'Qabul rad etildi')}
            >
              <Text style={[styles.detailActionText, { color: COLORS.danger }]}>
                Rad etish
              </Text>
            </Pressable>
          ) : (
            <Pressable
              style={[styles.detailActionButton, styles.detailRejectButton]}
              onPress={onClose}
            >
              <Text style={[styles.detailActionText, { color: COLORS.muted }]}>
                Yopish
              </Text>
            </Pressable>
          )}

          <Pressable
            style={[styles.detailActionButton, styles.detailAssignButton]}
            onPress={() => setDoctorVisible(true)}
          >
            <Text style={styles.detailActionText}>
              {doctor ? 'Shifokorni o‘zgartirish' : 'Shifokor biriktirish'}
            </Text>
          </Pressable>
        </View>

        <DoctorSheet
          visible={doctorVisible}
          item={item}
          doctors={doctors}
          currentDoctor={typeof doctor === 'object' ? doctor : null}
          onClose={() => setDoctorVisible(false)}
          onConfirm={selectedDoctor => {
            onAssignDoctor(item.id, selectedDoctor);
            setDoctorVisible(false);
          }}
        />
      </View>
    </Modal>
  );
}

// TOAST
function Toast({ message, topOffset }) {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    v.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.delay(1600),
      Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [message, v]);

  if (!message) return null;

  return (
    <Animated.View pointerEvents="none" style={[
      styles.toast,
      {
        top: topOffset,
        opacity: v,
        transform: [{ translateY: v.interpolate({
          inputRange: [0, 1], outputRange: [-14, 0],
        }) }],
      },
    ]}>
      <Text style={styles.toastText}>{message}</Text>
    </Animated.View>
  );
}

// NAVBAR
function BottomTab({ icon: Icon, label, active, onPress }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = value => Animated.spring(scale, {
    toValue: value, useNativeDriver: true, speed: 45, bounciness: 5,
  }).start();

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

// MAIN SCREEN
export default function Qabullar({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const contentMaxWidth = width >= 760 ? 820 : 680;

  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [filter, setFilter] = useState('new');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selected, setSelected] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState('');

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

  const loadAppointments = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [appointmentsRes, doctorsRes] = await Promise.all([
        apiFetch('/appointments/clinic/me'),
        apiFetch('/clinics/doctors/me'),
      ]);

      if (appointmentsRes?.ok) {
        const data = await appointmentsRes.json();
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.appointments) ? data.appointments : [];
        setAppointments(list.map(mapAppointment));
      }

      if (doctorsRes?.ok) {
        const doctorData = await doctorsRes.json();
        const doctorList = Array.isArray(doctorData)
          ? doctorData
          : Array.isArray(doctorData?.doctors) ? doctorData.doctors : [];
        setDoctors(doctorList.map(d => ({
          id: String(d.id),
          name: d.name,
          specialty: d.specialty,
          experience: d.experience,
          service_id: d.service_id,
          initials: String(d.name || '?').split(' ').map(n => n[0]).join('').slice(0, 2),
          color: '#DCE9F3',
          available: 'Tanlash uchun mavjud',
        })));
      }

      // Bir necha soniya oralig'ida yangi so'rovlarni avtomatik yangilash
      setAppointments(prev => prev);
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
    appointments.forEach(a => { c[a.status] = (c[a.status] || 0) + 1; });
    return c;
  }, [appointments]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = normalizePhone(q);

    return appointments.filter(a => {
      if (a.status !== filter) return false;
      if (!q) return true;
      const byName = a.patient.toLowerCase().includes(q);
      const byPhone = qDigits.length > 0 && normalizePhone(a.phone).includes(qDigits);
      return byName || byPhone;
    });
  }, [appointments, filter, query]);

  const currentFilter = FILTERS.find(f => f.key === filter) || FILTERS[0];

  const changeStatus = async (id, status, message) => {
    try {
      const res = await apiFetch(`/appointments/clinic/me/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res?.ok) throw new Error('Holat serverda yangilanmadi');
      await loadAppointments();
      setSelected(null);
      setToast('');
      setTimeout(() => setToast(message), 30);
    } catch (error) {
      Alert.alert('Xatolik', error?.message || 'Qabul holatini yangilab bo‘lmadi');
    }
  };

  const assignDoctor = async (id, doctor) => {
    try {
      const res = await apiFetch(`/appointments/clinic/me/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ doctor_id: Number(doctor.id), status: 'confirmed' }),
      });
      if (!res?.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.detail || 'Shifokorni biriktirib bo‘lmadi');
      }

      await loadAppointments();
      setSelected(prev => prev?.id === id
        ? { ...prev, doctor: doctor.name, doctor_id: doctor.id, status: 'confirmed' }
        : prev
      );
      setToast('Shifokor biriktirildi va qabul tasdiqlandi');
    } catch (error) {
      Alert.alert('Xatolik', error?.message || 'Shifokorni biriktirib bo‘lmadi');
    }
  };

  const handleAdd = () => {
    const names = navigation?.getState?.()?.routeNames ?? [];
    if (names.includes('AddAppointment')) {
      navigation.navigate('AddAppointment');
    } else {
      Alert.alert('Qabul qo‘shish', 'Bu bo‘lim tez orada qo‘shiladi.');
    }
  };

  const handleTabPress = tab => {
    if (tab === 'Qabullar') return;

    const names = navigation?.getState?.()?.routeNames ?? [];
    const home = ['ClinicHome', 'Home'].find(n => names.includes(n));

    if (tab === 'Xizmat') {
      navigation.navigate('XizmatQosh');
      return;
    }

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
        <FadeInUp style={styles.header}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.title}>Qabullar</Text>
            <Text style={styles.subtitle}>Qabul so‘rovlarini boshqaring</Text>
          </View>
          <PressableScale onPress={handleAdd} style={styles.addButton} to={0.9}>
            <Plus size={24} color="#FFFFFF" strokeWidth={2.4} />
          </PressableScale>
        </FadeInUp>

        <FadeInUp delay={70}>
          <SegmentedFilter value={filter} onChange={setFilter} />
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

        <View key={`${filter}-${query ? 'q' : 'all'}`}>
          {list.length === 0
            ? <EmptyState query={query.trim()} />
            : list.map((item, i) => (
              <AppointmentCard
                key={item.id}
                item={item}
                index={i}
                onPress={setSelected}
              />
            ))}
        </View>
      </ScrollView>

      {/* NAVBAR — ASL NAVIGATSIYA SAQLANGAN */}
      <View
        style={[styles.navbar, { bottom: Math.max(insets.bottom, 8) }]}
        onLayout={e => setNavWidth(e.nativeEvent.layout.width)}
      >
        {navWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.tabIndicator,
              { width: tabWidth, transform: [{ translateX: indicatorX }] },
            ]}
          />
        )}

        <BottomTab icon={Home} label="Bosh sahifa"
          active={activeNav === 'Bosh'}
          onPress={() => handleTabPress('Bosh')} />

        <BottomTab icon={CalendarCheck} label="Qabullar"
          active={activeNav === 'Qabullar'}
          onPress={() => handleTabPress('Qabullar')} />

        <BottomTab icon={Stethoscope} label="Shifokorlar"
          active={activeNav === 'Shifokor'}
          onPress={() => handleTabPress('Shifokor')} />

        <BottomTab icon={Briefcase} label="Xizmatlar"
          active={activeNav === 'Xizmat'}
          onPress={() => handleTabPress('Xizmat')} />

        <BottomTab icon={User} label="Profil"
          active={activeNav === 'Profil'}
          onPress={() => handleTabPress('Profil')} />
      </View>

      <DetailSheet
        item={selected}
        doctors={doctors}
        onClose={() => setSelected(null)}
        onChangeStatus={changeStatus}
        onAssignDoctor={assignDoctor}
      />

      <Toast message={toast} topOffset={Math.max(insets.top, 12) + 8} />
    </View>
  );
}

// STYLES
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: 20 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  title: { color: COLORS.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: COLORS.muted, fontSize: 14, marginTop: 4 },
  addButton: {
    width: 52, height: 52, borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3, shadowRadius: 10, elevation: 5,
  },

  segmented: {
    flexDirection: 'row', backgroundColor: '#E4ECF9',
    borderRadius: 18, padding: 4, marginBottom: 14,
  },
  segmentIndicator: {
    position: 'absolute', left: 4, top: 4, bottom: 4,
    borderRadius: 14, backgroundColor: COLORS.surface,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 5, elevation: 2,
  },
  segmentItem: {
    flex: 1, height: 42, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 4,
  },
  segmentText: { color: COLORS.muted, fontSize: 12.5, fontWeight: '600' },
  segmentTextActive: { color: COLORS.primary, fontWeight: '800' },

  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.surface, borderRadius: 16,
    borderWidth: 1.5, borderColor: COLORS.line,
    paddingHorizontal: 14, height: 52, marginBottom: 20,
  },
  searchBoxFocused: { borderColor: COLORS.primary },
  searchInput: { flex: 1, color: COLORS.ink, fontSize: 14.5, paddingVertical: 0 },

  sectionHeading: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 12,
  },
  sectionTitle: { color: COLORS.ink, fontSize: 18, fontWeight: '800' },
  sectionCount: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },

  cardWrap: { marginBottom: 14 },
  card: {
    backgroundColor: COLORS.surface, borderRadius: 22,
    paddingHorizontal: 18, paddingVertical: 16,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05, shadowRadius: 9, elevation: 1,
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

  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyIcon: {
    width: 64, height: 64, borderRadius: 20,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  emptyTitle: { color: COLORS.ink, fontSize: 17, fontWeight: '800' },
  emptyText: { color: COLORS.muted, fontSize: 14, marginTop: 6, textAlign: 'center' },

  // DETAIL SCREEN
  detailScreen: { flex: 1, backgroundColor: '#F3F6FA' },
  detailHeader: {
    height: 58, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 17, gap: 12,
  },
  detailHeaderTitle: { color: COLORS.ink, fontSize: 18, fontWeight: '800' },
  detailContent: { paddingHorizontal: 17, paddingTop: 18, paddingBottom: 20 },
  detailMetaRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 12,
  },
  detailCode: { color: '#718197', fontSize: 11.5 },
  detailStatus: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  detailStatusText: { fontSize: 10.5, fontWeight: '700' },
  detailCard: {
    backgroundColor: '#FFFFFF', borderRadius: 16,
    padding: 14, marginBottom: 12,
    shadowColor: '#14243A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.035, shadowRadius: 8, elevation: 1,
  },
  detailCardTitle: { color: '#172A43', fontSize: 13, fontWeight: '800', marginBottom: 13 },
  detailInfoRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: 10, flex: 1, minWidth: 0,
  },
  detailInfoTextWrap: { flex: 1, minWidth: 0 },
  detailLabel: { color: '#7B8CA2', fontSize: 10.5, marginBottom: 3 },
  detailValue: { color: '#172A43', fontSize: 12, fontWeight: '500' },
  detailDivider: { height: 1, backgroundColor: '#EAF0F5', marginVertical: 12 },
  detailDateTimeRow: { flexDirection: 'row', gap: 8, marginTop: 17, marginBottom: 14 },
  detailPriceRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  detailPrice: { color: COLORS.primary, fontSize: 16, fontWeight: '900' },
  detailNote: {
    backgroundColor: '#EAF1FA', borderRadius: 13,
    padding: 13, marginBottom: 12,
  },
  detailNoteText: { color: '#263B56', fontSize: 11.5, marginTop: 5, lineHeight: 18 },
  doctorStatusBanner: {
    backgroundColor: '#FFF3D9', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 11,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  doctorAssignedBanner: { backgroundColor: '#E5F6ED' },
  doctorStatusText: { color: COLORS.warning, fontSize: 10.5, fontWeight: '600' },

  detailActions: {
    flexDirection: 'row', gap: 8, paddingHorizontal: 17,
    paddingTop: 9, backgroundColor: '#FFFFFF',
    borderTopWidth: 1, borderTopColor: '#EEF1F5',
  },
  detailActionButton: {
    height: 48, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  detailRejectButton: { flex: 0.75, backgroundColor: '#FFF0F0' },
  detailAssignButton: { flex: 1.65, backgroundColor: COLORS.primary },
  detailActionText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },

  // DOCTOR BOTTOM SHEET
  doctorModalRoot: { flex: 1, justifyContent: 'flex-end' },
  doctorBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,29,48,0.38)',
  },
  doctorSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 17,
    paddingTop: 10,
    paddingBottom: 32,
  },
  sheetHandle: {
    alignSelf: 'center', width: 44, height: 5,
    borderRadius: 3, backgroundColor: '#D5DEE5', marginBottom: 16,
  },
  doctorSheetTitle: { color: '#172A43', fontSize: 17, fontWeight: '900' },
  doctorSheetSubtitle: { color: '#8090A5', fontSize: 10.5, marginTop: 12, marginBottom: 13 },
  doctorOption: {
    minHeight: 61, borderWidth: 1, borderColor: '#E6EDF4',
    borderRadius: 12, paddingHorizontal: 9, paddingVertical: 8,
    flexDirection: 'row', alignItems: 'center',
    gap: 10, marginBottom: 10,
  },
  doctorOptionActive: { borderColor: '#4778FF', backgroundColor: '#EDF2FF' },
  doctorAvatar: {
    width: 37, height: 37, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  doctorAvatarText: { color: '#38516B', fontSize: 11, fontWeight: '900' },
  doctorDetails: { flex: 1 },
  doctorName: { color: '#20334C', fontSize: 11.5, fontWeight: '800' },
  doctorRole: { color: '#8190A3', fontSize: 9.5, marginTop: 3 },
  doctorAvailability: { color: '#15966D', fontSize: 9, marginTop: 3 },
  doctorBusy: { color: '#D28A26' },
  doctorConfirm: {
    height: 42, borderRadius: 10, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: 7, marginTop: 1,
  },
  doctorConfirmText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },

  toast: {
    position: 'absolute', alignSelf: 'center',
    backgroundColor: COLORS.ink, paddingHorizontal: 18,
    paddingVertical: 12, borderRadius: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 10, elevation: 10,
  },
  toastText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  // NAVBAR — O'ZGARTIRILMAGAN
  navbar: {
    position: 'absolute', left: 14, right: 14,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)',
    padding: 5, borderRadius: 25,
    shadowColor: '#1F2937',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.12, shadowRadius: 12, elevation: 8,
  },
  tabIndicator: {
    position: 'absolute', left: 6, top: 6,
    height: 52, borderRadius: 19,
    backgroundColor: 'rgba(0,131,202,0.12)',
  },
  tabItem: { flex: 1, minWidth: 0 },
  tabContent: {
    minHeight: 52, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
    gap: 3, paddingHorizontal: 2,
  },
  tabText: { color: '#7B7B86', fontSize: 7, fontWeight: '600' },
  tabTextActive: { color: COLORS.teal, fontWeight: '800' },
});