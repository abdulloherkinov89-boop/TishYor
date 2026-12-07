import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  ChevronRight,
  Clock,
  Globe,
  Home,
  LogOut,
  MapPin,
  Phone,
  Settings,
  ShieldCheck,
  Stethoscope,
  User,
  Users,
  X,
} from 'lucide-react-native';

const COLORS = {
  background: '#F4F7FA',
  surface: '#FFFFFF',
  ink: '#0C1F2C',
  muted: '#6B7C8B',
  line: '#E6ECF1',
  blue: '#2862ED',
  blueSoft: '#EAF0FF',
  logo: '#2F63E8',
  danger: '#E5484D',
  dangerBg: '#FDEBEC',
};

function FadeInUp({ delay = 0, distance = 18, style, children }) {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled?.().then((reduce) => {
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
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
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

function PopLogo({ children, delay = 0 }) {
  const s = useRef(new Animated.Value(0.6)).current;
  const o = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled?.().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        s.setValue(1);
        o.setValue(1);
        return;
      }
      Animated.parallel([
        Animated.spring(s, { toValue: 1, delay, useNativeDriver: true, speed: 9, bounciness: 14 }),
        Animated.timing(o, { toValue: 1, duration: 300, delay, useNativeDriver: true }),
      ]).start();
    });
    return () => {
      cancelled = true;
    };
  }, [s, o, delay]);

  return (
    <Animated.View style={[styles.logo, { opacity: o, transform: [{ scale: s }] }]}>
      {children}
    </Animated.View>
  );
}

function CountUpText({ value, suffix = '', style, delay = 0 }) {
  const target = Number(value);
  const isNum = Number.isFinite(target);
  const anim = useRef(new Animated.Value(0)).current;
  const [text, setText] = useState(isNum ? `0${suffix}` : String(value ?? '—'));

  useEffect(() => {
    if (!isNum) {
      setText(String(value ?? '—'));
      return undefined;
    }
    let cancelled = false;
    let timing;
    let id;
    AccessibilityInfo.isReduceMotionEnabled?.().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        setText(`${target}${suffix}`);
        return;
      }
      anim.setValue(0);
      id = anim.addListener(({ value: v }) => setText(`${Math.round(v)}${suffix}`));
      timing = Animated.timing(anim, {
        toValue: target,
        duration: 800,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      });
      timing.start(() => setText(`${target}${suffix}`));
    });
    return () => {
      cancelled = true;
      timing?.stop();
      if (id) anim.removeListener(id);
    };
  }, [target, isNum, suffix, delay, anim, value]);

  return <Text style={style}>{text}</Text>;
}

function ToothIcon({ size = 30, color = '#fff' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 3C4.5 3 3 4.8 3 7.5c0 2 1 3.6 1.5 5.6.5 2 .6 4.4 1.6 6.9.5 1.1 1.6 1.1 2.1 0 .8-2 1.1-4.2 3.8-4.2s3 2.2 3.8 4.2c.5 1.1 1.6 1.1 2.1 0 1-2.5 1.1-4.9 1.6-6.9.5-2 1.5-3.6 1.5-5.6C21 4.8 19.5 3 17 3c-2 0-3.2 1-5 1S9 3 7 3z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function InfoLine({ icon: Icon, text }) {
  return (
    <View style={styles.infoLine}>
      <Icon size={18} color={COLORS.muted} strokeWidth={2} />
      <Text style={styles.infoText} numberOfLines={2}>{text}</Text>
    </View>
  );
}

function MenuRow({ icon: Icon, title, value, last, onPress }) {
  const scale = useRef(new Animated.Value(1)).current;
  const chevronX = useRef(new Animated.Value(0)).current;

  const pressIn = () =>
    Animated.parallel([
      Animated.spring(scale, { toValue: 0.98, useNativeDriver: true, speed: 50, bounciness: 4 }),
      Animated.timing(chevronX, { toValue: 4, duration: 150, useNativeDriver: true }),
    ]).start();
  const pressOut = () =>
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 6 }),
      Animated.timing(chevronX, { toValue: 0, duration: 150, useNativeDriver: true }),
    ]).start();

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        style={({ pressed }) => [styles.menuRow, !last && styles.menuDivider, pressed && styles.menuPressed]}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <Icon size={21} color={COLORS.blue} strokeWidth={2} />
        <Text style={styles.menuTitle}>{title}</Text>
        {value ? <Text style={styles.menuValue} numberOfLines={1}>{value}</Text> : null}
        <Animated.View style={{ transform: [{ translateX: chevronX }] }}>
          <ChevronRight size={18} color={COLORS.muted} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function ProfileNavbar({ insets, onTabPress }) {
  const tabs = [
    { key: 'Bosh', label: 'Bosh sahifa', icon: Home },
    { key: 'Qabullar', label: 'Qabullar', icon: CalendarCheck },
    { key: 'Shifokor', label: 'Shifokorlar', icon: Stethoscope },
    { key: 'Xizmat', label: 'Xizmatlar', icon: Briefcase },
    { key: 'Profil', label: 'Profil', icon: User },
  ];

  return (
    <View style={[styles.navbar, { bottom: Math.max(insets.bottom, 8) }]}>
      {tabs.map(({ key, label, icon: Icon }) => (
        <Pressable
          key={key}
          onPress={() => onTabPress?.(key)}
          style={styles.tabItem}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected: key === 'Profil' }}
        >
          <Icon size={19} color={key === 'Profil' ? '#0083CA' : '#7B7B86'} strokeWidth={2} />
          <Text style={[styles.tabText, key === 'Profil' && styles.tabTextActive]} numberOfLines={1}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function ClinicProfile({
  visible,
  onClose,
  onLogout,
  user,
  userPhone,
  address,
  patientsCount,
  workHours = '09:00–18:00',
  notificationsOn = false,
  language = "O'zbekcha",
  version = '1.0.0',
  onItemPress,
  onTabPress,
}) {
  const insets = useSafeAreaInsets();
  const name = user?.name || 'Klinika';
  const role = user?.role === 'Klinika' || !user?.role ? 'Klinika administratori' : user.role;

  const press = (key, title) => {
    if (onItemPress) onItemPress(key);
    else Alert.alert(title, 'Bu bo‘lim tez orada qo‘shiladi.');
  };

  const confirmLogout = () => {
    Alert.alert('Hisobdan chiqish', 'Haqiqatan ham chiqmoqchimisiz?', [
      { text: 'Bekor qilish', style: 'cancel' },
      {
        text: 'Chiqish',
        style: 'destructive',
        onPress: () => {
          onClose?.();
          onLogout?.();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
        {visible && (
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: 18,
              paddingTop: Math.max(insets.top, 12) + 12,
              paddingBottom: Math.max(insets.bottom, 12) + 118,
              maxWidth: 680,
              width: '100%',
              alignSelf: 'center',
            }}
            showsVerticalScrollIndicator={false}
          >
            <FadeInUp distance={-10} style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Profil</Text>
                <Text style={styles.subtitle}>Klinika va hisob sozlamalari</Text>
              </View>
              <PressableScale onPress={onClose} to={0.9} style={styles.closeBtn}>
                <X size={18} color={COLORS.ink} />
              </PressableScale>
            </FadeInUp>

            <FadeInUp delay={100} style={styles.card}>
              <View style={styles.identity}>
                <PopLogo delay={250}><ToothIcon /></PopLogo>
                <View style={styles.identityCopy}>
                  <Text style={styles.clinicName} numberOfLines={2}>{name}</Text>
                  <Text style={styles.role}>{role}</Text>
                </View>
              </View>
              {(address || userPhone) && <View style={styles.separator} />}
              {address ? <InfoLine icon={MapPin} text={address} /> : null}
              {userPhone ? <InfoLine icon={Phone} text={userPhone} /> : null}
            </FadeInUp>

            <FadeInUp delay={200} style={[styles.card, styles.menuCard]}>
              <MenuRow
                icon={Users}
                title="Bemorlar"
                value={patientsCount !== undefined && patientsCount !== null ? (
                  <CountUpText value={patientsCount} suffix=" ta" style={styles.menuValue} delay={450} />
                ) : null}
                onPress={() => press('patients', 'Bemorlar')}
              />
              <MenuRow icon={Settings} title="Klinika ma’lumotlari" onPress={() => press('clinic', 'Klinika ma’lumotlari')} />
              <MenuRow icon={Clock} title="Ish vaqti" value={workHours} onPress={() => press('hours', 'Ish vaqti')} />
              <MenuRow
                icon={Bell}
                title="Bildirishnomalar"
                value={notificationsOn ? 'Yoqilgan' : 'Yoqilmagan'}
                onPress={() => press('notifications', 'Bildirishnomalar')}
              />
              <MenuRow icon={ShieldCheck} title="Xavfsizlik" onPress={() => press('security', 'Xavfsizlik')} />
              <MenuRow icon={Globe} title="Til" value={language} last onPress={() => press('language', 'Til')} />
            </FadeInUp>

            <FadeInUp delay={300}>
              <PressableScale onPress={confirmLogout} to={0.97} style={styles.logoutBtn}>
                <LogOut size={20} color={COLORS.danger} strokeWidth={2.2} />
                <Text style={styles.logoutText}>Hisobdan chiqish</Text>
              </PressableScale>
            </FadeInUp>

            <FadeInUp delay={380}>
              <Text style={styles.footer}>TishYor · Klinika paneli · {version}</Text>
            </FadeInUp>
          </ScrollView>
        )}
        <ProfileNavbar insets={insets} onTabPress={onTabPress} />
      </View>
    </Modal>
  );
}

const shadow = {
  shadowColor: '#172B4D',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.06,
  shadowRadius: 12,
  elevation: 2,
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 20 },
  title: { color: COLORS.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: COLORS.muted, fontSize: 13, marginTop: 4 },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
    ...shadow,
  },
  identity: { flexDirection: 'row', alignItems: 'center' },
  logo: {
    width: 62,
    height: 62,
    borderRadius: 18,
    backgroundColor: COLORS.logo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityCopy: { flex: 1, marginLeft: 14 },
  clinicName: { color: COLORS.ink, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  role: { color: COLORS.muted, fontSize: 13, marginTop: 3 },
  separator: { height: 1, backgroundColor: COLORS.line, marginVertical: 16 },
  infoLine: { flexDirection: 'row', alignItems: 'center', marginTop: 4, paddingVertical: 6 },
  infoText: { color: COLORS.muted, fontSize: 14, marginLeft: 12, flex: 1 },
  menuCard: { paddingVertical: 4, paddingHorizontal: 0, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 17, paddingHorizontal: 18 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.line },
  menuPressed: { backgroundColor: '#F3F6FB' },
  menuTitle: { flex: 1, color: COLORS.ink, fontSize: 15, fontWeight: '600', marginLeft: 14 },
  menuValue: { color: COLORS.muted, fontSize: 12, marginRight: 8 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.dangerBg,
    borderRadius: 18,
    paddingVertical: 17,
  },
  logoutText: { color: COLORS.danger, fontSize: 15, fontWeight: '700' },
  footer: { color: COLORS.muted, fontSize: 11, textAlign: 'center', marginTop: 18 },
  navbar: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: 78,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.98)',
    borderWidth: 1,
    borderColor: '#E6ECF1',
    paddingHorizontal: 6,
    shadowColor: '#14283A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
    elevation: 8,
  },
  tabItem: { flex: 1, minWidth: 0, height: '100%', alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabText: { color: '#7B7B86', fontSize: 8, fontWeight: '700', textAlign: 'center' },
  tabTextActive: { color: '#0083CA' },
});
