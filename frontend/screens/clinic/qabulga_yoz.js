import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Image,
  StyleSheet,
  Dimensions,
  Animated,
  Easing,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { apiFetch } from '../../utils/api';
import {
  X,
  ArrowRight,
  ArrowLeft,
  Check,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Bell,
  CalendarDays,
  User,
} from 'lucide-react-native';

const BLUE = '#0083CA';
const GREEN = '#22C55E';
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
// Har bir qadam uchun oyna balandligi (ekranning ulushi). Yuqorida klinika sahifasi ko'rinib turadi.
const SHEET_RATIOS = [0.66, 0.78, 0.74, 0.72];
const SIDE_PADDING = 20;
const SLOT_GAP = 10;
const SLOT_WIDTH = Math.floor((SCREEN_WIDTH - SIDE_PADDING * 2 - SLOT_GAP * 2) / 3);

// Qabul faqat server bazaga saqlaganidan keyin muvaffaqiyatli deb ko'rsatiladi.
const SHOW_SUCCESS_EVEN_IF_SERVER_FAILS = false;

// "Tink" ovozi fayli. Yo'lni o'z loyihangizdagi joyga moslang.
const SUCCESS_SOUND = require('../../assets/sounds/qabul_success.wav');

const STEP_LABELS = ['Xizmat', 'Sana va vaqt', 'Shifokor', 'Tasdiqlash'];
const TOTAL_STEPS = STEP_LABELS.length;
const SUCCESS_STEP = TOTAL_STEPS; // 4 -> "Qabul band qilindi" ekrani

const DAYS_VISIBLE = 5;
const MAX_DAYS_AHEAD = 60;
const SLOT_STEP_MINUTES = 60;

// ======================================
// YORDAMCHI FUNKSIYALAR (ClinicDetailModal ham shulardan foydalanadi)
// ======================================

export const MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];
const MONTHS_CAP = MONTHS.map((m) => m[0].toUpperCase() + m.slice(1));
const WEEKDAYS = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];

export const formatPrice = (value) => {
  if (value == null || value === '') return '';
  if (isNaN(Number(value))) return String(value);
  return `${String(Math.round(Number(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
};

export const formatDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
};

export const getInitials = (name = '') => {
  const clean = name.replace(/^Dr\.?\s*/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'D';
};

const pad = (n) => String(n).padStart(2, '0');
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const toDateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyOf = (item) => (item ? item.id ?? item.name : null);

const getDuration = (service) => {
  const n = parseInt(service?.duration ?? service?.duration_minutes, 10);
  return isNaN(n) || n <= 0 ? 30 : n;
};

const durationLabel = (service) => {
  const raw = service?.duration ?? service?.duration_minutes;
  if (!raw) return '';
  return /^[0-9]+$/.test(String(raw)) ? `${raw} daqiqa` : String(raw);
};

// "09:00–20:00" yoki "09:00-20:00" -> daqiqalarda
const parseWorkingHours = (text) => {
  const m = String(text || '').match(/(\d{1,2}):(\d{2})\s*[–—-]\s*(\d{1,2}):(\d{2})/);
  if (!m) return { start: 9 * 60, end: 18 * 60 };
  return { start: +m[1] * 60 + +m[2], end: +m[3] * 60 + +m[4] };
};

const removePastSlots = (slots, date) => {
  if (toDateKey(date) !== toDateKey(new Date())) return slots;
  const now = new Date();
  const nowStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return slots.filter((t) => t > nowStr);
};

const generateSlots = (workingHours, duration) => {
  const { start, end } = parseWorkingHours(workingHours);
  const out = [];
  for (let t = start; t + duration <= end; t += SLOT_STEP_MINUTES) {
    out.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
  }
  return out;
};

// Serverdan bo'sh vaqtlarni olish. Endpoint bo'lmasa xato tashlaydi -> zaxira (generateSlots) ishlaydi.
const loadSlots = async (clinicId, dateKey, serviceId) => {
  const qs = `date=${dateKey}${serviceId != null ? `&service_id=${serviceId}` : ''}`;
  const response = await apiFetch(`/clinics/${clinicId}/slots?${qs}`);
  if (!response.ok) throw new Error('slots');
  const data = await response.json();
  const list = Array.isArray(data) ? data : data?.slots || data?.available || [];
  return list
    .map((i) => (typeof i === 'string' ? i : i?.time || i?.start))
    .filter(Boolean)
    .map((t) => String(t).slice(0, 5))
    .sort();
};

// ======================================
// KICHIK KOMPONENTLAR
// ======================================

function Radio({ selected }) {
  return (
    <View style={[styles.radioOuter, selected && styles.radioOuterActive]}>
      {selected && <View style={styles.radioInner} />}
    </View>
  );
}

function SummaryChip({ text }) {
  return (
    <View style={styles.chip}>
      <Sparkles color={BLUE} size={16} />
      <Text style={styles.chipText}>{text}</Text>
    </View>
  );
}

function SummaryRow({ label, value }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

function PrimaryButton({ label, icon, onPress, disabled, loading }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled || loading}
      onPress={onPress}
      style={[styles.primaryButton, (disabled || loading) && styles.buttonDisabled]}
    >
      {loading ? <ActivityIndicator color="#FFFFFF" /> : icon}
      <Text style={styles.primaryButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

// ======================================
// OVOZ (Apple Pay'dagi kabi qisqa "ding")
// expo-audio yoki expo-av — qaysi biri o'rnatilgan bo'lsa shu ishlaydi
// ======================================

const playSuccessSound = async () => {
  try {
    let ExpoAudio = null;
    try {
      ExpoAudio = require('expo-audio');
    } catch (e) {
      ExpoAudio = null;
    }

    if (ExpoAudio?.createAudioPlayer) {
      try {
        // iOS silent rejimda ham ovoz eshitilishi uchun
        await ExpoAudio.setAudioModeAsync?.({ playsInSilentMode: true });
      } catch (e) {}

      const player = ExpoAudio.createAudioPlayer(SUCCESS_SOUND);
      let cleaned = false;
      let subscription = null;
      let fallbackTimer = null;

      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        try {
          subscription?.remove?.();
        } catch (e) {}
        try {
          player.remove?.();
        } catch (e) {}
      };

      // Ovoz tugashi bilan xotiradan tozalaymiz (zaxira taymer bilan)
      subscription = player.addListener?.('playbackStatusUpdate', (status) => {
        if (status?.didJustFinish) cleanup();
      });
      fallbackTimer = setTimeout(cleanup, 4000);

      player.play();
      return;
    }

    let ExpoAV = null;
    try {
      ExpoAV = require('expo-av');
    } catch (e) {
      ExpoAV = null;
    }

    if (ExpoAV?.Audio) {
      const { Audio } = ExpoAV;
      try {
        // iOS silent rejimda ham ovoz eshitilishi uchun
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
      } catch (e) {}

      const { sound } = await Audio.Sound.createAsync(SUCCESS_SOUND, { shouldPlay: true });
      sound.setOnPlaybackStatusUpdate((st) => {
        if (st?.didJustFinish) {
          sound.unloadAsync().catch(() => {});
        }
      });
    }
  } catch (e) {
    console.warn('Ovozni ijro etib bo‘lmadi:', e?.message);
  }
};

// ======================================
// "QABUL BAND QILINDI" EKRANI (animatsiya + ovoz)
// ======================================

const AnimatedPath = Animated.createAnimatedComponent(Path);
// Pitichka yo'li (M4.5 12.5 L9.5 17.5 L19.5 7) uzunligi ~21.6, yumaloq uchlari uchun 24
const CHECK_LENGTH = 24;

function SuccessScreen({
  service,
  clinic,
  doctor,
  dateLong,
  time,
  duration,
  priceFull,
  onGoAppointments,
  onGoHome,
}) {
  const insets = useSafeAreaInsets();
  const pop = useRef(new Animated.Value(0)).current; // Yashil doira va halo sakrab chiqadi
  const ring = useRef(new Animated.Value(0)).current; // Tashqi to'lqin kengayib yo'qoladi
  const draw = useRef(new Animated.Value(0)).current; // Pitichka qo'lda chizilgandek chiqadi
  const content = useRef(new Animated.Value(0)).current; // Sarlavha, karta va eslatma
  const buttons = useRef(new Animated.Value(0)).current; // Pastki tugmalar

  useEffect(() => {
    // Pitichka chizila boshlaganda qisqa "ding" ovozini chalish
    const soundTimer = setTimeout(playSuccessSound, 120);

    // Umumiy davomiylik ~1 soniya: doira -> to'lqin + pitichka -> matn/karta -> tugmalar
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }),
      Animated.timing(ring, {
        toValue: 1,
        duration: 850,
        delay: 140,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(draw, {
        toValue: 1,
        duration: 360,
        delay: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false, // SVG strokeDashoffset native driverni qo'llamaydi
      }),
      Animated.timing(content, { toValue: 1, duration: 420, delay: 420, useNativeDriver: true }),
      Animated.timing(buttons, { toValue: 1, duration: 380, delay: 620, useNativeDriver: true }),
    ]).start();

    return () => clearTimeout(soundTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rise = (value, distance = 16) => ({
    opacity: value,
    transform: [
      { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
    ],
  });

  return (
    <View style={[styles.successScreen, { paddingTop: insets.top + 60 }]}>
      <View style={styles.successBadge}>
        <Animated.View
          style={[
            styles.successRing,
            {
              opacity: ring.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 0.42, 0] }),
              transform: [
                { scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.7] }) },
              ],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.successHalo,
            {
              opacity: pop.interpolate({
                inputRange: [0, 0.6],
                outputRange: [0, 1],
                extrapolate: 'clamp',
              }),
              transform: [
                { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
              ],
            },
          ]}
        >
          <Animated.View style={[styles.successCircle, { transform: [{ scale: pop }] }]}>
            <Svg width={44} height={44} viewBox="0 0 24 24">
              <AnimatedPath
                d="M4.5 12.5 L9.5 17.5 L19.5 7"
                stroke="#FFFFFF"
                strokeWidth={3}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={CHECK_LENGTH}
                strokeDashoffset={draw.interpolate({
                  inputRange: [0, 1],
                  outputRange: [CHECK_LENGTH, 0],
                })}
              />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>

      <Animated.View style={[{ alignItems: 'center', alignSelf: 'stretch' }, rise(content)]}>
        <Text style={styles.successTitle}>Qabul band qilindi</Text>
        <Text style={styles.successSubtitle}>
          Tabassumingiz sari bir qadam! Qabul ma’lumotlari quyida.
        </Text>

        <View style={[styles.summaryCard, { alignSelf: 'stretch', marginTop: 24 }]}>
          <SummaryRow label="Xizmat" value={service?.name} />
          <SummaryRow label="Klinika" value={clinic?.name} />
          {!!doctor && <SummaryRow label="Shifokor" value={doctor.name} />}
          <SummaryRow label="Sana" value={dateLong} />
          <SummaryRow label="Vaqt" value={`${time} · ${duration} daqiqa`} />
          {!!priceFull && <SummaryRow label="Jami" value={priceFull} />}
        </View>

        <View style={styles.reminderRow}>
          <Bell color="#94A3B8" size={14} />
          <Text style={styles.reminderText}>Qabuldan oldin sizga eslatamiz</Text>
        </View>
      </Animated.View>

      <Animated.View
        style={[
          styles.successButtons,
          { paddingBottom: Math.max(insets.bottom, 16) },
          rise(buttons, 24),
        ]}
      >
        <PrimaryButton
          label="Qabullarim"
          icon={<CalendarDays color="#FFFFFF" size={20} />}
          onPress={onGoAppointments}
        />
        <TouchableOpacity activeOpacity={0.85} style={styles.secondaryButton} onPress={onGoHome}>
          <Text style={styles.secondaryButtonText}>Bosh sahifa</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

// ======================================
// ASOSIY KOMPONENT
// ======================================

export default function QabulgaYoz({
  visible,
  onClose,
  clinic,
  services = [],
  doctors = [],
  initialService = null,
  initialDoctor = null,
  user = null,
  onSubmit, // ixtiyoriy: async (payload) => {...}; berilmasa POST /qabulga_yozilish yuboriladi
  onBooked, // ixtiyoriy: qabul band bo'lgach chaqiriladi
  onGoAppointments,
  onGoHome,
}) {
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState(0);
  const [service, setService] = useState(null);
  const [windowStart, setWindowStart] = useState(startOfDay(new Date()));
  const [date, setDate] = useState(startOfDay(new Date()));
  const [time, setTime] = useState(null);
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [doctor, setDoctor] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const slide = useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  // Fon joyida turadi, faqat oyna pastdan sirpanib chiqadi
  useEffect(() => {
    if (!visible) return;
    slide.setValue(SCREEN_HEIGHT);
    Animated.timing(slide, { toValue: 0, duration: 280, useNativeDriver: true }).start();
  }, [visible, slide]);

  // Oyna har ochilganda boshidan boshlash
  useEffect(() => {
    if (!visible) return;
    const today = startOfDay(new Date());
    setStep(0);
    setService(
      initialService ||
        (initialDoctor
          ? services.find((item) => String(item.id) === String(initialDoctor.service_id)) || null
          : null)
    );
    setDoctor(initialDoctor || null);
    setWindowStart(today);
    setDate(today);
    setTime(null);
    setSlots([]);
    setSubmitting(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const dateKey = toDateKey(date);
  const serviceKey = keyOf(service);
  const duration = getDuration(service);

  // Tanlangan sana uchun bo'sh vaqtlarni yuklash
  useEffect(() => {
    if (!visible || step !== 1) return undefined;
    let current = true;
    const fallback = generateSlots(clinic?.working_hours, duration);

    setSlotsLoading(true);
    (async () => {
      let list = null;
      try {
        if (clinic?.id != null) list = await loadSlots(clinic.id, dateKey, service?.id);
      } catch (e) {
        list = null;
      }
      if (!current) return;
      const result = removePastSlots(list ?? fallback, date);
      setSlots(result);
      setTime((prev) => (prev && result.includes(prev) ? prev : null));
      setSlotsLoading(false);
    })();

    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, step, dateKey, serviceKey, clinic?.id, clinic?.working_hours]);

  const days = useMemo(
    () => Array.from({ length: DAYS_VISIBLE }, (_, i) => addDays(windowStart, i)),
    [windowStart]
  );

  const today = startOfDay(new Date());
  const canGoPrev = windowStart.getTime() > today.getTime();
  const canGoNext = addDays(windowStart, DAYS_VISIBLE).getTime() <= addDays(today, MAX_DAYS_AHEAD).getTime();

  const shiftWindow = (dir) => {
    const next = addDays(windowStart, dir * DAYS_VISIBLE);
    const safe = next.getTime() < today.getTime() ? today : next;
    setWindowStart(safe);
    setDate(safe);
    setTime(null);
  };

  const selectDay = (d) => {
    setDate(d);
    setTime(null);
  };

  const price = service?.price;
  const priceText = formatPrice(price);
  const priceFull = priceText ? `${priceText}${service?.price_from ? 'dan' : ''}` : '';
  const dateShort = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  const dateLong = formatDate(date);

  const patientName =
    user?.name ||
    user?.full_name ||
    [user?.first_name, user?.last_name].filter(Boolean).join(' ') ||
    '';
  const patientPhone = user?.phone || user?.phone_number || '';

  const canContinue =
    (step === 0 && !!service) ||
    (step === 1 && !!time) ||
    step === 2 ||
    step === 3;

  const goBack = () => {
    if (step > 0 && step < SUCCESS_STEP) setStep(step - 1);
    else onClose?.();
  };

  const submit = async () => {
    const payload = {
      clinic_id: clinic?.id,
      service_id: service?.id,
      doctor_id: doctor?.id,
      date: dateKey,
      time,
      duration,
      price: service?.price,
      patient_name: patientName || undefined,
      patient_phone: patientPhone || undefined,
    };

    setSubmitting(true);
    try {
      if (onSubmit) {
        await onSubmit(payload);
      } else {
        const response = await apiFetch('/qabulga_yozilish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          let message = `Qabulni band qilib bo‘lmadi (${response.status})`;
          try {
            const body = await response.json();
            if (typeof body?.detail === 'string') message = body.detail;
          } catch (e) {}
          throw new Error(message);
        }
      }
      onBooked?.(payload);
      setStep(SUCCESS_STEP);
    } catch (error) {
      if (SHOW_SUCCESS_EVEN_IF_SERVER_FAILS) {
        console.warn('Qabulni serverga yuborib bo‘lmadi:', error?.message);
        onBooked?.(payload);
        setStep(SUCCESS_STEP);
      } else {
        Alert.alert('Xatolik', error?.message || 'Qabulni band qilib bo‘lmadi. Qayta urinib ko‘ring.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    if (!canContinue) return;
    if (step < TOTAL_STEPS - 1) setStep(step + 1);
    else submit();
  };

  if (!clinic) return null;

  // ======================================
  // MUVAFFAQIYAT EKRANI
  // ======================================
  const renderSuccess = () => (
    <SuccessScreen
      service={service}
      clinic={clinic}
      doctor={doctor}
      dateLong={dateLong}
      time={time}
      duration={duration}
      priceFull={priceFull}
      onGoAppointments={() => {
        onClose?.();
        onGoAppointments?.();
      }}
      onGoHome={() => {
        onClose?.();
        onGoHome?.();
      }}
    />
  );

  // ======================================
  // QADAMLAR KONTENTI
  // ======================================

  const renderServiceStep = () => (
    <>
      <Text style={styles.stepTitle}>Xizmatni tanlang</Text>
      <Text style={styles.stepSubtitle}>
        {clinic.name}
        {clinic.address ? ` · ${clinic.address}` : ''}
      </Text>

      {services.length === 0 ? (
        <Text style={styles.emptyText}>Xizmatlar hali qo‘shilmagan</Text>
      ) : (
        services.map((s, index) => {
          const selected = keyOf(service) === keyOf(s);
          return (
            <TouchableOpacity
              key={keyOf(s) ?? index}
              activeOpacity={0.8}
              onPress={() => {
                setService(s);
                if (doctor?.service_id != null && String(doctor.service_id) !== String(s.id)) {
                  setDoctor(null);
                }
              }}
              style={[styles.optionCard, selected && styles.optionCardActive]}
            >
              <Radio selected={selected} />
              <View style={{ flex: 1 }}>
                <Text style={styles.optionTitle}>{s.name}</Text>
                {!!durationLabel(s) && <Text style={styles.optionMeta}>{durationLabel(s)}</Text>}
              </View>
              <Text style={styles.optionPrice}>
                {formatPrice(s.price)}
                {s.price_from ? 'dan' : ''}
              </Text>
            </TouchableOpacity>
          );
        })
      )}
    </>
  );

  const renderDateTimeStep = () => (
    <>
      <Text style={styles.stepTitle}>Qulay vaqtni tanlang</Text>
      <SummaryChip text={`${service?.name}${priceFull ? ` · ${priceFull}` : ''}`} />

      <View style={styles.monthRow}>
        <Text style={styles.monthText}>
          {MONTHS_CAP[days[0].getMonth()]} {days[0].getFullYear()}
        </Text>
        <View style={styles.monthArrows}>
          <TouchableOpacity
            disabled={!canGoPrev}
            onPress={() => shiftWindow(-1)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={!canGoPrev && { opacity: 0.3 }}
          >
            <ChevronLeft color="#0F172A" size={22} />
          </TouchableOpacity>
          <TouchableOpacity
            disabled={!canGoNext}
            onPress={() => shiftWindow(1)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={!canGoNext && { opacity: 0.3 }}
          >
            <ChevronRight color="#0F172A" size={22} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.daysRow}>
        {days.map((d) => {
          const selected = toDateKey(d) === dateKey;
          return (
            <TouchableOpacity
              key={toDateKey(d)}
              activeOpacity={0.8}
              onPress={() => selectDay(d)}
              style={[styles.dayCard, selected && styles.dayCardActive]}
            >
              <Text style={[styles.dayName, selected && styles.dayTextActive]}>
                {WEEKDAYS[d.getDay()]}
              </Text>
              <Text style={[styles.dayNumber, selected && styles.dayTextActive]}>{d.getDate()}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>Bo‘sh vaqtlar</Text>

      {slotsLoading ? (
        <ActivityIndicator color={BLUE} style={{ marginVertical: 24 }} />
      ) : slots.length === 0 ? (
        <Text style={styles.emptyText}>Bu kunga bo‘sh vaqt yo‘q. Boshqa kunni tanlang.</Text>
      ) : (
        <View style={styles.slotsWrap}>
          {slots.map((t) => {
            const selected = t === time;
            return (
              <TouchableOpacity
                key={t}
                activeOpacity={0.8}
                onPress={() => setTime(t)}
                style={[styles.slot, selected && styles.slotActive]}
              >
                <Text style={[styles.slotText, selected && styles.slotTextActive]}>{t}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text style={styles.noteText}>Vaqt Toshkent bo‘yicha (UTC+5)</Text>
    </>
  );

  const renderDoctorStep = () => (
    <>
      <Text style={styles.stepTitle}>Qaysi shifokorga qabulga yozilmoqchisiz?</Text>
      <SummaryChip text={`${service?.name} · ${dateShort}, ${time}`} />

      {doctors.filter((item) => item.service_id == null || String(item.service_id) === String(service?.id)).length === 0 ? (
        <Text style={styles.emptyText}>
          Bu xizmat uchun shifokor topilmadi. Shifokorsiz davom etishingiz mumkin.
        </Text>
      ) : (
        doctors
          .filter((item) => item.service_id == null || String(item.service_id) === String(service?.id))
          .map((d, index) => {
          const selected = keyOf(doctor) === keyOf(d);
          const exp = d.experience ?? d.experience_years;
          const rating = d.rating != null ? Number(d.rating) : null;
          return (
            <TouchableOpacity
              key={keyOf(d) ?? index}
              activeOpacity={0.8}
              onPress={() => setDoctor(d)}
              style={[styles.doctorCard, selected && styles.doctorCardActive]}
            >
              {d.photo_url ? (
                <Image source={{ uri: d.photo_url }} style={styles.doctorAvatar} />
              ) : (
                <View style={styles.doctorAvatar}>
                  <Text style={styles.doctorAvatarText}>{getInitials(d.name)}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.optionTitle}>{d.name}</Text>
                <Text style={styles.optionMeta}>
                  {d.specialty}
                  {exp ? ` · ${exp} yil tajriba` : ''}
                </Text>
                {!!d.description && <Text style={styles.optionMeta}>{d.description}</Text>}
                {rating != null && !isNaN(rating) && (
                  <Text style={styles.doctorRating}>★ {rating.toFixed(1)}</Text>
                )}
              </View>
              <Radio selected={selected} />
            </TouchableOpacity>
          );
          })
      )}

      {doctors.some((item) => item.service_id == null || String(item.service_id) === String(service?.id)) && (
        <Text style={styles.noteText}>Shifokorni tanlang va davom eting.</Text>
      )}
    </>
  );

  const renderConfirmStep = () => (
    <>
      <Text style={styles.stepTitle}>Ma’lumotlarni tekshiring</Text>

      <View style={styles.summaryCard}>
        <SummaryRow label="Xizmat" value={service?.name} />
        <SummaryRow label="Klinika" value={clinic.name} />
        {!!doctor && <SummaryRow label="Shifokor" value={doctor.name} />}
        <SummaryRow label="Sana" value={dateLong} />
        <SummaryRow label="Vaqt" value={`${time} · ${duration} daqiqa`} />
        {!!priceFull && <SummaryRow label="Jami" value={priceFull} />}
      </View>

      {!!(patientName || patientPhone) && (
        <View style={styles.userChip}>
          <User color={BLUE} size={20} />
          <View>
            {!!patientName && <Text style={styles.userName}>{patientName}</Text>}
            {!!patientPhone && <Text style={styles.userPhone}>{patientPhone}</Text>}
          </View>
        </View>
      )}

      <Text style={styles.noteText}>
        To‘lov klinikada amalga oshiriladi. Qabulga 10 daqiqa oldin kelishingizni so‘raymiz.
      </Text>
    </>
  );

  const isLast = step === TOTAL_STEPS - 1;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={goBack}
    >
      {step === SUCCESS_STEP ? (
        renderSuccess()
      ) : (
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          style={[
            styles.sheet,
            {
              height: Math.round(SCREEN_HEIGHT * (SHEET_RATIOS[step] ?? 0.75)),
              transform: [{ translateY: slide }],
            },
          ]}
        >
          <View style={styles.handle} />

          {/* SARLAVHA */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Qabulga yozilish</Text>
            <View style={styles.headerButtons}>
              {step > 0 && (
                <TouchableOpacity activeOpacity={0.7} onPress={goBack} style={styles.headerButton}>
                  <ArrowLeft color="#475569" size={18} />
                </TouchableOpacity>
              )}
              <TouchableOpacity activeOpacity={0.7} onPress={onClose} style={styles.headerButton}>
                <X color="#475569" size={18} />
              </TouchableOpacity>
            </View>
          </View>

          {/* PROGRESS */}
          <View style={styles.progressRow}>
            <View style={styles.progressDots}>
              {STEP_LABELS.map((label, i) => (
                <View
                  key={label}
                  style={[
                    styles.progressDot,
                    i <= step && styles.progressDotActive,
                    i === step && styles.progressDotCurrent,
                  ]}
                />
              ))}
            </View>
            <Text style={styles.progressText}>
              {step + 1} / {TOTAL_STEPS} · {STEP_LABELS[step]}
            </Text>
          </View>

          {/* KONTENT */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            {step === 0 && renderServiceStep()}
            {step === 1 && renderDateTimeStep()}
            {step === 2 && renderDoctorStep()}
            {step === 3 && renderConfirmStep()}
          </ScrollView>

          {/* PASTKI TUGMA */}
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <PrimaryButton
              label={isLast ? 'Qabulni tasdiqlash' : 'Davom etish'}
              icon={
                isLast ? (
                  <Check color="#FFFFFF" size={20} />
                ) : (
                  <ArrowRight color="#FFFFFF" size={20} />
                )
              }
              disabled={!canContinue}
              loading={submitting}
              onPress={handleNext}
            />
          </View>
        </Animated.View>
      </View>
      )}
    </Modal>
  );
}

// ======================================
// USLUBLAR
// ======================================

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.25)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    marginTop: 10,
  },

  // Sarlavha
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE_PADDING,
    paddingTop: 16,
  },
  headerTitle: { color: '#0F172A', fontSize: 22, fontWeight: '800' },
  headerButtons: { flexDirection: 'row', gap: 8 },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Progress
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE_PADDING,
    marginTop: 14,
  },
  progressDots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  progressDot: { width: 8, height: 6, borderRadius: 3, backgroundColor: '#CBD5E1' },
  progressDotActive: { backgroundColor: BLUE },
  progressDotCurrent: { width: 36 },
  progressText: { color: '#64748B', fontSize: 12 },

  content: { paddingHorizontal: SIDE_PADDING, paddingTop: 20, paddingBottom: 16 },
  stepTitle: { color: '#0F172A', fontSize: 20, fontWeight: '800', marginBottom: 10 },
  stepSubtitle: { color: '#64748B', fontSize: 12, marginBottom: 16 },
  emptyText: { color: '#94A3B8', fontSize: 13, textAlign: 'center', paddingVertical: 30 },
  noteText: { color: '#94A3B8', fontSize: 11, marginTop: 14, lineHeight: 16 },

  // Radio
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: BLUE },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: BLUE },

  // Xizmat / variant kartalari
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  optionCardActive: { backgroundColor: '#E0F2FE', borderColor: BLUE },
  optionTitle: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  optionMeta: { color: '#94A3B8', fontSize: 12, marginTop: 3 },
  optionPrice: { color: BLUE, fontSize: 13, fontWeight: '700' },

  // Chip
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E0F2FE',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  chipText: { color: '#0369A1', fontSize: 13, fontWeight: '600' },

  // Sana
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthText: { color: '#0F172A', fontSize: 15, fontWeight: '700' },
  monthArrows: { flexDirection: 'row', gap: 18 },
  daysRow: { flexDirection: 'row', gap: 8, marginBottom: 22 },
  dayCard: {
    flex: 1,
    height: 72,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCardActive: { backgroundColor: BLUE, borderColor: BLUE },
  dayName: { color: '#64748B', fontSize: 12, fontWeight: '500' },
  dayNumber: { color: '#0F172A', fontSize: 22, fontWeight: '800', marginTop: 4 },
  dayTextActive: { color: '#FFFFFF' },

  // Vaqt
  sectionLabel: { color: '#0F172A', fontSize: 15, fontWeight: '700', marginBottom: 12 },
  slotsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SLOT_GAP },
  slot: {
    width: SLOT_WIDTH,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotActive: { backgroundColor: BLUE, borderColor: BLUE },
  slotText: { color: '#0F172A', fontSize: 14, fontWeight: '600' },
  slotTextActive: { color: '#FFFFFF' },

  // Shifokor
  doctorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  doctorCardActive: { borderColor: BLUE, backgroundColor: '#F0F9FF' },
  doctorAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorAvatarText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  doctorRating: { color: BLUE, fontSize: 12, fontWeight: '700', marginTop: 5 },

  // Tasdiqlash / natija kartasi
  summaryCard: {
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    gap: 16,
  },
  summaryLabel: { color: '#64748B', fontSize: 13 },
  summaryValue: { flexShrink: 1, color: '#0F172A', fontSize: 13, fontWeight: '700', textAlign: 'right' },
  userChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#E0F2FE',
    borderRadius: 14,
    padding: 14,
    marginTop: 16,
  },
  userName: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  userPhone: { color: '#64748B', fontSize: 12, marginTop: 2 },

  // Tugmalar
  footer: { paddingHorizontal: SIDE_PADDING, paddingTop: 10, backgroundColor: '#FFFFFF' },
  primaryButton: {
    height: 54,
    borderRadius: 16,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  buttonDisabled: { opacity: 0.5 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryButton: {
    height: 54,
    borderRadius: 16,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  secondaryButtonText: { color: BLUE, fontSize: 16, fontWeight: '700' },

  // Muvaffaqiyat ekrani
  successScreen: { flex: 1, backgroundColor: '#F8FAFC', paddingHorizontal: SIDE_PADDING, alignItems: 'center' },
  successBadge: { width: 128, height: 128, alignItems: 'center', justifyContent: 'center' },
  successRing: {
    position: 'absolute',
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: GREEN,
  },
  successHalo: {
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { color: '#0F172A', fontSize: 26, fontWeight: '800', marginTop: 28 },
  successSubtitle: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 20,
  },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 20 },
  reminderText: { color: '#64748B', fontSize: 12 },
  successButtons: { position: 'absolute', left: SIDE_PADDING, right: SIDE_PADDING, bottom: 0 },
});

