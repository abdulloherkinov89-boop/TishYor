import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
  Animated,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Search,
  ChevronLeft,
  X,
  ChevronRight,
  Home,
  MessageCircle,
  CalendarDays,
  User,
  Star,
  MapPin,
  Clock,
} from 'lucide-react-native';

import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';

import { apiFetch } from '../utils/api';
import ProfileModal from './clinic/ProfileModal';
import ClinicDetailModal from './clinic/ClinicDetailModal';

const BLUE = '#0083CA';

const FILTERS = [
  'Yaqin klinikalar',
  "Reyting bo'yicha",
  'Arzon narx',
  'Ochiq hozir',
];

// ======================================
// TAB BUTTON
// ======================================

function TabButton({ icon: Icon, label, isActive, onPress, onLayout }) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      onLayout={onLayout}
      style={styles.tabItem}
    >
      <View style={[styles.tabContent, isActive && styles.activeTab]}>
        <Icon size={21} color={isActive ? '#8D6915' : '#7B7B86'} />
        <Text style={[styles.tabText, isActive && styles.activeTabText]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ======================================
// CLINIC CARD
// ======================================

function ClinicCard({ clinic, onPress }) {
  const gradientStart = clinic.gradient_start || '#43BCEB';
  const gradientEnd = clinic.gradient_end || '#0083CA';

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

          {clinic.rating != null && (
            <View style={styles.ratingContainer}>
              <Star size={14} color={BLUE} fill="none" />
              <Text style={styles.ratingText}>
                {Number(clinic.rating).toFixed(1)}
              </Text>
            </View>
          )}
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
            {clinic.distance != null
              ? `${clinic.distance} km`
              : 'Masofa mavjud emas'}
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

  const [clinics, setClinics] = useState([]);
  const [loadingClinics, setLoadingClinics] = useState(true);
  const [refreshingClinics, setRefreshingClinics] = useState(false);
  const [clinicsError, setClinicsError] = useState(null);

  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [recentSearches, setRecentSearches] = useState(['Denta Plus', 'Tish tozalash']);

  // ======================================
  // CLINICS API
  // ======================================

  const fetchClinics = async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshingClinics(true);
    } else {
      setLoadingClinics(true);
    }

    setClinicsError(null);

    try {
      console.log('HOME_SCREEN: klinikalar ro‘yxati so‘ralmoqda (/clinics/)...');
      const response = await apiFetch('/clinics/');
      console.log('HOME_SCREEN: /clinics/ status:', response?.status);

      if (!response.ok) {
        throw new Error(
          `Klinikalarni yuklashda xatolik (${response.status})`
        );
      }

      const data = await response.json();
      console.log('HOME_SCREEN: muvaffaqiyatli yuklandi, soni:', data?.length);

      const clinicList = Array.isArray(data)
        ? data
        : Array.isArray(data?.clinics)
          ? data.clinics
          : [];
      setClinics(clinicList.filter((clinic) => clinic && typeof clinic === 'object' && !Array.isArray(clinic)));
    } catch (error) {
      console.error('HOME_SCREEN: fetchClinics xatosi:', error?.message || error);
      setClinicsError(
        error.message || 'Ulanishda xatolik yuz berdi'
      );
    } finally {
      setLoadingClinics(false);
      setRefreshingClinics(false);
    }
  };

  // ======================================
  // USER DATA
  // ======================================

  const checkToken = async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        onLogout?.();
      }
    } catch (error) {
      console.log('Token error:', error);
    }
  };

  const loadUserData = async () => {
    try {
      const storedUser = await AsyncStorage.getItem('user');

      if (storedUser) {
        const parsedUser = JSON.parse(storedUser);

        const firstName =
          parsedUser.ism ||
          parsedUser.firstName ||
          parsedUser.name ||
          '';

        const lastName =
          parsedUser.familiya ||
          parsedUser.lastName ||
          '';

        if (firstName || lastName) {
          setUserName(`${firstName} ${lastName}`.trim());

          const firstLetter = firstName
            ? firstName[0].toUpperCase()
            : '';

          const lastLetter = lastName
            ? lastName[0].toUpperCase()
            : '';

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
      checkToken();
      loadUserData();
      fetchClinics();
    }, [navigation])
  );

  // ======================================
  // SEARCH
  // ======================================

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);

    return () => {
      clearTimeout(handler);
    };
  }, [searchQuery]);

  useEffect(() => {
    const fetchSearchResults = async () => {
      if (!debouncedQuery.trim()) {
        setSearchResults([]);
        setSearchError(null);
        return;
      }

      setSearchLoading(true);
      setSearchError(null);

      try {
        console.log('HOME_SCREEN: qidiruv natijalari so‘ralmoqda (/clinics/search)...');
        const response = await apiFetch(
          `/clinics/search?q=${encodeURIComponent(debouncedQuery)}`
        );
        console.log('HOME_SCREEN: /clinics/search status:', response?.status);

        if (!response.ok) {
          throw new Error(
            `Qidiruv natijalarini yuklashda xatolik (${response.status})`
          );
        }

        const data = await response.json();
        console.log('HOME_SCREEN: muvaffaqiyatli qidiruv natijalari yuklandi');

        setSearchResults(
          Array.isArray(data) ? data : Array.isArray(data?.clinics) ? data.clinics : []
        );
      } catch (error) {
        console.error('HOME_SCREEN: fetchSearchResults xatosi:', error?.message || error);
        setSearchError(
          error.message || 'Qidiruv natijalarini yuklashda xatolik yuz berdi'
        );
      } finally {
        setSearchLoading(false);
      }
    };

    fetchSearchResults();
  }, [debouncedQuery]);

  // ======================================
  // FILTERS
  // ======================================

  const filteredClinics = (Array.isArray(clinics) ? clinics : [])
    .filter((clinic) => clinic && typeof clinic === 'object')
    .sort((a, b) => {
    if (activeFilter === "Reyting bo'yicha") {
      return Number(b.rating || 0) - Number(a.rating || 0);
    }

    if (activeFilter === 'Yaqin klinikalar') {
      return Number(a.distance || 999999) -
        Number(b.distance || 999999);
    }

    if (activeFilter === 'Ochiq hozir') {
      return Number(b.is_open === true) -
        Number(a.is_open === true);
    }

    return 0;
  });

  // ======================================
  // NAVIGATION
  // ======================================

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

  const closeSearch = () => {
    setSearchVisible(false);
    setSearchQuery('');
    setDebouncedQuery('');
    setSearchResults([]);
    setSearchError(null);
  };

  const startSearch = (value) => {
    const text = String(value || '').trim();
    if (!text) return;

    setSearchQuery(text);
    setDebouncedQuery(text);
    setRecentSearches((prev) => [
      text,
      ...prev.filter((item) => item !== text),
    ].slice(0, 4));
  };

  // ======================================
  // RENDER
  // ======================================

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
      />

      {/* HEADER */}

      <View
        style={[
          styles.header,
          { paddingTop: insets.top + 12 },
        ]}
      >
        <View style={styles.profileSection}>
          <View>
            <Text style={styles.greetingText}>
              Xayrli kun
            </Text>

            <Text style={styles.userNameText}>
              {userName}
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.avatar}
            onPress={() => handleTabPress('Profil')}
          >
            <Text style={styles.avatarText}>
              {userInitials}
            </Text>
          </TouchableOpacity>
        </View>

        {/* SEARCH */}

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.searchContainer}
          onPress={() => setSearchVisible(true)}
        >
          <Search
            color="#94A3B8"
            size={19}
          />

          <Text style={styles.searchPlaceholder}>
            Klinika yoki xizmat qidirish
          </Text>
        </TouchableOpacity>
      </View>

      {/* MAIN CONTENT */}

      {activeTab === 'Bosh sahifa' ? (
        <ScrollView
          style={styles.contentArea}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: 25,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshingClinics}
              onRefresh={() => fetchClinics(true)}
              tintColor={BLUE}
              colors={[BLUE]}
            />
          }
        >

          {/* FILTERS */}

          <View style={styles.filtersSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filtersContent}
            >
              {FILTERS.map((filter) => {
                const isActive = activeFilter === filter;

                return (
                  <TouchableOpacity
                    key={filter}
                    activeOpacity={0.75}
                    onPress={() => setActiveFilter(filter)}
                    style={[
                      styles.filterChip,
                      isActive && styles.filterChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        isActive && styles.filterTextActive,
                      ]}
                    >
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
              <Text style={styles.sectionTitle}>
                Klinikalar
              </Text>

              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.seeAllButton}
                onPress={() => navigation.navigate('Clinics')}
              >
                <Text style={styles.seeAllText}>
                  Barchasi
                </Text>

                <ChevronRight
                  color={BLUE}
                  size={17}
                />
              </TouchableOpacity>
            </View>

            {/* LOADING */}

            {loadingClinics ? (
              <View style={styles.statusContainer}>
                <ActivityIndicator
                  size="large"
                  color={BLUE}
                />

                <Text style={styles.statusText}>
                  Klinikalar yuklanmoqda...
                </Text>
              </View>
            ) : clinicsError ? (

              /* ERROR */

              <View style={styles.statusContainer}>
                <Text style={styles.errorText}>
                  {clinicsError}
                </Text>

                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={() => fetchClinics()}
                >
                  <Text style={styles.retryButtonText}>
                    Qayta urinish
                  </Text>
                </TouchableOpacity>
              </View>

            ) : filteredClinics.length === 0 ? (

              /* EMPTY */

              <View style={styles.statusContainer}>
                <Text style={styles.statusText}>
                  Hozircha klinikalar mavjud emas
                </Text>
              </View>

            ) : (

              /* CLINIC LIST */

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
              <CalendarDays size={34} color="#A8842A" />
              <Text style={styles.appointmentsTitle}>Qabullarim</Text>
              <Text style={styles.placeholderText}>Hozircha rejalashtirilgan qabulingiz yo‘q</Text>
            </>
          ) : (
            <Text style={styles.placeholderText}>Tez orada</Text>
          )}
        </View>
      )}

      {/* BOTTOM NAVBAR */}

      <View
        style={[
          styles.navbar,
          {
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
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

      {/* CLINIC DETAIL MODAL */}

      <ClinicDetailModal
        visible={clinicDetailVisible}
        onClose={() => setClinicDetailVisible(false)}
        clinic={selectedClinic}
      />

      {/* SEARCH SCREEN */}

      {searchVisible && (
        <View style={styles.searchScreen}>
          <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
          <View style={[styles.searchHeader, { paddingTop: insets.top + 12 }]}>
            <View style={styles.searchTitleRow}>
              <TouchableOpacity
                style={styles.searchBackButton}
                onPress={closeSearch}
              >
                <ChevronLeft size={24} color="#0F172A" />
              </TouchableOpacity>
              <Text style={styles.searchTitle}>Qidiruv</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={closeSearch}
              >
                <Text style={styles.searchClearText}>Bekor</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.searchInputContainer, searchQuery.length > 0 && styles.searchInputActive]}>
              <Search size={20} color="#0083CA" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Klinika yoki xizmat qidirish"
                placeholderTextColor="#94A3B8"
                style={styles.searchInput}
                autoFocus
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => {
                  setSearchQuery('');
                  setDebouncedQuery('');
                  setSearchResults([]);
                  setSearchError(null);
                }}>
                  <X size={19} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>
          </View>

          <ScrollView style={styles.searchBody} keyboardShouldPersistTaps="handled">
            {!searchQuery.trim() ? (
              <View>
                {recentSearches.length > 0 && (
                  <View style={styles.searchSection}>
                    <View style={styles.searchSectionHeader}>
                      <Text style={styles.searchSectionTitle}>Songgi qidiruvlar</Text>
                      <TouchableOpacity onPress={() => setRecentSearches([])}>
                        <Text style={styles.searchSectionAction}>Tozalash</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.recentRow}>
                      {recentSearches.map((item) => (
                        <TouchableOpacity
                          key={item}
                          style={styles.recentChip}
                          onPress={() => startSearch(item)}
                        >
                          <Text style={styles.recentText}>{item}</Text>
                          <X size={14} color="#94A3B8" />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <View style={styles.searchSection}>
                  <Text style={styles.searchSectionTitle}>Ommabop xizmatlar</Text>
                  {[
                    ['Tish tozalash', 'TA'],
                    ['Implant', '+'],
                    ['Plomba', '◉'],
                    ['Ortodont', '☺'],
                  ].map(([name, mark]) => (
                    <TouchableOpacity
                      key={name}
                      style={styles.popularServiceRow}
                      onPress={() => startSearch(name)}
                    >
                      <View style={styles.serviceIcon}><Text style={styles.serviceIconText}>{mark}</Text></View>
                      <Text style={styles.popularServiceText}>{name}</Text>
                      <Text style={styles.serviceArrow}>↗</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.searchSection}>
                <View style={styles.searchSectionHeader}>
                  <Text style={styles.searchSectionTitle}>Qidiruv natijalari</Text>
                  {!searchLoading && (
                    <Text style={styles.searchSectionAction}>{searchResults.length} ta klinika</Text>
                  )}
                </View>

                {searchLoading ? (
                  <View style={styles.searchStatus}><ActivityIndicator color={BLUE} /></View>
                ) : searchError ? (
                  <View style={styles.searchStatus}><Text style={styles.errorText}>{searchError}</Text></View>
                ) : searchResults.length === 0 ? (
                  <View style={styles.searchStatus}><Text style={styles.statusText}>Natija topilmadi</Text></View>
                ) : searchResults.map((clinic) => (
                  <TouchableOpacity
                    key={clinic.id || clinic.name}
                    style={styles.searchClinicCard}
                    onPress={() => {
                      setRecentSearches((prev) => [searchQuery, ...prev.filter((item) => item !== searchQuery)].slice(0, 4));
                      setSelectedClinic(clinic);
                      setClinicDetailVisible(true);
                      setSearchVisible(false);
                    }}
                  >
                    {clinic.logo_url ? (
                      <Image source={{ uri: clinic.logo_url }} style={styles.searchClinicLogo} />
                    ) : (
                      <LinearGradient
                        colors={[clinic.gradient_start || '#43BCEB', clinic.gradient_end || '#0083CA']}
                        style={styles.searchClinicLogo}
                      >
                        <Text style={styles.searchLogoText}>{clinic.name?.[0]?.toUpperCase() || 'K'}</Text>
                      </LinearGradient>
                    )}
                    <View style={styles.searchClinicInfo}>
                      <View style={styles.searchClinicTop}>
                        <Text numberOfLines={1} style={styles.searchClinicName}>{clinic.name}</Text>
                        {clinic.rating != null && (
                          <View style={styles.searchRating}><Star size={13} color="#0083CA" fill="#0083CA" /><Text style={styles.searchRatingText}>{Number(clinic.rating).toFixed(1)}</Text></View>
                        )}
                      </View>
                      <Text numberOfLines={1} style={styles.searchClinicAddress}>{clinic.address || 'Manzil mavjud emas'}</Text>
                      {clinic.patients_served != null && (
                        <Text style={styles.searchPatients}>{clinic.patients_served} ta bemor xizmat oldi</Text>
                      )}
                      <View style={styles.searchClinicMeta}><MapPin size={12} color="#64748B" /><Text style={styles.searchMetaText}>Toshkent bo'yicha natijalar</Text></View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

// ======================================
// STYLES
// ======================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },

  // HEADER

  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  profileSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },

  greetingText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '400',
  },

  userNameText: {
    color: '#0F172A',
    fontSize: 19,
    fontWeight: '700',
    marginTop: 3,
  },

  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BLUE,
    justifyContent: 'center',
    alignItems: 'center',
  },

  avatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  // SEARCH

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
  },

  searchPlaceholder: {
    color: '#94A3B8',
    fontSize: 13,
  },

  searchScreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    elevation: 100,
    backgroundColor: '#FFFFFF',
  },

  searchHeader: {
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  searchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  searchTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '700',
  },

  searchClearText: {
    color: BLUE,
    fontSize: 14,
    fontWeight: '500',
  },

  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  searchInputActive: {
    borderColor: BLUE,
  },

  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '400',
    paddingVertical: 0,
  },

  searchBody: {
    flex: 1,
    paddingHorizontal: 20,
  },

  searchBackButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },

  // FILTERS

  filtersSection: {
    marginTop: 18,
  },

  filtersContent: {
    paddingHorizontal: 16,
    gap: 7,
  },

  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  filterChipActive: {
    backgroundColor: BLUE,
    borderColor: BLUE,
  },

  filterText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '500',
  },

  filterTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // CLINICS

  clinicsSection: {
    marginTop: 23,
    paddingHorizontal: 16,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },

  sectionTitle: {
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '700',
  },

  seeAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },

  seeAllText: {
    color: BLUE,
    fontSize: 13,
    fontWeight: '600',
  },

  cardsList: {
    flexDirection: 'column',
  },

  // CLINIC CARD

  clinicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#E9EFF5',
    padding: 10,
    marginBottom: 10,
    gap: 11,

    shadowColor: '#64748B',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.035,
    shadowRadius: 5,
    elevation: 1,
  },

  logoContainer: {
    position: 'relative',
    width: 53,
    height: 53,
  },

  clinicLogo: {
    width: 53,
    height: 53,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },

  logoText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },

  onlineBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },

  clinicInfo: {
    flex: 1,
    justifyContent: 'center',
  },

  clinicTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },

  clinicName: {
    flex: 1,
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
    marginRight: 5,
  },

  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },

  ratingText: {
    color: BLUE,
    fontSize: 11,
    fontWeight: '700',
  },

  clinicAddress: {
    color: '#64748B',
    fontSize: 10,
    marginBottom: 3,
  },

  patientsText: {
    color: '#94A3B8',
    fontSize: 9,
    marginBottom: 4,
  },

  clinicBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  distanceText: {
    color: '#64748B',
    fontSize: 9,
  },

  dot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#94A3B8',
  },

  openStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  openStatusText: {
    color: '#16A34A',
    fontSize: 9,
    fontWeight: '600',
  },

  workingHours: {
    color: '#16A34A',
    fontSize: 9,
  },

  // STATUS

  statusContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },

  statusText: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 10,
    textAlign: 'center',
  },

  errorText: {
    color: '#EF4444',
    fontSize: 13,
    marginBottom: 12,
    textAlign: 'center',
  },

  retryButton: {
    backgroundColor: BLUE,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
  },

  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },

  // PLACEHOLDER

  placeholderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#94A3B8',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 10,
  },
  appointmentsTitle: { color: '#1F2937', fontSize: 18, fontWeight: '700', marginTop: 12 },

  // BOTTOM NAVBAR

  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 18,
    marginTop: 7,
    marginBottom: 8,
    padding: 7,
    borderRadius: 34,
    shadowColor: '#1F2937',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 8,
  },

  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    minHeight: 64,
  },

  tabContent: {
    width: '100%',
    minHeight: 64,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 3,
  },

  activeTab: {
    backgroundColor: '#F8EDCA',
  },

  activeTabText: {
    color: '#8D6915',
    fontSize: 10,
    fontWeight: '700',
  },
  tabText: { color: '#7B7B86', fontSize: 10, fontWeight: '600' },

  // SEARCH SCREEN

  searchScreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    elevation: 100,
    backgroundColor: '#FFFFFF',
  },

  searchHeader: {
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  searchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  searchTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '700',
  },

  searchClearText: {
    color: BLUE,
    fontSize: 14,
    fontWeight: '500',
  },

  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  searchInputActive: {
    borderColor: BLUE,
  },

  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '400',
    paddingVertical: 0,
  },

  searchBody: {
    flex: 1,
    paddingHorizontal: 20,
  },

  searchBackButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },

  searchSection: {
    paddingTop: 20,
    paddingBottom: 8,
  },

  searchSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  searchSectionTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },

  searchSectionAction: {
    color: BLUE,
    fontSize: 12,
  },

  recentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  recentChip: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 18,
    paddingHorizontal: 12,
  },

  recentText: {
    color: '#334155',
    fontSize: 13,
  },

  popularServiceRow: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
  },

  serviceIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF9FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  serviceIconText: {
    color: BLUE,
    fontSize: 18,
    fontWeight: '700',
  },

  popularServiceText: {
    flex: 1,
    color: '#334155',
    fontSize: 14,
  },

  serviceArrow: {
    color: '#334155',
    fontSize: 18,
  },

  searchStatus: {
    alignItems: 'center',
    paddingVertical: 40,
  },

  searchClinicCard: {
    minHeight: 112,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 14,
    marginBottom: 12,
  },

  searchClinicLogo: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },

  searchLogoText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },

  searchClinicInfo: {
    flex: 1,
    marginLeft: 13,
  },

  searchClinicTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  searchClinicName: {
    flex: 1,
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
  },

  searchRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },

  searchRatingText: {
    color: '#334155',
    fontSize: 12,
  },

  searchClinicAddress: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 5,
  },

  searchPatients: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 4,
  },

  searchClinicMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
  },

  searchMetaText: {
    color: '#64748B',
    fontSize: 11,
  },

});







