import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
  Animated,
  RefreshControl,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Search,
  ChevronRight,
  Home,
  MessageCircle,
  CalendarDays,
  User,
  Star,
} from 'lucide-react-native';

import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';

import { apiFetch } from '../utils/api';
import ProfileModal from './clinic/ProfileModal';
import ClinicDetailModal from './clinic/ClinicDetailModal';
import SearchScreen from './SearchScreen';

const BLUE = '#0083CA';

const FILTERS = [
  'Yaqin klinikalar',
  "Reyting bo'yicha",
  'Arzon narx',
  'Ochiq hozir',
];


// ======================================
// THEME (yorug')
// ======================================

const LIGHT = {
  bg: '#F8FAFC',
  header: '#FFFFFF',
  headerBorder: '#F1F5F9',
  text: '#0F172A',
  sub: '#64748B',
  muted: '#94A3B8',
  searchBg: '#F1F5F9',
  chipBg: '#FFFFFF',
  chipBorder: '#E2E8F0',
  card: '#FFFFFF',
  cardBorder: '#E9EFF5',
  skeleton: '#E2E8F0',
  navBg: '#FFFFFF',
  navBorder: '#F1F5F9',
  activeTabBg: '#E0F2FE',
  accent: BLUE,
  green: '#16A34A',
  shadowOpacity: 0.035,
};

function useTheme() {
  const styles = useMemo(() => createStyles(LIGHT), []);
  return { t: LIGHT, styles };
}

// ======================================
// TAB BUTTON
// ======================================

function TabButton({ icon: Icon, label, isActive, onPress, onLayout }) {
  const { t, styles } = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      onLayout={onLayout}
      style={styles.tabItem}
    >
      <View style={[styles.tabContent, isActive && styles.activeTab]}>
        <Icon size={21} color={isActive ? BLUE : '#7B7B86'} />
        <Text style={[styles.tabText, isActive && styles.activeTabText]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ======================================
// SKELETON LOADER CARD
// ======================================

function SkeletonClinicCard() {
  const { t, styles } = useTheme();
  const bar = t.skeleton;
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View style={[styles.clinicCard, { opacity }]}>
      <View style={[styles.logoContainer, { backgroundColor: bar, borderRadius: 13 }]} />
      <View style={styles.clinicInfo}>
        <View style={styles.clinicTopRow}>
          <View style={{ width: '55%', height: 11, backgroundColor: bar, borderRadius: 6 }} />
          <View style={{ width: 30, height: 11, backgroundColor: bar, borderRadius: 6 }} />
        </View>
        <View style={{ width: '85%', height: 9, backgroundColor: bar, borderRadius: 5, marginBottom: 7 }} />
        <View style={{ width: '45%', height: 9, backgroundColor: bar, borderRadius: 5, marginBottom: 9 }} />
        <View style={{ width: '38%', height: 8, backgroundColor: bar, borderRadius: 4 }} />
      </View>
    </Animated.View>
  );
}

// ======================================
// CLINIC CARD
// ======================================

function ClinicCard({ clinic, onPress }) {
  const { t, styles } = useTheme();
  const gradientStart = clinic.gradient_start || '#43BCEB';
  const gradientEnd = clinic.gradient_end || '#0083CA';
  const hasRating = clinic.rating != null && !isNaN(Number(clinic.rating)) && Number(clinic.rating) > 0;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      style={styles.clinicCard}
      onPress={onPress}
    >
      <View style={styles.logoContainer}>
        {clinic.logo_url ? (
          <Image
            source={{ uri: clinic.logo_url }}
            style={styles.clinicLogo}
            resizeMode="cover"
          />
        ) : (
          <LinearGradient
            colors={[gradientStart, gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.clinicLogo}
          >
            <Text style={styles.logoText}>
              {clinic.name?.[0]?.toUpperCase() || 'K'}
            </Text>
          </LinearGradient>
        )}
        <View style={styles.onlineBadge} />
      </View>

      <View style={styles.clinicInfo}>
        <View style={styles.clinicTopRow}>
          <Text numberOfLines={1} style={styles.clinicName}>
            {clinic.name}
          </Text>
          <View style={styles.ratingContainer}>
            <Star size={14} color={t.accent} fill={hasRating ? t.accent : 'none'} />
            <Text style={styles.ratingText}>
              {hasRating ? Number(clinic.rating).toFixed(1) : 'Yangi'}
            </Text>
          </View>
        </View>

        <Text numberOfLines={1} style={styles.clinicAddress}>
          {clinic.address || 'Manzil mavjud emas'}
        </Text>

        {clinic.patients_served != null && (
          <Text numberOfLines={1} style={styles.patientsText}>
            {clinic.patients_served} ta bemor xizmat oldi
          </Text>
        )}

        <View style={styles.clinicBottomRow}>
          <Text style={styles.distanceText}>
            {clinic.distance != null ? `${clinic.distance} km` : 'Masofa mavjud emas'}
          </Text>
          <View style={styles.dot} />
          <View style={styles.openStatus}>
            <Text style={styles.openStatusText}>
              {clinic.is_open === false ? 'Yopiq' : 'Ochiq'}
            </Text>
          </View>
          <Text style={styles.workingHours}>
            {clinic.working_hours || '09:00–20:00'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ======================================
// HOME SCREEN
// ======================================

export default function HomeScreen({ onLogout }) {
  const { t, styles } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [userName, setUserName] = useState('Mehmon');
  const [userInitials, setUserInitials] = useState('M');
  const [userPhone, setUserPhone] = useState('');
  const [userJoinDate, setUserJoinDate] = useState(null);

  const [activeFilter, setActiveFilter] = useState(FILTERS[0]);
  const [activeTab, setActiveTab] = useState('Bosh sahifa');
  const [selectedTab, setSelectedTab] = useState('Bosh sahifa');

  const [profileVisible, setProfileVisible] = useState(false);
  const previousTab = useRef('Bosh sahifa');

  const [selectedClinic, setSelectedClinic] = useState(null);
  const [clinicDetailVisible, setClinicDetailVisible] = useState(false);

  // YANGI: qidiruv ekrani holati
  const [searchVisible, setSearchVisible] = useState(false);

  const [clinics, setClinics] = useState([]);
  const [loadingClinics, setLoadingClinics] = useState(true);
  const [refreshingClinics, setRefreshingClinics] = useState(false);
  const [clinicsError, setClinicsError] = useState(null);

  const fetchClinics = async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshingClinics(true);
    } else {
      setLoadingClinics(true);
    }
    setClinicsError(null);

    try {
      console.log('WELCOME_SCREEN: klinikalar ro‘yxati so‘ralmoqda (/clinics/)...');
      const response = await apiFetch('/clinics/');
      console.log('WELCOME_SCREEN: /clinics/ status:', response?.status);
      if (!response.ok) {
        throw new Error(`Klinikalarni yuklashda xatolik (${response.status})`);
      }
      const data = await response.json();
      console.log('WELCOME_SCREEN: muvaffaqiyatli yuklandi, soni:', data?.length);
      const clinicList = Array.isArray(data)
        ? data
        : Array.isArray(data?.clinics)
          ? data.clinics
          : [];
      setClinics(clinicList.filter((clinic) => clinic && typeof clinic === 'object' && !Array.isArray(clinic)));
    } catch (error) {
      console.error('WELCOME_SCREEN: fetchClinics xatosi:', error?.message || error);
      setClinicsError(error.message || 'Ulanishda xatolik yuz berdi');
    } finally {
      setLoadingClinics(false);
      setRefreshingClinics(false);
    }
  };

  const loadUserData = async () => {
    try {
      const storedUser = await AsyncStorage.getItem('user');
      if (storedUser) {
        const parsedUser = JSON.parse(storedUser);
        const firstName = parsedUser.ism || parsedUser.firstName || parsedUser.name || '';
        const lastName = parsedUser.familiya || parsedUser.lastName || '';
        if (firstName || lastName) {
          const full = `${firstName} ${lastName}`.trim();
          setUserName(full);
          const firstLetter = firstName ? firstName[0].toUpperCase() : '';
          const lastLetter = lastName ? lastName[0].toUpperCase() : '';
          setUserInitials(`${firstLetter}${lastLetter}` || 'M');
        }
        setUserPhone(parsedUser.telefon || '');
        setUserJoinDate(parsedUser.created_at || null);
      }
    } catch (error) {
      console.log('User data error:', error);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadUserData();
      fetchClinics();
    }, [])
  );

  const filteredClinics = (Array.isArray(clinics) ? clinics : [])
    .filter((clinic) => clinic && typeof clinic === 'object')
    .sort((a, b) => {
    if (activeFilter === "Reyting bo'yicha") {
      return Number(b.rating || 0) - Number(a.rating || 0);
    }
    if (activeFilter === 'Yaqin klinikalar') {
      return Number(a.distance || 999999) - Number(b.distance || 999999);
    }
    if (activeFilter === 'Ochiq hozir') {
      return Number(b.is_open === true) - Number(a.is_open === true);
    }
    return 0;
  });

  const handleTabPress = (tabName) => {
    setSelectedTab(tabName);
    if (tabName === 'Profil') {
      previousTab.current = activeTab;
      setProfileVisible(true);
      return;
    }
    setActiveTab(tabName);
  };

  const handleProfileClose = () => {
    setProfileVisible(false);
    setSelectedTab(previousTab.current);
  };

  // YANGI: qidiruvdan klinika tanlanganda
  const handleSelectFromSearch = (clinic) => {
    setSearchVisible(false);
    setSelectedClinic(clinic);
    // iOS da ikki modal bir vaqtda almashmasligi uchun biroz kutamiz
    setTimeout(() => setClinicDetailVisible(true), 350);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.profileSection}>
          <View>
            <Text style={styles.greetingText}>Xayrli kun</Text>
            <Text style={styles.userNameText}>{userName}</Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.avatar}
            onPress={() => handleTabPress('Profil')}
          >
            <Text style={styles.avatarText}>{userInitials}</Text>
          </TouchableOpacity>
        </View>

        {/* SEARCH (bosilganda qidiruv ekrani ochiladi) */}
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.searchContainer}
          onPress={() => setSearchVisible(true)}
        >
          <Search color={t.muted} size={19} />
          <Text style={styles.searchPlaceholder}>Klinika yoki xizmat qidirish</Text>
        </TouchableOpacity>
      </View>

      {/* MAIN CONTENT */}
      {activeTab === 'Bosh sahifa' ? (
        <ScrollView
          style={styles.contentArea}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 100 + Math.max(insets.bottom, 12) }}
          refreshControl={
            <RefreshControl
              refreshing={refreshingClinics}
              onRefresh={() => fetchClinics(true)}
              tintColor={t.accent}
              colors={[t.accent]}
              progressBackgroundColor={t.card}
            />
          }
        >
          {/* FILTERS */}
          <View style={styles.filtersSection}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersContent}>
              {FILTERS.map((filter) => {
                const isActive = activeFilter === filter;
                return (
                  <TouchableOpacity
                    key={filter}
                    activeOpacity={0.75}
                    onPress={() => setActiveFilter(filter)}
                    style={[styles.filterChip, isActive && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                      {filter}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* CLINICS SECTION */}
          <View style={styles.clinicsSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Klinikalar</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.seeAllButton}
                onPress={() => navigation.navigate('Clinics')}
              >
                <Text style={styles.seeAllText}>Barchasi</Text>
                <ChevronRight color={t.accent} size={17} />
              </TouchableOpacity>
            </View>

            {loadingClinics || refreshingClinics ? (
              <View style={styles.cardsList}>
                <SkeletonClinicCard />
                <SkeletonClinicCard />
                <SkeletonClinicCard />
                <SkeletonClinicCard />
              </View>
            ) : clinicsError ? (
              <View style={styles.statusContainer}>
                <Text style={styles.errorText}>{clinicsError}</Text>
                <TouchableOpacity style={styles.retryButton} onPress={() => fetchClinics()}>
                  <Text style={styles.retryButtonText}>Qayta urinish</Text>
                </TouchableOpacity>
              </View>
            ) : filteredClinics.length === 0 ? (
              <View style={styles.statusContainer}>
                <Text style={styles.statusText}>Hozircha klinikalar mavjud emas</Text>
              </View>
            ) : (
              <View style={styles.cardsList}>
                {filteredClinics.map((clinic) => (
                  <ClinicCard
                    key={clinic.id || clinic.name}
                    clinic={clinic}
                    onPress={() => {
                      setSelectedClinic(clinic);
                      setClinicDetailVisible(true);
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.placeholderContainer}>
          {activeTab === 'Qabullarim' ? (
            <>
              <CalendarDays size={34} color={BLUE} />
              <Text style={styles.appointmentsTitle}>Qabullarim</Text>
              <Text style={styles.placeholderText}>Hozircha rejalashtirilgan qabulingiz yo‘q</Text>
            </>
          ) : (
            <Text style={styles.placeholderText}>Tez orada</Text>
          )}
        </View>
      )}

      {/* BOTTOM NAVBAR */}
      <View style={[styles.navbar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TabButton
          icon={Home}
          label="Bosh"
          isActive={selectedTab === 'Bosh sahifa'}
          onPress={() => handleTabPress('Bosh sahifa')}
        />
        <TabButton
          icon={MessageCircle}
          label="Xabarlar"
          isActive={selectedTab === 'Xabarlar'}
          onPress={() => handleTabPress('Xabarlar')}
        />
        <TabButton
          icon={CalendarDays}
          label="Qabullarim"
          isActive={selectedTab === 'Qabullarim'}
          onPress={() => handleTabPress('Qabullarim')}
        />
        <TabButton
          icon={User}
          label="Profil"
          isActive={selectedTab === 'Profil'}
          onPress={() => handleTabPress('Profil')}
        />
      </View>

      {/* PROFILE MODAL */}
      <ProfileModal
        visible={profileVisible}
        onClose={handleProfileClose}
        userName={userName}
        userInitials={userInitials}
        userPhone={userPhone}
        userJoinDate={userJoinDate}
        onLogout={onLogout}
      />

      {/* SEARCH SCREEN (YANGI) */}
      <SearchScreen
        visible={searchVisible}
        onClose={() => setSearchVisible(false)}
        clinics={clinics}
        onSelectClinic={handleSelectFromSearch}
      />

      {/* CLINIC DETAIL MODAL */}
      <ClinicDetailModal
        visible={clinicDetailVisible}
        onClose={() => setClinicDetailVisible(false)}
        clinic={selectedClinic}
      />
    </View>
  );
}

function createStyles(t) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: t.bg },
  header: {
    backgroundColor: t.header,
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderBottomWidth: 1,
    borderBottomColor: t.headerBorder,
  },
  profileSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  greetingText: { color: t.sub, fontSize: 13 },
  userNameText: { color: t.text, fontSize: 19, fontWeight: '700', marginTop: 3 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: t.accent, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.searchBg, borderRadius: 14, paddingHorizontal: 14, height: 46, gap: 10 },
  searchPlaceholder: { color: t.muted, fontSize: 13 },
  contentArea: { flex: 1 },
  filtersSection: { marginTop: 18 },
  filtersContent: { paddingHorizontal: 16, gap: 7 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, backgroundColor: t.chipBg, borderWidth: 1, borderColor: t.chipBorder },
  filterChipActive: { backgroundColor: t.accent, borderColor: t.accent },
  filterText: { color: t.sub, fontSize: 11, fontWeight: '500' },
  filterTextActive: { color: '#FFFFFF', fontWeight: '600' },
  clinicsSection: { marginTop: 23, paddingHorizontal: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  sectionTitle: { color: t.text, fontSize: 17, fontWeight: '700' },
  seeAllButton: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { color: t.accent, fontSize: 13, fontWeight: '600' },
  cardsList: { flexDirection: 'column' },
  clinicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.card,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: t.cardBorder,
    padding: 10,
    marginBottom: 10,
    gap: 11,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: t.shadowOpacity,
    shadowRadius: 5,
    elevation: 1,
  },
  logoContainer: { position: 'relative', width: 53, height: 53 },
  clinicLogo: { width: 53, height: 53, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  logoText: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  onlineBadge: { position: 'absolute', bottom: -2, right: -2, width: 11, height: 11, borderRadius: 6, backgroundColor: '#22C55E', borderWidth: 2, borderColor: t.card },
  clinicInfo: { flex: 1, justifyContent: 'center' },
  clinicTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  clinicName: { flex: 1, color: t.text, fontSize: 13, fontWeight: '700', marginRight: 5 },
  ratingContainer: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { color: t.accent, fontSize: 11, fontWeight: '700' },
  clinicAddress: { color: t.sub, fontSize: 10, marginBottom: 3 },
  patientsText: { color: t.muted, fontSize: 9, marginBottom: 4 },
  clinicBottomRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  distanceText: { color: t.sub, fontSize: 9 },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: t.muted },
  openStatus: { flexDirection: 'row', alignItems: 'center' },
  openStatusText: { color: t.green, fontSize: 12, fontWeight: '600' },
  workingHours: { color: t.green, fontSize: 9 },
  statusContainer: { paddingVertical: 40, alignItems: 'center', justifyContent: 'center' },
  statusText: { color: t.sub, fontSize: 13, marginTop: 10, textAlign: 'center' },
  errorText: { color: '#EF4444', fontSize: 13, marginBottom: 12, textAlign: 'center' },
  retryButton: { backgroundColor: t.accent, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 12 },
  retryButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  placeholderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28 },
  placeholderText: { color: t.muted, fontSize: 15, textAlign: 'center', marginTop: 10 },
  appointmentsTitle: { color: t.text, fontSize: 18, fontWeight: '700', marginTop: 12 },
  navbar: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
    padding: 7,
    borderRadius: 34,
    shadowColor: '#1F2937',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 0,
  },
  tabItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', minHeight: 64 },
  tabContent: { width: '100%', minHeight: 64, borderRadius: 27, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 3 },
  activeTab: { backgroundColor: 'rgba(0,131,202,0.14)' },
  activeTabText: { color: BLUE, fontSize: 10, fontWeight: '700' },
  tabText: { color: '#7B7B86', fontSize: 10, fontWeight: '600' },
  });
}