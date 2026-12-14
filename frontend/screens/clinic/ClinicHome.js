import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  ActivityIndicator,
  Easing,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowUpRight,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Home,
  Plus,
  Stethoscope,
  User,
  Users,
} from 'lucide-react-native';
import ClinicDetailModal from './ClinicDetailModal';
import DoctorsModal from './DoctorsModal';
import ProfileModal from './ProfileModal';
import ClinicProfile from './ClinicProfile';
import { apiFetch } from '../../utils/api';

// ---------------------------------------------------------------------------
// Constants & Styling
// ---------------------------------------------------------------------------
const COLORS = {
  background: '#F2F6F8',
  surface: '#FFFFFF',
  ink: '#0C1F2C',
  inkSoft: '#17303F',
  muted: '#5F7280',
  line: '#E1E9EE',
  teal: '#0083CA',
  primary: '#2862ED', // Figma dizayndagi asosiy ko'k
  primarySoft: '#EAF0FF',
  tealSoft: '#E0F2FE',
  mint: '#7DD3FC',
  white: '#FFFFFF',
  success: '#0E8F5A',
  successBg: '#E3F5EC',
  warning: '#B4690E',
  warningBg: '#FBEFD5',
  danger: '#C8342B',
  dangerBg: '#FCE7E5',
  skeletonBase: '#D0E3E7',
  skeletonHighlight: '#E8F3F5',
};

const TONES = {
  teal: { bg: '#E4EDFF', fg: '#2862ED' },
  indigo: { bg: '#E4E8FB', fg: '#4452C8' },
  amber: { bg: '#FBEFD5', fg: '#B4690E' },
  rose: { bg: '#FBE4EA', fg: '#B8325A' },
};

const WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];

const TAB_KEYS = ['Bosh', 'Qabullar', 'Shifokor', 'Xizmat', 'Profil'];

function formatShortDate() {
  const d = new Date();
  return `${d.getDate()}-${MONTHS[d.getMonth()]}, ${WEEKDAYS[d.getDay()].toLowerCase()}`;
}

function formatIncome(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  if (amount >= 1000000) return `${(amount / 1000000).toFixed(1).replace('.', ',')} mln`;
  return `${amount.toLocaleString('uz-UZ')} so'm`;
}

const padCount = (n) => String(n).padStart(2, '0');

// Backend'dan kelgan egasining ism-familiyasini turli maydon nomlaridan yig'adi
function getOwnerName(c) {
  if (!c) return '';
  const first = c.first_name || c.ism || c.owner_first_name || '';
  const last = c.last_name || c.familya || c.owner_last_name || '';
  const full = `${first} ${last}`.trim();
  return full || c.owner_name || c.full_name || c.fullname || '';
}

// ---------------------------------------------------------------------------
// Animation helpers
// ---------------------------------------------------------------------------

// Ketma-ket (stagger) paydo bo'lish animatsiyasi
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
        duration: 450,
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
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [distance, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// Bosilganda kichrayib qaytadigan tugma
function PressableScale({ onPress, style, wrapperStyle, to = 0.94, children }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animateTo = (toValue) =>
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 50,
      bounciness: 6,
    }).start();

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

// Raqamni 0 dan maqsadgacha sanab chiqadigan matn
function CountUpText({ value, style, format = String, duration = 900, delay = 0 }) {
  const isNum =
    value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  const target = isNum ? Number(value) : 0;
  const anim = useRef(new Animated.Value(0)).current;
  const [text, setText] = useState(isNum ? format(0) : '—');

  useEffect(() => {
    if (!isNum) {
      setText('—');
      return undefined;
    }
    let cancelled = false;
    let timing;
    let listenerId;
    AccessibilityInfo.isReduceMotionEnabled?.().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        setText(format(target));
        return;
      }
      anim.setValue(0);
      listenerId = anim.addListener(({ value: v }) => setText(format(Math.round(v))));
      timing = Animated.timing(anim, {
        toValue: target,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      });
      timing.start(() => setText(format(target)));
    });
    return () => {
      cancelled = true;
      timing?.stop();
      if (listenerId) anim.removeListener(listenerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, isNum]);

  return <Text style={style} numberOfLines={1}>{text}</Text>;
}

// Haftalik grafik ustuni: pastdan o'sib chiqadi
function AnimatedBar({ percent, active, delay = 0 }) {
  const h = useRef(new Animated.Value(0)).current;
  const heightPct = h.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', `${percent}%`],
  });

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled?.().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        h.setValue(1);
        return;
      }
      Animated.timing(h, {
        toValue: 1,
        duration: 650,
        delay,
        easing: Easing.out(Easing.back(1.3)),
        useNativeDriver: false,
      }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [h, delay]);

  return (
    <Animated.View style={[styles.weekdayBar, { height: heightPct }, active && styles.weekdayBarActive]} />
  );
}

// ---------------------------------------------------------------------------
// Dashboard components
// ---------------------------------------------------------------------------
function DashboardStatCard({ icon: Icon, label, value, format, caption, tone, delay = 0 }) {
  const palette = TONES[tone] || TONES.teal;
  return (
    <FadeInUp delay={delay} style={styles.dashboardStatCard}>
      <View style={styles.statCardHeading}>
        <View style={[styles.dashboardStatIcon, { backgroundColor: palette.bg }]}>
          <Icon size={16} color={palette.fg} strokeWidth={2.2} />
        </View>
        <Text style={styles.dashboardStatLabel} numberOfLines={1}>{label}</Text>
      </View>
      <CountUpText
        value={value}
        format={format}
        delay={delay + 200}
        style={styles.dashboardStatValue}
      />
      <Text style={styles.dashboardStatCaption} numberOfLines={1}>{caption}</Text>
    </FadeInUp>
  );
}

function DashboardTab({ icon: Icon, label, active, onPress }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (toValue) =>
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 45,
      bounciness: 5,
    }).start();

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

function WeeklyAppointmentsCard({ onPress }) {
  const todayIndex = (new Date().getDay() + 6) % 7;
  const days = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
  const heights = [41, 62, 56, 92, 50, 36, 21]; // foiz

  return (
    <FadeInUp delay={300} style={styles.weeklyCard}>
      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Haftalik qabullar</Text>
        <Pressable onPress={onPress} hitSlop={8}>
          <Text style={styles.sectionLink}>Bu hafta</Text>
        </Pressable>
      </View>
      <View style={styles.weeklyChart}>
        {days.map((day, index) => (
          <View key={day} style={styles.weekdayColumn}>
            <View style={styles.weekdayBarTrack}>
              <AnimatedBar
                percent={heights[index]}
                active={index === todayIndex}
                delay={450 + index * 70}
              />
            </View>
            <Text style={[styles.weekdayLabel, index === todayIndex && styles.weekdayLabelActive]}>
              {day}
            </Text>
          </View>
        ))}
      </View>
    </FadeInUp>
  );
}

// ---------------------------------------------------------------------------
// Skeleton Loading Component
// ---------------------------------------------------------------------------
function SkeletonScreen({ insets }) {
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [shimmerAnim]);

  const pulseOpacity = shimmerAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.55, 1, 0.55],
  });

  return (
    <Animated.View
      style={[styles.screen, { paddingTop: Math.max(insets.top, 12) + 8, opacity: pulseOpacity }]}
    >
      <StatusBar barStyle="light-content" backgroundColor={COLORS.teal} />
      <View style={styles.skeletonHeader}>
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <View style={[styles.logoFrame, styles.skelBlock]} />
            <View style={styles.brandCopy}>
              <View style={[styles.skelLineSm, { width: 70, marginBottom: 6 }]} />
              <View style={[styles.skelLineMd, { width: 130 }]} />
            </View>
          </View>
          <View style={styles.topActions}>
            <View style={[styles.iconButton, styles.skelBlock]} />
            <View style={[styles.iconButton, styles.skelBlock]} />
          </View>
        </View>

        <View style={[styles.skelLineSm, { width: 110, marginTop: 16, marginBottom: 8 }]} />
        <View style={[styles.skelLineLg, { width: 90, height: 50, marginBottom: 16 }]} />

        <View style={styles.skeletonStatsCard}>
          <View style={styles.skeletonStatItem} />
          <View style={styles.skeletonStatItem} />
          <View style={styles.skeletonStatItem} />
        </View>
      </View>

      <View style={{ paddingHorizontal: 18, marginTop: 44 }}>
        <ActivityIndicator size="large" color={COLORS.teal} style={{ marginBottom: 16 }} />
        <View style={[styles.skelLineSm, { width: 120, marginBottom: 12 }]} />
        <View style={styles.skeletonListSurface}>
          {[1, 2, 3, 4].map((_, i) => (
            <View key={i} style={styles.skeletonRow}>
              <View style={[styles.skelBlock, { width: 42, height: 42, borderRadius: 13, marginRight: 14 }]} />
              <View style={{ flex: 1 }}>
                <View style={[styles.skelLineMd, { width: '50%', marginBottom: 6 }]} />
                <View style={[styles.skelLineSm, { width: '80%' }]} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Main Screen Component
// ---------------------------------------------------------------------------
export default function ClinicHome({ navigation, route, onLogout }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const isWide = width >= 760;
  const contentMaxWidth = isWide ? 820 : 680;

  const [clinic, setClinic] = useState(route?.params?.clinic || null);
  const [loading, setLoading] = useState(!route?.params?.clinic);
  const [refreshing, setRefreshing] = useState(false);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [doctorsVisible, setDoctorsVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [doctors, setDoctors] = useState([]);
  const [clinicStats, setClinicStats] = useState({});
  const [activeNav, setActiveNav] = useState('Bosh');

  // Animated values
  const bellWiggle = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const dotPulse = useRef(new Animated.Value(0)).current;

  // Pastki menyudagi sirpanuvchi indikator
  const [navWidth, setNavWidth] = useState(0);
  const indicatorX = useRef(new Animated.Value(0)).current;
  const tabWidth = Math.max((navWidth - 12) / TAB_KEYS.length, 0);

  useEffect(() => {
    if (!navWidth) return;
    Animated.spring(indicatorX, {
      toValue: TAB_KEYS.indexOf(activeNav) * tabWidth,
      useNativeDriver: true,
      speed: 14,
      bounciness: 8,
    }).start();
  }, [activeNav, navWidth, tabWidth, indicatorX]);

  // Skeleton'dan asosiy ekranga o'tishda fade-in
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled?.().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        fadeAnim.setValue(1);
        return;
      }
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [loading, fadeAnim]);

  const wiggleBell = useCallback(() => {
    Animated.sequence([
      Animated.timing(bellWiggle, { toValue: 1, duration: 80, useNativeDriver: true }),
      Animated.timing(bellWiggle, { toValue: -1, duration: 80, useNativeDriver: true }),
      Animated.timing(bellWiggle, { toValue: 1, duration: 80, useNativeDriver: true }),
      Animated.timing(bellWiggle, { toValue: -1, duration: 80, useNativeDriver: true }),
      Animated.timing(bellWiggle, { toValue: 0, duration: 80, useNativeDriver: true }),
    ]).start();
  }, [bellWiggle]);

  // Doimiy animatsiyalar: qo'ng'iroq nuqtasi pulsatsiyasi va vaqti-vaqti bilan silkinish
  useEffect(() => {
    let cancelled = false;
    let dotLoop;
    let timer;
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.()).then((reduce) => {
      if (cancelled || reduce) return;
      dotLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(dotPulse, { toValue: 1, duration: 900, useNativeDriver: true }),
          Animated.timing(dotPulse, { toValue: 0, duration: 900, useNativeDriver: true }),
        ])
      );
      dotLoop.start();
      timer = setInterval(wiggleBell, 7000);
    });
    return () => {
      cancelled = true;
      dotLoop?.stop();
      if (timer) clearInterval(timer);
    };
  }, [dotPulse, wiggleBell]);

  // Boshlang'ichda AsyncStorage'dagi foydalanuvchini o'qish
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const storedUser = await AsyncStorage.getItem('user');
        if (storedUser && isMounted) {
          const parsed = JSON.parse(storedUser);
          if (parsed && (parsed.name || parsed.id)) {
            setClinic((prev) => prev || parsed);
          }
        }
      } catch (err) {
        console.warn('CLINIC_HOME: keshdagi userni o‘qishda xatolik:', err);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const loadDoctors = useCallback(async () => {
    try {
      console.log('CLINIC_HOME: loadDoctors so‘rovi boshlandi (/clinics/doctors/me)...');
      const res = await apiFetch('/clinics/doctors/me');
      console.log('CLINIC_HOME: loadDoctors status:', res?.status);
      if (res?.ok) {
        const data = await res.json();
        const doctorList = Array.isArray(data)
          ? data
          : Array.isArray(data?.doctors)
            ? data.doctors
            : [];
        console.log('CLINIC_HOME: yuklangan shifokorlar soni:', doctorList.length);
        setDoctors(
          doctorList
            .filter((d) => d && typeof d === 'object')
            .map((d) => ({
              id: String(d.id),
              name: String(d.name || ''),
              specialty: String(d.specialty || ''),
              experience: String(d.experience || ''),
              rating: d.rating ?? d.avg_rating ?? null,
              reviews: d.reviews_count ?? d.rating_count ?? d.reviews ?? 0,
              startTime: d.start_time ?? d.work_start ?? '',
              endTime: d.end_time ?? d.work_end ?? '',
              workDays: Array.isArray(d.work_days) ? d.work_days : [],
              isActive: d.is_active ?? d.active ?? true,
              photo: d.photo_url ?? d.avatar_url ?? d.image_url ?? null,
            }))
        );
      } else {
        const errPayload = await res.json().catch(() => ({}));
        console.warn('CLINIC_HOME: doktorlar yuklanmadi:', res?.status, errPayload);
      }
    } catch (error) {
      console.error('CLINIC_HOME: loadDoctors xatosi:', error?.message || error);
    }
  }, []);

  const fetchClinicData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      console.log('CLINIC_HOME: fetchClinicData chaqirilmoqda (/clinics/me)...');
      const response = await apiFetch('/clinics/me');
      console.log('CLINIC_HOME: /clinics/me status:', response?.status);
      if (response?.ok) {
        const data = await response.json();
        const clinicData = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
        console.log('CLINIC_HOME: klinika ma‘lumotlari olindi:', clinicData?.name);
        setClinic(clinicData);
        await AsyncStorage.setItem('user', JSON.stringify(clinicData));

        const statsResponse = await apiFetch('/clinics/me/stats');
        console.log('CLINIC_HOME: /clinics/me/stats status:', statsResponse?.status);
        const statsData = statsResponse?.ok ? await statsResponse.json() : {};
        const stats =
          statsData && typeof statsData === 'object' && !Array.isArray(statsData)
            ? statsData.stats && typeof statsData.stats === 'object'
              ? statsData.stats
              : statsData
            : {};
        console.log('CLINIC_HOME: statistika:', stats);
        setClinicStats(stats);
      } else {
        const errData = await response.json().catch(() => ({}));
        console.warn('CLINIC_HOME: klinika ma‘lumotlari olinmadi:', response?.status, errData);
      }
    } catch (error) {
      console.error('CLINIC_HOME: fetchClinicData xatosi:', error?.message || error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchClinicData();
      loadDoctors();
    }, [fetchClinicData, loadDoctors])
  );

  // Boshqa ekranlardan (masalan Qabullar) navbar orqali kelganda kerakli bo'limni ochish
  useEffect(() => {
    const target = route?.params?.openTab;
    if (!target) return;
    if (target === 'Shifokor') {
      setActiveNav('Shifokor');
      setDoctorsVisible(true);
    } else if (target === 'Profil') {
      setActiveNav('Profil');
      setProfileVisible(true);
    }
    navigation?.setParams?.({ openTab: undefined });
  }, [route?.params?.openTab, navigation]);

  const handleLogout = async () => {
    try {
      if (onLogout) {
        await onLogout();
      } else {
        await AsyncStorage.multiRemove(['token', 'user', 'role']);
      }
    } catch (error) {
      Alert.alert('Xatolik', 'Hisobdan chiqishda muammo yuz berdi.');
    }
  };

  const handleBellPress = () => {
    AccessibilityInfo.isReduceMotionEnabled?.().then((enabled) => {
      if (!enabled) wiggleBell();
    });
    openSection('Qabullar', 'Yangi qabullar');
  };

  const openSection = (routeName, title) => {
    const names = navigation?.getState?.()?.routeNames ?? [];
    if (names.includes(routeName)) {
      navigation.navigate(routeName);
    } else {
      Alert.alert(title, 'Bu bo‘lim tez orada qo‘shiladi.');
    }
  };

  if (loading) {
    return <SkeletonScreen insets={insets} />;
  }

  const clinicName = clinic?.name || clinic?.clinic_name || 'Klinika nomi ko‘rsatilmagan';
  const ownerName = getOwnerName(clinic) || 'administrator';
  const displayBrandName = getOwnerName(clinic) || clinicName;
  const todayAppointments =
    clinicStats.today_appointments
    ?? clinicStats.appointments_today
    ?? clinic?.today_appointments
    ?? 0;
  const newRequests =
    clinicStats.new_requests
    ?? clinicStats.pending_appointments
    ?? clinicStats.pending_count
    ?? clinic?.new_requests
    ?? 0;
  const monthlyIncome =
    clinicStats.monthly_income
    ?? clinicStats.month_income
    ?? clinicStats.monthly_revenue
    ?? clinic?.monthly_income;
  const latestAppointment =
    clinicStats.latest_appointment
    ?? clinicStats.latest_request
    ?? clinic?.latest_appointment;
  const appointmentName =
    latestAppointment && typeof latestAppointment === 'object'
      ? latestAppointment.patient_name || latestAppointment.patient || latestAppointment.name || 'Yangi qabul so‘rovi'
      : 'Hozircha yangi so‘rov yo‘q';
  const appointmentInfo =
    latestAppointment && typeof latestAppointment === 'object'
      ? [
          latestAppointment.service_name || latestAppointment.service,
          latestAppointment.time || latestAppointment.appointment_time,
        ]
          .filter(Boolean)
          .join(' · ') || 'Yangi qabul so‘rovi'
      : 'Yangi so‘rovlar shu yerda ko‘rinadi';
  const isClinicOpen = clinic?.is_open !== false;

  const handleTabPress = (tab) => {
    setActiveNav(tab);
    if (tab === 'Bosh') {
      setProfileVisible(false);
      setDoctorsVisible(false);
      return;
    }
    setProfileVisible(false);
    if (tab !== 'Shifokor') setDoctorsVisible(false);
    if (tab === 'Qabullar') {
      openSection('Qabullar', 'Qabullar');
    } else if (tab === 'Shifokor') {
      setDoctorsVisible(true);
    } else if (tab === 'Xizmat') {
      navigation.navigate('XizmatQosh');
    } else if (tab === 'Profil') {
      setProfileVisible(true);
    }
  };

  const bellRotate = bellWiggle.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-15deg', '15deg'],
  });

  return (
    <Animated.View style={[styles.screen, { opacity: fadeAnim }]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.dashboardContent,
          {
            maxWidth: contentMaxWidth,
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingBottom: 118 + Math.max(insets.bottom, 8),
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              fetchClinicData(true);
              loadDoctors();
            }}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <FadeInUp style={styles.dashboardTopBar} distance={-10}>
          <Pressable onPress={() => setDetailsVisible(true)} style={styles.dashboardBrand}>
            <View style={styles.dashboardLogo}>
              {clinic?.logo_url ? (
                <Image source={{ uri: clinic.logo_url }} style={styles.dashboardLogoImage} resizeMode="cover" />
              ) : (
                <Building2 size={24} color={COLORS.white} strokeWidth={2.3} />
              )}
            </View>
            <View style={styles.dashboardBrandCopy}>
              <Text style={styles.dashboardBrandTitle} numberOfLines={1}>{displayBrandName}</Text>
              <Text style={styles.dashboardBrandSubtitle}>Klinika paneli</Text>
            </View>
          </Pressable>
          <PressableScale onPress={handleBellPress} style={styles.dashboardBell}>
            <Animated.View style={{ transform: [{ rotate: bellRotate }] }}>
              <Bell size={22} color={COLORS.ink} />
            </Animated.View>
            {Number(newRequests) > 0 && (
              <Animated.View
                style={[
                  styles.dashboardBellDot,
                  {
                    opacity: dotPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }),
                    transform: [{ scale: dotPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.4] }) }],
                  },
                ]}
              />
            )}
          </PressableScale>
        </FadeInUp>

        <FadeInUp delay={80} style={styles.greetingRow}>
          <View style={styles.greetingCopy}>
            <Text style={styles.dashboardGreeting}>Xayrli tong, {ownerName}</Text>
            <Text style={styles.dashboardDate}>{formatShortDate()}</Text>
          </View>
          <View style={[styles.openPill, !isClinicOpen && styles.closedPill]}>
            <View style={[styles.openDot, !isClinicOpen && styles.closedDot]} />
            <Text style={[styles.openPillText, !isClinicOpen && styles.closedPillText]}>
              {isClinicOpen ? 'Klinika ochiq' : 'Klinika yopiq'}
            </Text>
          </View>
        </FadeInUp>

        <View style={styles.dashboardStatsGrid}>
          <View style={styles.statsRow}>
          <DashboardStatCard
            icon={CalendarDays}
            tone="teal"
            label="Bugungi qabullar"
            value={todayAppointments}
            format={padCount}
            caption="+4 ta kechagidan"
            delay={150}
          />
          <DashboardStatCard
            icon={Bell}
            tone="teal"
            label="Yangi so‘rovlar"
            value={newRequests}
            format={padCount}
            caption={Number(newRequests) > 0 ? 'Tasdiq kutilmoqda' : 'Yangi so‘rovlar yo‘q'}
            delay={210}
          />
          </View>
          <View style={styles.statsRow}>
          <DashboardStatCard
            icon={Users}
            tone="teal"
            label="Faol shifokorlar"
            value={doctors.length}
            format={padCount}
            caption={`${doctors.length} ta shifokordan`}
            delay={270}
          />
          <DashboardStatCard
            icon={ArrowUpRight}
            tone="teal"
            label="Oylik daromad"
            value={monthlyIncome}
            format={formatIncome}
            caption="shu oy"
            delay={330}
          />
          </View>
        </View>

        <WeeklyAppointmentsCard onPress={() => openSection('Qabullar', 'Qabullar')} />

        <FadeInUp delay={380} style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Yangi qabul so‘rovlari</Text>
          <Pressable onPress={() => openSection('Qabullar', 'Qabullar')} hitSlop={8}>
            <Text style={styles.sectionLink}>Barchasi</Text>
          </Pressable>
        </FadeInUp>

        <FadeInUp delay={430} style={styles.requestCard}>
          <View style={styles.requestCardCopy}>
            <Text style={styles.requestPatientName} numberOfLines={1}>{appointmentName}</Text>
            <Text style={styles.requestDetails} numberOfLines={1}>{appointmentInfo}</Text>
          </View>
          <Animated.View
            style={[
              styles.requestBadge,
              latestAppointment && styles.requestBadgeNew,
              latestAppointment && {
                transform: [
                  { scale: dotPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
                ],
              },
            ]}
          >
            <Text style={[styles.requestBadgeText, latestAppointment && styles.requestBadgeTextNew]}>
              {latestAppointment ? 'Yangi' : 'Bo‘sh'}
            </Text>
          </Animated.View>
        </FadeInUp>

        <FadeInUp delay={480} style={styles.quickActionsRow}>
          <PressableScale
            onPress={() => navigation.navigate('AddDoctor')}
            wrapperStyle={styles.quickActionWrapper}
            style={styles.quickActionButton}
          >
            <Plus size={20} color={COLORS.primary} strokeWidth={2.3} />
            <Text style={styles.quickActionText}>Doktor qo‘shish</Text>
          </PressableScale>
          <PressableScale
            onPress={() => navigation.navigate('XizmatQosh')}
            wrapperStyle={styles.quickActionWrapper}
            style={styles.quickActionButton}
          >
            <Plus size={20} color={COLORS.primary} strokeWidth={2.3} />
            <Text style={styles.quickActionText}>Xizmat qo‘shish</Text>
          </PressableScale>
        </FadeInUp>

        <FadeInUp delay={530}>
          <Pressable style={styles.doctorsLink} onPress={() => setDoctorsVisible(true)}>
            <Users size={19} color={COLORS.primary} strokeWidth={2.2} />
            <Text style={styles.doctorsLinkText}>Bemorlar ro‘yxati</Text>
            <ChevronRight size={20} color={COLORS.primary} />
          </Pressable>
        </FadeInUp>
      </ScrollView>

      <View
        style={[styles.dashboardNavbar, { bottom: Math.max(insets.bottom, 8) }]}
        onLayout={(e) => setNavWidth(e.nativeEvent.layout.width)}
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
        <DashboardTab icon={Home} label="Bosh sahifa" active={activeNav === 'Bosh'} onPress={() => handleTabPress('Bosh')} />
        <DashboardTab icon={CalendarCheck} label="Qabullar" active={activeNav === 'Qabullar'} onPress={() => handleTabPress('Qabullar')} />
        <DashboardTab icon={Stethoscope} label="Shifokorlar" active={activeNav === 'Shifokor'} onPress={() => handleTabPress('Shifokor')} />
        <DashboardTab icon={Briefcase} label="Xizmatlar" active={activeNav === 'Xizmat'} onPress={() => handleTabPress('Xizmat')} />
        <DashboardTab icon={User} label="Profil" active={activeNav === 'Profil'} onPress={() => handleTabPress('Profil')} />
      </View>

      <ClinicDetailModal
        visible={detailsVisible}
        onClose={() => setDetailsVisible(false)}
        clinic={clinic}
      />
      <DoctorsModal
        visible={doctorsVisible}
        onClose={() => {
          setDoctorsVisible(false);
          setActiveNav('Bosh');
        }}
        doctors={doctors}
        onAddDoctor={() => {
          setDoctorsVisible(false);
          navigation.navigate('AddDoctor');
        }}
        clinic={clinic}
        onTabPress={handleTabPress}
      />
      <ProfileModal
        visible={false}
        onClose={() => {
          setProfileVisible(false);
          setActiveNav('Bosh');
        }}
        user={{ name: clinicName, role: 'Klinika' }}
        userPhone={clinic?.telefon}
        userJoinDate={clinic?.created_at}
        onLogout={handleLogout}
      />
      <ClinicProfile
        visible={profileVisible}
        onClose={() => {
          setProfileVisible(false);
          setActiveNav('Bosh');
        }}
        user={{ name: clinicName, role: 'Klinika' }}
        userPhone={clinic?.telefon}
        address={clinic?.address || clinic?.manzil}
        onLogout={handleLogout}
        onTabPress={handleTabPress}
      />
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Stylesheet
// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  scrollView: { flex: 1 },
  dashboardContent: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 20,
    flexGrow: 1, // ekran balandligini to'ldiradi
  },

  // Top bar
  dashboardTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 26,
  },
  dashboardBrand: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  dashboardLogo: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dashboardLogoImage: { width: '100%', height: '100%' },
  dashboardBrandCopy: { marginLeft: 12, flex: 1 },
  dashboardBrandTitle: { color: COLORS.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  dashboardBrandSubtitle: { color: COLORS.muted, fontSize: 13, marginTop: 1 },
  dashboardBell: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#14283A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 9,
    elevation: 2,
  },
  dashboardBellDot: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderRadius: 5,
    top: 11,
    right: 13,
    backgroundColor: COLORS.danger,
  },

  // Greeting
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  greetingCopy: { flex: 1, marginRight: 10 },
  dashboardGreeting: { color: COLORS.ink, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  dashboardDate: { color: COLORS.muted, fontSize: 13, marginTop: 4 },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: COLORS.successBg,
  },
  openDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.success, marginRight: 6 },
  openPillText: { color: COLORS.success, fontSize: 12, fontWeight: '700' },
  closedPill: { backgroundColor: COLORS.dangerBg },
  closedDot: { backgroundColor: COLORS.danger },
  closedPillText: { color: COLORS.danger },

  // Stat cards
  dashboardStatsGrid: {
    flexGrow: 2,
    rowGap: 12,
    marginBottom: 14,
  },
  statsRow: {
    flexGrow: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dashboardStatCard: {
    width: '48.5%',
    minHeight: 104,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 13,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  statCardHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  dashboardStatIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  dashboardStatLabel: { color: COLORS.muted, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  dashboardStatValue: { color: COLORS.ink, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.6 },
  dashboardStatCaption: { color: COLORS.muted, fontSize: 12, marginTop: 4 },

  // Weekly chart
  weeklyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    marginBottom: 18,
    flexGrow: 2, // bo'sh joyni egallaydi
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: COLORS.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  sectionLink: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  weeklyChart: { flex: 1, minHeight: 104, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between' },
  weekdayColumn: { flex: 1, alignItems: 'center' },
  weekdayBarTrack: { flex: 1, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  weekdayBar: { width: 36, maxWidth: '80%', minHeight: 6, borderRadius: 8, backgroundColor: '#DCE7FC' },
  weekdayBarActive: { backgroundColor: COLORS.primary },
  weekdayLabel: { color: COLORS.muted, fontSize: 12, marginTop: 7 },
  weekdayLabelActive: { color: COLORS.primary, fontWeight: '800' },

  // Request card
  requestCard: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 14,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  requestCardCopy: { flex: 1, marginRight: 10 },
  requestPatientName: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  requestDetails: { color: COLORS.muted, fontSize: 13, marginTop: 6 },
  requestBadge: { backgroundColor: '#F1F4F7', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 9 },
  requestBadgeNew: { backgroundColor: COLORS.warningBg },
  requestBadgeText: { color: COLORS.muted, fontSize: 12, fontWeight: '700' },
  requestBadgeTextNew: { color: COLORS.warning },

  // Quick actions
  quickActionsRow: { flexDirection: 'row', gap: 12, marginBottom: 6 },
  quickActionWrapper: { flex: 1 },
  quickActionButton: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
  },
  quickActionText: { color: COLORS.primary, fontSize: 15, fontWeight: '700' },
  doctorsLink: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  doctorsLinkText: { color: COLORS.primary, fontSize: 14, fontWeight: '600', flex: 1, marginLeft: 8 },

  // Bottom navbar (o'zgarishsiz)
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

  // Skeleton
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  brandRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  logoFrame: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandCopy: { flex: 1, marginLeft: 12 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeletonHeader: {
    backgroundColor: COLORS.teal,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    paddingHorizontal: 18,
    paddingBottom: 46,
  },
  skelBlock: { backgroundColor: COLORS.skeletonBase },
  skelLineSm: { height: 10, borderRadius: 5, backgroundColor: COLORS.skeletonBase },
  skelLineMd: { height: 14, borderRadius: 7, backgroundColor: COLORS.skeletonBase },
  skelLineLg: { height: 24, borderRadius: 12, backgroundColor: COLORS.skeletonBase },
  skeletonStatsCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    justifyContent: 'space-around',
    position: 'absolute',
    bottom: -30,
    left: 18,
    right: 18,
  },
  skeletonStatItem: {
    width: 70,
    height: 24,
    borderRadius: 6,
    backgroundColor: COLORS.skeletonHighlight,
  },
  skeletonListSurface: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingVertical: 8,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
});